import { useEffect } from 'react';
import { useStore } from 'zustand';
import { apiRequest } from '../../../api/client';
import { isFailed, isFirstLoad, sessionResource } from '../../../stores/resource';

const defaults = {
  ivfCycles: [] as any[], iuiCycles: [] as any[], pregData: null as any,
  globalHealthRecords: [] as any[], medicines: [] as any[], partial: false,
};
const pregnancy = sessionResource<typeof defaults>(undefined, data => data.partial);

async function loadAll() {
  await pregnancy.run(async () => {
    const [ivf, iui, pregData, health, meds] = await Promise.all([
      apiRequest<{ cycles: any[] }>('/ivf'),
      apiRequest<{ cycles: any[] }>('/iui'),
      apiRequest('/pregnancy'),
      apiRequest<{ records: any[] }>('/health-records').catch(() => null),
      apiRequest<{ active: any[] }>('/medicines'),
    ]);
    return {
      ivfCycles: ivf.cycles, iuiCycles: iui.cycles, pregData, medicines: meds.active,
      globalHealthRecords: health?.records ?? pregnancy.getState().data?.globalHealthRecords ?? [],
      partial: health === null,
    };
  });
}

export function usePregnancyData() {
  const { data, status } = useStore(pregnancy);
  useEffect(() => { void loadAll(); }, []);
  return { ...(data ?? defaults), status, failed: isFailed(status, !!data),
    loading: isFirstLoad(status, !!data), loadAll };
}
