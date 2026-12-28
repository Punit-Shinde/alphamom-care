import { create } from 'zustand';
import { getStoredValue, setStoredValue, removeStoredValue } from '../api/deviceStorage';
import { LITE_MODEL_ID, MODELS } from '../ai/model/catalog';
import { DEV_TOOLS_ALLOWED } from './flags';

/**
 * Alphi debug settings from the tester tools (Account > Advanced & Demo Tools > Alphi debug).
 * Each hook into the chat calls one function here, and every one of them does nothing unless
 * DEV_TOOLS_ALLOWED and the setting was turned on in the panel.
 */

/** auto: the normal choice. quick: no model at all. full / lite: only that model may answer. */
export type ForceMode = 'auto' | 'quick' | 'full' | 'lite';

export const FULL_MODEL_ID = MODELS[0].id;

/** Which step of decide.ts / useCareChat produced a reply. */
export type AnswerPath =
  | 'urgent'
  | 'dose'
  | 'smalltalk'
  | 'off'
  | 'open'
  | 'undo'
  | 'drafts'
  | 'instant'
  | 'clarify'
  | 'quick'
  | 'rewrite'
  | 'model'
  | 'modelFailed'
  | 'error';

export const PATH_LABELS: Record<AnswerPath, string> = {
  urgent: 'Emergency rule',
  dose: 'Dose-change rule',
  smalltalk: 'Small talk rule',
  off: 'Module off rule',
  open: 'Open page rule',
  undo: 'Undo rule',
  drafts: 'Save card parser',
  instant: 'Instant answer',
  clarify: 'Clarify card',
  quick: 'Quick mode (no model)',
  rewrite: 'Model rewrite to card',
  model: 'Model',
  modelFailed: 'Model failed',
  error: 'Error',
};

export interface PathEntry {
  messageId: string;
  question: string;
  path: AnswerPath;
  /** Tools the model used, the forced mode, etc. */
  detail: string;
  at: number;
}

interface Settings {
  forceMode: ForceMode;
  failNextLoad: boolean;
  recordPaths: boolean;
  showPathInChat: boolean;
}

interface AiDebugState extends Settings {
  paths: PathEntry[];
}

const KEY = 'alphamom_dev_ai_debug_v1';
const MAX_PATHS = 20;
const DEFAULTS: Settings = { forceMode: 'auto', failNextLoad: false, recordPaths: false, showPathInChat: false };

export const useAiDebug = create<AiDebugState>(() => ({ ...DEFAULTS, paths: [] }));

let loaded = false;
/** Reads the saved settings once (the panel and the chat call it; safe to call again). */
export function loadAiDebug(): void {
  if (!DEV_TOOLS_ALLOWED || loaded) return;
  loaded = true;
  void getStoredValue(KEY).then((raw) => {
    if (!raw) return;
    try {
      const saved = JSON.parse(raw) as Partial<Settings>;
      useAiDebug.setState({
        forceMode: (['auto', 'quick', 'full', 'lite'] as const).includes(saved.forceMode as ForceMode) ? saved.forceMode! : 'auto',
        failNextLoad: !!saved.failNextLoad,
        recordPaths: !!saved.recordPaths,
        showPathInChat: !!saved.showPathInChat,
      });
    } catch {
      // a broken saved value means defaults
    }
  });
}

export function setAiDebug(patch: Partial<Settings>): void {
  if (!DEV_TOOLS_ALLOWED) return;
  useAiDebug.setState(patch);
  const { forceMode, failNextLoad, recordPaths, showPathInChat } = useAiDebug.getState();
  void setStoredValue(KEY, JSON.stringify({ forceMode, failNextLoad, recordPaths, showPathInChat }));
}

export function resetAiDebug(): void {
  useAiDebug.setState({ ...DEFAULTS, paths: [] });
  failWindowUntil = 0;
  void removeStoredValue(KEY);
}

export function clearAnswerPaths(): void {
  useAiDebug.setState({ paths: [] });
}

/** The model id a forced Full / Lite needs, or null. */
export function forcedModelId(mode: ForceMode): string | null {
  return mode === 'full' ? FULL_MODEL_ID : mode === 'lite' ? LITE_MODEL_ID : null;
}

/**
 * True when the panel forces quick mode: "Quick", or "Full"/"Lite" while another model (or none)
 * is installed, so that model can never answer.
 */
export function devForcedQuick(installedModelId: string | null | undefined, mode = useAiDebug.getState().forceMode): boolean {
  if (!DEV_TOOLS_ALLOWED || mode === 'auto') return false;
  if (mode === 'quick') return true;
  return installedModelId !== forcedModelId(mode);
}

/** Same as devForcedQuick, for components: re-renders when the forced mode changes. */
export function useDevForcedQuick(installedModelId: string | null | undefined): boolean {
  const mode = useAiDebug((s) => s.forceMode);
  return devForcedQuick(installedModelId, mode);
}

/** After a simulated failure, the CPU retry inside the same load fails too (no cpu-only flag is saved). */
let failWindowUntil = 0;

/** Called right before the engine loads: true means "throw as if the model failed to load". */
export function devConsumeLoadFailure(): boolean {
  if (!DEV_TOOLS_ALLOWED) return false;
  if (Date.now() < failWindowUntil) return true;
  if (!useAiDebug.getState().failNextLoad) return false;
  failWindowUntil = Date.now() + 3000;
  setAiDebug({ failNextLoad: false });
  return true;
}

/** Notes which path answered one message (ring buffer of the last 20). */
export function devNoteAnswerPath(messageId: string, question: string, path: AnswerPath, detail = ''): void {
  if (!DEV_TOOLS_ALLOWED) return;
  const s = useAiDebug.getState();
  if (!s.recordPaths && !s.showPathInChat) return;
  const forced = s.forceMode !== 'auto' ? `forced ${s.forceMode}` : '';
  const entry: PathEntry = { messageId, question: question.slice(0, 120), path, detail: [detail, forced].filter(Boolean).join(', '), at: Date.now() };
  useAiDebug.setState({ paths: [entry, ...s.paths.filter((p) => p.messageId !== messageId)].slice(0, MAX_PATHS) });
}

/** The grey label under an Alphi bubble, or null when the switch is off. */
export function useAnswerPathLabel(messageId: string): string | null {
  return useAiDebug((s) => {
    if (!DEV_TOOLS_ALLOWED || !s.showPathInChat) return null;
    const p = s.paths.find((x) => x.messageId === messageId);
    return p ? `path: ${PATH_LABELS[p.path]}${p.detail ? ` (${p.detail})` : ''}` : null;
  });
}

// Saved settings apply from app start, before the panel is opened
loadAiDebug();
