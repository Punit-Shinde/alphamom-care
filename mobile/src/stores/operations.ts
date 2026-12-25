import { create } from 'zustand';
import { onSessionReset, sessionGeneration, type Status } from './resource';

type Operation = { status: Status; pending: number; requestId: number; lastUpdated: number | null };
const operations = create<Record<string, Operation>>(() => ({}));
onSessionReset(() => operations.setState({}, true));
let serial = 0;

export function isPending(method: string, path: string) {
  return Boolean(operations.getState()[method + ' ' + path.split('?')[0]]?.pending);
}

export function useOperation(method: string, path: string) {
  return operations(state => state[method + ' ' + path.split('?')[0]]);
}

// Track activity only. Never keep request bodies, tokens or server responses here.
export async function trackRequest<T>(method: string, path: string, work: () => Promise<T>): Promise<T> {
  const key = method + ' ' + path.split('?')[0];
  const session = sessionGeneration();
  const id = ++serial;
  const state = operations.getState();
  const prev = state[key];
  const next = { ...state };
  if (!prev && Object.keys(next).length >= 128) {
    const oldest = Object.keys(next).find(k => !next[k].pending);
    if (oldest) delete next[oldest];
  }
  next[key] = {
    requestId: id, pending: (prev?.pending ?? 0) + 1,
    status: method === 'GET' && prev?.lastUpdated ? 'refreshing' : 'loading',
    lastUpdated: prev?.lastUpdated ?? null,
  };
  operations.setState(next, true);
  let status: Status = 'error';
  try {
    const value = await work();
    if (session !== sessionGeneration()) throw new Error('Session changed');
    status = 'success';
    return value;
  } finally {
    const entry = operations.getState()[key];
    if (session === sessionGeneration() && entry) {
      operations.setState({ [key]: {
        ...entry, pending: entry.pending - 1,
        ...(entry.requestId === id && { status, lastUpdated: status === 'success' ? Date.now() : entry.lastUpdated }),
      } });
    }
  }
}
