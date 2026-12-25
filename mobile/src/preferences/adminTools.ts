import { create } from 'zustand';
import { useEffect } from 'react';
import { getStoredValue, setStoredValue } from '../api/client';

/**
 * Admin tools (Account > Advanced & Demo Tools: load sample data) are hidden from users. On a
 * phone they are turned on, and off again, by tapping the version in About 7 times. Saved on the
 * phone, so they stay on across sign-ins on that phone.
 */
const KEY = 'alphamom_admin_tools';
export const ADMIN_TAPS = 7;

const useEnabled = create<boolean>(() => false);
let loaded = false;

async function load() {
  if (loaded) return;
  const enabled = (await getStoredValue(KEY)) === '1';
  if (loaded) return;
  loaded = true;
  useEnabled.setState(enabled, true);
}

export async function setAdminTools(on: boolean): Promise<void> {
  useEnabled.setState(on, true);
  loaded = true;
  await setStoredValue(KEY, on ? '1' : '0');
}

export function isAdminToolsOn(): boolean {
  return useEnabled.getState();
}

/** Whether admin tools are on for this phone; updates when they are turned on or off. */
export function useAdminTools(): boolean {
  useEffect(() => { void load(); }, []);
  return useEnabled();
}
