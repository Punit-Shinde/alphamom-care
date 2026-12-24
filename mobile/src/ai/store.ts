import { useSyncExternalStore } from 'react';

/** Bot poses drawn by CareBotVector. */
export type BotMood =
  | 'idle'
  | 'waving'
  | 'thinking'
  | 'analyzing'
  | 'alert'
  | 'medReminder'
  | 'milestone'
  | 'question'
  | 'sleeping';

export type ModelStatus =
  | 'unsupported' // no native engine in this build (Expo Go, web, iOS for now)
  | 'not_installed'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'installed'
  | 'loading'
  | 'ready'
  | 'error';

export type ChatActivity = 'none' | 'thinking' | 'streaming';

/** App pages Alphi can send the user to, for things it cannot do from chat. */
export type AlphiPage =
  | 'home'
  | 'fertility'
  | 'pregnancy'
  | 'children'
  | 'settings'
  | 'medicines'
  | 'medList'
  | 'appointments'
  | 'family'
  | 'doctors'
  | 'careNotes'
  | 'health'
  | 'pharmacy'
  | 'insights';

export interface AiState {
  chatOpen: boolean;
  /** Prompt to send as soon as the chat opens (from Insights "Ask about these charts"). */
  seedPrompt: string | null;
  /** Set by "Scan prescription or bill" outside the chat: the sheet opens the scan picker. */
  scanRequest: boolean;
  /** Set by an "Open page" button in the chat; the app shell opens the page and clears it. */
  navRequest: AlphiPage | null;
  insightsOpen: boolean;
  /** Alphi's play page: opened by holding Alphi in the header, or from Settings. */
  playgroundOpen: boolean;
  modelStatus: ModelStatus;
  activity: ChatActivity;
  /** Health flags pushed by Home after it loads, used for the header bot mood. */
  flags: {
    milestoneToday: boolean;
    /** Scheduled times (IST minutes) of today's pending doses; "due soon" is worked out against the clock. */
    pendingDoseMinutes: number[];
  };
  /**
   * Unread notifications that need action (unconfirmed dose follow-ups, vaccines due or
   * missed). Drives the alert face, so it clears as soon as those notifications are read,
   * in step with the bell.
   */
  unreadAlerts: number;
  /** IST minutes since midnight, refreshed every minute so time-based moods change on their own. */
  nowMinutes: number;
  /** The bot waves until this time (ms), e.g. right after the app opens. */
  greetUntil: number;
  /**
   * Her stage, for the poses: the milestone face only in pregnancy, vaccine alerts only with the
   * Child module on. Kept in step with the phase profile by the header bot.
   */
  phase: { pregnancy: boolean; hasChildren: boolean };
  /** The Full model answered slowly on this phone: the chat suggests Lite. */
  slowModel: boolean;
}

export function istMinutesNow(): number {
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

let state: AiState = {
  chatOpen: false,
  seedPrompt: null,
  scanRequest: false,
  navRequest: null,
  insightsOpen: false,
  playgroundOpen: false,
  modelStatus: 'unsupported',
  activity: 'none',
  flags: { milestoneToday: false, pendingDoseMinutes: [] },
  unreadAlerts: 0,
  nowMinutes: istMinutesNow(),
  greetUntil: 0,
  phase: { pregnancy: true, hasChildren: true },
  slowModel: false,
};
const listeners = new Set<() => void>();

export function getAiState() {
  return state;
}

export function setAiState(patch: Partial<AiState> | ((s: AiState) => Partial<AiState>)) {
  const next = typeof patch === 'function' ? patch(state) : patch;
  // Nothing changed (the minute tick, a repeated status): no re-render for every listener
  if (Object.keys(next).every((k) => Object.is(state[k as keyof AiState], next[k as keyof AiState]))) return;
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

export function subscribeAi(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAiState<T>(select: (s: AiState) => T): T {
  return useSyncExternalStore(subscribeAi, () => select(state), () => select(state));
}

export function openCareChat(seedPrompt?: string) {
  setAiState({ chatOpen: true, seedPrompt: seedPrompt ?? null });
}

/** Closes the chat and opens an app page (the shell does the navigation). */
export function openAppPage(page: AlphiPage) {
  setAiState({ chatOpen: false, seedPrompt: null, navRequest: page });
}

/** Opens Alphi and goes straight to scanning a prescription or bill. */
export function openCareChatScan() {
  setAiState({ chatOpen: true, seedPrompt: null, scanRequest: true });
}

export function closeCareChat() {
  setAiState({ chatOpen: false, seedPrompt: null });
}

const NIGHT_START = 22 * 60;
const NIGHT_END = 6 * 60;

/**
 * Header bot mood, in priority order:
 * 1. what the chat is doing (thinking / analysing),
 * 2. model download or loading (thinking),
 * 3. greeting right after opening or returning to the app (waving, a few seconds),
 * 4. health alerts: a dose due within 30 min (medReminder), missed doses or overdue vaccines (alert),
 * 5. good news: a new pregnancy week today (milestone, only while she is pregnant),
 * 6. night 10 pm to 6 am IST (sleeping),
 * 7. otherwise idle.
 */
export function deriveBotMood(s: AiState): BotMood {
  if (s.activity === 'thinking') return 'thinking';
  if (s.activity === 'streaming') return 'analyzing';
  if (s.modelStatus === 'downloading' || s.modelStatus === 'verifying' || s.modelStatus === 'loading') return 'thinking';
  if (Date.now() < s.greetUntil) return 'waving';
  if (s.flags.pendingDoseMinutes.some((m) => m - s.nowMinutes >= -15 && m - s.nowMinutes <= 30)) return 'medReminder';
  if (s.unreadAlerts > 0) return 'alert';
  if (s.flags.milestoneToday && s.phase.pregnancy) return 'milestone';
  if (s.nowMinutes >= NIGHT_START || s.nowMinutes < NIGHT_END) return 'sleeping';
  return 'idle';
}

/**
 * "Change the language to Hindi" from chat: the app shell registers how the language is changed
 * (saved, reminders rebuilt in the new language) and Alphi calls it after her tap.
 */
let languageChanger: ((lang: 'en' | 'hi' | 'mr') => void | Promise<void>) | null = null;
export function registerLanguageChanger(fn: typeof languageChanger) {
  languageChanger = fn;
  return () => {
    if (languageChanger === fn) languageChanger = null;
  };
}
export async function requestLanguage(lang: 'en' | 'hi' | 'mr'): Promise<boolean> {
  if (!languageChanger) return false;
  await languageChanger(lang);
  return true;
}
