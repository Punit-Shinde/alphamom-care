import { getNowIstTime } from '@shared/dateUtils';
import { generateScheduledOccurrences, type FrequencyType } from '@shared/medicineSchedule';
import { apiRequest } from '../../api/client';
import { makeId } from '../../offline/ids';
import type { DemoCtx } from './ctx';

export type DemoMedicine = {
  medicineName: string;
  brandName: string;
  category: string;
  strength: string;
  form: string;
  customForm?: string;
  quantityValue: string;
  quantityUnit: string;
  foodInstruction: 'before_food' | 'after_food' | 'no_instruction';
  frequencyType: FrequencyType;
  frequencyConfig?: Record<string, unknown>;
  reminderTimes: string[];
  journeyContext: string;
  start: number;
  end: number;
  doctorName: string;
  notes?: string;
  pause?: boolean;
};

/** Every schedule type, form, food instruction and journey; active, paused and completed. */
export function allDemoMedicines(ctx: DemoCtx): DemoMedicine[] {
  const { d } = ctx;
  return [
    { medicineName: 'Folic Acid', brandName: 'Folvite', category: 'Supplement', strength: '5 mg', form: 'Tablet', quantityValue: '1', quantityUnit: 'Tablet', foodInstruction: 'after_food', frequencyType: 'once_daily', reminderTimes: ['08:00'], journeyContext: 'pre_pregnancy', start: -45, end: 60, doctorName: 'Dr. Meera Joshi' },
    { medicineName: 'Iron + Folic Acid', brandName: 'Autrin', category: 'Supplement', strength: '100 mg', form: 'Capsule', quantityValue: '1', quantityUnit: 'Capsule', foodInstruction: 'after_food', frequencyType: 'twice_daily', reminderTimes: ['09:00', '21:00'], journeyContext: 'pregnancy', start: -30, end: 90, doctorName: 'Dr. Meera Joshi' },
    { medicineName: 'Calcium + Vitamin D3', brandName: 'Shelcal', category: 'Supplement', strength: '500 mg', form: 'Tablet', quantityValue: '1', quantityUnit: 'Tablet', foodInstruction: 'after_food', frequencyType: 'three_times_daily', reminderTimes: ['08:30', '14:00', '20:30'], journeyContext: 'pregnancy', start: -30, end: 90, doctorName: 'Dr. Meera Joshi' },
    { medicineName: 'Progesterone', brandName: 'Susten 200', category: 'Hormone', strength: '200 mg', form: 'Other', customForm: 'Vaginal pessary', quantityValue: '1', quantityUnit: 'Pessary', foodInstruction: 'no_instruction', frequencyType: 'custom_times_per_day', reminderTimes: ['07:00', '15:00', '23:00'], journeyContext: 'post_transfer', start: -20, end: 40, doctorName: 'Dr. Kavita Deshmukh', notes: 'Continue until the 12 week scan' },
    { medicineName: 'Vitamin D3', brandName: 'Uprise-D3 60K', category: 'Vitamin', strength: '60000 IU', form: 'Sachet', quantityValue: '1', quantityUnit: 'Sachet', foodInstruction: 'after_food', frequencyType: 'once_a_week', frequencyConfig: { weekdays: [0] }, reminderTimes: ['10:00'], journeyContext: 'general', start: -60, end: 60, doctorName: 'Dr. Anita Rao' },
    { medicineName: 'Omega-3 DHA', brandName: 'Maxirich DHA', category: 'Supplement', strength: '200 mg', form: 'Capsule', quantityValue: '1', quantityUnit: 'Capsule', foodInstruction: 'after_food', frequencyType: 'two_times_a_week', frequencyConfig: { weekdays: [1, 4] }, reminderTimes: ['13:30'], journeyContext: 'pre_pregnancy', start: -40, end: 50, doctorName: 'Dr. Meera Joshi' },
    { medicineName: 'Probiotic drops', brandName: 'Bifilac', category: 'Probiotic', strength: '5 drops', form: 'Drops', quantityValue: '5', quantityUnit: 'Drops', foodInstruction: 'no_instruction', frequencyType: 'custom_times_per_week', frequencyConfig: { weekdays: [1, 3, 5] }, reminderTimes: ['11:00'], journeyContext: 'child_care', start: -25, end: 20, doctorName: 'Dr. Rahul Kulkarni' },
    { medicineName: 'Aspirin', brandName: 'Ecosprin', category: 'Blood thinner', strength: '75 mg', form: 'Tablet', quantityValue: '1', quantityUnit: 'Tablet', foodInstruction: 'after_food', frequencyType: 'alternate_days', reminderTimes: ['20:00'], journeyContext: 'ivf', start: -30, end: 60, doctorName: 'Dr. Kavita Deshmukh', pause: true },
    { medicineName: 'Vitamin B12', brandName: 'Nurokind', category: 'Vitamin', strength: '1500 mcg', form: 'Tablet', quantityValue: '1', quantityUnit: 'Tablet', foodInstruction: 'after_food', frequencyType: 'custom_alternate_day_interval', frequencyConfig: { intervalDays: 3 }, reminderTimes: ['09:30'], journeyContext: 'general', start: -30, end: 60, doctorName: 'Dr. Anita Rao' },
    { medicineName: 'Iron sucrose infusion', brandName: 'Orofer-S', category: 'Iron', strength: '100 mg', form: 'Injection', quantityValue: '1', quantityUnit: 'Vial', foodInstruction: 'no_instruction', frequencyType: 'every_21_days', reminderTimes: ['11:00'], journeyContext: 'pregnancy', start: -50, end: 60, doctorName: 'Dr. Meera Joshi', notes: 'At the day care unit' },
    { medicineName: 'Zinc syrup', brandName: 'Zincovit', category: 'Supplement', strength: '5 ml', form: 'Syrup', quantityValue: '5', quantityUnit: 'ml', foodInstruction: 'after_food', frequencyType: 'custom_number_of_days', frequencyConfig: { intervalDays: 5 }, reminderTimes: ['18:30'], journeyContext: 'child_care', start: -30, end: 30, doctorName: 'Dr. Rahul Kulkarni' },
    { medicineName: 'Vitamin B12 injection', brandName: 'Methycobal', category: 'Vitamin', strength: '500 mcg', form: 'Injection', quantityValue: '1', quantityUnit: 'Ampoule', foodInstruction: 'no_instruction', frequencyType: 'once_a_month', frequencyConfig: { monthDays: [10] }, reminderTimes: ['12:00'], journeyContext: 'general', start: -70, end: 120, doctorName: 'Dr. Anita Rao', pause: true },
    { medicineName: 'Protein powder', brandName: 'Prohance Mom', category: 'Nutrition', strength: '2 scoops', form: 'Powder', quantityValue: '2', quantityUnit: 'Scoops', foodInstruction: 'before_food', frequencyType: 'custom_times_per_month', frequencyConfig: { monthDays: [1, 15] }, reminderTimes: ['07:30'], journeyContext: 'pregnancy', start: -60, end: 90, doctorName: 'Dr. Meera Joshi' },
    { medicineName: 'hCG trigger injection', brandName: 'Ovitrelle', category: 'Hormone', strength: '250 mcg', form: 'Injection', quantityValue: '1', quantityUnit: 'Pen', foodInstruction: 'no_instruction', frequencyType: 'custom_date_based', frequencyConfig: { customDates: [d(-20), d(-6), d(8), d(22)] }, reminderTimes: ['22:00'], journeyContext: 'iui', start: -20, end: 22, doctorName: 'Dr. Kavita Deshmukh' },
    { medicineName: 'Amoxicillin', brandName: 'Mox', category: 'Antibiotic', strength: '500 mg', form: 'Capsule', quantityValue: '1', quantityUnit: 'Capsule', foodInstruction: 'after_food', frequencyType: 'custom_interval_based', frequencyConfig: { intervalHours: 8 }, reminderTimes: ['06:00'], journeyContext: 'general', start: -3, end: 4, doctorName: 'Dr. Anita Rao', notes: 'Complete the full course' },
    { medicineName: 'Estradiol', brandName: 'Progynova', category: 'Hormone', strength: '2 mg', form: 'Tablet', quantityValue: '1', quantityUnit: 'Tablet', foodInstruction: 'after_food', frequencyType: 'custom_interval_based', frequencyConfig: { activeDays: 21, restDays: 7 }, reminderTimes: ['22:30'], journeyContext: 'ivf', start: -40, end: 60, doctorName: 'Dr. Kavita Deshmukh' },
    { medicineName: 'Doxycycline', brandName: 'Doxt', category: 'Antibiotic', strength: '100 mg', form: 'Capsule', quantityValue: '1', quantityUnit: 'Capsule', foodInstruction: 'after_food', frequencyType: 'twice_daily', reminderTimes: ['08:00', '20:00'], journeyContext: 'general', start: -70, end: -63, doctorName: 'Dr. Anita Rao' },
    { medicineName: 'Clomiphene', brandName: 'Fertomid', category: 'Ovulation', strength: '50 mg', form: 'Tablet', quantityValue: '1', quantityUnit: 'Tablet', foodInstruction: 'no_instruction', frequencyType: 'once_daily', reminderTimes: ['21:00'], journeyContext: 'iui', start: -100, end: -96, doctorName: 'Dr. Kavita Deshmukh' },
  ];
}

/** The named medicines from the full set, in its order. */
export function pickMedicines(ctx: DemoCtx, names: string[]): DemoMedicine[] {
  return allDemoMedicines(ctx).filter((m) => names.includes(m.medicineName));
}

/**
 * Adds the medicines and a month of dose history (taken, skipped, missed). The app makes doses
 * only from now on, so past history goes in through restore.
 */
export async function addMedicines(ctx: DemoCtx, medicines: DemoMedicine[]): Promise<void> {
  const { today, d } = ctx;
  ctx.step('Medicines');
  const history: any[] = [];
  const nowTime = getNowIstTime();
  let n = 0;
  for (const m of medicines) {
    const startDate = d(m.start);
    const endDate = d(m.end);
    const res = await apiRequest<{ medicine: any }>('/medicines', {
      method: 'POST',
      body: {
        medicineName: m.medicineName,
        brandName: m.brandName,
        category: m.category,
        strength: m.strength,
        form: m.form,
        customForm: m.customForm ?? '',
        quantityValue: m.quantityValue,
        quantityUnit: m.quantityUnit,
        startDate,
        endDate,
        foodInstruction: m.foodInstruction,
        frequencyType: m.frequencyType,
        frequencyConfig: m.frequencyConfig ?? {},
        reminderTimes: m.reminderTimes,
        doctorName: m.doctorName,
        notes: m.notes ?? '',
        journeyContext: m.journeyContext,
      },
    });
    const medId = res.medicine?.id;
    if (!medId) continue;
    if (m.pause) await apiRequest(`/medicines/${medId}/pause`, { method: 'POST' });

    const occurrences = generateScheduledOccurrences(
      { startDate, endDate, frequencyType: m.frequencyType, frequencyConfig: m.frequencyConfig ?? {}, reminderTimes: m.reminderTimes },
      m.end < -30 ? undefined : d(-30),
      120
    );
    for (const o of occurrences) {
      if (o.scheduledDate > today || (o.scheduledDate === today && o.scheduledTime > nowTime)) break;
      n += 1;
      // Night doses are missed more often, so the "when doses get missed" chart shows a pattern
      const night = o.scheduledTime >= '20:00';
      const status = n % 13 === 0 || (night && n % 5 === 0) ? 'missed' : n % 9 === 0 ? 'skipped' : 'taken';
      history.push({
        id: makeId(),
        medicineId: medId,
        scheduledDate: o.scheduledDate,
        scheduledTime: o.scheduledTime,
        scheduledAt: o.scheduledAt,
        status,
        actionAt: status === 'missed' ? null : new Date(new Date(o.scheduledAt).getTime() + (n % 20) * 60_000).toISOString(),
        snoozeUntil: null,
        followUpSent: status === 'missed',
        notes: '',
        createdAt: o.scheduledAt,
      });
    }
  }
  ctx.step('Medicine history');
  await apiRequest('/account/restore', { method: 'POST', body: { schemaVersion: '1.0', medicineDoses: history } });
}
