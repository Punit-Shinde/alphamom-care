import { create } from 'zustand';
import { onSessionReset } from '../../stores/resource';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isTourPageEmpty } from './emptyChecks';
import { TOURS, type TourId, type TourStep } from './tours';
import type { MainTab } from '../../screens/DashboardScreen';

/**
 * The tour showing now, and which tours this user has seen.
 *
 * A page's tour plays by itself only when both hold: the page has no data of the user's yet (see
 * emptyChecks) and this user has not seen that tour before. Seen tours are kept per user on the
 * phone; a tour counts as seen when it ends, finished or skipped. So existing users with data get
 * no tours, new users get each tour once, and an unused page does not nag on every launch.
 */
interface TourState {
  ready: boolean;
  active: { id: TourId; step: number } | null;
}

const KEY_PREFIX = 'alphamom_tours_seen_v1:';
let storageKey: string | null = null;
let seen = new Set<TourId>();
export const useTourState = create<TourState>(() => ({ ready: false, active: null }));
/** Pages already checked (and maybe toured) this session: each is checked once, not on every tap. */
const playedThisSession = new Set<TourId>();
/** Tours still to play after the current one ("Replay all"). */
let queue: TourId[] = [];
/** Opens a tour's page and starts it; set by the app shell, which owns navigation. */
let player: ((id: TourId) => void) | null = null;
/** Whether a tab shows in her phase; set by the app shell. Tours and steps of hidden tabs are skipped. */
let tabShown: (tab: MainTab) => boolean = () => true;

export function setTourTabFilter(fn: (tab: MainTab) => boolean) {
  tabShown = fn;
}

/** A tour plays only when its page shows in her phase (Alphi's and Account's always do). */
export function isTourShown(id: TourId): boolean {
  const tab = TOURS[id].tab;
  return !tab || tabShown(tab);
}

/** The tour's steps without those pointing at a hidden tab. */
export function tourSteps(id: TourId): TourStep[] {
  return TOURS[id].steps.filter((s) => !s.target?.startsWith('nav.') || tabShown(s.target.slice(4) as MainTab));
}

const set = useTourState.setState;
onSessionReset(() => {
  storageKey = null;
  seen.clear();
  queue = [];
  playedThisSession.clear();
  set({ ready: false, active: null });
});

function markSeen(id: TourId) {
  if (seen.has(id)) return;
  seen.add(id);
  if (storageKey) void AsyncStorage.setItem(storageKey, JSON.stringify([...seen])).catch(() => {});
}

/** Loads which tours this user has seen. Call when the signed-in user changes. */
export async function initTours(userId: string | null | undefined): Promise<void> {
  const key = KEY_PREFIX + (userId || 'guest');
  if (key === storageKey) return;
  storageKey = key;
  seen = new Set();
  playedThisSession.clear();
  set({ ready: false, active: null });
  let saved: TourId[] = [];
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw) saved = (JSON.parse(raw) as string[]).filter((id): id is TourId => id in TOURS);
  } catch {
    // unreadable: treat every tour as unseen
  }
  if (storageKey !== key) return;
  seen = new Set(saved);
  set({ ready: true });
}

export function setTourPlayer(fn: ((id: TourId) => void) | null) {
  player = fn;
}

export function startTour(id: TourId) {
  if (!isTourShown(id)) return;
  playedThisSession.add(id);
  set({ active: { id, step: 0 } });
}

/** Plays a page's tour if this user has not seen it and the page is still empty. */
export async function startTourIfEmpty(id: TourId): Promise<void> {
  if (!useTourState.getState().ready || useTourState.getState().active || seen.has(id) || playedThisSession.has(id) || !isTourShown(id)) return;
  playedThisSession.add(id);
  const key = storageKey;
  const empty = await isTourPageEmpty(id);
  if (key === storageKey && empty && !useTourState.getState().active) set({ active: { id, step: 0 } });
}

/** Plays tours one after another, opening each one's page ("Replay all"). */
export function playTours(ids: TourId[]) {
  const [first, ...rest] = ids.filter(isTourShown);
  if (!first || !player) return;
  queue = rest;
  player(first);
}

export function nextTourStep() {
  const a = useTourState.getState().active;
  if (!a) return;
  if (a.step + 1 < tourSteps(a.id).length) set({ active: { ...a, step: a.step + 1 } });
  else endTour(true);
}

export function prevTourStep() {
  const a = useTourState.getState().active;
  if (a && a.step > 0) set({ active: { ...a, step: a.step - 1 } });
}

/**
 * Ends the tour. Finishing moves on to the next queued tour, or to the tour's follow-up (Home
 * leads into Alphi) when that one still qualifies. Skipping stops everything.
 */
export function endTour(finished = false) {
  const a = useTourState.getState().active;
  if (!a) return;
  markSeen(a.id);
  set({ active: null });
  if (!finished) {
    queue = [];
    return;
  }
  let next = queue.shift();
  while (next && !isTourShown(next)) next = queue.shift();
  if (next) {
    player?.(next);
    return;
  }
  const then = TOURS[a.id].then;
  if (then) void startTourIfEmpty(then);
}

/** Hides any tour on logout; the next user's seen tours load through initTours. */
export function resetTourSession() {
  queue = [];
  playedThisSession.clear();
  storageKey = null;
  set({ active: null, ready: false });
}
