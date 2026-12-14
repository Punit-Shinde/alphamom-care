import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../../api/client';

let sessionPregCache: {
  ivfCycles: any[];
  iuiCycles: any[];
  pregData: any;
  medicines: any[];
} | null = null;

/** IVF / IUI cycles, pregnancy data and linked journey medicines, cached for the session. */
export function usePregnancyData() {
  const [ivfCycles, setIvfCycles] = useState<any[]>(sessionPregCache?.ivfCycles ?? []);
  const [iuiCycles, setIuiCycles] = useState<any[]>(sessionPregCache?.iuiCycles ?? []);
  const [pregData, setPregData] = useState<any>(sessionPregCache?.pregData ?? null);

  // Linked journey medicines
  const [loading, setLoading] = useState(!sessionPregCache);
  const [medicines, setMedicines] = useState<any[]>(sessionPregCache?.medicines ?? []);

  const loadAll = useCallback(async () => {
    try {
      const [ivfRes, iuiRes, pRes, mRes] = await Promise.all([
        apiRequest<{ cycles: any[] }>('/ivf'),
        apiRequest<{ cycles: any[] }>('/iui'),
        apiRequest('/pregnancy'),
        apiRequest<{ active: any[] }>('/medicines'),
      ]);
      const nextIvf = ivfRes.cycles || [];
      const nextIui = iuiRes.cycles || [];
      const nextMeds = mRes.active || [];
      setIvfCycles(nextIvf);
      setIuiCycles(nextIui);
      setPregData(pRes);
      setMedicines(nextMeds);
      sessionPregCache = {
        ivfCycles: nextIvf,
        iuiCycles: nextIui,
        pregData: pRes,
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

  return { ivfCycles, iuiCycles, pregData, loading, medicines, loadAll };
}
