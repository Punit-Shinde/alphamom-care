import { INPUT_LIMITS, quantityOf } from '@shared/inputRules';
import type { MedicineDraftData, PendingDraft } from './draftTypes';

/** The body the medicines API takes for one Alphi medicine card. */
export function medicineBodyFromDraft(m: MedicineDraftData) {
  return {
    medicineName: m.medicineName.trim(),
    strength: m.strengthUnknown ? "Don't know" : m.strength.trim() || "Don't know",
    form: m.form,
    quantityValue: m.quantityValue || '1',
    quantityUnit: m.quantityUnit || m.form,
    startDate: m.startDate,
    endDate: m.endDate,
    foodInstruction: m.foodInstruction,
    frequencyType: m.frequencyType,
    frequencyConfig: m.frequencyType === 'custom_alternate_day_interval' ? { intervalDays: m.frequencyConfig?.intervalDays ?? 2 } : {},
    reminderTimes: m.reminderTimes,
    routeOfAdministration: m.routeOfAdministration || '',
    doctorName: m.doctorName || '',
    notes: m.notes || '',
    forMemberType: m.forMemberType || 'self',
    ...(m.forMemberType === 'child' && m.forMemberId ? { forMemberId: m.forMemberId, forMemberName: m.forMemberName || '' } : {}),
    ...(m.photoUri ? { photoUri: m.photoUri } : {}),
  };
}

export type MedicineDraftProblem = 'low_ocr' | 'name' | 'quantity' | 'times' | 'questions';

/** What still stops a medicine card from being saved, or null when it is ready. */
export function medicineDraftProblem(d: PendingDraft): MedicineDraftProblem | null {
  const m = d.medicine;
  if (!m) return 'name';
  if (d.warnings?.includes('low_ocr')) return 'low_ocr';
  if (!m.medicineName.trim()) return 'name';
  // A quantity read off a prescription that is not a number is flagged here, so it is corrected or
  // skipped on its own card instead of making the save of every scanned medicine fail
  const q = quantityOf(m.quantityValue || '1');
  if (q === null || !Number.isFinite(q) || q <= 0 || q > INPUT_LIMITS.medicineQuantityMax) return 'quantity';
  if (d.asks?.length) return 'questions';
  const minTimes = m.frequencyType === 'twice_daily' ? 2 : m.frequencyType === 'three_times_daily' ? 3 : 1;
  if (m.reminderTimes.length < minTimes) return 'times';
  return null;
}

/** Medicine cards in a message that are still waiting to be saved. */
export function pendingMedicineDrafts(drafts: PendingDraft[] | undefined): PendingDraft[] {
  return (drafts ?? []).filter((d) => d.kind === 'medicine' && d.status === 'pending' && d.medicine);
}
