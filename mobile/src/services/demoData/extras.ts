import { apiRequest } from '../../api/client';
import { FAMILY_SHARING_ENABLED } from '../../config/features';
import type { DemoCtx } from './ctx';

export type DemoAppointment = {
  offset: number;
  type: string;
  doctor: string;
  purpose: string;
  child?: string | null;
  status: 'scheduled' | 'completed' | 'cancelled';
  time?: string;
};

export async function addAppointments(ctx: DemoCtx, appointments: DemoAppointment[]): Promise<void> {
  ctx.step('Appointments');
  for (const a of appointments) {
    const res = await apiRequest<{ appointment: any }>('/appointments', {
      method: 'POST',
      body: {
        appointmentType: a.type,
        doctorName: a.doctor,
        clinicOrHospital: 'Sahyadri Hospital, Pune',
        appointmentDate: ctx.d(a.offset),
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
}

const DOCTORS = {
  gyn: { doctorName: 'Meera Joshi', specialty: 'Gynecologist', clinicOrHospital: 'Sahyadri Hospital, Pune', phone: '9822000101', whatsapp: '9822000101', email: 'meera.joshi@example.com', address: 'Karve Road, Erandwane, Pune', notes: 'Antenatal visits on Tuesdays' },
  ivf: { doctorName: 'Kavita Deshmukh', specialty: 'IVF Specialist', clinicOrHospital: 'Nova IVF Fertility, Pune', phone: '9822000102', whatsapp: '9822000102', email: '', address: 'Baner Road, Pune', notes: '' },
  peds: { doctorName: 'Rahul Kulkarni', specialty: 'Pediatrician', clinicOrHospital: 'Little Stars Clinic', phone: '9822000103', whatsapp: '', email: 'rahul.kulkarni@example.com', address: 'Kothrud, Pune', notes: 'Vaccines on Saturday mornings' },
  lab: { doctorName: 'Anita Rao', specialty: 'Pathologist', clinicOrHospital: 'Metropolis Labs', phone: '9822000104', whatsapp: '9822000104', email: '', address: 'Aundh, Pune', notes: 'Home sample collection available' },
};
export type DemoDoctor = keyof typeof DOCTORS;

export async function addDoctors(ctx: DemoCtx, which: DemoDoctor[]): Promise<void> {
  ctx.step('Doctors');
  for (const k of which) await apiRequest('/doctors', { method: 'POST', body: DOCTORS[k] });
}

/** Weight, BP and sugar every week or two, with one high BP reading to flag. */
export async function addVitals(ctx: DemoCtx, pregnancyId: string | null, linkFromDaysAgo = 70): Promise<void> {
  ctx.step('Health vitals');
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
      body: {
        date: ctx.d(v.off),
        weightKg: v.w,
        bloodPressure: v.bp,
        bloodSugar: v.sugar,
        notes: v.notes ?? '',
        pregnancyId: pregnancyId && v.off >= -linkFromDaysAgo ? pregnancyId : null,
      },
    });
  }
}

export type DemoNote = { off: number; category: string; moodTag: string; title: string; content: string };

export async function addNotes(ctx: DemoCtx, notes: DemoNote[]): Promise<void> {
  ctx.step('Care notes');
  for (const nt of notes) {
    await apiRequest('/notes', {
      method: 'POST',
      body: { date: ctx.d(nt.off), category: nt.category, moodTag: nt.moodTag, title: nt.title, content: nt.content },
    });
  }
}

/** Sleep and water for the last 30 days, and baby kicks for the last 10 when she is far enough along. */
export async function addDailyLog(ctx: DemoCtx, withKicks: boolean): Promise<void> {
  ctx.step('Daily log');
  for (let i = 29; i >= 0; i--) {
    const body: Record<string, number> = {
      sleepHours: 6 + ((i * 7) % 5) * 0.5,
      waterGlasses: 5 + ((i * 3) % 5),
    };
    if (withKicks && i < 10) body.kickCount = 8 + ((i * 5) % 7);
    await apiRequest(`/daily-logs/${ctx.d(-i)}`, { method: 'PUT', body });
  }
}

/** A husband who gets missed-dose alerts and two family profiles (only while family sharing is shown). */
export async function addFamily(ctx: DemoCtx): Promise<void> {
  if (!FAMILY_SHARING_ENABLED) return;
  ctx.step('Family alerts');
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
  ctx.step('Family profiles');
  for (const fp of [
    { name: 'Sunita Sharma', relationship: 'Mother-in-law', mobile: '9876500021' },
    { name: 'Vijay Kulkarni', relationship: 'Father', mobile: '9876500022' },
  ]) {
    await apiRequest('/family/profiles', { method: 'POST', body: fp });
  }
}
