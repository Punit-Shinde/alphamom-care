import { useCallback, useEffect, useState } from 'react';
import { buildInsights, type Insights } from './insights';
import { loadHealthSnapshot } from './tools/snapshot';

let lastInsights: Insights | null = null;

/** Loads the snapshot and computes insights. Keeps the last result so re-opening is instant. */
export function useInsights(refreshKey: unknown = 0, fresh = false) {
  const [data, setData] = useState<Insights | null>(lastInsights);
  const [loading, setLoading] = useState(!lastInsights);
  const [error, setError] = useState(false);

  const reload = useCallback(async (force = true) => {
    setLoading(true);
    setError(false);
    try {
      const next = buildInsights(await loadHealthSnapshot(force));
      lastInsights = next;
      setData(next);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  // Home passes its dashboard data as refreshKey; the 30 s snapshot cache keeps that cheap.
  // The Insights screen asks for fresh data when it opens.
  useEffect(() => {
    void reload(fresh);
  }, [reload, refreshKey, fresh]);

  return { data, loading, error, reload };
}

export function clearInsightsCache() {
  lastInsights = null;
}
