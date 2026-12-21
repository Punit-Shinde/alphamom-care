/**
 * Medicine schedule rules shared by the server and the app's offline mode: allowed frequencies,
 * validation, and which dates and times a schedule produces.
 */
import {
  addDays,
  diffDays,
  formatDateOnly,
  getDayOfWeek,
  parseDateOnly,
  toIstIsoTimestamp,
} from './dateUtils.js';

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

export const ALLOWED_FOOD_INSTRUCTIONS = [
  'before_food',
  'after_food',
  'no_instruction',
] as const;

export type FoodInstruction = (typeof ALLOWED_FOOD_INSTRUCTIONS)[number];

/** Simple, everyday routes of administration (avoiding clinical or awkward wording). */
export const ALLOWED_ROUTES_OF_ADMINISTRATION = [
  'by_mouth',
  'dissolve',
  'injection',
  'skin_apply',
  'eye_ear_nose_drops',
  'inhaler_spray',
  'vaginal',
  'rectal',
  'other',
] as const;

/**
 * Older records may hold 'internal_insert' (vaginal and rectal were one choice) or, for
 * "Other way", the text the user typed. Both still display; neither is offered as a new choice.
 */
export const LEGACY_ROUTES_OF_ADMINISTRATION = ['internal_insert'] as const;

export type RouteOfAdministration = (typeof ALLOWED_ROUTES_OF_ADMINISTRATION)[number];

/** Minutes after a scheduled dose time when an unconfirmed pending dose is automatically marked missed. */
export const MISSED_DOSE_OVERDUE_MINUTES = 120;

export interface FrequencyConfig {
  weekdays?: number[]; // 0 (Sun) - 6 (Sat)
  intervalDays?: number;
  intervalHours?: number;
  monthDays?: number[]; // 1 - 31
  customDates?: string[]; // YYYY-MM-DD
  activeDays?: number; // e.g., 21 days active
  restDays?: number; // e.g., 7 days off
}

export interface MedicineScheduleInput {
  startDate: string;
  endDate: string;
  frequencyType: FrequencyType;
  frequencyConfig: FrequencyConfig;
  reminderTimes: string[]; // ['08:00', '20:00']
}

export interface ScheduledOccurrence {
  scheduledDate: string;
  scheduledTime: string;
  scheduledAt: string;
}

/** Upper bound on reminder times per medicine: each one becomes a dose row per day. */
export const MAX_REMINDER_TIMES = 12;

export function validateFrequencyAndTimes(input: MedicineScheduleInput): void {
  if (!ALLOWED_FREQUENCY_TYPES.includes(input.frequencyType)) {
    throw new Error(`Unsupported frequency type: ${String(input.frequencyType)}`);
  }
  if (diffDays(input.startDate, input.endDate) < 0) {
    throw new Error('End date must be on or after start date.');
  }
  if (!input.reminderTimes.length) {
    throw new Error('At least one reminder time is required.');
  }
  if (input.reminderTimes.length > MAX_REMINDER_TIMES) {
    throw new Error(`At most ${MAX_REMINDER_TIMES} reminder times are allowed.`);
  }
  for (const t of input.reminderTimes) {
    if (!/^\d{2}:\d{2}$/.test(t)) {
      throw new Error(`Invalid time format (${t}). Expected HH:MM.`);
    }
    const [hh, mm] = t.split(':').map(Number);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
      throw new Error(`Invalid time value (${t}).`);
    }
  }
  if (input.frequencyType === 'twice_daily' && input.reminderTimes.length < 2) {
    throw new Error('Twice Daily requires 2 reminder times.');
  }
  if (input.frequencyType === 'three_times_daily' && input.reminderTimes.length < 3) {
    throw new Error('Three Times Daily requires 3 reminder times.');
  }
  if (input.frequencyType === 'two_times_a_week') {
    const days = input.frequencyConfig.weekdays || [];
    if (days.length !== 2) {
      throw new Error('Two Times a Week requires selecting 2 weekdays.');
    }
  }
  if (input.frequencyType === 'custom_times_per_week') {
    const days = input.frequencyConfig.weekdays || [];
    if (!days.length) {
      throw new Error('Custom Times Per Week requires selecting at least 1 weekday.');
    }
  }
  if (input.frequencyType === 'custom_alternate_day_interval' || input.frequencyType === 'custom_number_of_days') {
    const interval = Number(input.frequencyConfig.intervalDays || 0);
    if (!Number.isInteger(interval) || interval < 2) {
      throw new Error('Custom day interval must be an integer >= 2.');
    }
  }
  if (input.frequencyType === 'custom_times_per_month') {
    const mDays = input.frequencyConfig.monthDays || [];
    if (!mDays.length || mDays.some((d) => d < 1 || d > 31)) {
      throw new Error('Custom Times Per Month requires valid days between 1 and 31.');
    }
  }
  if (input.frequencyType === 'custom_date_based') {
    const dates = input.frequencyConfig.customDates || [];
    if (!dates.length) {
      throw new Error('Custom Date-Based Schedule requires at least one date.');
    }
  }
}

export function generateScheduledOccurrences(
  input: MedicineScheduleInput,
  fromDateOverride?: string,
  maxDaysHorizon = 120
): ScheduledOccurrence[] {
  validateFrequencyAndTimes(input);

  const effectiveStart =
    fromDateOverride && diffDays(input.startDate, fromDateOverride) > 0
      ? fromDateOverride
      : input.startDate;

  if (diffDays(effectiveStart, input.endDate) < 0) {
    return [];
  }

  const horizonEnd = addDays(effectiveStart, maxDaysHorizon);
  const effectiveEnd =
    diffDays(input.endDate, horizonEnd) < 0 ? horizonEnd : input.endDate;

  const times = [...new Set(input.reminderTimes)].sort();
  const occurrences: ScheduledOccurrence[] = [];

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
      case 'custom_times_per_week': {
        const chosen = input.frequencyConfig.weekdays || [];
        match = chosen.includes(dow);
        break;
      }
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
        const effectiveDom = Math.min(target, lastDom);
        match = dom === effectiveDom;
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
          const pos = daysSinceOrigin % cycle;
          match = pos < input.frequencyConfig.activeDays;
        } else {
          const n = Math.max(1, Number(input.frequencyConfig.intervalDays || 1));
          match = daysSinceOrigin % n === 0;
        }
        break;
      }
    }

    if (match) {
      for (const t of times) {
        occurrences.push({
          scheduledDate: currentDate,
          scheduledTime: t,
          scheduledAt: toIstIsoTimestamp(currentDate, t),
        });
      }
    }
  }

  return occurrences;
}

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

export const MISSED_DOSE_SAFETY_MESSAGE =
  'Missed dose recorded. Do NOT take an additional or double dose. Follow your Registered Medical Practitioner (RMP) instructions.';
