import { onTabSessionClear } from '../../../preferences/tabSessionState';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest, getAuthToken } from '../../../api/client';

let sessionFertilityCache: { token: string | null; fertility: any; medicines: any[] } | null = null;
// Another user signing in on this phone must never see these records
onTabSessionClear(() => {
  sessionFertilityCache = null;
});

/** Loads fertility data + active medicines for the Fertility screen (caching and timeout rules: see FertilityScreen). */
export function useFertilityData() {
  const mountedRef = useRef(true);
  const [loading, setLoading] = useState(!sessionFertilityCache?.fertility);
  const [loadFailed, setLoadFailed] = useState(false);
  const [fertility, setFertility] = useState<any>(sessionFertilityCache?.fertility ?? null);
  const [medicines, setMedicines] = useState<any[]>(sessionFertilityCache?.medicines ?? []);
  const [irregular, setIrregular] = useState(
    Boolean(sessionFertilityCache?.fertility?.profile?.irregularCycles)
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadAll = useCallback(async (showSpinner = false) => {
    const token = await getAuthToken().catch(() => null);
    if (sessionFertilityCache && sessionFertilityCache.token !== token) {
      sessionFertilityCache = null;
      if (mountedRef.current) {
        setFertility(null);
        setLoading(true);
      }
    } else if (showSpinner && mountedRef.current) {
      setLoading(true);
    }
    if (mountedRef.current) setLoadFailed(false);

    // Failsafe guarantee: never remain stuck in full-screen loading past 6 seconds
    const safetyTimer = setTimeout(() => {
      if (mountedRef.current) setLoading(false);
    }, 6000);

    try {
      const [fSettled, mSettled] = await Promise.allSettled([
        apiRequest('/fertility'),
        apiRequest<{ active: any[] }>('/medicines'),
      ]);
      if (!mountedRef.current) return;

      let nextFertility = fertility;
      let nextMeds = medicines;

      if (fSettled.status === 'fulfilled') {
        nextFertility = fSettled.value;
        setFertility(fSettled.value);
        if (fSettled.value?.profile?.irregularCycles !== undefined) {
          setIrregular(Boolean(fSettled.value.profile.irregularCycles));
        }
      } else if (!sessionFertilityCache?.fertility) {
        setLoadFailed(true);
      }

      if (mSettled.status === 'fulfilled') {
        nextMeds = mSettled.value.active || [];
        setMedicines(nextMeds);
      }

      if (fSettled.status === 'fulfilled') {
        sessionFertilityCache = {
          token,
          fertility: nextFertility,
          medicines: nextMeds,
        };
      }
    } catch {
      if (mountedRef.current && !sessionFertilityCache?.fertility) {
        setLoadFailed(true);
      }
    } finally {
      clearTimeout(safetyTimer);
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  return { loading, loadFailed, fertility, medicines, irregular, setIrregular, loadAll };
}
