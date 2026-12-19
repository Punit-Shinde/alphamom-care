import { useEffect, useState } from 'react';
import { apiRequest, onApiMutation } from '../api/client';
import { deriveActiveMode, modeToJourney, type ActiveMode } from './activeMode';

export interface ActiveModeState {
  mode: ActiveMode;
  /** Journey key matching the mode (journey_* translation keys, Pregnancy tab, form defaults). */
  journey: string;
  pregnancyWeek: number | null;
}

/** Writes that can change the mode: pregnancy, IVF, IUI, profile journey, restore, account. */
const MODE_WRITE = /^\/(pregnancy|ivf|iui|account|auth)/;

let current: ActiveModeState | null = null;
let fallbackJourney: string | undefined;
let loading: Promise<void> | null = null;
const listeners = new Set<(s: ActiveModeState | null) => void>();

function setFallbackJourney(j: string) {
  fallbackJourney = j;
}

function publish(next: ActiveModeState | null) {
  current = next;
  listeners.forEach((fn) => fn(next));
}

export function refreshActiveMode(): Promise<void> {
  if (loading) return loading;
  loading = apiRequest<{ activeMode: ActiveMode; activeJourney: string; pregnancyWeek: number | null }>('/active-mode')
    .then((r) => publish({ mode: r.activeMode, journey: r.activeJourney, pregnancyWeek: r.pregnancyWeek ?? null }))
    .catch(() => {
      // Server mode or signed out: fall back to the journey she picked
      const mode = deriveActiveMode({}, fallbackJourney);
      publish({ mode, journey: modeToJourney(mode, fallbackJourney), pregnancyWeek: null });
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

onApiMutation((path) => {
  if (MODE_WRITE.test(path)) void refreshActiveMode();
});

/**
 * The app-wide active mode. Every screen reading it gets the same value and is updated when a
 * pregnancy, IVF or IUI record or the chosen journey changes.
 */
export function useActiveMode(userJourney?: string): ActiveModeState {
  const [state, setState] = useState<ActiveModeState | null>(current);
  useEffect(() => {
    if (userJourney !== undefined) setFallbackJourney(userJourney);
  }, [userJourney]);
  useEffect(() => {
    listeners.add(setState);
    if (!current) void refreshActiveMode();
    return () => {
      listeners.delete(setState);
    };
  }, []);
  if (state) return state;
  const mode = deriveActiveMode({}, userJourney);
  return { mode, journey: modeToJourney(mode, userJourney), pregnancyWeek: null };
}

/** Forgets the mode (sign out, delete account). */
export function clearActiveMode() {
  publish(null);
}
