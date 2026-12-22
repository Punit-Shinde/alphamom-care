import { apiRequest, onApiMutation } from '../api/client';
import { getAiState, setAiState, type AiState } from './store';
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

/** A vaccine alert (due or missed); these need the Child module on. */
const isVaccineAlert = (n: any) => String(n?.dedupe_key || n?.dedupeKey || '').startsWith('vax:');

/** The last list counted, so a change of stage can recount without a reload. */
let lastAlertList: any[] = [];

/** How many unread notifications need action. Vaccine alerts count only with the Child module on. */
export function countUnreadAlerts(list: any[], hasChildren = getAiState().phase.hasChildren): number {
  lastAlertList = list;
  return list.filter((n) => n?.status !== 'read' && isAttentionNotification(n) && (hasChildren || !isVaccineAlert(n))).length;
}

/** The Child module was switched on or off: the alert face follows at once. */
export function recountUnreadAlerts(hasChildren: boolean): number {
  return countUnreadAlerts(lastAlertList, hasChildren);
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
