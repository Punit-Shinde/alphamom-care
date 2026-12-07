import {
  addDays,
  addMonthsClamped,
  addWeeks,
  diffDays,
  formatDateOnly,
  getDayOfWeek,
  getTodayIstDate,
  parseDateOnly,
  toIstIsoTimestamp,
} from './dateUtils';

export const MEDICAL_DISCLAIMER_TITLE = 'ALFAMOM CARE – IMPORTANT MEDICAL DISCLAIMER';

export const MEDICAL_DISCLAIMER_TEXT = `AlfaMom Care is an informational and healthcare management application designed to help users track pregnancy, IVF and IUI journeys, manage medicine reminders, maintain child care records and organize vaccination schedules.

This application is intended strictly for informational, tracking and reminder purposes only.

AlfaMom Care does not provide medical advice, diagnosis, treatment, prescriptions or emergency medical services.

All medical information provided through the application is for general informational purposes and should not be considered a substitute for professional medical consultation.

Users must consult a Registered Medical Practitioner (RMP) or qualified healthcare professional for any medical concern, treatment decision, medication, pregnancy-related issue, IVF or IUI procedure, or child vaccination.

Medicine names, dosages, frequencies and schedules entered by users should follow the instructions of their registered medical practitioner.

The application does not independently recommend, prescribe or modify medicines or their dosages.

Vaccination information is provided for tracking and informational purposes. Parents should consult their child's registered medical practitioner to confirm the appropriate vaccination schedule and suitability of vaccines.

For any health-related concern, medical decision or treatment, please visit and consult your Registered Medical Practitioner.

In case of a medical emergency, immediately contact the nearest hospital or emergency medical service.

By using AlfaMom Care, users acknowledge and accept that this application is an informational and reminder tool and is not a replacement for professional medical care.`;

export const MISSED_DOSE_SAFETY_MESSAGE =
  'Missed dose recorded. Do NOT take an additional or double dose. Follow your Registered Medical Practitioner (RMP) instructions.';

export const ALLOWED_FREQUENCY_TYPES = [
  'once_daily',
  'twice_daily',
  'three_times_daily',
  'custom_times_per_day',
  'once_a_week',
  'two_times_a_week',
  'custom_times_per_week',
  'alternate_days',
  'custom_alternate_day_interval',
  'every_21_days',
  'custom_number_of_days',
  'once_a_month',
  'custom_times_per_month',
  'custom_date_based',
  'custom_interval_based',
] as const;

export type FrequencyType = (typeof ALLOWED_FREQUENCY_TYPES)[number];
export type FoodInstruction = 'before_food' | 'after_food' | 'no_instruction';

export function formatFoodInstructionLabel(instruction: FoodInstruction): string {
  switch (instruction) {
    case 'before_food':
      return 'Before Food';
    case 'after_food':
      return 'After Food';
    case 'no_instruction':
      return 'No Food Instruction';
  }
}

export function generateScheduledOccurrences(
  input: {
    startDate: string;
    endDate: string;
    frequencyType: FrequencyType;
    frequencyConfig: {
      weekdays?: number[];
      intervalDays?: number;
      intervalHours?: number;
      monthDays?: number[];
      customDates?: string[];
      activeDays?: number;
      restDays?: number;
    };
    reminderTimes: string[];
  },
  fromDateOverride?: string,
  maxDaysHorizon = 90
): Array<{ scheduledDate: string; scheduledTime: string; scheduledAt: string }> {
  if (!ALLOWED_FREQUENCY_TYPES.includes(input.frequencyType)) {
    throw new Error(`Unsupported frequency type: ${String(input.frequencyType)}`);
  }
  if (diffDays(input.startDate, input.endDate) < 0) {
    throw new Error('End date must be on or after start date.');
  }
  if (!input.reminderTimes.length) {
    throw new Error('At least one reminder time is required.');
  }

  const effectiveStart =
    fromDateOverride && diffDays(input.startDate, fromDateOverride) > 0
      ? fromDateOverride
      : input.startDate;

  if (diffDays(effectiveStart, input.endDate) < 0) return [];

  const horizonEnd = addDays(effectiveStart, maxDaysHorizon);
  const effectiveEnd =
    diffDays(input.endDate, horizonEnd) < 0 ? horizonEnd : input.endDate;

  const times = [...new Set(input.reminderTimes)].sort();
  const occurrences: Array<{ scheduledDate: string; scheduledTime: string; scheduledAt: string }> = [];

  if (input.frequencyType === 'custom_date_based') {
    const validDates = [...new Set(input.frequencyConfig.customDates || [])]
      .filter((d) => diffDays(effectiveStart, d) >= 0 && diffDays(d, effectiveEnd) >= 0)
      .sort();
    for (const d of validDates) {
      for (const t of times) {
        occurrences.push({ scheduledDate: d, scheduledTime: t, scheduledAt: toIstIsoTimestamp(d, t) });
      }
    }
    return occurrences;
  }

  if (input.frequencyType === 'custom_interval_based' && input.frequencyConfig.intervalHours && input.frequencyConfig.intervalHours > 0) {
    const stepMs = input.frequencyConfig.intervalHours * 3600 * 1000;
    const firstTime = times[0] || '08:00';
    let cursorMs = new Date(toIstIsoTimestamp(input.startDate, firstTime)).getTime();
    const minMs = new Date(toIstIsoTimestamp(effectiveStart, '00:00')).getTime();
    const maxMs = new Date(toIstIsoTimestamp(effectiveEnd, '23:59')).getTime();
    // Jump straight to the first step at or after minMs so old start dates do not burn the safety cap
    if (cursorMs < minMs) {
      cursorMs += Math.ceil((minMs - cursorMs) / stepMs) * stepMs;
    }
    while (cursorMs <= maxMs && occurrences.length < 5000) {
      const ist = new Date(cursorMs + 5.5 * 3600 * 1000);
      const dStr = formatDateOnly(new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate())));
      const tStr = `${String(ist.getUTCHours()).padStart(2, '0')}:${String(ist.getUTCMinutes()).padStart(2, '0')}`;
      occurrences.push({ scheduledDate: dStr, scheduledTime: tStr, scheduledAt: toIstIsoTimestamp(dStr, tStr) });
      cursorMs += stepMs;
    }
    return occurrences;
  }

  const totalDays = diffDays(effectiveStart, effectiveEnd);
  const startDt = parseDateOnly(input.startDate);
  const anchorDom = startDt.getUTCDate();
  const anchorDow = startDt.getUTCDay();

  for (let offset = 0; offset <= totalDays; offset++) {
    const currentDate = addDays(effectiveStart, offset);
    const daysSinceOrigin = diffDays(input.startDate, currentDate);
    const dow = getDayOfWeek(currentDate);
    const dt = parseDateOnly(currentDate);
    const dom = dt.getUTCDate();
    const lastDom = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();

    let match = false;
    switch (input.frequencyType) {
      case 'once_daily':
      case 'twice_daily':
      case 'three_times_daily':
      case 'custom_times_per_day':
        match = true;
        break;
      case 'once_a_week': {
        const chosen = input.frequencyConfig.weekdays?.length ? input.frequencyConfig.weekdays : [anchorDow];
        match = chosen.includes(dow);
        break;
      }
      case 'two_times_a_week':
      case 'custom_times_per_week':
        match = (input.frequencyConfig.weekdays || []).includes(dow);
        break;
      case 'alternate_days':
        match = daysSinceOrigin % 2 === 0;
        break;
      case 'custom_alternate_day_interval':
      case 'custom_number_of_days': {
        const n = Math.max(2, Number(input.frequencyConfig.intervalDays || 2));
        match = daysSinceOrigin % n === 0;
        break;
      }
      case 'every_21_days':
        match = daysSinceOrigin % 21 === 0;
        break;
      case 'once_a_month': {
        const target = input.frequencyConfig.monthDays?.[0] ?? anchorDom;
        match = dom === Math.min(target, lastDom);
        break;
      }
      case 'custom_times_per_month': {
        const targets = (input.frequencyConfig.monthDays || []).map((d) => Math.min(d, lastDom));
        match = targets.includes(dom);
        break;
      }
      case 'custom_interval_based': {
        if (input.frequencyConfig.activeDays && input.frequencyConfig.restDays) {
          const cycle = input.frequencyConfig.activeDays + input.frequencyConfig.restDays;
          match = daysSinceOrigin % cycle < input.frequencyConfig.activeDays;
        } else {
          const n = Math.max(1, Number(input.frequencyConfig.intervalDays || 1));
          match = daysSinceOrigin % n === 0;
        }
        break;
      }
    }

    if (match) {
      for (const t of times) {
        occurrences.push({ scheduledDate: currentDate, scheduledTime: t, scheduledAt: toIstIsoTimestamp(currentDate, t) });
      }
    }
  }
  return occurrences;
}

export function calculateFertilityEstimates(lmpDate: string, avgCycleLength = 28, irregularCycles = false) {
  const safeCycle = Math.min(45, Math.max(20, Math.round(avgCycleLength || 28)));
  const expectedNextPeriodDate = addDays(lmpDate, safeCycle);
  const estimatedOvulationDate = addDays(expectedNextPeriodDate, -14);
  return {
    lmpDate,
    avgCycleLength: safeCycle,
    irregularCycles,
    expectedNextPeriodDate,
    estimatedOvulationDate,
    estimatedFertileWindowStart: addDays(estimatedOvulationDate, irregularCycles ? -6 : -5),
    estimatedFertileWindowEnd: addDays(estimatedOvulationDate, irregularCycles ? 2 : 1),
    estimateDisclaimer:
      'Fertility, ovulation, and next period dates are statistical estimates for planning purposes only and are not medical confirmation. Consult your gynecologist for clinical assessment.',
  };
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

export function calculatePregnancyProgress(
  lmpDate: string,
  pregnancyStartDate?: string,
  eddDateOverride?: string,
  referenceDate = getTodayIstDate()
) {
  const start = pregnancyStartDate || lmpDate;
  const eddDate = eddDateOverride || addDays(lmpDate, 280);
  const clampedDays = Math.min(294, Math.max(0, diffDays(lmpDate, referenceDate)));
  const gestationalWeek = Math.floor(clampedDays / 7) + 1;
  const gestationalDay = clampedDays % 7;
  const trimester: 1 | 2 | 3 = gestationalWeek <= 12 ? 1 : gestationalWeek <= 27 ? 2 : 3;
  const progressPercent = Math.min(100, Math.max(0, Math.round((clampedDays / 280) * 100)));

  const keys = Object.keys(WEEKLY_DEVELOPMENT).map(Number).sort((a, b) => a - b);
  let chosen = keys[0];
  for (const k of keys) {
    if (k <= Math.min(42, gestationalWeek)) chosen = k;
  }
  const base = WEEKLY_DEVELOPMENT[chosen];

  return {
    lmpDate,
    pregnancyStartDate: start,
    eddDate,
    totalDays: clampedDays,
    gestationalWeek,
    gestationalDay,
    trimester,
    progressPercent,
    weeklyInfo: {
      week: Math.min(42, gestationalWeek),
      babySizeComparison: base.size,
      summary: base.summary,
      milestone: base.milestone,
    },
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

export function buildIvfTimeline(cycle: any) {
  const today = getTodayIstDate();
  const resolveStatus = (d?: string | null, hasResult?: boolean) => {
    if (hasResult) return 'completed';
    if (!d) return 'upcoming';
    const delta = diffDays(today, d);
    if (delta < 0) return 'completed';
    if (delta === 0) return 'current';
    return 'upcoming';
  };
  return [
    { key: 'start', label: 'IVF Cycle Started', date: cycle.startDate, status: resolveStatus(cycle.startDate) },
    { key: 'stim', label: 'Ovarian Stimulation', date: cycle.stimulationStartDate || null, status: resolveStatus(cycle.stimulationStartDate) },
    { key: 'retrieval', label: 'Egg Retrieval', date: cycle.eggRetrievalDate || null, status: resolveStatus(cycle.eggRetrievalDate) },
    {
      key: 'transfer',
      label: `Embryo Transfer (${cycle.transferType === 'frozen' ? 'Frozen' : cycle.transferType === 'fresh' ? 'Fresh' : 'Planned'}${cycle.embryoAge === 'day3' ? ' - Day 3' : cycle.embryoAge === 'day5' ? ' - Day 5' : ''})`,
      date: cycle.embryoTransferDate || null,
      status: resolveStatus(cycle.embryoTransferDate),
    },
    {
      key: 'beta_hcg',
      label: 'Beta-hCG Blood Test',
      date: cycle.betaHcgDate || (cycle.embryoTransferDate ? addDays(cycle.embryoTransferDate, cycle.embryoAge === 'day5' ? 11 : 13) : null),
      status: resolveStatus(cycle.betaHcgDate, Boolean(cycle.betaHcgResult)),
      detail: cycle.betaHcgResult || undefined,
    },
  ];
}

export function buildIuiTimeline(cycle: any) {
  const today = getTodayIstDate();
  const resolveStatus = (d?: string | null, hasResult?: boolean) => {
    if (hasResult) return 'completed';
    if (!d) return 'upcoming';
    const delta = diffDays(today, d);
    if (delta < 0) return 'completed';
    if (delta === 0) return 'current';
    return 'upcoming';
  };
  return [
    { key: 'start', label: 'IUI Cycle Started', date: cycle.startDate, status: resolveStatus(cycle.startDate) },
    { key: 'trigger', label: 'Trigger Injection', date: cycle.triggerInjectionDate || null, status: resolveStatus(cycle.triggerInjectionDate) },
    { key: 'procedure', label: 'IUI Procedure', date: cycle.iuiProcedureDate || null, status: resolveStatus(cycle.iuiProcedureDate) },
    {
      key: 'test',
      label: 'Pregnancy Test Reminder',
      date: cycle.pregnancyTestDate || (cycle.iuiProcedureDate ? addDays(cycle.iuiProcedureDate, 14) : null),
      status: resolveStatus(cycle.pregnancyTestDate, Boolean(cycle.pregnancyTestResult)),
      detail: cycle.pregnancyTestResult || undefined,
    },
  ];
}

export const GOVERNMENT_SCHEDULE_METADATA = {
  sourceName:
    'Ministry of Health and Family Welfare (MoHFW), National Health Mission (NHM) India – Universal Immunization Programme (UIP) & NHM Maharashtra Guidance',
  lastUpdated: '2025-2026 UIP Reference',
  officialReferences: ['https://mohfw.gov.in', 'https://nhm.gov.in', 'https://arogya.maharashtra.gov.in'],
  nonEndorsementNotice:
    'Informational schedule based on public MoHFW/NHM India & NHM Maharashtra UIP guidelines. AlphaMom Care is not government-approved, certified, or affiliated with any government department. Always confirm your child’s schedule with a Registered Medical Practitioner (RMP) or pediatrician.',
};

export interface GovVaccineTemplate {
  govVaccineId: string;
  vaccineName: string;
  doseNumber: string;
  recommendedAgeLabel: string;
  offsetType: 'days' | 'weeks' | 'months' | 'years';
  offsetValue: number;
  maharashtraEndemicOnly?: boolean;
  notes: string;
}

export const MOHFW_MAHARASHTRA_NIS_SCHEDULE: GovVaccineTemplate[] = [
  { govVaccineId: 'nis_bcg', vaccineName: 'BCG', doseNumber: 'Birth Dose', recommendedAgeLabel: 'At Birth', offsetType: 'days', offsetValue: 0, notes: 'At birth or as early as possible till 1 year of age.' },
  { govVaccineId: 'nis_opv_0', vaccineName: 'bOPV-0 (Oral Polio)', doseNumber: 'Zero Dose', recommendedAgeLabel: 'At Birth', offsetType: 'days', offsetValue: 0, notes: 'Within first 15 days.' },
  { govVaccineId: 'nis_hepb_birth', vaccineName: 'Hepatitis B (Birth Dose)', doseNumber: 'Birth Dose', recommendedAgeLabel: 'At Birth', offsetType: 'days', offsetValue: 0, notes: 'Within 24 hours of birth.' },
  { govVaccineId: 'nis_opv_1', vaccineName: 'bOPV-1', doseNumber: 'Dose 1', recommendedAgeLabel: '6 Weeks', offsetType: 'weeks', offsetValue: 6, notes: 'Oral polio drops.' },
  { govVaccineId: 'nis_penta_1', vaccineName: 'Pentavalent-1 (DPT+HepB+Hib)', doseNumber: 'Dose 1', recommendedAgeLabel: '6 Weeks', offsetType: 'weeks', offsetValue: 6, notes: 'Diphtheria, Pertussis, Tetanus, Hep B, Hib.' },
  { govVaccineId: 'nis_fipv_1', vaccineName: 'fIPV-1 (Fractional IPV)', doseNumber: 'Dose 1', recommendedAgeLabel: '6 Weeks', offsetType: 'weeks', offsetValue: 6, notes: 'Fractional IPV.' },
  { govVaccineId: 'nis_rvv_1', vaccineName: 'Rotavirus (RVV-1)', doseNumber: 'Dose 1', recommendedAgeLabel: '6 Weeks', offsetType: 'weeks', offsetValue: 6, notes: 'Oral rotavirus drops.' },
  { govVaccineId: 'nis_pcv_1', vaccineName: 'PCV-1 (Pneumococcal)', doseNumber: 'Dose 1', recommendedAgeLabel: '6 Weeks', offsetType: 'weeks', offsetValue: 6, notes: 'PCV primary dose 1.' },
  { govVaccineId: 'nis_opv_2', vaccineName: 'bOPV-2', doseNumber: 'Dose 2', recommendedAgeLabel: '10 Weeks', offsetType: 'weeks', offsetValue: 10, notes: 'Oral polio drops.' },
  { govVaccineId: 'nis_penta_2', vaccineName: 'Pentavalent-2 (DPT+HepB+Hib)', doseNumber: 'Dose 2', recommendedAgeLabel: '10 Weeks', offsetType: 'weeks', offsetValue: 10, notes: 'Pentavalent dose 2.' },
  { govVaccineId: 'nis_rvv_2', vaccineName: 'Rotavirus (RVV-2)', doseNumber: 'Dose 2', recommendedAgeLabel: '10 Weeks', offsetType: 'weeks', offsetValue: 10, notes: 'Rotavirus dose 2.' },
  { govVaccineId: 'nis_opv_3', vaccineName: 'bOPV-3', doseNumber: 'Dose 3', recommendedAgeLabel: '14 Weeks', offsetType: 'weeks', offsetValue: 14, notes: 'Oral polio drops.' },
  { govVaccineId: 'nis_penta_3', vaccineName: 'Pentavalent-3 (DPT+HepB+Hib)', doseNumber: 'Dose 3', recommendedAgeLabel: '14 Weeks', offsetType: 'weeks', offsetValue: 14, notes: 'Pentavalent dose 3.' },
  { govVaccineId: 'nis_fipv_2', vaccineName: 'fIPV-2 (Fractional IPV)', doseNumber: 'Dose 2', recommendedAgeLabel: '14 Weeks', offsetType: 'weeks', offsetValue: 14, notes: 'Fractional IPV dose 2.' },
  { govVaccineId: 'nis_rvv_3', vaccineName: 'Rotavirus (RVV-3)', doseNumber: 'Dose 3', recommendedAgeLabel: '14 Weeks', offsetType: 'weeks', offsetValue: 14, notes: 'Rotavirus dose 3.' },
  { govVaccineId: 'nis_pcv_2', vaccineName: 'PCV-2 (Pneumococcal)', doseNumber: 'Dose 2', recommendedAgeLabel: '14 Weeks', offsetType: 'weeks', offsetValue: 14, notes: 'PCV primary dose 2.' },
  { govVaccineId: 'nis_mr_1', vaccineName: 'MR-1 (Measles-Rubella)', doseNumber: 'Dose 1', recommendedAgeLabel: '9–12 Months', offsetType: 'months', offsetValue: 9, notes: '9 completed months.' },
  { govVaccineId: 'nis_fipv_3', vaccineName: 'fIPV-3 (Fractional IPV)', doseNumber: 'Dose 3', recommendedAgeLabel: '9–12 Months', offsetType: 'months', offsetValue: 9, notes: 'Fractional IPV dose 3.' },
  { govVaccineId: 'nis_pcv_b', vaccineName: 'PCV-Booster', doseNumber: 'Booster', recommendedAgeLabel: '9–12 Months', offsetType: 'months', offsetValue: 9, notes: 'PCV booster.' },
  { govVaccineId: 'nis_vit_a_1', vaccineName: 'Vitamin A (Dose 1 - 1 lakh IU)', doseNumber: 'Dose 1', recommendedAgeLabel: '9 Months', offsetType: 'months', offsetValue: 9, notes: 'With MR-1 at 9 months.' },
  { govVaccineId: 'nis_je_1', vaccineName: 'JE-1 (Japanese Encephalitis)', doseNumber: 'Dose 1', recommendedAgeLabel: '9–12 Months', offsetType: 'months', offsetValue: 9, maharashtraEndemicOnly: true, notes: 'Maharashtra UIP endemic districts.' },
  { govVaccineId: 'nis_mr_2', vaccineName: 'MR-2 (Measles-Rubella)', doseNumber: 'Dose 2', recommendedAgeLabel: '16–24 Months', offsetType: 'months', offsetValue: 16, notes: 'Second MR dose.' },
  { govVaccineId: 'nis_dpt_b1', vaccineName: 'DPT Booster-1', doseNumber: 'Booster 1', recommendedAgeLabel: '16–24 Months', offsetType: 'months', offsetValue: 16, notes: 'First DPT booster.' },
  { govVaccineId: 'nis_opv_b', vaccineName: 'bOPV-Booster', doseNumber: 'Booster', recommendedAgeLabel: '16–24 Months', offsetType: 'months', offsetValue: 16, notes: 'Oral polio booster.' },
  { govVaccineId: 'nis_vit_a_2', vaccineName: 'Vitamin A (Dose 2 - 2 lakh IU)', doseNumber: 'Dose 2', recommendedAgeLabel: '16–18 Months', offsetType: 'months', offsetValue: 16, notes: '2 lakh IU oral syrup.' },
  { govVaccineId: 'nis_je_2', vaccineName: 'JE-2 (Japanese Encephalitis)', doseNumber: 'Dose 2', recommendedAgeLabel: '16–24 Months', offsetType: 'months', offsetValue: 16, maharashtraEndemicOnly: true, notes: 'Maharashtra UIP endemic districts.' },
  { govVaccineId: 'nis_vit_a_3', vaccineName: 'Vitamin A (Dose 3 - 2 lakh IU)', doseNumber: 'Dose 3', recommendedAgeLabel: '24 Months (2 Yrs)', offsetType: 'months', offsetValue: 24, notes: '6-monthly Vitamin A oral dose.' },
  { govVaccineId: 'nis_vit_a_4', vaccineName: 'Vitamin A (Dose 4 - 2 lakh IU)', doseNumber: 'Dose 4', recommendedAgeLabel: '30 Months (2.5 Yrs)', offsetType: 'months', offsetValue: 30, notes: '6-monthly Vitamin A oral dose.' },
  { govVaccineId: 'nis_vit_a_5', vaccineName: 'Vitamin A (Dose 5 - 2 lakh IU)', doseNumber: 'Dose 5', recommendedAgeLabel: '36 Months (3 Yrs)', offsetType: 'months', offsetValue: 36, notes: '6-monthly Vitamin A oral dose.' },
  { govVaccineId: 'nis_vit_a_6', vaccineName: 'Vitamin A (Dose 6 - 2 lakh IU)', doseNumber: 'Dose 6', recommendedAgeLabel: '42 Months (3.5 Yrs)', offsetType: 'months', offsetValue: 42, notes: '6-monthly Vitamin A oral dose.' },
  { govVaccineId: 'nis_vit_a_7', vaccineName: 'Vitamin A (Dose 7 - 2 lakh IU)', doseNumber: 'Dose 7', recommendedAgeLabel: '48 Months (4 Yrs)', offsetType: 'months', offsetValue: 48, notes: '6-monthly Vitamin A oral dose.' },
  { govVaccineId: 'nis_vit_a_8', vaccineName: 'Vitamin A (Dose 8 - 2 lakh IU)', doseNumber: 'Dose 8', recommendedAgeLabel: '54 Months (4.5 Yrs)', offsetType: 'months', offsetValue: 54, notes: '6-monthly Vitamin A oral dose.' },
  { govVaccineId: 'nis_vit_a_9', vaccineName: 'Vitamin A (Dose 9 - 2 lakh IU)', doseNumber: 'Dose 9', recommendedAgeLabel: '60 Months (5 Yrs)', offsetType: 'months', offsetValue: 60, notes: 'Final Vitamin A dose at 5 years.' },
  { govVaccineId: 'nis_dpt_b2', vaccineName: 'DPT Booster-2', doseNumber: 'Booster 2', recommendedAgeLabel: '5–6 Years', offsetType: 'years', offsetValue: 5, notes: 'Second DPT booster.' },
  { govVaccineId: 'nis_td_10', vaccineName: 'Td (Tetanus & adult Diphtheria)', doseNumber: '10 Years', recommendedAgeLabel: '10 Years', offsetType: 'years', offsetValue: 10, notes: 'Adolescent Td dose.' },
  { govVaccineId: 'nis_td_16', vaccineName: 'Td (Tetanus & adult Diphtheria)', doseNumber: '16 Years', recommendedAgeLabel: '16 Years', offsetType: 'years', offsetValue: 16, notes: 'Adolescent Td dose.' },
];

export function computeDueDateFromDob(dob: string, tpl: GovVaccineTemplate): string {
  switch (tpl.offsetType) {
    case 'days': return addDays(dob, tpl.offsetValue);
    case 'weeks': return addWeeks(dob, tpl.offsetValue);
    case 'months': return addMonthsClamped(dob, tpl.offsetValue);
    case 'years': return addMonthsClamped(dob, tpl.offsetValue * 12);
  }
}

export function classifyVaccineStatus(
  recommendedDate: string,
  actualDate: string | null,
  referenceDate = getTodayIstDate()
): 'completed' | 'due' | 'upcoming' | 'missed' {
  if (actualDate) return 'completed';
  const delta = diffDays(referenceDate, recommendedDate);
  if (delta < -14) return 'missed';
  if (delta <= 7) return 'due';
  return 'upcoming';
}

export const WHO_GROWTH_REFERENCE = [
  { month: 0, weightMedianBoys: 3.3, weightMinus2Boys: 2.5, weightPlus2Boys: 4.4, weightMedianGirls: 3.2, weightMinus2Girls: 2.4, weightPlus2Girls: 4.2, heightMedianBoys: 49.9, heightMinus2Boys: 46.1, heightPlus2Boys: 53.7, heightMedianGirls: 49.1, heightMinus2Girls: 45.4, heightPlus2Girls: 52.9 },
  { month: 3, weightMedianBoys: 6.4, weightMinus2Boys: 5.0, weightPlus2Boys: 8.0, weightMedianGirls: 5.8, weightMinus2Girls: 4.5, weightPlus2Girls: 7.5, heightMedianBoys: 61.4, heightMinus2Boys: 57.3, heightPlus2Boys: 65.5, heightMedianGirls: 59.8, heightMinus2Girls: 55.6, heightPlus2Girls: 64.0 },
  { month: 6, weightMedianBoys: 7.9, weightMinus2Boys: 6.4, weightPlus2Boys: 9.8, weightMedianGirls: 7.3, weightMinus2Girls: 5.7, weightPlus2Girls: 9.3, heightMedianBoys: 67.6, heightMinus2Boys: 63.3, heightPlus2Boys: 71.9, heightMedianGirls: 65.7, heightMinus2Girls: 61.2, heightPlus2Girls: 70.3 },
  { month: 9, weightMedianBoys: 8.9, weightMinus2Boys: 7.1, weightPlus2Boys: 11.0, weightMedianGirls: 8.2, weightMinus2Girls: 6.5, weightPlus2Girls: 10.5, heightMedianBoys: 72.0, heightMinus2Boys: 67.5, heightPlus2Boys: 76.5, heightMedianGirls: 70.1, heightMinus2Girls: 65.3, heightPlus2Girls: 75.0 },
  { month: 12, weightMedianBoys: 9.6, weightMinus2Boys: 7.7, weightPlus2Boys: 12.0, weightMedianGirls: 8.9, weightMinus2Girls: 7.0, weightPlus2Girls: 11.5, heightMedianBoys: 75.7, heightMinus2Boys: 71.0, heightPlus2Boys: 80.5, heightMedianGirls: 74.0, heightMinus2Girls: 68.9, heightPlus2Girls: 79.2 },
  { month: 18, weightMedianBoys: 10.9, weightMinus2Boys: 8.8, weightPlus2Boys: 13.7, weightMedianGirls: 10.2, weightMinus2Girls: 8.1, weightPlus2Girls: 13.2, heightMedianBoys: 82.3, heightMinus2Boys: 76.9, heightPlus2Boys: 87.7, heightMedianGirls: 80.7, heightMinus2Girls: 74.9, heightPlus2Girls: 86.5 },
  { month: 24, weightMedianBoys: 12.2, weightMinus2Boys: 9.7, weightPlus2Boys: 15.3, weightMedianGirls: 11.5, weightMinus2Girls: 9.0, weightPlus2Girls: 14.8, heightMedianBoys: 87.8, heightMinus2Boys: 81.7, heightPlus2Boys: 93.9, heightMedianGirls: 86.4, heightMinus2Girls: 80.0, heightPlus2Girls: 92.9 },
  { month: 36, weightMedianBoys: 14.3, weightMinus2Boys: 11.3, weightPlus2Boys: 18.3, weightMedianGirls: 13.9, weightMinus2Girls: 10.8, weightPlus2Girls: 18.1, heightMedianBoys: 96.1, heightMinus2Boys: 88.7, heightPlus2Boys: 103.5, heightMedianGirls: 95.1, heightMinus2Girls: 87.4, heightPlus2Girls: 102.7 },
  { month: 48, weightMedianBoys: 16.3, weightMinus2Boys: 12.7, weightPlus2Boys: 21.2, weightMedianGirls: 16.1, weightMinus2Girls: 12.3, weightPlus2Girls: 21.5, heightMedianBoys: 103.3, heightMinus2Boys: 94.9, heightPlus2Boys: 111.7, heightMedianGirls: 102.7, heightMinus2Girls: 94.1, heightPlus2Girls: 111.3 },
  { month: 60, weightMedianBoys: 18.3, weightMinus2Boys: 14.1, weightPlus2Boys: 24.2, weightMedianGirls: 18.2, weightMinus2Girls: 13.7, weightPlus2Girls: 24.9, heightMedianBoys: 110.0, heightMinus2Boys: 100.7, heightPlus2Boys: 119.2, heightMedianGirls: 109.4, heightMinus2Girls: 99.9, heightPlus2Girls: 118.9 },
];

export const DEVELOPMENTAL_MILESTONES_INFO = [
  { ageRange: '0–3 Months', items: ['Social smile', 'Follows faces/objects', 'Lifts head briefly on tummy'] },
  { ageRange: '4–6 Months', items: ['Rolls over', 'Reaches for toys', 'Babbles vowel sounds'] },
  { ageRange: '7–9 Months', items: ['Sits without support', 'Transfers objects hand to hand', 'Responds to name'] },
  { ageRange: '10–12 Months', items: ['Stands with support', 'Pincer grasp', 'Says 1–2 simple words (mama/dada)'] },
  { ageRange: '13–18 Months', items: ['Walks independently', 'Drinks from cup', 'Points to show interest'] },
  { ageRange: '19–24 Months', items: ['Runs & kicks ball', '2-word phrases', 'Follows simple 2-step instructions'] },
  { ageRange: '2–5 Years', items: ['Speaks in sentences', 'Jumps/climbs', 'Plays cooperatively with peers'] },
];
