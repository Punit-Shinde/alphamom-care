import { useCallback, useEffect, useState } from 'react';
import { useDoseChangeRefresh } from '../../../services/doseRefresh';
import { apiRequest } from '../../../api/client';

let sessionMedCache: {
  todayDoses: any[];
  medicines: { active: any[]; paused: any[]; completedOrDiscontinued: any[] };
  history: any[];
  familyData: any;
} | null = null;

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
    sessionMedCache?.familyData ?? { caregivers: [], monitoringPatients: [], alerts: [] }
  );

  const loadAll = useCallback(async () => {
    try {
      const [tRes, mRes, hRes, fRes] = await Promise.all([
        apiRequest<{ doses: any[] }>('/medicines/doses/today'),
        apiRequest<{ active: any[]; paused: any[]; completedOrDiscontinued: any[] }>('/medicines'),
        apiRequest<{ history: any[]; total?: number }>('/medicines/history'),
        apiRequest('/family'),
      ]);
      const nextToday = tRes.doses || [];
      const nextHistory = hRes.history || [];
      setTodayDoses(nextToday);
      setMedicines(mRes);
      setHistory(nextHistory);
      setHistoryTotal(typeof hRes.total === 'number' ? hRes.total : nextHistory.length);
      setFamilyData(fRes);
      sessionMedCache = {
        todayDoses: nextToday,
        medicines: mRes,
        history: nextHistory,
        familyData: fRes,
      };
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Keeps Today in step with Taken / Skip pressed on the alarm notification.
  useDoseChangeRefresh(() => {
    void loadAll();
  });

  return { loading, todayDoses, medicines, history, historyTotal, familyData, loadAll };
}
