import { profileToUserFields, type PhaseChoice } from '@shared/phaseProfile';
import { apiRequest } from '../../api/client';
import { addChildren, type DemoChildren } from './children';
import type { DemoCtx } from './ctx';
import { addAppointments, addDailyLog, addDoctors, addNotes, addVitals, type DemoAppointment, type DemoDoctor, type DemoNote } from './extras';
import { addMedicines, pickMedicines } from './medicines';
import { addPeriodHistory } from './periods';
import { activePregnancyId, addDeliveredPregnancy, addEarlyPregnancyRecords, addMidPregnancyRecords, startPregnancy } from './pregnancy';
import {
  addIuiCycleInProgress,
  addIuiFailedCycle,
  addIuiPositiveCycle,
  addIvfCycleInProgress,
  addIvfFailedCycle,
  addIvfPositiveCycle,
} from './treatment';

export const DEMO_SCENARIOS = [
  'full',
  'period',
  'trying',
  'ivf',
  'iui',
  'pregnancy_natural',
  'pregnancy_ivf',
  'pregnancy_iui',
  'child',
] as const;
export type DemoScenario = (typeof DEMO_SCENARIOS)[number];

/** Scenarios where "also add children" means something (child care has them, full has everything). */
export function scenarioTakesChildren(s: DemoScenario): boolean {
  return s !== 'full' && s !== 'child';
}

const CALM_NOTES: DemoNote[] = [
  { off: -20, category: 'period', moodTag: 'irritable', title: 'Cramps on day 1', content: 'Took a hot water bag, eased by evening.' },
  { off: -12, category: 'general', moodTag: 'tired', title: 'Late night at work', content: 'Slept only 5 hours, more water tomorrow.' },
  { off: -2, category: 'mood', moodTag: 'happy', title: 'Good week', content: 'Walked every morning.' },
];

interface Plan {
  phase: PhaseChoice;
  medicines: string[];
  doctors: DemoDoctor[];
  appointments: (kids: DemoChildren | null) => DemoAppointment[];
  notes: DemoNote[];
  records: (ctx: DemoCtx, kids: DemoChildren | null) => Promise<string | null>;
  kicks?: boolean;
}

const TREATMENT_NOTES: DemoNote[] = [
  { off: -14, category: 'doctor_visit', moodTag: 'calm', title: 'Treatment plan', content: 'Dr. Deshmukh explained the plan, start injections on day 2.' },
  { off: -5, category: 'mood', moodTag: 'anxious', title: 'Waiting for the scan', content: 'Nervous about the follicle count.' },
  { off: -1, category: 'mood', moodTag: 'happy', title: 'Good news at the scan', content: 'Follicles growing well.' },
];

const PREGNANCY_NOTES: DemoNote[] = [
  { off: -40, category: 'mood', moodTag: 'happy', title: 'Positive result', content: 'Very relieved, told Rohan first.' },
  { off: -21, category: 'mood', moodTag: 'tired', title: 'Low energy', content: 'Sleeping more in the afternoon.' },
  { off: -3, category: 'doctor_visit', moodTag: 'calm', title: 'Scan done', content: 'Baby measuring on track.' },
];

const PLANS: Record<Exclude<DemoScenario, 'full'>, Plan> = {
  period: {
    phase: { stage: 'period' },
    medicines: ['Vitamin D3', 'Vitamin B12', 'Amoxicillin', 'Doxycycline'],
    doctors: ['gyn', 'lab'],
    appointments: () => [
      { offset: -40, type: 'Gynecologist', doctor: 'Meera Joshi', purpose: 'Annual checkup', status: 'completed' },
      { offset: 5, type: 'Blood Tests', doctor: 'Anita Rao', purpose: 'Thyroid and vitamin D', status: 'scheduled' },
    ],
    notes: CALM_NOTES,
    records: async (ctx) => (await addPeriodHistory(ctx, 'Tracking my cycle'), null),
  },
  trying: {
    phase: { stage: 'trying', method: 'natural' },
    medicines: ['Folic Acid', 'Omega-3 DHA', 'Vitamin D3'],
    doctors: ['gyn', 'lab'],
    appointments: () => [
      { offset: -30, type: 'Gynecologist', doctor: 'Meera Joshi', purpose: 'Preconception counselling', status: 'completed' },
      { offset: 9, type: 'Ultrasound and Scans', doctor: 'Meera Joshi', purpose: 'Follicle study', status: 'scheduled' },
    ],
    notes: CALM_NOTES,
    records: async (ctx) => (await addPeriodHistory(ctx), null),
  },
  ivf: {
    phase: { stage: 'trying', method: 'ivf' },
    medicines: ['Folic Acid', 'Estradiol', 'Aspirin', 'Progesterone'],
    doctors: ['ivf', 'gyn', 'lab'],
    appointments: () => [
      { offset: -16, type: 'IVF Specialist', doctor: 'Kavita Deshmukh', purpose: 'Stimulation start', status: 'completed' },
      { offset: -4, type: 'IVF Specialist', doctor: 'Kavita Deshmukh', purpose: 'Egg retrieval', status: 'completed' },
      { offset: 1, type: 'Embryo Transfer', doctor: 'Kavita Deshmukh', purpose: 'Fresh day 5 transfer', status: 'scheduled' },
      { offset: 12, type: 'Blood Tests', doctor: 'Anita Rao', purpose: 'Beta-hCG test', status: 'scheduled' },
    ],
    notes: TREATMENT_NOTES,
    records: async (ctx) => {
      await addPeriodHistory(ctx, 'Starting IVF');
      ctx.step('IVF cycles');
      await addIvfFailedCycle(ctx);
      await addIvfCycleInProgress(ctx);
      return null;
    },
  },
  iui: {
    phase: { stage: 'trying', method: 'iui' },
    medicines: ['Folic Acid', 'Clomiphene', 'hCG trigger injection'],
    doctors: ['ivf', 'lab'],
    appointments: () => [
      { offset: -1, type: 'IUI Treatment', doctor: 'Kavita Deshmukh', purpose: 'Follicle scan', status: 'completed' },
      { offset: 4, type: 'IUI Treatment', doctor: 'Kavita Deshmukh', purpose: 'IUI procedure', status: 'scheduled' },
      { offset: 18, type: 'Blood Tests', doctor: 'Anita Rao', purpose: 'Pregnancy test', status: 'scheduled' },
    ],
    notes: TREATMENT_NOTES,
    records: async (ctx) => {
      await addPeriodHistory(ctx, 'Starting IUI');
      ctx.step('IUI cycles');
      await addIuiFailedCycle(ctx);
      await addIuiCycleInProgress(ctx);
      return null;
    },
  },
  pregnancy_natural: {
    phase: { stage: 'pregnancy', method: 'natural' },
    medicines: ['Iron + Folic Acid', 'Calcium + Vitamin D3', 'Protein powder', 'Iron sucrose infusion'],
    doctors: ['gyn', 'lab'],
    appointments: () => [
      { offset: -28, type: 'Ultrasound and Scans', doctor: 'Meera Joshi', purpose: 'Anomaly scan', status: 'completed' },
      { offset: 2, type: 'Blood Tests', doctor: 'Anita Rao', purpose: 'Glucose tolerance test', status: 'scheduled' },
      { offset: 10, type: 'Pregnancy Checkups', doctor: 'Meera Joshi', purpose: '26 week antenatal visit', status: 'scheduled' },
    ],
    notes: PREGNANCY_NOTES,
    kicks: true,
    records: async (ctx, kids) => {
      ctx.step('Pregnancy');
      if (kids) await addDeliveredPregnancy(ctx, kids.babyDob);
      const id = await startPregnancy(ctx, 168, 'natural', 'Conceived naturally');
      if (id) await addMidPregnancyRecords(ctx, id);
      return id;
    },
  },
  pregnancy_ivf: {
    phase: { stage: 'pregnancy', method: 'ivf' },
    medicines: ['Progesterone', 'Iron + Folic Acid', 'Calcium + Vitamin D3', 'Estradiol'],
    doctors: ['ivf', 'gyn', 'lab'],
    appointments: () => [
      { offset: -80, type: 'Embryo Transfer', doctor: 'Kavita Deshmukh', purpose: 'Frozen day 5 transfer', status: 'completed' },
      { offset: -42, type: 'Ultrasound and Scans', doctor: 'Meera Joshi', purpose: 'Viability scan', status: 'completed' },
      { offset: 14, type: 'Pregnancy Checkups', doctor: 'Meera Joshi', purpose: '16 week antenatal visit', status: 'scheduled' },
    ],
    notes: PREGNANCY_NOTES,
    records: async (ctx, kids) => {
      ctx.step('IVF and pregnancy');
      if (kids) await addDeliveredPregnancy(ctx, kids.babyDob);
      await addIvfFailedCycle(ctx);
      await addIvfPositiveCycle(ctx);
      const id = await activePregnancyId();
      if (id) await addEarlyPregnancyRecords(ctx, id, 'Beta-hCG 412 mIU/ml');
      return id;
    },
  },
  pregnancy_iui: {
    phase: { stage: 'pregnancy', method: 'iui' },
    medicines: ['Progesterone', 'Iron + Folic Acid', 'Calcium + Vitamin D3'],
    doctors: ['ivf', 'gyn', 'lab'],
    appointments: () => [
      { offset: -60, type: 'IUI Treatment', doctor: 'Kavita Deshmukh', purpose: 'IUI procedure', status: 'completed' },
      { offset: -42, type: 'Ultrasound and Scans', doctor: 'Meera Joshi', purpose: 'Viability scan', status: 'completed' },
      { offset: 7, type: 'Pregnancy Checkups', doctor: 'Meera Joshi', purpose: '12 week antenatal visit', status: 'scheduled' },
    ],
    notes: PREGNANCY_NOTES,
    records: async (ctx, kids) => {
      ctx.step('IUI and pregnancy');
      if (kids) await addDeliveredPregnancy(ctx, kids.babyDob);
      await addIuiFailedCycle(ctx);
      await addIuiPositiveCycle(ctx);
      const id = await activePregnancyId();
      if (id) await addEarlyPregnancyRecords(ctx, id, 'Positive urine and blood test');
      return id;
    },
  },
  child: {
    phase: { stage: 'child_only', hasChildren: true },
    medicines: ['Probiotic drops', 'Zinc syrup', 'Vitamin D3'],
    doctors: ['peds', 'gyn'],
    appointments: () => [],
    notes: CALM_NOTES,
    records: async () => null,
  },
};

const CHILD_APPOINTMENTS = (kids: DemoChildren): DemoAppointment[] => [
  { offset: -140, type: 'Vaccination Appointments', doctor: 'Rahul Kulkarni', purpose: '6 week vaccines', child: kids.babyId, status: 'completed' },
  { offset: -60, type: 'Pediatrician', doctor: 'Rahul Kulkarni', purpose: 'Growth review', child: kids.siblingId, status: 'cancelled' },
  { offset: 6, type: 'Pediatrician', doctor: 'Rahul Kulkarni', purpose: '7 month checkup', child: kids.babyId, status: 'scheduled' },
  { offset: 20, type: 'Vaccination Appointments', doctor: 'Rahul Kulkarni', purpose: 'Influenza vaccine', child: kids.babyId, status: 'scheduled' },
];

/**
 * One phase's sample data from start to finish, then her phase set to match, so the app opens
 * straight into that module. Returns the updated user.
 */
export async function loadScenarioDemo(ctx: DemoCtx, scenario: Exclude<DemoScenario, 'full'>, withChildren: boolean): Promise<any> {
  const plan = PLANS[scenario];
  const wantsKids = scenario === 'child' || withChildren;
  const kids = wantsKids ? await addChildren(ctx) : null;
  const pregnancyId = await plan.records(ctx, kids);
  const meds = [...plan.medicines, ...(kids && scenario !== 'child' ? ['Probiotic drops'] : [])];
  await addMedicines(ctx, pickMedicines(ctx, meds));
  const doctors = [...plan.doctors, ...(kids && !plan.doctors.includes('peds') ? (['peds'] as DemoDoctor[]) : [])];
  await addDoctors(ctx, doctors);
  await addAppointments(ctx, [...plan.appointments(kids), ...(kids ? CHILD_APPOINTMENTS(kids) : [])]);
  await addVitals(ctx, pregnancyId, scenario === 'pregnancy_natural' ? 168 : 70);
  await addNotes(ctx, plan.notes);
  await addDailyLog(ctx, Boolean(plan.kicks));

  ctx.step('Phase');
  const res = await apiRequest<{ user: any }>('/account/profile', {
    method: 'PUT',
    body: profileToUserFields({ ...plan.phase, hasChildren: wantsKids ? true : plan.phase.hasChildren }),
  });
  return res.user;
}
