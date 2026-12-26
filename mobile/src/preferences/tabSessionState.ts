import { useCallback, useState } from 'react';
import { create, useStore } from 'zustand';
import { onSessionReset, resetSession, sessionGeneration } from '../stores/resource';

const session = create<Record<string, unknown>>(() => ({}));
onSessionReset(() => session.setState({}, true));

export function getTabSessionValue<T>(key: string): T | undefined {
  return session.getState()[key] as T | undefined;
}

export function setTabSessionValue<T>(key: string, value: T): void {
  session.setState({ [key]: value });
}

/** Session keys of each tab's own pages, and the value that means "main page". */
const TAB_PAGE_KEYS: Record<string, [string, unknown][]> = {
  home: [['home_sub_page', 'home']],
  fertility: [['fertility:subPage', 'root']],
  pregnancy: [['preg:subPage', 'root']],
  children: [['child:subPage', 'root']],
  medicines: [['med:subPage', 'root']],
  settings: [
    ['settings:helpOpen', false],
    ['settings:aboutOpen', false],
    ['settings:phaseOpen', false],
  ],
};

/** Sends a tab back to its main page, whether it is on screen or not. */
export function resetTabPages(tab: string): void {
  (TAB_PAGE_KEYS[tab] || []).forEach(([key, value]) => setTabSessionValue(key, value));
}

/** True while a tab shows its own main page (no sub-page such as History or Appointments open). */
export function useTabOnMainPage(tab: string): boolean {
  return useStore(session, (state) =>
    (TAB_PAGE_KEYS[tab] || []).every(([key, value]) => !(key in state) || state[key] === value)
  );
}

export const onTabSessionClear = onSessionReset;
export const clearTabSessionState = resetSession;

export function useSessionState<T>(key: string, initialValue: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] {
  const generation = sessionGeneration();
  const [fallback] = useState<T>(initialValue);
  const value = useStore(session, state => key in state ? state[key] as T : fallback);
  const update = useCallback((next: T | ((prev: T) => T)) => {
    if (generation !== sessionGeneration()) return;
    const state = session.getState();
    const prev = key in state ? state[key] as T : fallback;
    setTabSessionValue(key, typeof next === 'function' ? (next as (prev: T) => T)(prev) : next);
  }, [generation, key, fallback]);
  return [value, update];
}
