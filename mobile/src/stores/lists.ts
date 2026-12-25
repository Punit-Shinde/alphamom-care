import { useEffect } from 'react';
import { useStore } from 'zustand';
import { apiRequest } from '../api/client';
import { sessionResource } from './resource';

function list(path: string, key: string) {
  const store = sessionResource<any[]>(rows => rows.length === 0);
  async function reload() {
    await store.run(async () => {
      const res = await apiRequest<Record<string, any[]>>(path);
      if (!Array.isArray(res[key])) throw new Error('Invalid list response');
      return res[key];
    });
  }
  return { store, reload };
}

export const notesList = list('/notes', 'notes');
export const doctorsList = list('/doctors', 'doctors');
export const healthList = list('/health-records', 'records');

export function useList({ store, reload }: ReturnType<typeof list>) {
  const { status, data } = useStore(store);
  useEffect(() => { void reload(); }, [reload]);
  return { status, rows: data ?? [], ready: data !== null, reload };
}
