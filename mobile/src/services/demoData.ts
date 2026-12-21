import { apiRequest } from '../api/client';
import { addDays, getNowIstTime, getTodayIstDate } from '@shared/dateUtils';
import { makeId } from '../offline/ids';
import { generateScheduledOccurrences, type FrequencyType } from '@shared/medicineSchedule';
import { FAMILY_SHARING_ENABLED } from '../config/features';

type DemoMedicine = {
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

/**
 * Fills the signed-in account with sample data of every kind the app tracks, dated around today,
 * through the normal API so it works the same in offline and server mode. Each call adds a new set.
 */
export async function loadDemoData(onProgress?: (step: string) => void): Promise<void> {
  const today = getTodayIstDate();
  const step = (s: string) => onProgress?.(s);
  const d = (offset: number) => addDays(today, offset);

  // Activating pregnancy mode switches the journey: put the user's choice back at the end
  const profile = await apiRequest<{ user: any }>('/account/profile');
  const originalJourney = profile.user?.activeJourney;

  // 1. Period cycles and fertility profile
  step('Period cycles');
  const cycles = [
    { length: 29, notes: 'Mild cramps on day 1', flow: 'medium', symptoms: ['cramps', 'fatigue'] },
    { length: 28, notes: '', flow: 'low', symptoms: ['bloating'] },
    { length: 34, notes: 'Late cycle after travel', irregular: true, flow: 'medium', symptoms: ['cramps', 'headache', 'mood_swings'] },
    { length: 27, notes: '', flow: 'medium', symptoms: ['cramps', 'backache'] },
    { length: 30, notes: 'Heavy flow on day 2', flow: 'heavy', symptoms: ['cramps', 'fatigue', 'backache'] },
    { length: 28, notes: '', flow: 'low', symptoms: ['bloating', 'nausea'] },
  ];
  let start = d(-9);
  const latestPeriod = start;
  for (let i = 0; i < cycles.length; i++) {
    await apiRequest('/fertility/cycles', {
      method: 'POST',
      body: {
        startDate: start,
        endDate: addDays(start, i % 2 === 0 ? 4 : 5),
        cycleLength: cycles[i].length,
        isIrregular: Boolean(cycles[i].irregular),
        flowIntensity: cycles[i].flow,
        symptoms: cycles[i].symptoms,
        notes: cycles[i].notes,
      },
      // Loaded a second time: the same periods are already logged and are refused as duplicates
    }).catch(() => undefined);
    start = addDays(start, -cycles[i].length);
  }
  await apiRequest('/fertility/profile', {
    method: 'PUT',
    body: {
      lmpDate: latestPeriod,
      avgCycleLength: 29,
      avgPeriodDuration: 5,
      irregularCycles: false,
      notes: 'Trying to conceive since last year',
    },
  });

  // 2. Medicines: every schedule type, form, food instruction and journey; active, paused and completed
  step('Medicines');
  const medicines: DemoMedicine[] = [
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

    // The app only creates doses from now on, so past taken / skipped / missed history is added directly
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
  step('Medicine history');
  await apiRequest('/account/restore', { method: 'POST', body: { schemaVersion: '1.0', medicineDoses: history } });

  // 3. Children: a baby with full records and an older child
  step('Child profiles');
  const babyDob = d(-200);
  const baby = await apiRequest<{ child: any }>('/children', {
    method: 'POST',
    body: {
      name: 'Aarohi',
      dob: babyDob,
      gender: 'female',
      birthWeightKg: 3.0,
      birthHeightCm: 49,
      bloodGroup: 'B+',
      pediatricianName: 'Dr. Rahul Kulkarni',
      hospitalName: 'Sahyadri Hospital',
      medicalHistory: 'Mild neonatal jaundice, resolved in week 1',
      isJeEndemicDistrict: false,
    },
  });
  const sibling = await apiRequest<{ child: any }>('/children', {
    method: 'POST',
    body: {
      name: 'Vihaan',
      dob: d(-1100),
      gender: 'male',
      birthWeightKg: 3.3,
      birthHeightCm: 51,
      bloodGroup: 'O+',
      pediatricianName: 'Dr. Rahul Kulkarni',
      hospitalName: 'Sahyadri Hospital',
      medicalHistory: 'Peanut allergy',
      isJeEndemicDistrict: true,
    },
  });
  const babyId = baby.child?.id;
  const siblingId = sibling.child?.id;

  step('Growth records');
  if (babyId) {
    const growth = [
      { weightKg: 4.2, heightCm: 53.5, headCircumferenceCm: 36.5, milestones: ['Lifts head briefly'] },
      { weightKg: 5.1, heightCm: 57, headCircumferenceCm: 38.3, milestones: ['Social smile'] },
      { weightKg: 5.9, heightCm: 60, headCircumferenceCm: 39.6, milestones: ['Holds head steady'] },
      { weightKg: 6.5, heightCm: 62.4, headCircumferenceCm: 40.6, milestones: ['Rolls over'] },
      { weightKg: 7.0, heightCm: 64.5, headCircumferenceCm: 41.5, milestones: ['Reaches for toys'] },
      { weightKg: 7.4, heightCm: 66.1, headCircumferenceCm: 42.2, milestones: ['Sits with support'] },
    ];
    for (let i = 0; i < growth.length; i++) {
      await apiRequest(`/children/${babyId}/growth`, {
        method: 'POST',
        body: { recordedDate: addDays(babyDob, 30 * (i + 1)), ...growth[i], notes: i === 5 ? 'Started solids' : '' },
      });
    }
  }
  if (siblingId) {
    const growth = [
      { offset: -400, weightKg: 11.2, heightCm: 84, headCircumferenceCm: 47, milestones: ['Walks alone'] },
      { offset: -200, weightKg: 12.6, heightCm: 90, headCircumferenceCm: 48, milestones: ['Two word sentences'] },
      { offset: -15, weightKg: 13.9, heightCm: 95.5, headCircumferenceCm: 49, milestones: ['Rides a tricycle'] },
    ];
    for (const g of growth) {
      await apiRequest(`/children/${siblingId}/growth`, {
        method: 'POST',
        body: { recordedDate: d(g.offset), weightKg: g.weightKg, heightCm: g.heightCm, headCircumferenceCm: g.headCircumferenceCm, milestones: g.milestones, notes: '' },
      });
    }
  }

  // Completed, overdue and upcoming government vaccines, plus custom ones
  step('Vaccinations');
  for (const [childId, overdueDays] of [[babyId, 20], [siblingId, 3]] as const) {
    if (!childId) continue;
    const vax = await apiRequest<{ governmentSchedule: any[] }>(`/children/${childId}/vaccines`);
    for (const v of vax.governmentSchedule || []) {
      // Vaccines due in the last few weeks stay pending, so the overdue state shows too
      if (!v.recommendedDate || v.recommendedDate > d(-overdueDays)) continue;
      await apiRequest(`/children/${childId}/vaccines/${v.id}/complete`, {
        method: 'POST',
        body: {
          actualDate: addDays(v.recommendedDate, 1),
          hospitalOrClinic: 'Sahyadri Hospital',
          doctorName: 'Dr. Rahul Kulkarni',
          notes: '',
        },
      });
    }
  }
  if (babyId) {
    const custom = [
      { vaccineName: 'Rotavirus (private)', brandName: 'RotaTeq', doseNumber: 'Dose 1', recommendedAgeLabel: '6 weeks', recommendedDate: addDays(babyDob, 42), done: true },
      { vaccineName: 'Typhoid conjugate', brandName: 'Typbar-TCV', doseNumber: 'Dose 1', recommendedAgeLabel: '6 months', recommendedDate: d(-5), done: false },
      { vaccineName: 'Influenza', brandName: 'Vaxigrip Tetra', doseNumber: 'Dose 1', recommendedAgeLabel: '7 months', recommendedDate: d(20), done: false },
    ];
    for (const c of custom) {
      const res = await apiRequest<{ vaccine: any }>(`/children/${babyId}/vaccines/custom`, {
        method: 'POST',
        body: {
          vaccineName: c.vaccineName,
          brandName: c.brandName,
          doseNumber: c.doseNumber,
          recommendedAgeLabel: c.recommendedAgeLabel,
          recommendedDate: c.recommendedDate,
          reminderDate: addDays(c.recommendedDate, -2),
          hospitalOrClinic: 'Sahyadri Hospital',
          doctorName: 'Dr. Rahul Kulkarni',
          notes: '',
        },
      });
      if (c.done && res.vaccine?.id) {
        await apiRequest(`/children/${babyId}/vaccines/${res.vaccine.id}/complete`, {
          method: 'POST',
          body: { actualDate: c.recommendedDate, hospitalOrClinic: 'Sahyadri Hospital', doctorName: 'Dr. Rahul Kulkarni' },
        });
      }
    }
  }

  // 4. Fertility treatment: a finished and an ongoing IVF cycle, a finished and an upcoming IUI cycle
  step('IVF and IUI');
  await apiRequest('/ivf', {
    method: 'POST',
    body: {
      startDate: d(-160),
      clinicName: 'Nova IVF Fertility, Pune',
      doctorName: 'Dr. Kavita Deshmukh',
      stimulationStartDate: d(-158),
      stimulationPhaseNotes: 'Gonal-F 225 IU daily',
      follicleRecords: [
        { date: d(-152), summary: '8 follicles, lead 14 mm', count: '8' },
        { date: d(-149), summary: '10 follicles, lead 18 mm', count: '10' },
      ],
      ultrasoundBloodRecords: [{ date: d(-149), type: 'E2', result: '1850 pg/ml' }],
      eggRetrievalDate: d(-146),
      eggsRetrieved: 11,
      fertilizationUpdates: '8 fertilised normally (2PN)',
      embryoDevelopment: [
        { day: 'Day 3', count: '6', grade: '8-cell A' },
        { day: 'Day 5', count: '4', grade: '4AA, 4AB', notes: '3 frozen' },
      ],
      embryosFrozen: 3,
      freezingDetails: 'Vitrified on day 5, straw IDs NV-221 to NV-223',
      transferType: 'fresh',
      embryoAge: 'day5',
      embryoTransferDate: d(-141),
      embryoTransferDetails: 'Single 4AA blastocyst transferred',
      betaHcgDate: d(-130),
      betaHcgResult: 'Negative (< 5 mIU/ml)',
      status: 'completed',
    },
  });
  await apiRequest('/ivf', {
    method: 'POST',
    body: {
      startDate: d(-95),
      clinicName: 'Nova IVF Fertility, Pune',
      doctorName: 'Dr. Kavita Deshmukh',
      stimulationPhaseNotes: 'Frozen embryo cycle with estradiol priming',
      follicleRecords: [],
      ultrasoundBloodRecords: [{ date: d(-84), type: 'Endometrium', result: '9.2 mm trilaminar' }],
      embryoDevelopment: [],
      transferType: 'frozen',
      embryoAge: 'day5',
      embryoTransferDate: d(-80),
      embryoTransferDetails: 'Thawed 4AB blastocyst, 100% survival',
      betaHcgResult: 'Positive (412 mIU/ml)',
      status: 'active',
    },
  });
  await apiRequest('/iui', {
    method: 'POST',
    body: {
      startDate: d(-210),
      clinicName: 'Nova IVF Fertility, Pune',
      doctorName: 'Dr. Kavita Deshmukh',
      follicleMonitoring: [{ date: d(-200), details: 'Right ovary 19 mm' }],
      ovulationMonitoring: [{ date: d(-198), details: 'LH surge detected' }],
      triggerInjectionDate: d(-198),
      triggerInjectionTime: '22:00',
      iuiProcedureDate: d(-196),
      pregnancyTestResult: 'Negative',
      status: 'completed',
    },
  });
  await apiRequest('/iui', {
    method: 'POST',
    body: {
      startDate: d(-6),
      clinicName: 'Nova IVF Fertility, Pune',
      doctorName: 'Dr. Kavita Deshmukh',
      follicleMonitoring: [{ date: d(-1), details: 'Left ovary 15 mm, endometrium 8 mm' }],
      ovulationMonitoring: [],
      triggerInjectionDate: d(2),
      triggerInjectionTime: '21:30',
      iuiProcedureDate: d(4),
      pregnancyTestResult: '',
      status: 'active',
    },
  });

  // 5. Pregnancies: Aarohi's delivered one in history, and a current one with records
  step('Pregnancy');
  // A running pregnancy must have an LMP within 42 weeks: this one is started and closed in the
  // same step, then given its real (older) dates as history
  const past = await apiRequest<{ pregnancy: any }>('/pregnancy', {
    method: 'POST',
    body: { lmpDate: d(-1), notes: 'Normal delivery at 39 weeks' },
  });
  if (past.pregnancy?.id) {
    await apiRequest(`/pregnancy/${past.pregnancy.id}`, {
      method: 'PUT',
      body: {
        lmpDate: addDays(babyDob, -276),
        pregnancyStartDate: addDays(babyDob, -276),
        status: 'delivered',
        isActive: false,
        milestones: [{ date: addDays(babyDob, -150), title: 'First kicks felt', notes: '' }],
        motherHealthRecords: [{ date: addDays(babyDob, -30), weightKg: '68', bloodPressure: '118/76', bloodSugar: '92' }],
        ultrasoundRecords: [{ date: addDays(babyDob, -90), scanType: 'Growth scan', findings: 'Normal growth, cephalic' }],
      },
    });
  }
  const lmp = d(-70);
  const current = await apiRequest<{ pregnancy: any }>('/pregnancy', {
    method: 'POST',
    body: { lmpDate: lmp, notes: 'Conceived through frozen embryo transfer' },
  });
  if (current.pregnancy?.id) {
    await apiRequest(`/pregnancy/${current.pregnancy.id}`, {
      method: 'PUT',
      body: {
        milestones: [
          { date: d(-56), title: 'Positive beta hCG', notes: '412 mIU/ml' },
          { date: d(-42), title: 'Heartbeat seen', notes: '' },
          { date: d(-7), title: 'Morning sickness easing', notes: '' },
        ],
        motherHealthRecords: [
          { date: d(-42), weightKg: '58.2', bloodPressure: '110/70', bloodSugar: '88', symptoms: 'Nausea' },
          { date: d(-21), weightKg: '58.9', bloodPressure: '112/72', bloodSugar: '90', symptoms: 'Fatigue' },
          { date: d(-2), weightKg: '59.6', bloodPressure: '114/74', bloodSugar: '91' },
        ],
        ultrasoundRecords: [
          { date: d(-42), scanType: 'Viability scan', findings: 'Single live intrauterine pregnancy, FHR 128 bpm' },
          { date: d(-3), scanType: 'NT scan', findings: 'NT 1.2 mm, low risk' },
        ],
      },
    });
  }

  // 6. Appointments of every type: completed, cancelled and upcoming
  step('Appointments');
  const appointments = [
    { offset: -165, type: 'Gynecologist', doctor: 'Meera Joshi', purpose: 'Postnatal checkup', child: null, status: 'completed' },
    { offset: -150, type: 'IVF Specialist', doctor: 'Kavita Deshmukh', purpose: 'Stimulation plan', child: null, status: 'completed' },
    { offset: -141, type: 'Embryo Transfer', doctor: 'Kavita Deshmukh', purpose: 'Fresh day 5 transfer', child: null, status: 'completed' },
    { offset: -140, type: 'Vaccination Appointments', doctor: 'Rahul Kulkarni', purpose: '6 week vaccines', child: babyId, status: 'completed' },
    { offset: -95, type: 'Blood Tests', doctor: 'Anita Rao', purpose: 'Haemoglobin and thyroid', child: null, status: 'completed' },
    { offset: -60, type: 'Pediatrician', doctor: 'Rahul Kulkarni', purpose: 'Growth review', child: siblingId, status: 'cancelled' },
    { offset: -42, type: 'Ultrasound and Scans', doctor: 'Sneha Patil', purpose: 'Viability scan', child: null, status: 'completed' },
    { offset: -10, type: 'Other Doctor Appointments', doctor: 'Nikhil Bhosale', purpose: 'Dental cleaning', child: null, status: 'completed' },
    { offset: 0, type: 'Blood Tests', doctor: 'Anita Rao', purpose: 'Glucose tolerance test', child: null, status: 'scheduled', time: '23:30' },
    { offset: 3, type: 'IUI Treatment', doctor: 'Kavita Deshmukh', purpose: 'Follicle scan before IUI', child: null, status: 'scheduled' },
    { offset: 6, type: 'Pediatrician', doctor: 'Rahul Kulkarni', purpose: '7 month checkup', child: babyId, status: 'scheduled' },
    { offset: 14, type: 'Pregnancy Checkups', doctor: 'Meera Joshi', purpose: '12 week antenatal visit', child: null, status: 'scheduled' },
    { offset: 20, type: 'Vaccination Appointments', doctor: 'Rahul Kulkarni', purpose: 'Influenza vaccine', child: babyId, status: 'scheduled' },
  ];
  for (const a of appointments) {
    const res = await apiRequest<{ appointment: any }>('/appointments', {
      method: 'POST',
      body: {
        appointmentType: a.type,
        doctorName: a.doctor,
        clinicOrHospital: 'Sahyadri Hospital, Pune',
        appointmentDate: d(a.offset),
        appointmentTime: a.time ?? (a.offset % 2 === 0 ? '10:30' : '17:00'),
        purpose: a.purpose,
        notes: '',
        reminderOffsets: [5, 3, 0],
        childId: a.child ?? null,
      },
    });
    if (a.status !== 'scheduled' && res.appointment?.id) {
      await apiRequest(`/appointments/${res.appointment.id}`, { method: 'PUT', body: { status: a.status } });
    }
  }

  // 7. Family member who gets missed-dose alerts (only while family sharing is shown)
  if (FAMILY_SHARING_ENABLED) {
  step('Family alerts');
  await apiRequest('/family/invite', {
    method: 'POST',
    body: {
      familyMobile: '9876500012',
      familyName: 'Rohan Sharma',
      relationship: 'Husband',
      patientPermissionGranted: true,
      permissions: { missedMedicineAlerts: true, unconfirmedDoseAlerts: true, shareMedicineNames: true },
    },
  });

  // 8. Family profiles cared for (medicines can be added for them)
  step('Family profiles');
  for (const fp of [
    { name: 'Sunita Sharma', relationship: 'Mother-in-law', mobile: '9876500021' },
    { name: 'Vijay Kulkarni', relationship: 'Father', mobile: '9876500022' },
  ]) {
    await apiRequest('/family/profiles', { method: 'POST', body: fp });
  }
  }

  // 9. Doctor contacts (the appointment form lists these)
  step('Doctors');
  const doctors = [
    { doctorName: 'Meera Joshi', specialty: 'Gynecologist', clinicOrHospital: 'Sahyadri Hospital, Pune', phone: '9822000101', whatsapp: '9822000101', email: 'meera.joshi@example.com', address: 'Karve Road, Erandwane, Pune', notes: 'Antenatal visits on Tuesdays' },
    { doctorName: 'Kavita Deshmukh', specialty: 'IVF Specialist', clinicOrHospital: 'Nova IVF Fertility, Pune', phone: '9822000102', whatsapp: '9822000102', email: '', address: 'Baner Road, Pune', notes: '' },
    { doctorName: 'Rahul Kulkarni', specialty: 'Pediatrician', clinicOrHospital: 'Little Stars Clinic', phone: '9822000103', whatsapp: '', email: 'rahul.kulkarni@example.com', address: 'Kothrud, Pune', notes: 'Vaccines on Saturday mornings' },
    { doctorName: 'Anita Rao', specialty: 'Pathologist', clinicOrHospital: 'Metropolis Labs', phone: '9822000104', whatsapp: '9822000104', email: '', address: 'Aundh, Pune', notes: 'Home sample collection available' },
  ];
  for (const doc of doctors) await apiRequest('/doctors', { method: 'POST', body: doc });

  // 10. Health Vitals: weight, BP and sugar every ~10 days, one high BP reading to flag
  step('Health vitals');
  const vitals = [
    { off: -84, w: '57.6', bp: '108/70', sugar: '86' },
    { off: -70, w: '57.9', bp: '110/72', sugar: '88' },
    { off: -56, w: '58.1', bp: '112/70', sugar: '92' },
    { off: -35, w: '58.6', bp: '118/76', sugar: '95' },
    { off: -28, w: '58.8', bp: '142/92', sugar: '104', notes: 'Felt dizzy, rechecked after rest: 124/80' },
    { off: -14, w: '59.2', bp: '120/78', sugar: '94' },
    { off: -7, w: '59.4', bp: '116/74', sugar: '90' },
    { off: -1, w: '59.7', bp: '114/72', sugar: '89' },
  ];
  for (const v of vitals) {
    await apiRequest('/health-records', {
      method: 'POST',
      body: { date: d(v.off), weightKg: v.w, bloodPressure: v.bp, bloodSugar: v.sugar, notes: v.notes ?? '', pregnancyId: v.off >= -70 ? (current.pregnancy?.id ?? null) : null },
    });
  }

  // 11. Care Notes in every category, with moods
  step('Care notes');
  const notes = [
    { off: -60, category: 'period', moodTag: 'irritable', title: 'Cramps on day 1', content: 'Took a hot water bag, eased by evening.' },
    { off: -45, category: 'mood', moodTag: 'anxious', title: 'Before beta hCG', content: 'Worried about the result, talked to Rohan.' },
    { off: -40, category: 'mood', moodTag: 'happy', title: 'Positive result', content: 'Beta hCG positive. Very relieved.' },
    { off: -30, category: 'doctor_visit', moodTag: 'calm', title: 'Dr. Joshi visit', content: 'Continue folic acid and iron. Next scan in 4 weeks.' },
    { off: -21, category: 'mood', moodTag: 'tired', title: 'Low energy', content: 'Sleeping more in the afternoon.' },
    { off: -14, category: 'general', moodTag: 'tired', title: 'Nausea in mornings', content: 'Ginger tea helps a little.' },
    { off: -9, category: 'mood', moodTag: 'emotional', title: 'Mood swings', content: 'Cried watching a movie, laughing about it now.' },
    { off: -3, category: 'doctor_visit', moodTag: 'calm', title: 'NT scan done', content: 'Low risk. Baby measuring on track.' },
    { off: -1, category: 'general', moodTag: 'happy', title: 'Feeling better', content: 'Nausea easing, appetite back.' },
  ];
  for (const nt of notes) {
    await apiRequest('/notes', {
      method: 'POST',
      body: { date: d(nt.off), category: nt.category, moodTag: nt.moodTag, title: nt.title, content: nt.content },
    });
  }

  // 12. Daily log: sleep and water for the last 30 days, baby kicks for the last 10
  step('Daily log');
  for (let i = 29; i >= 0; i--) {
    const body: Record<string, number> = {
      sleepHours: 6 + ((i * 7) % 5) * 0.5,
      waterGlasses: 5 + ((i * 3) % 5),
    };
    if (i < 10) body.kickCount = 8 + ((i * 5) % 7);
    await apiRequest(`/daily-logs/${d(-i)}`, { method: 'PUT', body });
  }

  if (originalJourney) {
    await apiRequest('/account/profile', { method: 'PUT', body: { activeJourney: originalJourney } });
  }
  // Builds the reminder notifications for everything above
  await apiRequest('/notifications/tick', { method: 'POST', body: {} });
  step('Done');
}
