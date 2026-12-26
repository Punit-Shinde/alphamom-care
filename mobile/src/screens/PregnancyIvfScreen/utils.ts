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

/** Positive / Negative in the app language; older free text stays as typed. */
export function testResultText(lang: Language, result?: string | null): string {
  const r = String(result || '').trim();
  if (r.toLowerCase() === 'positive') return t(lang, 'testResultPositive');
  if (r.toLowerCase() === 'negative') return t(lang, 'testResultNegative');
  return r;
}

/** Status badge of an IVF / IUI cycle, in one casing (Active / Completed / Cancelled). */
export function cycleStatusText(lang: Language, status?: string | null): string {
  const s = String(status || 'active').toLowerCase();
  if (s === 'completed') return t(lang, 'cycleStatusCompleted');
  if (s === 'cancelled') return t(lang, 'status_cancelled');
  return t(lang, 'status_active');
}

/** Label of an IVF / IUI timeline step (built in English by the engine) in the app language, by its key. */
export function timelineStepLabel(lang: Language, kind: 'ivf' | 'iui', step: { key: string; label: string }, cycle: any): string {
  switch (step.key) {
    case 'start':
      return t(lang, kind === 'iui' ? 'tlIuiStart' : 'tlIvfStart');
    case 'stim':
      return t(lang, 'tlStimulation');
    case 'retrieval':
      return t(lang, 'tlRetrieval');
    case 'transfer': {
      const type = cycle?.transferType === 'frozen' ? 'tlFrozen' : cycle?.transferType === 'fresh' ? 'tlFresh' : 'tlPlanned';
      const day = cycle?.embryoAge === 'day3' ? ` - ${t(lang, 'tlDay3')}` : cycle?.embryoAge === 'day5' ? ` - ${t(lang, 'tlDay5')}` : '';
      return `${t(lang, 'tlTransfer')} (${t(lang, type)}${day})`;
    }
    case 'beta_hcg':
      return t(lang, 'tlBetaHcg');
    case 'trigger':
      return t(lang, 'tlTrigger');
    case 'procedure':
      return t(lang, 'tlIuiProcedure');
    case 'test':
      return t(lang, 'tlPregTest');
    default:
      return step.label;
  }
}

/** "Dr. Mehta": adds the prefix only when the saved name does not already start with Dr / Doctor. */
export function doctorDisplayName(lang: Language, name?: string | null): string {
  const n = String(name || '').trim();
  if (!n) return '';
  if (/^(dr\b\.?|doctor\b|डॉ\.?)/i.test(n)) return n;
  return `${t(lang, 'doctorPrefix')} ${n}`;
}

/**
 * The step to point at on a cycle card: today's step, else the next one ahead, else the last done.
 * `done` is true when every step is behind her.
 */
export function cycleStageStep<T extends { status?: string }>(timeline: T[] | null | undefined): { step: T; done: boolean } | null {
  const steps = timeline || [];
  if (!steps.length) return null;
  const now = steps.find((s) => s.status === 'current') || steps.find((s) => s.status === 'upcoming');
  return now ? { step: now, done: false } : { step: steps[steps.length - 1], done: true };
}
