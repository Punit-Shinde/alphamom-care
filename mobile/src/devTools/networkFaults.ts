import { create } from 'zustand';
import { ApiError } from '../api/errors';
import { getStoredValue, removeStoredValue, setStoredValue } from '../api/deviceStorage';
import { DEV_TOOLS_ALLOWED } from './flags';

/**
 * Fake network trouble for testing skeletons, error states and retries (tester tools > Network
 * faults). Applied in apiRequest (api/client.ts), so offline mode feels like a network too.
 * The delay is saved so first-load skeletons can be seen after a reload. The failure rate is
 * kept in memory only, on purpose: a saved "fail 100%" could stop the app reaching this panel.
 */

export const DELAY_OPTIONS = [0, 500, 1500, 3000, 8000] as const;
export const FAIL_OPTIONS = [0, 10, 30, 100] as const;

interface FaultState {
  delayMs: number;
  failPct: number;
  writesOnly: boolean;
  delayed: number;
  failed: number;
}

export const useNetworkFaults = create<FaultState>(() => ({ delayMs: 0, failPct: 0, writesOnly: false, delayed: 0, failed: 0 }));

const KEY = 'alphamom_dev_net_delay_v1';

// A saved delay applies from app start, before the panel is opened
if (DEV_TOOLS_ALLOWED) {
  void getStoredValue(KEY).then((raw) => {
    const delayMs = Number(raw);
    if (raw && (DELAY_OPTIONS as readonly number[]).includes(delayMs)) useNetworkFaults.setState({ delayMs });
  });
}

export function setNetworkFaults(patch: Partial<Pick<FaultState, 'delayMs' | 'failPct' | 'writesOnly'>>): void {
  if (!DEV_TOOLS_ALLOWED) return;
  const before = useNetworkFaults.getState();
  const wasOn = before.delayMs > 0 || before.failPct > 0;
  const next = { ...before, ...patch };
  const nowOn = next.delayMs > 0 || next.failPct > 0;
  // Counters run "since enabled": turning faults on from off starts them at zero
  useNetworkFaults.setState({ ...patch, ...(!wasOn && nowOn ? { delayed: 0, failed: 0 } : {}) });
  if (patch.delayMs !== undefined) void (patch.delayMs ? setStoredValue(KEY, String(patch.delayMs)) : removeStoredValue(KEY));
}

export function resetNetworkFaults(): void {
  useNetworkFaults.setState({ delayMs: 0, failPct: 0, writesOnly: false, delayed: 0, failed: 0 });
  void removeStoredValue(KEY);
}

const faultsOn = (s: FaultState) => DEV_TOOLS_ALLOWED && (s.delayMs > 0 || s.failPct > 0);

/** Cheap check for apiRequest: false means skip the fault step entirely. */
export function networkFaultsOn(): boolean {
  return faultsOn(useNetworkFaults.getState());
}

/** True while any network fault is on (for a marker anywhere in the app). */
export function useDevFaultsActive(): boolean {
  return useNetworkFaults(faultsOn);
}

const isWrite = (method: string) => method !== 'GET' && method !== 'HEAD';

/**
 * Runs before every API call: waits the set delay, then maybe throws a network-style error.
 * Returns at once when no fault is on.
 */
export async function applyNetworkFaults(method: string): Promise<void> {
  if (!DEV_TOOLS_ALLOWED) return;
  const s = useNetworkFaults.getState();
  if (!faultsOn(s)) return;
  if (s.delayMs > 0) {
    useNetworkFaults.setState((x) => ({ delayed: x.delayed + 1 }));
    await new Promise((r) => setTimeout(r, s.delayMs));
  }
  // "Fail only writes": reads are still delayed but never fail
  if (s.failPct > 0 && (!s.writesOnly || isWrite(method)) && Math.random() * 100 < s.failPct) {
    useNetworkFaults.setState((x) => ({ failed: x.failed + 1 }));
    throw new ApiError('Network request failed', 0);
  }
}
