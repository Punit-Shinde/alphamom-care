import { diffDays } from '@shared/dateUtils';
import { InputError, checkPeriodEntry } from '@shared/inputRules';
import { t, type Language } from '../../i18n/translations';

export type DraftCycle = { startDate: string; endDate: string };

/** A period longer than this many days gets a "check the end date" warning before it is saved. */
export const LONG_PERIOD_DAYS = 7;

/**
 * The same checks the save runs (@shared/inputRules checkPeriodEntry), shown under the date they
 * are about: future dates, end before start, a start already logged, dates inside a logged period.
 */
export function periodEntryFieldError(
  lang: Language,
  entry: { id?: string; startDate: string; endDate?: string | null },
  others: { id?: string; startDate?: string; endDate?: string | null }[]
): { field: 'start' | 'end'; message: string } | null {
  try {
    checkPeriodEntry(entry, others);
    return null;
  } catch (e) {
    if (!(e instanceof InputError)) return null;
    const onEnd = e.code === 'inputPeriodEndFuture' || e.code === 'inputPeriodEndBeforeStart';
    return { field: onEnd ? 'end' : 'start', message: t(lang, e.code) };
  }
}

/** Days in a period, counting both the start and the end day; 0 when no end date is set. */
export function periodLengthDays(startDate: string, endDate?: string | null): number {
  return startDate && endDate ? diffDays(startDate, endDate) + 1 : 0;
}

export function longPeriodWarning(lang: Language, days: number): string {
  return t(lang, 'periodLongWarn').replace('{n}', String(days));
}
