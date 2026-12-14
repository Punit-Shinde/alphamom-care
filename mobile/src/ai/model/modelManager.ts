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

export type ModelError = 'lowRam' | 'lowDisk' | 'downloadFailed' | 'checksumFailed' | 'loadFailed' | null;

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
  const useModel = (m: ModelSpec | null) => {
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
      if (savedModel) useModel(savedModel);
      await removeModel();
      return;
    }
    if (!savedModel) return set({ status: 'not_installed', model: null, progress: 0, bytesWritten: 0 });
    useModel(savedModel);
    set({ model: savedModel });
    const info = await fs.getInfoAsync(fileUri);
    if (saved?.installed && info.exists && info.size === savedModel.sizeBytes) {
      return set({ status: 'installed', progress: 1, bytesWritten: savedModel.sizeBytes, error: null });
    }
    if (saved?.resumeData) {
      return set({ status: 'paused', error: null });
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

  async function finish(result: { status: number; uri: string } | undefined) {
    if (!result) return; // paused or cancelled
    if (!model || result.status < 200 || result.status >= 300) {
      await fs.deleteAsync(partUri, { idempotent: true });
      await save(model ? { modelId: model.id, installed: false } : null);
      task = null;
      return set({ status: 'not_installed', progress: 0, bytesWritten: 0, error: 'downloadFailed', errorDetail: null });
    }
    task = null;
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
  async function startDownload(modelId?: string) {
    if (!engine || task) return;
    if (state.status === 'paused') return resumeDownload();
    const chosen = MODELS.find((m) => m.id === (modelId ?? model?.id ?? state.suggestedId));
    if (!chosen || !fits.includes(chosen.id)) {
      set({ error: 'lowRam', errorDetail: ramGb != null ? String(ramGb) : null });
      return;
    }
    useModel(chosen);
    set({ model: chosen, error: null, errorDetail: null, progress: 0, bytesWritten: 0 });
    if (!(await preflight())) return;
    await fs.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
    await fs.deleteAsync(partUri, { idempotent: true });
    task = fs.createDownloadResumable(modelUrl(chosen), partUri, {}, onProgress);
    set({ status: 'downloading' });
    await save({ modelId: chosen.id, installed: false });
    try {
      await finish(await task.downloadAsync());
    } catch {
      if (state.status === 'downloading') await finish({ status: 0, uri: partUri });
    }
  }

  async function pauseDownload() {
    if (!task || state.status !== 'downloading' || !model) return;
    const current = task;
    set({ status: 'paused' });
    try {
      const paused = await current.pauseAsync();
      await save({ modelId: model.id, installed: false, resumeData: paused.resumeData ?? null });
    } catch {
      // Pausing can fail if the download just finished; finish() handles that path.
    }
  }

  async function resumeDownload() {
    if (!engine || !model) return;
    const saved = await load();
    if (!(await preflight())) return;
    if (!task) {
      task = fs.createDownloadResumable(modelUrl(model), partUri, {}, onProgress, saved?.resumeData ?? undefined);
    }
    set({ status: 'downloading', error: null });
    try {
      await finish(await task.resumeAsync());
    } catch {
      if (state.status === 'downloading') await finish({ status: 0, uri: partUri });
    }
  }

  async function cancelDownload() {
    const current = task;
    task = null;
    if (current) await current.cancelAsync().catch(() => undefined);
    if (partUri) await fs.deleteAsync(partUri, { idempotent: true });
    await save(null);
    // Back to the size picker
    useModel(null);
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
    cancelDownload,
    removeModel,
    ensureEngine,
    getState: () => state,
  };
}

export type ModelManager = ReturnType<typeof createModelManager>;
