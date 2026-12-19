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
    frequencyConfig: {},
    reminderTimes: m.reminderTimes,
    routeOfAdministration: m.routeOfAdministration || '',
    doctorName: m.doctorName || '',
    notes: m.notes || '',
    forMemberType: m.forMemberType || 'self',
  };
}

export type MedicineDraftProblem = 'low_ocr' | 'name' | 'times' | 'questions';

/** What still stops a medicine card from being saved, or null when it is ready. */
export function medicineDraftProblem(d: PendingDraft): MedicineDraftProblem | null {
  const m = d.medicine;
  if (!m) return 'name';
  if (d.warnings?.includes('low_ocr')) return 'low_ocr';
  if (!m.medicineName.trim()) return 'name';
  if (d.asks?.length) return 'questions';
  const minTimes = m.frequencyType === 'twice_daily' ? 2 : m.frequencyType === 'three_times_daily' ? 3 : 1;
  if (m.reminderTimes.length < minTimes) return 'times';
  return null;
}

/** Medicine cards in a message that are still waiting to be saved. */
export function pendingMedicineDrafts(drafts: PendingDraft[] | undefined): PendingDraft[] {
  return (drafts ?? []).filter((d) => d.kind === 'medicine' && d.status === 'pending' && d.medicine);
}
