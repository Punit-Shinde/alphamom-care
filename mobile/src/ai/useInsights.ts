import { useCallback, useEffect, useRef, useState } from 'react';
import { buildInsights, type Insights, type InsightsRange } from './insights';
import { loadHealthSnapshot } from './tools/snapshot';

let lastInsights: Insights | null = null;

/**
 * Loads the snapshot and computes insights for `range`. Keeps the last result so re-opening is instant.
 */
export function useInsights(refreshKey: unknown = 0, fresh = false, range: InsightsRange = '30') {
  const [data, setData] = useState<Insights | null>(lastInsights?.range === range ? lastInsights : null);
  const [loading, setLoading] = useState(!lastInsights);
  const [error, setError] = useState(false);

  /** Only the newest load may show: tapping 7 then 30 days fast must not end on the 7-day numbers */
  const seqRef = useRef(0);
  const reload = useCallback(
    async (force = true) => {
      const seq = ++seqRef.current;
      setLoading(true);
      setError(false);
      try {
        // A range change re-runs this; the records are still cached, so it is quick
        const next = buildInsights(await loadHealthSnapshot(force), range);
        if (seq !== seqRef.current) return;
        lastInsights = next;
        setData(next);
      } catch {
        if (seq === seqRef.current) setError(true);
      } finally {
        if (seq === seqRef.current) setLoading(false);
      }
    },
    [range]
  );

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
