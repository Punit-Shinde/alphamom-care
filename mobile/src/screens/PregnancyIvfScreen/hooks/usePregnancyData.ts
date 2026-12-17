import { onTabSessionClear } from '../../../preferences/tabSessionState';
import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../../api/client';

let sessionPregCache: {
  ivfCycles: any[];
  iuiCycles: any[];
  pregData: any;
  globalHealthRecords: any[];
  medicines: any[];
} | null = null;
// Another user signing in on this phone must never see these records
onTabSessionClear(() => {
  sessionPregCache = null;
});

/** IVF / IUI cycles, pregnancy data, global health records and linked journey medicines, cached for the session. */
export function usePregnancyData() {
  const [ivfCycles, setIvfCycles] = useState<any[]>(sessionPregCache?.ivfCycles ?? []);
  const [iuiCycles, setIuiCycles] = useState<any[]>(sessionPregCache?.iuiCycles ?? []);
  const [pregData, setPregData] = useState<any>(sessionPregCache?.pregData ?? null);
  const [globalHealthRecords, setGlobalHealthRecords] = useState<any[]>(
    sessionPregCache?.globalHealthRecords ?? []
  );

  // Linked journey medicines
  const [loading, setLoading] = useState(!sessionPregCache);
  const [medicines, setMedicines] = useState<any[]>(sessionPregCache?.medicines ?? []);

  const loadAll = useCallback(async () => {
    try {
      const [ivfRes, iuiRes, pRes, hRes, mRes] = await Promise.all([
        apiRequest<{ cycles: any[] }>('/ivf'),
        apiRequest<{ cycles: any[] }>('/iui'),
        apiRequest('/pregnancy'),
        apiRequest<{ records: any[] }>('/health-records').catch(() => ({ records: [] })),
        apiRequest<{ active: any[] }>('/medicines'),
      ]);
      const nextIvf = ivfRes.cycles || [];
      const nextIui = iuiRes.cycles || [];
      const nextHealth = hRes.records || [];
      const nextMeds = mRes.active || [];
      setIvfCycles(nextIvf);
      setIuiCycles(nextIui);
      setPregData(pRes);
      setGlobalHealthRecords(nextHealth);
      setMedicines(nextMeds);
      sessionPregCache = {
        ivfCycles: nextIvf,
        iuiCycles: nextIui,
        pregData: pRes,
        globalHealthRecords: nextHealth,
        medicines: nextMeds,
      };
    } catch {
      // handled cleanly
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  return { ivfCycles, iuiCycles, pregData, globalHealthRecords, loading, medicines, loadAll };
}
