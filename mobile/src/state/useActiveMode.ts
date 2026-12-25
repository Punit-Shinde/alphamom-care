import { useStore } from 'zustand';
import { resource, onSessionReset } from '../stores/resource';
import { useEffect } from 'react';
import { apiRequest, onApiMutation } from '../api/client';
import { getPhaseProfile, type PhaseProfile } from '@shared/phaseProfile';
import { deriveActiveMode, modeToJourney, type ActiveMode } from './activeMode';

export interface ActiveModeState {
  mode: ActiveMode;
  /** Journey key matching the mode (journey_* translation keys, Pregnancy tab, form defaults). */
  journey: string;
  pregnancyWeek: number | null;
  /** Stage, method, child switch and middle tab (shared/src/phaseProfile.ts). */
  profile: PhaseProfile;
}

/**
 * Writes that can change the mode or the phase profile: pregnancy, IVF, IUI, profile journey and
 * phase fields, restore, account, a child added, a daily log (pregnancy test).
 */
const MODE_WRITE = /^\/(pregnancy|ivf|iui|account|auth|children|daily-logs)/;


const modeStore = resource<ActiveModeState>();
let fallbackJourney: string | undefined;
onSessionReset(clearActiveMode);

export async function refreshActiveMode(): Promise<void> {
  await modeStore.run(() => apiRequest<{ activeMode: ActiveMode; activeJourney: string; pregnancyWeek: number | null; profile?: PhaseProfile }>(
    '/active-mode'
  )
    .then((r) => ({
        mode: r.activeMode,
        journey: r.activeJourney,
        pregnancyWeek: r.pregnancyWeek ?? null,
        profile: r.profile ?? getPhaseProfile({ activeJourney: fallbackJourney }),
      })));
}

onApiMutation((path) => {
  if (MODE_WRITE.test(path)) void refreshActiveMode();
});

/** Signed out or the request failed: the journey she picked, nothing else known. */
function fallbackState(journey?: string): ActiveModeState {
  const mode = deriveActiveMode({}, journey);
  return { mode, journey: modeToJourney(mode, journey), pregnancyWeek: null, profile: getPhaseProfile({ activeJourney: journey }) };
}

/**
 * The app-wide active mode. Every screen reading it gets the same value and is updated when a
 * pregnancy, IVF or IUI record or the chosen journey changes.
 */
export function useActiveMode(userJourney?: string): ActiveModeState {
  const state = useStore(modeStore, s => s.data);
  useEffect(() => {
    if (userJourney !== undefined) fallbackJourney = userJourney;
    if (modeStore.getState().status === 'idle') void refreshActiveMode();
  }, [userJourney]);
  return state ?? fallbackState(userJourney);
}

/**
 * Her phase profile: which stage, method, whether the Child tab shows, the middle tab's view and
 * whether onboarding is done. Same store as useActiveMode, refreshed on the same writes.
 * Use getVisibleTabs / getVisibleCalendarLegend / isModuleVisible from '@shared/phaseProfile' on it.
 */
export function usePhaseProfile(): PhaseProfile {
  return useActiveMode().profile;
}

/** Forgets the mode (sign out, delete account). */
export function clearActiveMode() {
  fallbackJourney = undefined;
  modeStore.reset();
}
