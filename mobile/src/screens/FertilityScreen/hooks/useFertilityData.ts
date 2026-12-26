import { useFields } from '../../../stores/useFields';
import { useEffect } from 'react';
import { useStore } from 'zustand';
import { apiRequest } from '../../../api/client';
import { isFailed, isFirstLoad, sessionResource } from '../../../stores/resource';

const store = sessionResource<{ fertility: any; medicines: any[]; partial: boolean }>(undefined, d => d.partial);

async function loadAll(_showSpinner = false) {
  await store.run(async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const [fertility, meds] = await Promise.race([
        Promise.all([apiRequest('/fertility'), apiRequest<{ active: any[] }>('/medicines').catch(() => null)]),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Timeout')), 6000);
        }),
      ]);
      return { fertility, medicines: meds?.active ?? store.getState().data?.medicines ?? [], partial: !meds };
    } finally {
      clearTimeout(timer);
    }
  });
}

export function useFertilityData() {
  const { data, status } = useStore(store);
  const [{ irregular }, { irregular: setIrregular }] = useFields(() => ({ irregular: Boolean(data?.fertility?.profile?.irregularCycles) }));
  useEffect(() => { void loadAll(); }, []);
  useEffect(() => {
    if (data?.fertility?.profile?.irregularCycles !== undefined) setIrregular(Boolean(data.fertility.profile.irregularCycles));
  }, [data, setIrregular]);
  return { loading: isFirstLoad(status, !!data), loadFailed: isFailed(status, !!data) || status === 'error' || status === 'partial',
    fertility: data?.fertility ?? null, medicines: data?.medicines ?? [], irregular, setIrregular, loadAll };
}
