import { createStore } from 'zustand/vanilla';

export type Status = 'idle' | 'loading' | 'refreshing' | 'success' | 'empty' | 'partial' | 'error' | 'cancelled';
export type Snapshot<T> = {
  status: Status;
  data: T | null;
  error: string | null;
  lastUpdated: number | null;
};

const resets = new Set<() => void>();
let generation = 0;
export const sessionGeneration = () => generation;
export function resetSession() {
  generation++;
  resets.forEach(reset => reset());
}
export function onSessionReset(reset: () => void) {
  resets.add(reset);
  return () => { resets.delete(reset); };
}

// One instance per domain or independent operation. Only the latest read can publish.
export function resource<T>(empty?: (data: T) => boolean, partial?: (data: T) => boolean) {
  const initial: Snapshot<T> = { status: 'idle', data: null, error: null, lastUpdated: null };
  const store = createStore<Snapshot<T>>(() => initial);
  let id = 0;
  function cancel() {
    id++;
    store.setState({ status: 'cancelled', error: null });
  }
  function reset() {
    id++;
    store.setState(initial, true);
  }
  async function run(work: () => Promise<T>, exclusive = false) {
    const prev = store.getState();
    if (exclusive && (prev.status === 'loading' || prev.status === 'refreshing')) return false;
    const seq = ++id;
    store.setState({ status: prev.data === null ? 'loading' : 'refreshing', error: null });
    try {
      const data = await work();
      if (seq !== id) return false;
      const status = partial?.(data) ? 'partial' : empty?.(data) ? 'empty' : 'success';
      store.setState({ data, status, lastUpdated: Date.now() });
      return true;
    } catch (err) {
      if (seq === id) store.setState({
        status: 'error', error: err instanceof Error ? err.message : String(err),
      });
      return false;
    }
  }
  return { ...store, run, cancel, reset };
}

/** Nothing to show yet and a read is still on its way: show the page loader. */
export const isFirstLoad = (status: Status, hasData: boolean) =>
  !hasData && (status === 'idle' || status === 'loading' || status === 'refreshing');
/** Nothing to show and no read running (it failed or was cancelled): show the full-page retry. */
export const isFailed = (status: Status, hasData: boolean) => !hasData && (status === 'error' || status === 'cancelled');

export function sessionResource<T>(empty?: (data: T) => boolean, partial?: (data: T) => boolean) {
  const result = resource(empty, partial);
  onSessionReset(result.reset);
  return result;
}
