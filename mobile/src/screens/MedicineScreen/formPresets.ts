import { addDays } from '@shared/dateUtils';

/**
 * The quick choices of the Add / Edit Medicine form. Each tab is a group of the existing 15
 * schedules, so nothing new is saved: a tab and a chip only pick a frequency type.
 */
export type ScheduleTab = 'daily' | 'week' | 'every' | 'dates';

export const SCHEDULE_TABS: ScheduleTab[] = ['daily', 'week', 'every', 'dates'];

export const TAB_FREQUENCIES: Record<ScheduleTab, string[]> = {
  daily: ['once_daily', 'twice_daily', 'three_times_daily', 'custom_times_per_day'],
  week: ['alternate_days', 'once_a_week', 'two_times_a_week', 'custom_times_per_week'],
  every: [
    'custom_number_of_days',
    'every_21_days',
    'once_a_month',
    'custom_times_per_month',
    'custom_alternate_day_interval',
    'custom_interval_based',
  ],
  dates: ['custom_date_based'],
};

/** The tab a saved schedule belongs to. */
export function tabOfFrequency(freq: string): ScheduleTab {
  return SCHEDULE_TABS.find((tab) => TAB_FREQUENCIES[tab].includes(freq)) ?? 'daily';
}

/** The schedule a tab starts with when she switches to it. */
export const TAB_DEFAULT: Record<ScheduleTab, string> = {
  daily: 'once_daily',
  week: 'alternate_days',
  every: 'custom_number_of_days',
  dates: 'custom_date_based',
};

/** Daily 1× to 4×: the frequency and the usual times for that many doses. */
export const DAILY_COUNTS = [1, 2, 3, 4] as const;

export function dailyFrequencyFor(n: number): string {
  return n === 1 ? 'once_daily' : n === 2 ? 'twice_daily' : n === 3 ? 'three_times_daily' : 'custom_times_per_day';
}

export function defaultTimesFor(n: number): string[] {
  if (n <= 1) return ['09:00'];
  if (n === 2) return ['09:00', '21:00'];
  if (n === 3) return ['08:00', '14:00', '20:00'];
  return ['08:00', '12:00', '16:00', '20:00'];
}

/** The 1× to 4× chip that is on for a daily schedule (custom with 4 or more times shows 4×). */
export function dailyCountOf(freq: string, times: string[]): number | null {
  if (freq === 'once_daily') return 1;
  if (freq === 'twice_daily') return 2;
  if (freq === 'three_times_daily') return 3;
  if (freq === 'custom_times_per_day') return times.length >= 4 ? 4 : times.length || null;
  return null;
}

/** Start: today, tomorrow, or a date she picks. */
export type StartChoice = 'today' | 'tomorrow' | 'pick';

export function startChoiceOf(startDate: string, today: string): StartChoice {
  if (startDate === today) return 'today';
  if (startDate === addDays(today, 1)) return 'tomorrow';
  return 'pick';
}

/** Course length: a number of days (end date = start + days - 1), or ongoing. */
export const COURSE_LENGTHS = [5, 7, 15, 30] as const;

/**
 * "Ongoing" is saved with an end date a year ahead that renews itself (see the phone data
 * layer), so every part of the app that needs an end date still has one.
 */
export const ONGOING_DAYS = 365;

export function endDateFor(startDate: string, days: number): string {
  return addDays(startDate, days - 1);
}

/** The course-length chip matching the dates, if any. */
export function courseLengthOf(startDate: string, endDate: string): number | null {
  return COURSE_LENGTHS.find((n) => endDate === endDateFor(startDate, n)) ?? null;
}

/** Common medicines offered as one-tap names when she has none of her own yet. */
export const COMMON_NAMES: Record<'self' | 'child', string[]> = {
  self: ['Folic Acid', 'Iron', 'Calcium', 'Progesterone', 'Paracetamol'],
  child: ['Paracetamol', 'Vitamin D3', 'Iron', 'ORS', 'Zinc'],
};

/** Up to 6 names: her own recent medicines for this person first, then common ones. */
export function nameSuggestions(
  medicines: { medicineName: string; forMemberType?: string; forMemberId?: string; updatedAt?: string }[],
  who: 'self' | 'child',
  childId = ''
): string[] {
  const own = [...medicines]
    .filter((m) => (who === 'child' ? m.forMemberType === 'child' && (!childId || m.forMemberId === childId) : m.forMemberType !== 'child'))
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    .map((m) => m.medicineName.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const n of [...own, ...COMMON_NAMES[who]]) {
    const key = n.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(n);
    if (out.length >= 6) break;
  }
  return out;
}

/** How much one tap of + or - changes the amount: half a tablet, half a ml, otherwise one. */
export function quantityStep(form: string): number {
  return form === 'Tablet' || form === 'Syrup' || form === 'Powder' ? 0.5 : 1;
}
