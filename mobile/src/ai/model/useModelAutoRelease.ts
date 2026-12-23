import { useEffect } from 'react';
import { AppState } from 'react-native';
import { modelManager } from './modelRuntime';

/** How long the model stays loaded after the chat closes, so a quick reopen is still instant. */
const CLOSED_MS = 90_000;
/** In the background the phone needs the memory back sooner. */
const BACKGROUND_MS = 20_000;

/**
 * Unloads the AI model when the chat has been closed for a while, or the app is in the
 * background, and never while an answer is being written.
 */
export function useModelAutoRelease(open: boolean, busy: boolean) {
  useEffect(() => {
    if (open || busy) return;
    const t = setTimeout(() => void modelManager.releaseEngine(), CLOSED_MS);
    return () => clearTimeout(t);
  }, [open, busy]);

  useEffect(() => {
    if (busy) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const sub = AppState.addEventListener('change', (st) => {
      if (t) clearTimeout(t);
      t = undefined;
      if (st === 'background') t = setTimeout(() => void modelManager.releaseEngine(), BACKGROUND_MS);
    });
    return () => {
      if (t) clearTimeout(t);
      sub.remove();
    };
  }, [busy]);
}
