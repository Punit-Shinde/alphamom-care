import { getTodayIstDate } from '../offline/dateUtils';

// Lists shown with CollapsibleList only show their first items, so the most relevant must come first.

/** Upcoming scheduled appointments (soonest first), then past or closed ones (most recent first). */
export function upcomingAppointmentsFirst<T extends { appointmentDate: string; appointmentTime?: string; status?: string }>(
  items: T[]
): T[] {
  const today = getTodayIstDate();
  const key = (a: T) => `${a.appointmentDate}${a.appointmentTime || ''}`;
  const isUpcoming = (a: T) => a.appointmentDate >= today && (a.status ?? 'scheduled') === 'scheduled';
  const upcoming = items.filter(isUpcoming).sort((a, b) => key(a).localeCompare(key(b)));
  const rest = items.filter((a) => !isUpcoming(a)).sort((a, b) => key(b).localeCompare(key(a)));
  return [...upcoming, ...rest];
}

/** Doses still to act on (pending or snoozed) first, keeping their time order. */
export function actionableDosesFirst<T extends { status: string }>(items: T[]): T[] {
  const open = (d: T) => d.status === 'pending' || d.status === 'snoozed';
  return [...items.filter(open), ...items.filter((d) => !open(d))];
}

/** Vaccines not yet given (missed, due, upcoming) first, keeping their date order; completed last. */
export function pendingVaccinesFirst<T extends { status: string }>(items: T[]): T[] {
  return [...items.filter((v) => v.status !== 'completed'), ...items.filter((v) => v.status === 'completed')];
}

/** Records stored oldest first, shown newest first. */
export function newestFirst<T>(items: T[]): T[] {
  return [...items].reverse();
}

/** Calendar months (YYYY-MM keys) from the current month onward, then earlier months, most recent first. */
export function currentMonthFirst<T>(entries: Array<[string, T]>): Array<[string, T]> {
  const ym = getTodayIstDate().slice(0, 7);
  const ahead = entries.filter(([k]) => k >= ym).sort(([a], [b]) => a.localeCompare(b));
  const before = entries.filter(([k]) => k < ym).sort(([a], [b]) => b.localeCompare(a));
  return [...ahead, ...before];
}

export type TimeOfDaySlot = 'morning' | 'afternoon' | 'evening' | 'night';
export type DetailedTimeTag = 'morning' | 'afternoon' | 'evening' | 'night' | 'bedtime';

export function getTimeOfDaySlot(hhmm?: string | null): TimeOfDaySlot {
  const hour = Number(String(hhmm || '08:00').split(':')[0]);
  if (Number.isNaN(hour)) return 'morning';
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export function getDetailedTimeTag(hhmm?: string | null): DetailedTimeTag {
  const hour = Number(String(hhmm || '08:00').split(':')[0]);
  if (Number.isNaN(hour)) return 'morning';
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 20) return 'evening';
  if (hour >= 20 && hour < 22) return 'night';
  return 'bedtime';
}

export function groupDosesByTimeOfDay<T extends { scheduledTime?: string | null }>(
  doses: T[]
): Array<{ slot: TimeOfDaySlot; items: T[] }> {
  const buckets: Record<TimeOfDaySlot, T[]> = {
    morning: [],
    afternoon: [],
    evening: [],
    night: [],
  };
  for (const d of doses) {
    buckets[getTimeOfDaySlot(d.scheduledTime)].push(d);
  }
  const order: TimeOfDaySlot[] = ['morning', 'afternoon', 'evening', 'night'];
  return order.filter((s) => buckets[s].length > 0).map((slot) => ({ slot, items: buckets[slot] }));
}
