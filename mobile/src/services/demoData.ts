import { apiRequest } from '../api/client';
import { addDays, getTodayIstDate } from '../offline/dateUtils';

/**
 * Fills the signed-in account with sample data covering the last 6 months, through the normal API,
 * so it works the same in offline and server mode. Each call adds a new set of records.
 */
export async function loadDemoData(onProgress?: (step: string) => void): Promise<void> {
  const today = getTodayIstDate();
  const step = (s: string) => onProgress?.(s);

  // 1. Period cycles: six cycles going back about 6 months
  step('Period cycles');
  const cycleLengths = [29, 28, 31, 27, 30, 28];
  let start = addDays(today, -9);
  for (let i = 0; i < cycleLengths.length; i++) {
    await apiRequest('/fertility/cycles', {
      method: 'POST',
      body: {
        startDate: start,
        endDate: addDays(start, i % 2 === 0 ? 4 : 5),
        cycleLength: cycleLengths[i],
        isIrregular: false,
        notes: i === 0 ? 'Mild cramps on day 1' : '',
      },
    });
    start = addDays(start, -cycleLengths[i]);
  }

  // 2. Medicines started 30 days ago, with a realistic taken / skipped / missed history
  step('Medicines');
  const medicines = [
    {
      medicineName: 'Folic Acid',
      brandName: 'Folvite',
      category: 'Supplement',
      strength: '5 mg',
      reminderTimes: ['08:00'],
      foodInstruction: 'after_food',
      frequencyType: 'once_daily',
    },
    {
      medicineName: 'Iron + Folic Acid',
      brandName: 'Autrin',
      category: 'Supplement',
      strength: '100 mg',
      reminderTimes: ['21:00'],
      foodInstruction: 'after_food',
      frequencyType: 'once_daily',
    },
    {
      medicineName: 'Calcium + Vitamin D3',
      brandName: 'Shelcal',
      category: 'Supplement',
      strength: '500 mg',
      reminderTimes: ['10:00', '18:00'],
      foodInstruction: 'after_food',
      frequencyType: 'twice_daily',
    },
  ];
  for (const m of medicines) {
    await apiRequest('/medicines', {
      method: 'POST',
      body: {
        ...m,
        form: 'Tablet',
        customForm: '',
        quantityValue: '1',
        quantityUnit: 'Tablet',
        startDate: addDays(today, -30),
        endDate: addDays(today, 60),
        frequencyConfig: {},
        doctorName: 'Dr. Meera Joshi',
        notes: '',
        journeyContext: 'general',
      },
    });
  }

  step('Medicine history');
  let n = 0;
  for (let back = 30; back >= 1; back--) {
    const date = addDays(today, -back);
    const res = await apiRequest<{ doses: any[] }>(`/medicines/doses/today?date=${date}`);
    for (const d of res.doses || []) {
      if (d.status !== 'pending' && d.status !== 'snoozed') continue;
      n += 1;
      const action = n % 13 === 0 ? 'missed' : n % 9 === 0 ? 'skip' : 'taken';
      try {
        await apiRequest(`/medicines/doses/${d.id}/action`, { method: 'POST', body: { action } });
      } catch {
        // dose may already have been marked missed by the reminder check
      }
    }
  }

  // 3. A child born about 6.5 months ago, with growth records and completed vaccines
  step('Child profile');
  const dob = addDays(today, -200);
  const childRes = await apiRequest<{ child: any }>('/children', {
    method: 'POST',
    body: {
      name: 'Aarohi',
      dob,
      gender: 'female',
      birthWeightKg: 3.0,
      birthHeightCm: 49,
      bloodGroup: 'B+',
      pediatricianName: 'Dr. Rahul Kulkarni',
      hospitalName: 'Sahyadri Hospital',
      isJeEndemicDistrict: false,
    },
  });
  const childId = childRes.child?.id;

  if (childId) {
    step('Growth records');
    const growth = [
      { weightKg: 4.2, heightCm: 53.5, headCircumferenceCm: 36.5, milestones: ['Lifts head briefly'] },
      { weightKg: 5.1, heightCm: 57, headCircumferenceCm: 38.3, milestones: ['Social smile'] },
      { weightKg: 5.9, heightCm: 60, headCircumferenceCm: 39.6, milestones: ['Holds head steady'] },
      { weightKg: 6.5, heightCm: 62.4, headCircumferenceCm: 40.6, milestones: ['Rolls over'] },
      { weightKg: 7.0, heightCm: 64.5, headCircumferenceCm: 41.5, milestones: ['Reaches for toys'] },
      { weightKg: 7.4, heightCm: 66.1, headCircumferenceCm: 42.2, milestones: ['Sits with support'] },
    ];
    for (let i = 0; i < growth.length; i++) {
      await apiRequest(`/children/${childId}/growth`, {
        method: 'POST',
        body: { recordedDate: addDays(dob, 30 * (i + 1)), ...growth[i], notes: '' },
      });
    }

    step('Vaccinations');
    const vax = await apiRequest<{ governmentSchedule: any[] }>(`/children/${childId}/vaccines`);
    for (const v of vax.governmentSchedule || []) {
      if (!v.recommendedDate || v.recommendedDate > addDays(today, -3)) continue;
      await apiRequest(`/children/${childId}/vaccines/${v.id}/complete`, {
        method: 'POST',
        body: {
          actualDate: addDays(v.recommendedDate, 1),
          hospitalOrClinic: 'Sahyadri Hospital',
          doctorName: 'Dr. Rahul Kulkarni',
        },
      });
    }
  }

  // 4. Appointments: past visits (completed) and a couple coming up
  step('Appointments');
  const appointments = [
    { offset: -165, type: 'Gynecologist', doctor: 'Meera Joshi', purpose: 'Postnatal checkup', child: false },
    { offset: -140, type: 'Vaccination Appointments', doctor: 'Rahul Kulkarni', purpose: '6 week vaccines', child: true },
    { offset: -95, type: 'Blood Tests', doctor: 'Anita Rao', purpose: 'Haemoglobin and thyroid', child: false },
    { offset: -60, type: 'Pediatrician', doctor: 'Rahul Kulkarni', purpose: 'Growth review', child: true },
    { offset: -21, type: 'Gynecologist', doctor: 'Meera Joshi', purpose: 'Routine follow-up', child: false },
    { offset: 6, type: 'Pediatrician', doctor: 'Rahul Kulkarni', purpose: '7 month checkup', child: true },
    { offset: 14, type: 'Ultrasound and Scans', doctor: 'Sneha Patil', purpose: 'Pelvic ultrasound', child: false },
  ];
  for (const a of appointments) {
    const res = await apiRequest<{ appointment: any }>('/appointments', {
      method: 'POST',
      body: {
        appointmentType: a.type,
        doctorName: a.doctor,
        clinicOrHospital: 'Sahyadri Hospital, Pune',
        appointmentDate: addDays(today, a.offset),
        appointmentTime: a.offset % 2 === 0 ? '10:30' : '17:00',
        purpose: a.purpose,
        notes: '',
        reminderOffsets: [5, 3, 0],
        childId: a.child && childId ? childId : null,
      },
    });
    if (a.offset < 0 && res.appointment?.id) {
      await apiRequest(`/appointments/${res.appointment.id}`, { method: 'PUT', body: { status: 'completed' } });
    }
  }
  step('Done');
}
