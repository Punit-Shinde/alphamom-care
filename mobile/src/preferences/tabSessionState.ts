import { useCallback, useState } from 'react';

const sessionStore = new Map<string, any>();

export function getTabSessionValue<T>(key: string): T | undefined {
  return sessionStore.has(key) ? (sessionStore.get(key) as T) : undefined;
}

export function setTabSessionValue<T>(key: string, value: T): void {
  sessionStore.set(key, value);
}

export function clearTabSessionState(): void {
  sessionStore.clear();
}

/**
 * Drop-in replacement for React useState that preserves selected tabs, child chips,
 * sub-pages, and filters in memory while switching between bottom navigation tabs
 * during the active session.
 */
export function useSessionState<T>(
  key: string,
  initialValue: T | (() => T)
): [T, (next: T | ((prev: T) => T)) => void] {
  const [val, setVal] = useState<T>(() => {
    if (sessionStore.has(key)) {
      return sessionStore.get(key) as T;
    }
    const resolved =
      typeof initialValue === 'function' ? (initialValue as () => T)() : initialValue;
    sessionStore.set(key, resolved);
    return resolved;
  });

  const setPersisted = useCallback(
    (next: T | ((prev: T) => T)) => {
      setVal((prev) => {
        const computed = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
        sessionStore.set(key, computed);
        return computed;
      });
    },
    [key]
  );

  return [val, setPersisted];
}
