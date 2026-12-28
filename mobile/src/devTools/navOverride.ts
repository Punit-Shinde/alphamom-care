import { create } from 'zustand';
import { getStoredValue, setStoredValue } from '../api/client';
import { DEV_TOOLS_ALLOWED } from './flags';

/**
 * Tester tools: show every tab in the bottom bar (Periods, Pregnancy / IVF / IUI, Child) whatever
 * her phase, so each page can be reached without switching modules. Saved on the phone.
 */
const KEY = 'alphamom_dev_all_tabs';
const useAllTabs = create<boolean>(() => false);
let loaded = false;

async function load() {
  if (loaded || !DEV_TOOLS_ALLOWED) return;
  loaded = true;
  if ((await getStoredValue(KEY)) === '1') useAllTabs.setState(true, true);
}
void load();

export async function setShowAllTabs(on: boolean): Promise<void> {
  useAllTabs.setState(on, true);
  await setStoredValue(KEY, on ? '1' : '0');
}

/** For plain code (tab checks outside React). */
export function showAllTabsOn(): boolean {
  return DEV_TOOLS_ALLOWED && useAllTabs.getState();
}

export function useShowAllTabs(): boolean {
  const on = useAllTabs();
  return DEV_TOOLS_ALLOWED && on;
}
