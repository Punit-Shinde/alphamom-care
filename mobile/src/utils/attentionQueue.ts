import { getTimeOfDaySlot, type TimeOfDaySlot } from './listOrder';

export type AttentionItem =
  | { kind: 'missed'; dose: any }
  | { kind: 'pending'; dose: any; upcoming: boolean }
  | { kind: 'vaccine'; vaccine: any };

const SLOT_ORDER: TimeOfDaySlot[] = ['morning', 'afternoon', 'evening', 'night'];

/**
 * The cards of Home's "Needs attention today", one thing per card, most urgent first:
 * missed doses, then today's doses that are due by now (this time of day or earlier, so the
 * morning shows morning medicines), then vaccines due. With nothing due yet, the next dose of
 * the day shows, marked as upcoming. Later doses stay in the full list behind the arrow.
 */
export function attentionQueue(
  pending: any[],
  missed: any[],
  vaccines: any[],
  nowHHMM: string
): AttentionItem[] {
  const nowSlot = SLOT_ORDER.indexOf(getTimeOfDaySlot(nowHHMM));
  const byTime = (a: any, b: any) => String(a.scheduledTime || '').localeCompare(String(b.scheduledTime || ''));
  const sorted = [...pending].sort(byTime);
  const dueNow = sorted.filter(
    (d) => String(d.scheduledTime || '') <= nowHHMM || SLOT_ORDER.indexOf(getTimeOfDaySlot(d.scheduledTime)) <= nowSlot
  );
  const items: AttentionItem[] = [
    ...missed.map((dose) => ({ kind: 'missed' as const, dose })),
    ...dueNow.map((dose) => ({ kind: 'pending' as const, dose, upcoming: false })),
  ];
  if (dueNow.length === 0 && sorted.length > 0) items.push({ kind: 'pending', dose: sorted[0], upcoming: true });
  for (const v of vaccines) {
    if (v.status === 'due' || v.status === 'missed') items.push({ kind: 'vaccine', vaccine: v });
  }
  return items;
}
