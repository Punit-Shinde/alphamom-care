import type { ModelStatus } from '../store';
import { fitsRam, formatBytes, MODELS, modelUrl, pickModelForRam, type ModelSpec } from './catalog';

/**
 * Download, verify and load the on-device model. Written against small interfaces so the
 * whole flow can be tested in Node with fakes; modelRuntime.ts wires the real modules.
 */

export interface FsLike {
  documentDirectory: string | null;
  getInfoAsync(uri: string): Promise<{ exists: boolean; size?: number }>;
  makeDirectoryAsync(uri: string, options?: { intermediates?: boolean }): Promise<void>;
  deleteAsync(uri: string, options?: { idempotent?: boolean }): Promise<void>;
  moveAsync(options: { from: string; to: string }): Promise<void>;
  getFreeDiskStorageAsync(): Promise<number>;
  createDownloadResumable(
    url: string,
    fileUri: string,
    options: Record<string, unknown>,
    callback: (p: { totalBytesWritten: number; totalBytesExpectedToWrite: number }) => void,
    resumeData?: string
  ): DownloadLike;
}

export interface DownloadLike {
  downloadAsync(): Promise<{ status: number; uri: string } | undefined>;
  pauseAsync(): Promise<{ resumeData?: string }>;
  resumeAsync(): Promise<{ status: number; uri: string } | undefined>;
  cancelAsync(): Promise<void>;
}

export interface KvLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface EngineLike {
  sha256File(path: string): Promise<string>;
  initializeEngine(o: { modelPath: string; preferGpu: boolean; maxNumTokens: number }): Promise<{ backend: 'gpu' | 'cpu' }>;
  isEngineReady(): boolean;
  releaseEngine(): Promise<void>;
}

/** interrupted: the connection dropped or the app was in the background; the download continues from where it stopped. */
export type ModelError = 'lowRam' | 'lowDisk' | 'downloadFailed' | 'checksumFailed' | 'loadFailed' | 'interrupted' | null;

export interface ModelState {
  status: ModelStatus;
  /** The model picked by the user (downloaded or downloading); null until they choose one. */
  model: ModelSpec | null;
  /** Ids of the models this phone has enough memory for. */
  fits: string[];
  /** The largest model that fits: suggested in the picker. */
  suggestedId: string | null;
  progress: number;
  bytesWritten: number;
  error: ModelError;
  /** Extra text for the error, e.g. how much space to free. */
  errorDetail: string | null;
  backend: 'gpu' | 'cpu' | null;
  ramGb: number | null;
}

interface Persisted {
  modelId: string;
  installed: boolean;
  resumeData?: string | null;
}

const KEY = 'alphamom_ai_model_v1';
/** Free space required before a download: the file plus half again as headroom. */
export const DISK_HEADROOM = 1.5;
const PROGRESS_STEP = 0.005;

export function createModelManager(deps: {
  fs: FsLike;
  kv: KvLike;
  engine: EngineLike | null;
  totalMemory: number | null;
  onChange: (s: ModelState) => void;
  /**
   * Android's downloader resumes from a byte count ("bytes=N-"), so a download cut off by the
   * system can continue from the size of the part file. Elsewhere only a paused task's own
   * resume data works.
   */
  resumeFromBytes?: boolean;
}) {
  const { fs, kv, engine } = deps;
  const ramGb = deps.totalMemory ? Math.round((deps.totalMemory / 1024 ** 3) * 10) / 10 : null;
  const fits = MODELS.filter((m) => fitsRam(m, deps.totalMemory)).map((m) => m.id);
  const suggested = pickModelForRam(deps.totalMemory);
  const dir = `${fs.documentDirectory ?? ''}models/`;
  // The user picks the model, so these change when they do.
  let model: ModelSpec | null = null;
  let fileUri = '';
  let partUri = '';
  const selectModel = (m: ModelSpec | null) => {
    model = m;
    fileUri = m ? `${dir}${m.file}` : '';
    partUri = m ? `${fileUri}.part` : '';
  };

  let state: ModelState = {
    status: engine ? 'not_installed' : 'unsupported',
    model: null,
    fits,
    suggestedId: suggested?.id ?? null,
    progress: 0,
    bytesWritten: 0,
    error: null,
    errorDetail: null,
    backend: null,
    ramGb,
  };
  let task: DownloadLike | null = null;
  let loading: Promise<boolean> | null = null;
  /** Set when the system cut the download off (not the user's Pause): it continues by itself. */
  let autoResume = false;
  /** Fresh restarts after a file came out too big (a server that ignored the resume request). */
  let restarts = 0;
  /** Automatic resumes in a row with no new bytes, so a dead connection does not loop forever. */
  let stalls = 0;
  /** Size of the whole file as the server reports it on a fresh download (0 = not known) */
  let serverTotal = 0;
  const resumeFromBytes = deps.resumeFromBytes ?? false;
  const partSize = async () => {
    const info = await fs.getInfoAsync(partUri).catch(() => ({ exists: false, size: 0 }));
    return info.exists ? info.size ?? 0 : 0;
  };

  const set = (patch: Partial<ModelState>) => {
    state = { ...state, ...patch };
    deps.onChange(state);
  };
  const save = async (p: Persisted | null) => {
    if (p) await kv.setItem(KEY, JSON.stringify(p));
    else await kv.removeItem(KEY);
  };
  const load = async (): Promise<Persisted | null> => {
    try {
      const raw = await kv.getItem(KEY);
      return raw ? (JSON.parse(raw) as Persisted) : null;
    } catch {
      return null;
    }
  };
  /** Native APIs take a plain path, not a file:// URI. */
  const toPath = (uri: string) => decodeURI(uri.replace(/^file:\/\//, ''));

  const onProgress = (p: { totalBytesWritten: number; totalBytesExpectedToWrite: number }) => {
    if (!model) return;
    if (p.totalBytesExpectedToWrite > 0) serverTotal = p.totalBytesExpectedToWrite;
    const total = p.totalBytesExpectedToWrite > 0 ? p.totalBytesExpectedToWrite : model.sizeBytes;
    const progress = Math.min(1, p.totalBytesWritten / total);
    if (progress - state.progress >= PROGRESS_STEP || progress === 1) {
      set({ progress, bytesWritten: p.totalBytesWritten });
    }
  };

  async function init() {
    if (!engine) return set({ status: 'unsupported' });
    // Too little memory for even the smallest model: same as no AI on this phone, no download offered.
    if (fits.length === 0) return set({ status: 'unsupported', error: 'lowRam', errorDetail: ramGb != null ? String(ramGb) : null });
    const saved = await load();
    const savedModel = saved ? MODELS.find((m) => m.id === saved.modelId) ?? null : null;
    if (saved && (!savedModel || !fits.includes(savedModel.id))) {
      // Unknown model or too big for this phone (backup restored to another phone): drop the old file.
      if (savedModel) selectModel(savedModel);
      await removeModel();
      return;
    }
    if (!savedModel) return set({ status: 'not_installed', model: null, progress: 0, bytesWritten: 0 });
    selectModel(savedModel);
    set({ model: savedModel });
    const info = await fs.getInfoAsync(fileUri);
    if (saved?.installed && info.exists && info.size === savedModel.sizeBytes) {
      return set({ status: 'installed', progress: 1, bytesWritten: savedModel.sizeBytes, error: null });
    }
    const part = await partSize();
    if (saved?.resumeData || (resumeFromBytes && part > 0 && part < savedModel.sizeBytes)) {
      // The app was closed mid-download: keep what arrived, the user taps Resume
      return set({ status: 'paused', error: null, bytesWritten: part, progress: part / savedModel.sizeBytes });
    }
    set({ status: 'not_installed', progress: 0, bytesWritten: 0 });
  }

  /** Checks RAM and free space. Returns false (and sets the error) when it cannot start. */
  async function preflight(): Promise<boolean> {
    if (!model) {
      set({ error: 'lowRam', errorDetail: ramGb != null ? String(ramGb) : null });
      return false;
    }
    const need = model.sizeBytes * DISK_HEADROOM - state.bytesWritten;
    const free = await fs.getFreeDiskStorageAsync();
    if (free < need) {
      set({ error: 'lowDisk', errorDetail: formatBytes(need - free) });
      return false;
    }
    return true;
  }

  /**
   * The download stopped before the whole file arrived (connection dropped, app in the
   * background or closed). What arrived is kept; it continues from there.
   */
  async function interrupted(before: number): Promise<void> {
    task = null;
    if (!model) return;
    const size = await partSize();
    stalls = size > before ? 0 : stalls + 1;
    if (!resumeFromBytes || size <= 0) {
      // Cannot continue from a byte count here: start over, and say why
      await fs.deleteAsync(partUri, { idempotent: true });
      await save({ modelId: model.id, installed: false });
      return set({ status: 'not_installed', progress: 0, bytesWritten: 0, error: 'downloadFailed', errorDetail: null });
    }
    await save({ modelId: model.id, installed: false, resumeData: String(size) });
    set({ status: 'paused', error: 'interrupted', errorDetail: null, bytesWritten: size, progress: size / model.sizeBytes });
    autoResume = stalls < 3;
  }

  async function finish(result: { status: number; uri: string } | undefined, before = 0): Promise<void> {
    if (!result) return; // paused or cancelled
    if (!model) return;
    const size = await partSize();
    // 416: asked to resume past the end, the file is already whole
    const ok = (result.status >= 200 && result.status < 300) || result.status === 416;
    // The whole file the server has arrived, but it is not the file the app expects (it was
    // replaced upstream): resuming would loop forever at the same percent, so stop and say so
    if (ok && before === 0 && serverTotal > 0 && size === serverTotal && size !== model.sizeBytes) {
      task = null;
      await fs.deleteAsync(partUri, { idempotent: true });
      await save({ modelId: model.id, installed: false });
      return set({ status: 'not_installed', progress: 0, bytesWritten: 0, error: 'checksumFailed' });
    }
    if (!ok || size < model.sizeBytes) return interrupted(before);
    task = null;
    if (size > model.sizeBytes) {
      // The server sent the whole file again after a resume: start clean once, no error shown
      await fs.deleteAsync(partUri, { idempotent: true });
      await save({ modelId: model.id, installed: false });
      if (restarts++ < 1) {
        set({ status: 'not_installed', progress: 0, bytesWritten: 0, error: null });
        return startDownload(model.id);
      }
      return set({ status: 'not_installed', progress: 0, bytesWritten: 0, error: 'checksumFailed' });
    }
    await verify();
  }

  async function verify() {
    if (!model || !engine) return;
    set({ status: 'verifying', error: null });
    let ok = false;
    try {
      const info = await fs.getInfoAsync(partUri);
      ok =
        info.exists &&
        info.size === model.sizeBytes &&
        (await engine.sha256File(toPath(partUri))).toLowerCase() === model.sha256;
    } catch {
      ok = false;
    }
    if (!ok) {
      await fs.deleteAsync(partUri, { idempotent: true });
      await save({ modelId: model.id, installed: false });
      return set({ status: 'not_installed', progress: 0, bytesWritten: 0, error: 'checksumFailed' });
    }
    // Only a verified file ever gets the real name, so a crash mid-download never looks installed.
    await fs.deleteAsync(fileUri, { idempotent: true });
    await fs.moveAsync({ from: partUri, to: fileUri });
    await save({ modelId: model.id, installed: true });
    set({ status: 'installed', progress: 1, bytesWritten: model.sizeBytes, error: null });
  }

  /** Starts downloading the chosen model (Lite or Full). Ignored while another download runs. */
  async function startDownload(modelId?: string): Promise<void> {
    if (!engine || task || resuming) return;
    if (state.status === 'paused') return resumeDownload();
    const chosen = MODELS.find((m) => m.id === (modelId ?? model?.id ?? state.suggestedId));
    if (!chosen || !fits.includes(chosen.id)) {
      set({ error: 'lowRam', errorDetail: ramGb != null ? String(ramGb) : null });
      return;
    }
    selectModel(chosen);
    set({ model: chosen, error: null, errorDetail: null, progress: 0, bytesWritten: 0 });
    if (!(await preflight())) return;
    await fs.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
    await fs.deleteAsync(partUri, { idempotent: true });
    task = fs.createDownloadResumable(modelUrl(chosen), partUri, {}, onProgress);
    stalls = 0;
    serverTotal = 0;
    autoResume = false;
    set({ status: 'downloading' });
    await save({ modelId: chosen.id, installed: false });
    try {
      await finish(await task.downloadAsync(), 0);
    } catch {
      // Cut off (network, background): keep the bytes and continue later
      if (state.status === 'downloading') await interrupted(0);
    }
  }

  async function pauseDownload() {
    if (!task || state.status !== 'downloading' || !model) return;
    const current = task;
    autoResume = false;
    set({ status: 'paused', error: null });
    try {
      const paused = await current.pauseAsync();
      await save({ modelId: model.id, installed: false, resumeData: paused.resumeData ?? null });
    } catch {
      // Pausing can fail if the download just finished; finish() handles that path.
    }
  }

  /**
   * Set synchronously on entry. The checks below await, so without it the automatic resume
   * (app back on screen) and a Resume tap could both pass the "already downloading" check and
   * run two downloads appending to the same file, corrupting it near the end.
   */
  let resuming = false;

  async function resumeDownload(): Promise<void> {
    if (!engine || !model || state.status === 'downloading' || resuming) return;
    resuming = true;
    try {
      await resumeLocked(model);
    } finally {
      resuming = false;
    }
  }

  async function resumeLocked(model: ModelSpec): Promise<void> {
    autoResume = false;
    const saved = await load();
    const before = await partSize();
    if (!(await preflight())) return;
    if (before >= model.sizeBytes) return finish({ status: 200, uri: partUri }, before);
    // Always a new task: one cut off by the system cannot be resumed. On Android the part
    // file's size is the exact resume point.
    const resumeData = resumeFromBytes ? (before > 0 ? String(before) : undefined) : saved?.resumeData ?? undefined;
    task = fs.createDownloadResumable(modelUrl(model), partUri, {}, onProgress, resumeData);
    set({ status: 'downloading', error: null, bytesWritten: before, progress: before / model.sizeBytes });
    try {
      await finish(resumeData ? await task.resumeAsync() : await task.downloadAsync(), before);
    } catch {
      // state changes while awaiting; read it fresh
      if ((state.status as ModelStatus) === 'downloading') await interrupted(before);
    }
  }

  /** The app came back to the screen: continue a download the system cut off. */
  async function onAppActive() {
    if (autoResume && state.status === 'paused') await resumeDownload();
  }

  async function cancelDownload() {
    const current = task;
    task = null;
    if (current) await current.cancelAsync().catch(() => undefined);
    if (partUri) await fs.deleteAsync(partUri, { idempotent: true });
    await save(null);
    // Back to the size picker
    selectModel(null);
    set({ status: engine ? 'not_installed' : 'unsupported', model: null, progress: 0, bytesWritten: 0, error: null });
  }

  /** Deletes the model file; the user can then pick Lite or Full again. */
  async function removeModel() {
    if (engine?.isEngineReady()) await engine.releaseEngine().catch(() => undefined);
    const installed = fileUri;
    await cancelDownload();
    if (installed) await fs.deleteAsync(installed, { idempotent: true });
    set({ backend: null });
  }

  /** Bumped each time the engine is unloaded: chat sessions made before it are gone. */
  let generation = 0;

  /**
   * Unloads the model from memory (the file stays). The Full model holds about 2.6 GB while
   * loaded, which slowed the whole app on many phones long after the chat was closed. The
   * next question loads it again.
   */
  async function releaseEngine() {
    if (!engine || loading || !engine.isEngineReady()) return;
    generation += 1;
    await engine.releaseEngine().catch(() => undefined);
    if (state.status === 'ready') set({ status: 'installed' });
  }

  /** Loads the engine once; later calls reuse it. Returns false if it cannot run. */
  async function ensureEngine(): Promise<boolean> {
    if (!engine || !model) return false;
    if (engine.isEngineReady()) {
      if (state.status !== 'ready') set({ status: 'ready' });
      return true;
    }
    if (state.status !== 'installed' && state.status !== 'ready' && state.status !== 'loading') return false;
    if (!loading) {
      loading = (async () => {
        set({ status: 'loading', error: null });
        try {
          const { backend } = await engine.initializeEngine({
            modelPath: toPath(fileUri),
            preferGpu: true,
            maxNumTokens: model.maxNumTokens,
          });
          set({ status: 'ready', backend });
          return true;
        } catch {
          set({ status: 'installed', error: 'loadFailed' });
          return false;
        } finally {
          loading = null;
        }
      })();
    }
    return loading;
  }

  return {
    init,
    startDownload,
    pauseDownload,
    resumeDownload,
    onAppActive,
    cancelDownload,
    removeModel,
    ensureEngine,
    releaseEngine,
    getGeneration: () => generation,
    getState: () => state,
  };
}

export type ModelManager = ReturnType<typeof createModelManager>;
