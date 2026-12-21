import { t, type Language } from '../../i18n/translations';

export type SubSection = 'pregnancy' | 'ivf' | 'iui';
export type PregLogTab = 'milestones' | 'health' | 'scans';

export type SubPage =
  | 'root'
  | 'ivfHistory'
  | 'iuiHistory'
  | 'milestones'
  | 'motherHealth'
  | 'scans'
  | 'pregHistory'
  | 'medicines';

export function journeyToSub(activeJourney?: string): SubSection {
  if (activeJourney === 'ivf') return 'ivf';
  // The transfer is part of the IVF cycle (no separate tab)
  if (activeJourney === 'embryo_transfer') return 'ivf';
  if (activeJourney === 'iui') return 'iui';
  return 'pregnancy';
}

/**
 * Pending / Positive / Negative for a Beta-hCG or IUI pregnancy test. An older record typed as
 * free text keeps its text as an extra choice, so editing the cycle does not lose it.
 */
export function testResultOptions(
  lang: Language,
  current: string
): { value: string; label: string }[] {
  const options = [
    { value: '', label: t(lang, 'pendingLabel') },
    { value: 'positive', label: t(lang, 'testResultPositive') },
    { value: 'negative', label: t(lang, 'testResultNegative') },
  ];
  const c = current.trim();
  return c && !options.some((o) => o.value === c) ? [...options, { value: current, label: c }] : options;
}

/** Heading date of an IVF cycle: its start, or the transfer date when only the transfer was logged. */
export function ivfCycleHeadingDate(lang: Language, cycle: any, formatDate: (d: string) => string): string {
  if (cycle?.startDate) return formatDate(cycle.startDate);
  if (cycle?.embryoTransferDate) return `${t(lang, 'embryoTransferDate')}: ${formatDate(cycle.embryoTransferDate)}`;
  return '—';
}
