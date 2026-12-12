import { apiRequest } from '../../api/client';
import { toHealthSnapshot, type HealthSnapshot } from './healthTools';

/**
 * Loads the user's records once for analytics. Uses the backup export because it is
 * the one endpoint that returns full dose history in both offline and server mode.
 * Cached briefly so one chat turn with several tool calls reads the data once.
 */
const TTL_MS = 30_000;
let cache: { at: number; snapshot: HealthSnapshot } | null = null;
let inflight: Promise<HealthSnapshot> | null = null;

export async function loadHealthSnapshot(force = false): Promise<HealthSnapshot> {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return cache.snapshot;
  if (inflight) return inflight;
  inflight = apiRequest<any>('/account/backup')
    .then((raw) => {
      const snapshot = toHealthSnapshot(raw);
      cache = { at: Date.now(), snapshot };
      return snapshot;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function invalidateHealthSnapshot() {
  cache = null;
}
