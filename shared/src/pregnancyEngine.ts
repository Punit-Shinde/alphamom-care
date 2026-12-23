import { addDays, diffDays, getTodayIstDate } from './dateUtils.js';

export interface FertilityEstimate {
  lmpDate: string;
  avgCycleLength: number;
  irregularCycles: boolean;
  expectedNextPeriodDate: string;
  estimatedOvulationDate: string;
  estimatedFertileWindowStart: string;
  estimatedFertileWindowEnd: string;
  estimateDisclaimer: string;
}

/** Gaps between period starts outside this range are a missed log or a double log, not a cycle. */
export const CYCLE_GAP_RANGE = { min: 18, max: 60 } as const;
/** The average cycle length the app shows and predicts with is a whole number in this range. */
export const CYCLE_LENGTH_RANGE = { min: 20, max: 45 } as const;

/** Cycle lengths (days between consecutive period starts, `from` to `to`) that count, oldest first. */
export function cycleGapsFromStarts(startDates: string[]): Array<{ from: string; to: string; length: number }> {
  const ordered = [...new Set(startDates.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
  const out: Array<{ from: string; to: string; length: number }> = [];
  for (let i = 1; i < ordered.length; i++) {
    const length = diffDays(ordered[i - 1], ordered[i]);
    if (length >= CYCLE_GAP_RANGE.min && length <= CYCLE_GAP_RANGE.max) out.push({ from: ordered[i - 1], to: ordered[i], length });
  }
  return out;
}

/** One rounding everywhere (Period tab, Home, Insights, Alphi): whole days, kept in CYCLE_LENGTH_RANGE. */
export function roundCycleLength(value: number): number {
  const n = Number.isFinite(value) ? Math.round(value) : 28;
  return Math.min(CYCLE_LENGTH_RANGE.max, Math.max(CYCLE_LENGTH_RANGE.min, n));
}

/**
 * The cycle length predictions use: the average of logged cycles when there is at least one
 * real gap; otherwise the length she set (the fallback, i.e. her Edit Pattern setting), and only
 * without one the length stored with her latest period.
 */
export function computeEffectiveCycleLength(
  cycles: Array<{ startDate: string; cycleLength?: number | null }>,
  fallbackCycleLength?: number | null
): number {
  const gaps = cycleGapsFromStarts(cycles.map((c) => c?.startDate));
  if (gaps.length > 0) {
    return roundCycleLength(gaps.reduce((sum, g) => sum + g.length, 0) / gaps.length);
  }
  const latest = [...cycles]
    .filter((c) => typeof c?.startDate === 'string')
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .pop();
  const candidate = Number(fallbackCycleLength || latest?.cycleLength || 28);
  return roundCycleLength(candidate);
}

/**
 * LMP from the gestational age as doctors and scan reports write it: completed weeks plus days
 * ("11 weeks 5 days" = 11w5d = 82 days since LMP).
 */
export function calculateLmpFromWeekDay(
  completedWeeks: number,
  day = 0,
  referenceDate = getTodayIstDate()
): string {
  const safeWeek = Math.min(42, Math.max(0, Math.round(completedWeeks || 0)));
  const safeDay = Math.min(6, Math.max(0, Math.round(day || 0)));
  const elapsedDays = safeWeek * 7 + safeDay;
  return addDays(referenceDate, -elapsedDays);
}

export function calculateLmpFromEdd(eddDate: string): string {
  return addDays(eddDate, -280);
}

export function calculateFertilityEstimates(
  lmpDate: string,
  avgCycleLength = 28,
  irregularCycles = false
): FertilityEstimate {
  const safeCycle = Math.min(45, Math.max(20, Math.round(avgCycleLength || 28)));
  const expectedNextPeriodDate = addDays(lmpDate, safeCycle);
  const estimatedOvulationDate = addDays(expectedNextPeriodDate, -14);
  const estimatedFertileWindowStart = addDays(estimatedOvulationDate, irregularCycles ? -6 : -5);
  const estimatedFertileWindowEnd = addDays(estimatedOvulationDate, irregularCycles ? 2 : 1);

  return {
    lmpDate,
    avgCycleLength: safeCycle,
    irregularCycles,
    expectedNextPeriodDate,
    estimatedOvulationDate,
    estimatedFertileWindowStart,
    estimatedFertileWindowEnd,
    estimateDisclaimer:
      'Fertility, ovulation, and next period dates are statistical estimates for planning purposes only and are not medical confirmation. Consult your gynecologist for clinical assessment.',
  };
}

export interface PregnancyProgress {
  lmpDate: string;
  pregnancyStartDate: string;
  eddDate: string;
  totalDays: number;
  /** The current pregnancy week, counted from 1 (week 12 = 11 completed weeks): trimester, weekly guide. */
  gestationalWeek: number;
  /** Completed weeks, as shown to her: "11 weeks 5 days". */
  completedWeeks: number;
  gestationalDay: number;
  trimester: 1 | 2 | 3;
  progressPercent: number;
  weeklyInfo: {
    week: number;
    babySizeComparison: string;
    summary: string;
    milestone: string;
  };
  weeklyTimeline: Array<{
    week: number;
    trimester: number;
    babySizeComparison: string;
    summary: string;
    milestone: string;
  }>;
  estimateDisclaimer: string;
}

const WEEKLY_DEVELOPMENT: Record<number, { size: string; summary: string; milestone: string }> = {
  4: { size: 'Poppy seed', summary: 'Implantation completes and early gestational sac forms.', milestone: 'Positive pregnancy confirmation window' },
  5: { size: 'Sesame seed', summary: 'Neural tube and early circulatory structures begin developing.', milestone: 'Early hCG rise & prenatal vitamins' },
  6: { size: 'Lentil', summary: 'Early cardiac tube activity starts; facial buds appear.', milestone: 'First early ultrasound check if advised' },
  8: { size: 'Kidney bean', summary: 'Limbs, fingers, and major organs continue early formation.', milestone: 'First antenatal checkup & baseline blood panel' },
  10: { size: 'Strawberry', summary: 'Embryonic stage transitions to fetal stage with distinct limbs.', milestone: 'Routine prenatal checkup' },
  12: { size: 'Lime', summary: 'Reflexes begin; placenta supports nourishment.', milestone: 'End of 1st Trimester & NT Scan window (11–13 weeks)' },
  14: { size: 'Lemon', summary: 'Second trimester begins; fine movements start.', milestone: '2nd Trimester begins' },
  16: { size: 'Avocado', summary: 'Skeleton strengthens and hearing pathways begin developing.', milestone: 'Mid-trimester doctor review' },
  20: { size: 'Banana', summary: 'Halfway milestone; fetal movements may be felt.', milestone: 'Targeted Anomaly / TIFFA Scan window (18–22 weeks)' },
  24: { size: 'Ear of corn', summary: 'Lungs develop surfactant cells and sleep-wake cycles emerge.', milestone: 'Oral Glucose Tolerance Test (OGTT) window' },
  28: { size: 'Eggplant', summary: 'Third trimester starts; eyes can open and close.', milestone: '3rd Trimester begins & Td/Tdap review with doctor' },
  32: { size: 'Coconut', summary: 'Rapid weight gain and brain maturation continue.', milestone: 'Growth & Doppler scan if advised' },
  36: { size: 'Papaya', summary: 'Baby settles lower in pelvis; lungs mature further.', milestone: 'Weekly late-pregnancy checkups begin' },
  38: { size: 'Winter melon', summary: 'Full-term window begins; organs ready for birth.', milestone: 'Early-to-full term readiness' },
  40: { size: 'Watermelon', summary: 'Estimated delivery window reached.', milestone: 'Estimated Due Date (EDD)' },
};

/**
 * Trimester of a pregnancy week as the tracker shows it ("Week N"): weeks 1-13 are the first,
 * 14-27 the second, 28 on the third. Matches the weekly guide ("2nd Trimester begins" at week 14,
 * "3rd Trimester begins" at week 28).
 */
export function trimesterForWeek(week: number): 1 | 2 | 3 {
  return week <= 13 ? 1 : week <= 27 ? 2 : 3;
}

function getWeeklyInfo(week: number) {
  const clamped = Math.min(42, Math.max(1, week));
  const keys = Object.keys(WEEKLY_DEVELOPMENT)
    .map(Number)
    .sort((a, b) => a - b);
  let chosen = keys[0];
  for (const k of keys) {
    if (k <= clamped) chosen = k;
  }
  const base = WEEKLY_DEVELOPMENT[chosen];
  return {
    week: clamped,
    babySizeComparison: base.size,
    summary: base.summary,
    milestone: base.milestone,
  };
}

export function calculatePregnancyProgress(
  lmpDate: string,
  pregnancyStartDate?: string,
  eddDateOverride?: string,
  referenceDate = getTodayIstDate()
): PregnancyProgress {
  const start = pregnancyStartDate || lmpDate;
  const eddDate = eddDateOverride || addDays(lmpDate, 280);
  const rawDays = Math.max(0, diffDays(lmpDate, referenceDate));
  const clampedDays = Math.min(294, rawDays);
  const gestationalWeek = Math.floor(clampedDays / 7) + 1;
  const gestationalDay = clampedDays % 7;
  const trimester = trimesterForWeek(gestationalWeek);
  const progressPercent = Math.min(100, Math.max(0, Math.round((clampedDays / 280) * 100)));

  return {
    lmpDate,
    pregnancyStartDate: start,
    eddDate,
    totalDays: clampedDays,
    gestationalWeek,
    completedWeeks: Math.floor(clampedDays / 7),
    gestationalDay,
    trimester,
    progressPercent,
    weeklyInfo: getWeeklyInfo(gestationalWeek),
    weeklyTimeline: Object.entries(WEEKLY_DEVELOPMENT).map(([w, info]) => ({
      week: Number(w),
      trimester: trimesterForWeek(Number(w)),
      babySizeComparison: info.size,
      summary: info.summary,
      milestone: info.milestone,
    })),
    estimateDisclaimer:
      'Pregnancy weeks, Estimated Delivery Date (EDD), and weekly development notes are general informational estimates. Always follow your obstetrician or gynecologist for clinical dating and care.',
  };
}

export interface TimelineStep {
  key: string;
  label: string;
  date: string | null;
  status: 'completed' | 'current' | 'upcoming';
  detail?: string;
}

/** Result of an IVF Beta-hCG or IUI pregnancy test. Older records may hold free text. */
export type TreatmentTestResult = 'positive' | 'negative' | '';

export function isPositiveTestResult(result?: string | null): boolean {
  return String(result || '').trim().toLowerCase() === 'positive';
}

/** Label for the timeline: Positive / Negative, or older free text as it was typed. */
function testResultLabel(result?: string | null): string | undefined {
  const r = String(result || '').trim();
  if (!r) return undefined;
  if (r.toLowerCase() === 'positive') return 'Positive';
  if (r.toLowerCase() === 'negative') return 'Negative';
  return r;
}

/**
 * Estimated LMP for a pregnancy confirmed by a positive IVF or IUI test, so pregnancy weeks
 * line up with the treatment: a Day 5 transfer is 2w5d, a Day 3 transfer 2w3d, an IUI 2w0d.
 * Without those dates it falls back to 4 weeks before the test (or today).
 */
export function lmpFromPositiveTreatment(t: {
  embryoTransferDate?: string | null;
  embryoAge?: string | null;
  iuiProcedureDate?: string | null;
  testDate?: string | null;
}): string {
  if (t.embryoTransferDate) return addDays(t.embryoTransferDate, t.embryoAge === 'day3' ? -17 : -19);
  if (t.iuiProcedureDate) return addDays(t.iuiProcedureDate, -14);
  const today = getTodayIstDate();
  const test = t.testDate && t.testDate <= today ? t.testDate : today;
  return addDays(test, -28);
}

export function buildIvfTimeline(cycle: {
  /** null when only the transfer was logged and the cycle start is not known */
  startDate?: string | null;
  stimulationStartDate?: string | null;
  eggRetrievalDate?: string | null;
  embryoTransferDate?: string | null;
  embryoAge?: string | null;
  transferType?: string | null;
  betaHcgDate?: string | null;
  betaHcgResult?: string | null;
}): TimelineStep[] {
  const today = getTodayIstDate();
  const resolveStatus = (d?: string | null, hasResult?: boolean): 'completed' | 'current' | 'upcoming' => {
    if (hasResult) return 'completed';
    if (!d) return 'upcoming';
    const delta = diffDays(today, d);
    if (delta < 0) return 'completed';
    if (delta === 0) return 'current';
    return 'upcoming';
  };
  // Once a transfer date is logged, earlier steps without a date are not "pending": they are
  // unknown (e.g. a frozen transfer from an older cycle), so they are left out
  const keepEarly = (d?: string | null) => Boolean(d) || !cycle.embryoTransferDate;

  const steps: Array<TimelineStep | null> = [
    cycle.startDate ? { key: 'start', label: 'IVF Cycle Started', date: cycle.startDate, status: resolveStatus(cycle.startDate) } : null,
    keepEarly(cycle.stimulationStartDate)
      ? { key: 'stim', label: 'Ovarian Stimulation', date: cycle.stimulationStartDate || null, status: resolveStatus(cycle.stimulationStartDate) }
      : null,
    keepEarly(cycle.eggRetrievalDate)
      ? { key: 'retrieval', label: 'Egg Retrieval', date: cycle.eggRetrievalDate || null, status: resolveStatus(cycle.eggRetrievalDate) }
      : null,
    {
      key: 'transfer',
      label: `Embryo Transfer (${cycle.transferType === 'frozen' ? 'Frozen' : cycle.transferType === 'fresh' ? 'Fresh' : 'Planned'}${cycle.embryoAge === 'day3' ? ' - Day 3' : cycle.embryoAge === 'day5' ? ' - Day 5' : ''})`,
      date: cycle.embryoTransferDate || null,
      status: resolveStatus(cycle.embryoTransferDate),
    },
    {
      key: 'beta_hcg',
      label: 'Beta-hCG Blood Test',
      date: cycle.betaHcgDate || (cycle.embryoTransferDate ? addDays(cycle.embryoTransferDate, cycle.embryoAge === 'day3' ? 13 : 11) : null),
      status: resolveStatus(cycle.betaHcgDate, Boolean(String(cycle.betaHcgResult || '').trim())),
      detail: testResultLabel(cycle.betaHcgResult),
    },
  ];
  return steps.filter((s): s is TimelineStep => s !== null);
}

export function buildIuiTimeline(cycle: {
  startDate?: string | null;
  triggerInjectionDate?: string | null;
  iuiProcedureDate?: string | null;
  pregnancyTestDate?: string | null;
  pregnancyTestResult?: string | null;
}): TimelineStep[] {
  const today = getTodayIstDate();
  const resolveStatus = (d?: string | null, hasResult?: boolean): 'completed' | 'current' | 'upcoming' => {
    if (hasResult) return 'completed';
    if (!d) return 'upcoming';
    const delta = diffDays(today, d);
    if (delta < 0) return 'completed';
    if (delta === 0) return 'current';
    return 'upcoming';
  };

  const steps: Array<TimelineStep | null> = [
    cycle.startDate ? { key: 'start', label: 'IUI Cycle Started', date: cycle.startDate, status: resolveStatus(cycle.startDate) } : null,
    { key: 'trigger', label: 'Trigger Injection', date: cycle.triggerInjectionDate || null, status: resolveStatus(cycle.triggerInjectionDate) },
    { key: 'procedure', label: 'IUI Procedure', date: cycle.iuiProcedureDate || null, status: resolveStatus(cycle.iuiProcedureDate) },
    {
      key: 'test',
      label: 'Pregnancy Test Reminder',
      date: cycle.pregnancyTestDate || (cycle.iuiProcedureDate ? addDays(cycle.iuiProcedureDate, 14) : null),
      status: resolveStatus(cycle.pregnancyTestDate, Boolean(String(cycle.pregnancyTestResult || '').trim())),
      detail: testResultLabel(cycle.pregnancyTestResult),
    },
  ];
  return steps.filter((s): s is TimelineStep => s !== null);
}
