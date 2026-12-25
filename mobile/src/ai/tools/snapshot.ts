import { onSessionReset } from '../../stores/resource';
import { apiRequest, onApiMutation } from '../../api/client';
import { toHealthSnapshot, type HealthSnapshot } from './healthTools';

/**
 * Loads the user's records once for analytics. Uses the backup export because it is
 * the one endpoint that returns full dose history in both offline and server mode.
 * Cached briefly so one chat turn with several tool calls reads the data once.
 *
 * Any write through the API (adding a medicine, marking a dose, logging a period) drops the
 * cache, so Alphi never answers from records older than the pages the user just saw.
 */
const TTL_MS = 30_000;
let cache: { at: number; snapshot: HealthSnapshot } | null = null;
let inflight: Promise<HealthSnapshot> | null = null;
/** Bumped on every write, so a load that started before the write is not cached. */
let generation = 0;

onApiMutation(() => invalidateHealthSnapshot());
onSessionReset(invalidateHealthSnapshot);

export async function loadHealthSnapshot(force = false): Promise<HealthSnapshot> {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return cache.snapshot;
  if (inflight && !force) return inflight;
  const startedAt = generation;
  const load = apiRequest<any>('/account/backup')
    .then((raw) => {
      const snapshot = toHealthSnapshot(raw);
      if (startedAt === generation) cache = { at: Date.now(), snapshot };
      return snapshot;
    })
    .finally(() => {
      if (inflight === load) inflight = null;
    });
  inflight = load;
  return load;
}

export function invalidateHealthSnapshot() {
  generation += 1;
  cache = null;
  inflight = null;
}
