import { useCallback, useEffect } from 'react';
import { useStore } from 'zustand';
import { buildInsights, type Insights, type InsightsRange } from './insights';
import { loadHealthSnapshot } from './tools/snapshot';
import { sessionResource } from '../stores/resource';

const ranges = {
  '7': sessionResource<Insights>(),
  '30': sessionResource<Insights>(),
  '90': sessionResource<Insights>(),
  pregnancy: sessionResource<Insights>(),
};

export function useInsights(refreshKey: unknown = 0, fresh = false, range: InsightsRange = '30') {
  const store = ranges[range];
  const { data, status } = useStore(store);
  const reload = useCallback(async (force = true) => {
    await store.run(async () => buildInsights(await loadHealthSnapshot(force), range));
  }, [range, store]);
  useEffect(() => { void reload(fresh); }, [reload, refreshKey, fresh]);
  return { data, loading: status === 'idle' || status === 'loading' || status === 'refreshing',
    error: status === 'error', reload };
}

export function clearInsightsCache() {
  Object.values(ranges).forEach(store => store.reset());
}
