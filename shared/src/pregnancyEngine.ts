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

export function computeEffectiveCycleLength(
  cycles: Array<{ startDate: string; cycleLength?: number | null }>,
  fallbackCycleLength = 28
): number {
  const chronological = [...cycles]
    .filter((c) => typeof c.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.startDate))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  if (chronological.length >= 2) {
    const gaps: number[] = [];
    for (let i = 1; i < chronological.length; i++) {
      const len = diffDays(chronological[i - 1].startDate, chronological[i].startDate);
      if (len >= 18 && len <= 60) gaps.push(len);
    }
    if (gaps.length > 0) {
      const avg = Math.round(gaps.reduce((sum, g) => sum + g, 0) / gaps.length);
      return Math.min(45, Math.max(20, avg));
    }
  }
  const latestCycleLen = chronological[chronological.length - 1]?.cycleLength;
  const candidate = Number(latestCycleLen || fallbackCycleLength || 28);
  return Math.min(45, Math.max(20, Math.round(Number.isFinite(candidate) ? candidate : 28)));
}

export function calculateLmpFromWeekDay(
  week: number,
  day = 0,
  referenceDate = getTodayIstDate()
): string {
  const safeWeek = Math.min(42, Math.max(1, Math.round(week || 1)));
  const safeDay = Math.min(6, Math.max(0, Math.round(day || 0)));
  const elapsedDays = (safeWeek - 1) * 7 + safeDay;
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
  gestationalWeek: number;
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
  const trimester: 1 | 2 | 3 = gestationalWeek <= 12 ? 1 : gestationalWeek <= 27 ? 2 : 3;
  const progressPercent = Math.min(100, Math.max(0, Math.round((clampedDays / 280) * 100)));

  return {
    lmpDate,
    pregnancyStartDate: start,
    eddDate,
    totalDays: clampedDays,
    gestationalWeek,
    gestationalDay,
    trimester,
    progressPercent,
    weeklyInfo: getWeeklyInfo(gestationalWeek),
    weeklyTimeline: Object.entries(WEEKLY_DEVELOPMENT).map(([w, info]) => ({
      week: Number(w),
      trimester: Number(w) <= 12 ? 1 : Number(w) <= 27 ? 2 : 3,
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
