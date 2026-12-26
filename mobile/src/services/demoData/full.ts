import { apiRequest } from '../../api/client';
import { addChildren } from './children';
import type { DemoCtx } from './ctx';
import { addAppointments, addDailyLog, addDoctors, addFamily, addNotes, addVitals } from './extras';
import { addMedicines, allDemoMedicines } from './medicines';
import { addPeriodHistory } from './periods';
import { addDeliveredPregnancy, addEarlyPregnancyRecords, startPregnancy } from './pregnancy';
import { addIuiCycleInProgress, addIuiFailedCycle, addIvfFailedCycle, addIvfPositiveCycle } from './treatment';

/**
 * Everything the app tracks at once: periods, every medicine schedule, two children, IVF and IUI
 * history, a current pregnancy and the rest. Her phase choice is put back at the end.
 */
export async function loadFullDemo(ctx: DemoCtx): Promise<void> {
  const profile = await apiRequest<{ user: any }>('/account/profile');
  const originalJourney = profile.user?.activeJourney;

  await addPeriodHistory(ctx);
  await addMedicines(ctx, allDemoMedicines(ctx));
  const { babyId, siblingId, babyDob } = await addChildren(ctx);

  ctx.step('IVF and IUI');
  await addIvfFailedCycle(ctx, 'Negative (< 5 mIU/ml)');
  await addIvfPositiveCycle(ctx, 'Positive (412 mIU/ml)');
  await addIuiFailedCycle(ctx);
  await addIuiCycleInProgress(ctx);

  ctx.step('Pregnancy');
  await addDeliveredPregnancy(ctx, babyDob, null);
  const pregnancyId = await startPregnancy(ctx, 70, null, 'Conceived through frozen embryo transfer');
  if (pregnancyId) await addEarlyPregnancyRecords(ctx, pregnancyId, '412 mIU/ml');

  await addAppointments(ctx, [
    { offset: -165, type: 'Gynecologist', doctor: 'Meera Joshi', purpose: 'Postnatal checkup', status: 'completed' },
    { offset: -150, type: 'IVF Specialist', doctor: 'Kavita Deshmukh', purpose: 'Stimulation plan', status: 'completed' },
    { offset: -141, type: 'Embryo Transfer', doctor: 'Kavita Deshmukh', purpose: 'Fresh day 5 transfer', status: 'completed' },
    { offset: -140, type: 'Vaccination Appointments', doctor: 'Rahul Kulkarni', purpose: '6 week vaccines', child: babyId, status: 'completed' },
    { offset: -95, type: 'Blood Tests', doctor: 'Anita Rao', purpose: 'Haemoglobin and thyroid', status: 'completed' },
    { offset: -60, type: 'Pediatrician', doctor: 'Rahul Kulkarni', purpose: 'Growth review', child: siblingId, status: 'cancelled' },
    { offset: -42, type: 'Ultrasound and Scans', doctor: 'Sneha Patil', purpose: 'Viability scan', status: 'completed' },
    { offset: -10, type: 'Other Doctor Appointments', doctor: 'Nikhil Bhosale', purpose: 'Dental cleaning', status: 'completed' },
    { offset: 0, type: 'Blood Tests', doctor: 'Anita Rao', purpose: 'Glucose tolerance test', status: 'scheduled', time: '23:30' },
    { offset: 3, type: 'IUI Treatment', doctor: 'Kavita Deshmukh', purpose: 'Follicle scan before IUI', status: 'scheduled' },
    { offset: 6, type: 'Pediatrician', doctor: 'Rahul Kulkarni', purpose: '7 month checkup', child: babyId, status: 'scheduled' },
    { offset: 14, type: 'Pregnancy Checkups', doctor: 'Meera Joshi', purpose: '12 week antenatal visit', status: 'scheduled' },
    { offset: 20, type: 'Vaccination Appointments', doctor: 'Rahul Kulkarni', purpose: 'Influenza vaccine', child: babyId, status: 'scheduled' },
  ]);
  await addFamily(ctx);
  await addDoctors(ctx, ['gyn', 'ivf', 'peds', 'lab']);
  await addVitals(ctx, pregnancyId);
  await addNotes(ctx, [
    { off: -60, category: 'period', moodTag: 'irritable', title: 'Cramps on day 1', content: 'Took a hot water bag, eased by evening.' },
    { off: -45, category: 'mood', moodTag: 'anxious', title: 'Before beta hCG', content: 'Worried about the result, talked to Rohan.' },
    { off: -40, category: 'mood', moodTag: 'happy', title: 'Positive result', content: 'Beta hCG positive. Very relieved.' },
    { off: -30, category: 'doctor_visit', moodTag: 'calm', title: 'Dr. Joshi visit', content: 'Continue folic acid and iron. Next scan in 4 weeks.' },
    { off: -21, category: 'mood', moodTag: 'tired', title: 'Low energy', content: 'Sleeping more in the afternoon.' },
    { off: -14, category: 'general', moodTag: 'tired', title: 'Nausea in mornings', content: 'Ginger tea helps a little.' },
    { off: -9, category: 'mood', moodTag: 'emotional', title: 'Mood swings', content: 'Cried watching a movie, laughing about it now.' },
    { off: -3, category: 'doctor_visit', moodTag: 'calm', title: 'NT scan done', content: 'Low risk. Baby measuring on track.' },
    { off: -1, category: 'general', moodTag: 'happy', title: 'Feeling better', content: 'Nausea easing, appetite back.' },
  ]);
  await addDailyLog(ctx, true);

  if (originalJourney) {
    await apiRequest('/account/profile', { method: 'PUT', body: { activeJourney: originalJourney } });
  }
}
