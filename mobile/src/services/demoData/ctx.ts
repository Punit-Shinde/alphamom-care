import { addDays, getTodayIstDate } from '@shared/dateUtils';

/** What every demo step needs: today, a date `n` days from today, and the progress label. */
export interface DemoCtx {
  today: string;
  d: (offset: number) => string;
  step: (label: string) => void;
}

export function makeDemoCtx(onProgress?: (step: string) => void): DemoCtx {
  const today = getTodayIstDate();
  return { today, d: (offset) => addDays(today, offset), step: (s) => onProgress?.(s) };
}
