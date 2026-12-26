import { useCallback } from 'react';
import { useStore } from 'zustand';
import { apiRequest } from '../../../api/client';
import { getTabSessionValue, useSessionState } from '../../../preferences/tabSessionState';
import { isFailed, isFirstLoad, sessionResource } from '../../../stores/resource';

const childrenStore = sessionResource<any[]>(list => !list.length);
const details = sessionResource<{ id: string; vaccines: any; growth: any }>();
const selectedKey = 'child:selectedId';

async function loadChildDetails(id: string) {
  if (id !== getTabSessionValue(selectedKey)) return;
  await details.run(async () => {
    const [vaccines, growth] = await Promise.all([
      apiRequest(`/children/${id}/vaccines`),
      apiRequest(`/children/${id}/growth`),
    ]);
    return { id, vaccines, growth };
  });
}

export function useChildData() {
  const [selectedChildId, setSelectedChildId] = useSessionState<string | null>(selectedKey, null);
  const { status, data } = useStore(childrenStore);
  const detail = useStore(details);
  const current = detail.data?.id === selectedChildId ? detail.data : null;
  const loadChildren = useCallback(async () => {
    if (!await childrenStore.run(async () => (await apiRequest<{ children: any[] }>('/children')).children)) return;
    const list = childrenStore.getState().data;
    if (!list) return;
    const selected = getTabSessionValue<string | null>(selectedKey);
    const id = list.find(c => c.id === selected)?.id ?? list[0]?.id ?? null;
    if (selected !== id) setSelectedChildId(id);
    else if (id) await loadChildDetails(id);
    if (!id) details.reset();
  }, [setSelectedChildId]);
  const detailStatus = !selectedChildId ? 'success' :
    !current && detail.status !== 'error' && detail.status !== 'cancelled' ? 'loading' : detail.status;
  return {
    selectedChildId, setSelectedChildId, children: data ?? [],
    status, detailStatus, detailsReady: !selectedChildId || !!current, failed: isFailed(status, !!data), loading: isFirstLoad(status, !!data),
    vaxData: current?.vaccines ?? null, growthData: current?.growth ?? null,
    loadChildDetails, loadChildren,
  };
}
