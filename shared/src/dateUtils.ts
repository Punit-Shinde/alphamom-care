export function parseDateOnly(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    throw new Error(`Invalid YYYY-MM-DD date: ${dateStr}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month, day));
}

export function formatDateOnly(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, days: number): string {
  const dt = parseDateOnly(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatDateOnly(dt);
}

export function addWeeks(dateStr: string, weeks: number): string {
  return addDays(dateStr, weeks * 7);
}

export function addMonthsClamped(dateStr: string, months: number, targetDay?: number): string {
  const dt = parseDateOnly(dateStr);
  const year = dt.getUTCFullYear();
  const month = dt.getUTCMonth() + months;
  const desiredDay = targetDay ?? dt.getUTCDate();
  const firstOfTarget = new Date(Date.UTC(year, month, 1));
  const lastDayOfTarget = new Date(Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth() + 1, 0)).getUTCDate();
  const clamped = Math.min(desiredDay, lastDayOfTarget);
  return formatDateOnly(new Date(Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth(), clamped)));
}

export function diffDays(fromDateStr: string, toDateStr: string): number {
  const a = parseDateOnly(fromDateStr).getTime();
  const b = parseDateOnly(toDateStr).getTime();
  return Math.round((b - a) / 86_400_000);
}

/**
 * Age from a date of birth in whole calendar months and leftover days (a birthday on the 31st
 * counts a month on the last day of shorter months). null for a future or invalid date.
 */
export function ageFromDob(dob: string, today: string): { totalDays: number; months: number; days: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || dob > today) return null;
  const birthDay = parseDateOnly(dob).getUTCDate();
  let months = 0;
  while (addMonthsClamped(dob, months + 1, birthDay) <= today) months++;
  const days = diffDays(addMonthsClamped(dob, months, birthDay), today);
  return { totalDays: diffDays(dob, today), months, days };
}

export function getDayOfWeek(dateStr: string): number {
  return parseDateOnly(dateStr).getUTCDay(); // 0 = Sunday .. 6 = Saturday
}

export function getTodayIstDate(): string {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  return formatDateOnly(new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate())));
}

export function getNowIstTime(): string {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  const hh = String(ist.getUTCHours()).padStart(2, '0');
  const mm = String(ist.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function toIstIsoTimestamp(dateStr: string, timeStr: string): string {
  return `${dateStr}T${timeStr}:00+05:30`;
}
