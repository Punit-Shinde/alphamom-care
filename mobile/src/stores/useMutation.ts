import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { resource, sessionGeneration } from './resource';

// Synchronous lock closes the gap before a disabled button re-renders.
export function useMutation() {
  const [action] = useState(() => resource<true>());
  const status = useStore(action, state => state.status);
  useEffect(() => action.cancel, [action]);
  async function submit(work: () => unknown, onError: (message: string) => void) {
    const generation = sessionGeneration();
    if (action.getState().status === 'loading' || action.getState().status === 'refreshing') return;
    const ok = await action.run(async () => { await work(); return true; }, true);
    const result = action.getState();
    if (!ok && result.status === 'error' && generation === sessionGeneration()) onError(result.error ?? '');
  }
  return { status, busy: status === 'loading' || status === 'refreshing', submit, cancel: action.cancel };
}
