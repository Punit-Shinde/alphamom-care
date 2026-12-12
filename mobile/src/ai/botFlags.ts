import { apiRequest, onApiMutation } from '../api/client';
import { setAiState, type AiState } from './store';
import { invalidateHealthSnapshot } from './tools/snapshot';

/** Turns the /dashboard response into the facts the header bot's mood reads. */
export function botFlagsFromDashboard(dash: any): AiState['flags'] {
  const pendingDoseMinutes = (dash?.pendingMedicineDoses || [])
    .map((d: any) => String(d?.scheduledTime || '').split(':').map(Number))
    .filter(([h, m]: number[]) => Number.isFinite(h) && Number.isFinite(m))
    .map(([h, m]: number[]) => h * 60 + m);
  const vaccines: any[] = dash?.upcomingVaccinations || [];
  return {
    missedToday: (dash?.missedMedicineDoses || []).length,
    overdueVaccines: vaccines.filter((v) => v?.status === 'missed').length,
    milestoneToday: dash?.pregnancySummary?.gestationalDay === 0,
    pendingDoseMinutes,
  };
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
