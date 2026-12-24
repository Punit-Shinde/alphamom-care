import { useEffect, useState } from 'react';
import { getStoredValue, setStoredValue } from '../api/client';

/**
 * Admin tools (Account > Advanced & Demo Tools: load sample data) are hidden from users. On a
 * phone they are turned on, and off again, by tapping the version in About 7 times. Saved on the
 * phone, so they stay on across sign-ins on that phone.
 */
const KEY = 'alphamom_admin_tools';
export const ADMIN_TAPS = 7;

let enabled = false;
let loaded = false;
const listeners = new Set<(on: boolean) => void>();

async function load() {
  if (loaded) return;
  enabled = (await getStoredValue(KEY)) === '1';
  loaded = true;
  listeners.forEach((l) => l(enabled));
}

export async function setAdminTools(on: boolean): Promise<void> {
  enabled = on;
  loaded = true;
  await setStoredValue(KEY, on ? '1' : '0');
  listeners.forEach((l) => l(on));
}

export function isAdminToolsOn(): boolean {
  return enabled;
}

/** Whether admin tools are on for this phone; updates when they are turned on or off. */
export function useAdminTools(): boolean {
  const [on, setOn] = useState(enabled);
  useEffect(() => {
    listeners.add(setOn);
    void load();
    return () => {
      listeners.delete(setOn);
    };
  }, []);
  return on;
}
