import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { onApiMutation } from '../api/client';

const DOSE_WRITE = /^\/medicines/;
const DEBOUNCE_MS = 300;

/**
 * Reloads a screen when doses change anywhere: Taken / Skip / Snooze pressed on the alarm
 * notification, another screen, or the app coming back to the foreground (the alarm button
 * may have been handled while the app was in the background).
 */
export function useDoseChangeRefresh(reload: () => void) {
  const reloadRef = useRef(reload);
  useEffect(() => { reloadRef.current = reload; }, [reload]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        reloadRef.current();
      }, DEBOUNCE_MS);
    };
    const offMutation = onApiMutation((path) => {
      if (DOSE_WRITE.test(path)) schedule();
    });
    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active') schedule();
    });
    return () => {
      if (timer) clearTimeout(timer);
      offMutation();
      appSub.remove();
    };
  }, []);
}
