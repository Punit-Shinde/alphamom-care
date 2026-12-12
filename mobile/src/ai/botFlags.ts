import { apiRequest, onApiMutation } from '../api/client';
import { setAiState, type AiState } from './store';
import { invalidateHealthSnapshot } from './tools/snapshot';

/** Turns the /dashboard response into the facts the header bot's mood reads. */
export function botFlagsFromDashboard(dash: any): AiState['flags'] {
  const pendingDoseMinutes = (dash?.pendingMedicineDoses || [])
    .map((d: any) => String(d?.scheduledTime || '').split(':').map(Number))
    .filter(([h, m]: number[]) => Number.isFinite(h) && Number.isFinite(m))
    .map(([h, m]: number[]) => h * 60 + m);
  return {
    milestoneToday: dash?.pregnancySummary?.gestationalDay === 0,
    pendingDoseMinutes,
  };
}

/**
 * A notification that asks for action: a dose still unconfirmed after its time, or a
 * vaccine that is due or missed. Plain dose reminders and appointment reminders are not
 * alerts (the bot has its own medicine-reminder face for doses due now).
 */
export function isAttentionNotification(n: any): boolean {
  const key = String(n?.dedupe_key || n?.dedupeKey || '');
  if (key.startsWith('med:') && key.endsWith(':followup')) return true;
  if (key.startsWith('vax:') && (key.includes(':missed:') || key.includes(':due:'))) return true;
  return false;
}

/** How many unread notifications need action. */
export function countUnreadAlerts(list: any[]): number {
  return list.filter((n) => n?.status !== 'read' && isAttentionNotification(n)).length;
}

// Writes that never change doses, vaccines or pregnancy facts.
const IGNORED = /^\/(auth|account\/profile|notifications)/;
const DEBOUNCE_MS = 400;
let timer: ReturnType<typeof setTimeout> | null = null;
let started = false;

async function refreshBotFlags() {
  try {
    const dash = await apiRequest<any>('/dashboard');
    setAiState({ flags: botFlagsFromDashboard(dash) });
  } catch {
    // signed out or offline server: keep the last face
  }
}

/**
 * After any data change (dose taken/skipped/missed from any screen or the alarm buttons,
 * vaccine marked, medicine edited), re-read the dashboard so the header bot's face matches.
 * Also drops the cached analytics snapshot so the chat sees the change.
 */
export function initBotFlagSync() {
  if (started) return;
  started = true;
  onApiMutation((path) => {
    invalidateHealthSnapshot();
    if (IGNORED.test(path)) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void refreshBotFlags();
    }, DEBOUNCE_MS);
  });
}
