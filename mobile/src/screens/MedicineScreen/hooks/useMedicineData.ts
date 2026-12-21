import { onTabSessionClear } from '../../../preferences/tabSessionState';
import { useCallback, useEffect, useState } from 'react';
import { useDoseChangeRefresh } from '../../../services/doseRefresh';
import { apiRequest } from '../../../api/client';

let sessionMedCache: {
  todayDoses: any[];
  medicines: { active: any[]; paused: any[]; completedOrDiscontinued: any[] };
  history: any[];
  familyData: any;
  childrenList: any[];
} | null = null;
// Another user signing in on this phone must never see these records
onTabSessionClear(() => {
  sessionMedCache = null;
});

export function useMedicineData() {
  const [loading, setLoading] = useState(!sessionMedCache);
  const [todayDoses, setTodayDoses] = useState<any[]>(sessionMedCache?.todayDoses ?? []);
  const [medicines, setMedicines] = useState<{ active: any[]; paused: any[]; completedOrDiscontinued: any[] }>(
    sessionMedCache?.medicines ?? {
      active: [],
      paused: [],
      completedOrDiscontinued: [],
    }
  );
  const [history, setHistory] = useState<any[]>(sessionMedCache?.history ?? []);
  const [historyTotal, setHistoryTotal] = useState<number>(sessionMedCache?.history?.length ?? 0);
  const [familyData, setFamilyData] = useState<any>(
    sessionMedCache?.familyData ?? { caregivers: [], monitoringPatients: [], alerts: [], careProfiles: [] }
  );
  const [childrenList, setChildrenList] = useState<any[]>(sessionMedCache?.childrenList ?? []);

  const loadAll = useCallback(async () => {
    try {
      const [tRes, mRes, hRes, fRes, cRes] = await Promise.all([
        apiRequest<{ doses: any[] }>('/medicines/doses/today'),
        apiRequest<{ active: any[]; paused: any[]; completedOrDiscontinued: any[] }>('/medicines'),
        apiRequest<{ history: any[]; total?: number }>('/medicines/history'),
        apiRequest('/family'),
        apiRequest<{ children: any[] }>('/children').catch(() => ({ children: [] })),
      ]);
      const nextToday = tRes.doses || [];
      const nextHistory = hRes.history || [];
      const nextChildren = cRes.children || [];
      setTodayDoses(nextToday);
      setMedicines(mRes);
      setHistory(nextHistory);
      setHistoryTotal(typeof hRes.total === 'number' ? hRes.total : nextHistory.length);
      setFamilyData(fRes);
      setChildrenList(nextChildren);
      sessionMedCache = {
        todayDoses: nextToday,
        medicines: mRes,
        history: nextHistory,
        familyData: fRes,
        childrenList: nextChildren,
      };
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  /** The history list shows the newest 100; this adds the next 100 (the card counts them all). */
  const loadMoreHistory = useCallback(async () => {
    try {
      const res = await apiRequest<{ history: any[]; total?: number }>(`/medicines/history?offset=${history.length}`);
      const next = [...history, ...(res.history || []).filter((h) => !history.some((x) => x.id === h.id))];
      setHistory(next);
      if (typeof res.total === 'number') setHistoryTotal(res.total);
      if (sessionMedCache) sessionMedCache = { ...sessionMedCache, history: next };
    } catch {
      // keep what is shown
    }
  }, [history]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Keeps Today in step with Taken / Skip pressed on the alarm notification.
  useDoseChangeRefresh(() => {
    void loadAll();
  });

  return { loading, todayDoses, medicines, history, historyTotal, loadMoreHistory, familyData, childrenList, loadAll };
}
