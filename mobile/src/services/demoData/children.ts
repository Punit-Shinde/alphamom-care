import { addDays } from '@shared/dateUtils';
import { apiRequest } from '../../api/client';
import type { DemoCtx } from './ctx';

export interface DemoChildren {
  babyId: string | null;
  siblingId: string | null;
  babyDob: string;
}

/** A baby (about 6 months) and an older child, with growth records and vaccines done, due and overdue. */
export async function addChildren(ctx: DemoCtx): Promise<DemoChildren> {
  const { d } = ctx;
  ctx.step('Child profiles');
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
  const babyId: string | null = baby.child?.id ?? null;
  const siblingId: string | null = sibling.child?.id ?? null;

  ctx.step('Growth records');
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

  // Vaccines due in the last few weeks stay pending, so the overdue state shows too
  ctx.step('Vaccinations');
  for (const [childId, overdueDays] of [[babyId, 20], [siblingId, 3]] as const) {
    if (!childId) continue;
    const vax = await apiRequest<{ governmentSchedule: any[] }>(`/children/${childId}/vaccines`);
    for (const v of vax.governmentSchedule || []) {
      if (!v.recommendedDate || v.recommendedDate > d(-overdueDays)) continue;
      await apiRequest(`/children/${childId}/vaccines/${v.id}/complete`, {
        method: 'POST',
        body: { actualDate: addDays(v.recommendedDate, 1), hospitalOrClinic: 'Sahyadri Hospital', doctorName: 'Dr. Rahul Kulkarni', notes: '' },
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
  return { babyId, siblingId, babyDob };
}
