import { useEffect } from 'react';
import { useStore } from 'zustand';
import { useDoseChangeRefresh } from '../../../services/doseRefresh';
import { apiRequest } from '../../../api/client';
import { isFailed, isFirstLoad, sessionResource } from '../../../stores/resource';

const defaults = {
  todayDoses: [] as any[],
  medicines: { active: [] as any[], paused: [] as any[], completedOrDiscontinued: [] as any[] },
  history: [] as any[],
  historyTotal: 0,
  familyData: { caregivers: [], monitoringPatients: [], alerts: [], careProfiles: [] } as any,
  childrenList: [] as any[],
  partial: false,
};
const medicine = sessionResource<typeof defaults>(undefined, data => data.partial);
const page = sessionResource<{ history: any[]; total?: number }>();

async function loadAll() {
  page.reset();
  await medicine.run(async () => {
    const [today, medicines, history, familyData, children] = await Promise.all([
      apiRequest<{ doses: any[] }>('/medicines/doses/today'),
      apiRequest<typeof defaults.medicines>('/medicines'),
      apiRequest<{ history: any[]; total?: number }>('/medicines/history'),
      apiRequest('/family'),
      apiRequest<{ children: any[] }>('/children').catch(() => null),
    ]);
    return {
      todayDoses: today.doses, medicines, history: history.history,
      historyTotal: history.total ?? history.history.length, familyData,
      childrenList: children?.children ?? medicine.getState().data?.childrenList ?? [],
      partial: children === null,
    };
  });
}

async function loadMoreHistory() {
  const before = medicine.getState().data;
  if (!before || medicine.getState().status === 'refreshing') return;
  if (!await page.run(() => apiRequest(`/medicines/history?offset=${before.history.length}`), true)) return;
  const next = page.getState().data;
  if (!next || medicine.getState().data !== before) return;
  const ids = new Set(before.history.map(row => row.id));
  medicine.setState({ data: {
    ...before, history: [...before.history, ...next.history.filter(row => !ids.has(row.id))],
    historyTotal: next.total ?? before.historyTotal,
  } });
}

export function useMedicineData() {
  const { data, status } = useStore(medicine);
  const pageStatus = useStore(page, state => state.status);
  useEffect(() => { void loadAll(); }, []);
  useDoseChangeRefresh(() => { void loadAll(); });
  return { ...(data ?? defaults), status, pageStatus, failed: isFailed(status, !!data),
    loading: isFirstLoad(status, !!data), loadMoreHistory, loadAll };
}
