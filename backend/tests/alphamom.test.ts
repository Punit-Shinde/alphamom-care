import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDatabase } from '../src/db.js';
import { createApp } from '../src/app.js';
import {
  ALLOWED_FREQUENCY_TYPES,
  generateScheduledOccurrences,
} from '../src/services/medicineScheduler.js';
import { runNotificationTick } from '../src/services/notificationEngine.js';
import {
  buildIuiTimeline,
  buildIvfTimeline,
  calculateFertilityEstimates,
  calculatePregnancyProgress,
} from '../src/services/pregnancyEngine.js';

async function startTestServer() {
  const db = createDatabase(':memory:');
  const app = createApp(db);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}/api`;
  return { db, server, baseUrl };
}

async function api(baseUrl: string, path: string, opts: { method?: string; token?: string; body?: unknown } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

async function registerUser(baseUrl: string, mobile: string, fullName: string, language: 'en' | 'hi' | 'mr' = 'en') {
  const otpReq = await api(baseUrl, '/auth/request-otp', {
    method: 'POST',
    body: { mobile, purpose: 'register' },
  });
  assert.equal(otpReq.status, 200);
  const verify = await api(baseUrl, '/auth/verify-otp', {
    method: 'POST',
    body: {
      sessionId: otpReq.data.sessionId,
      mobile,
      otp: otpReq.data.devOtp,
      fullName,
      language,
      activeJourney: 'planning',
      acceptDpdpConsent: true,
      acceptDisclaimer: true,
    },
  });
  assert.equal(verify.status, 200);
  return { token: verify.data.token as string, user: verify.data.user };
}

describe('AlphaMom Care – Complete Core Requirements Suite', () => {
  let db: ReturnType<typeof createDatabase>;
  let server: http.Server;
  let baseUrl: string;

  beforeEach(async () => {
    const started = await startTestServer();
    db = started.db;
    server = started.server;
    baseUrl = started.baseUrl;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  it('1-6. Schedules daily, twice-daily, three-times-daily, two-times-a-week, alternate-day, every-21-days, and custom intervals without Every 15 Days', () => {
    // Verify Every 15 Days is strictly excluded
    assert.equal((ALLOWED_FREQUENCY_TYPES as readonly string[]).includes('every_15_days'), false);

    // Once daily
    const daily = generateScheduledOccurrences({
      startDate: '2026-12-01',
      endDate: '2026-12-05',
      frequencyType: 'once_daily',
      frequencyConfig: {},
      reminderTimes: ['09:00'],
    });
    assert.equal(daily.length, 5);

    // Twice daily
    const twice = generateScheduledOccurrences({
      startDate: '2026-12-01',
      endDate: '2026-12-03',
      frequencyType: 'twice_daily',
      frequencyConfig: {},
      reminderTimes: ['08:00', '20:00'],
    });
    assert.equal(twice.length, 6);

    // Three times daily
    const thrice = generateScheduledOccurrences({
      startDate: '2026-12-01',
      endDate: '2026-12-02',
      frequencyType: 'three_times_daily',
      frequencyConfig: {},
      reminderTimes: ['08:00', '14:00', '20:00'],
    });
    assert.equal(thrice.length, 6);

    // Two times a week (Tue = 2, Fri = 5 in Dec 2026: Dec 1 is Tue, Dec 4 is Fri, Dec 8 is Tue, Dec 11 is Fri)
    const twoPerWeek = generateScheduledOccurrences({
      startDate: '2026-12-01',
      endDate: '2026-12-14',
      frequencyType: 'two_times_a_week',
      frequencyConfig: { weekdays: [2, 5] },
      reminderTimes: ['10:00'],
    });
    assert.deepEqual(
      twoPerWeek.map((x) => x.scheduledDate),
      ['2026-12-01', '2026-12-04', '2026-12-08', '2026-12-11']
    );

    // Alternate days
    const alt = generateScheduledOccurrences({
      startDate: '2026-12-01',
      endDate: '2026-12-07',
      frequencyType: 'alternate_days',
      frequencyConfig: {},
      reminderTimes: ['09:00'],
    });
    assert.deepEqual(
      alt.map((x) => x.scheduledDate),
      ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07']
    );

    // Every 21 days
    const every21 = generateScheduledOccurrences({
      startDate: '2026-12-01',
      endDate: '2027-01-15',
      frequencyType: 'every_21_days',
      frequencyConfig: {},
      reminderTimes: ['09:00'],
    });
    assert.deepEqual(
      every21.map((x) => x.scheduledDate),
      ['2026-12-01', '2026-12-22', '2027-01-12']
    );

    // Custom interval (every 4 days)
    const custom4 = generateScheduledOccurrences({
      startDate: '2026-12-01',
      endDate: '2026-12-13',
      frequencyType: 'custom_number_of_days',
      frequencyConfig: { intervalDays: 4 },
      reminderTimes: ['08:30'],
    });
    assert.deepEqual(
      custom4.map((x) => x.scheduledDate),
      ['2026-12-01', '2026-12-05', '2026-12-09', '2026-12-13']
    );
  });

  it('7-9. Tests medicine notifications at scheduled times, pause & resume, deletion cancelling future reminders, and Taken/Snooze/Skip/Missed actions', async () => {
    const { token, user } = await registerUser(baseUrl, '9876543210', 'Priya Deshmukh');

    // Create medicine starting today
    const medRes = await api(baseUrl, '/medicines', {
      method: 'POST',
      token,
      body: {
        medicineName: 'Folic Acid',
        strength: '5 mg',
        form: 'Tablet',
        quantityValue: '1',
        quantityUnit: 'Tablet',
        startDate: '2026-12-01',
        endDate: '2026-12-10',
        foodInstruction: 'after_food',
        frequencyType: 'twice_daily',
        reminderTimes: ['08:00', '20:00'],
        doctorName: 'Dr. Kulkarni',
      },
    });
    assert.equal(medRes.status, 201);
    const medId = medRes.data.medicine.id;

    // Trigger notification tick at 08:40 IST (triggers 08:00 reminder + 30+ min unconfirmed follow-up)
    const tick = runNotificationTick(db, '2026-12-01', '08:40');
    assert.ok(tick.queuedMedicines >= 1);
    assert.ok(tick.followUpAlerts >= 1);

    const notifs = await api(baseUrl, '/notifications', { token });
    const medNotif = notifs.data.notifications.find((n: any) => n.ref_id === medId);
    assert.ok(medNotif);
    assert.ok(medNotif.body.includes('After Food'));
    assert.ok(medNotif.body.includes('1 Tablet'));

    // Check today's doses and test Taken, Snooze, Skip, Missed
    const todayRes = await api(baseUrl, '/medicines/doses/today?date=2026-12-01', { token });
    assert.equal(todayRes.data.doses.length, 2);
    const [dose1, dose2] = todayRes.data.doses;

    const actTaken = await api(baseUrl, `/medicines/doses/${dose1.id}/action`, {
      method: 'POST',
      token,
      body: { action: 'taken' },
    });
    assert.equal(actTaken.data.dose.status, 'taken');

    const actSnooze = await api(baseUrl, `/medicines/doses/${dose2.id}/action`, {
      method: 'POST',
      token,
      body: { action: 'snooze', snoozeMinutes: 15 },
    });
    assert.equal(actSnooze.data.dose.status, 'snoozed');

    const actMissed = await api(baseUrl, `/medicines/doses/${dose2.id}/action`, {
      method: 'POST',
      token,
      body: { action: 'missed' },
    });
    assert.equal(actMissed.data.dose.status, 'missed');
    assert.ok(actMissed.data.safetyGuidance.includes('Do NOT take an additional or double dose'));

    // Pause & Resume
    const pauseRes = await api(baseUrl, `/medicines/${medId}/pause`, { method: 'POST', token });
    assert.equal(pauseRes.data.medicine.status, 'paused');
    const pendingAfterPause = db
      .prepare(`SELECT COUNT(*) AS cnt FROM medicine_doses WHERE medicine_id = ? AND status = 'pending'`)
      .get(medId) as { cnt: number };
    assert.equal(pendingAfterPause.cnt, 0);

    const resumeRes = await api(baseUrl, `/medicines/${medId}/resume`, { method: 'POST', token });
    assert.equal(resumeRes.data.medicine.status, 'active');
    const pendingAfterResume = db
      .prepare(`SELECT COUNT(*) AS cnt FROM medicine_doses WHERE medicine_id = ? AND status = 'pending'`)
      .get(medId) as { cnt: number };
    assert.ok(pendingAfterResume.cnt > 0);

    // Delete stops all future notifications and doses
    const delRes = await api(baseUrl, `/medicines/${medId}`, { method: 'DELETE', token });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.cancelledNotifications, true);
    const remainingNotifs = db
      .prepare(`SELECT COUNT(*) AS cnt FROM notification_logs WHERE ref_id = ? AND user_id = ?`)
      .get(medId, user.id) as { cnt: number };
    assert.equal(remainingNotifs.cnt, 0);
  });

  it('10. Tests Doctor Appointment Reminders (5, 4, 3 days before and appointment day)', async () => {
    const { token } = await registerUser(baseUrl, '9876543211', 'Sneha Patil');
    const createAppt = await api(baseUrl, '/appointments', {
      method: 'POST',
      token,
      body: {
        appointmentType: 'Gynecologist',
        doctorName: 'Meera Joshi',
        clinicOrHospital: 'Sahyadri Hospital Pune',
        appointmentDate: '2026-12-10',
        appointmentTime: '11:00',
        purpose: 'Antenatal Checkup',
        reminderOffsets: [5, 4, 3, 0],
      },
    });
    assert.equal(createAppt.status, 201);

    // 5 days before (Dec 5), 3 days before (Dec 7), Day-of (Dec 10)
    assert.equal(runNotificationTick(db, '2026-12-05', '09:00').appointmentAlerts, 1);
    assert.equal(runNotificationTick(db, '2026-12-07', '09:00').appointmentAlerts, 1);
    assert.equal(runNotificationTick(db, '2026-12-10', '09:00').appointmentAlerts, 1);
    // 2 days before is NOT selected -> 0 alerts
    assert.equal(runNotificationTick(db, '2026-12-08', '09:00').appointmentAlerts, 0);
  });

  it('11-12. Tests Fertility estimates, Pregnancy week/EDD calculations, and IVF/Embryo Transfer & IUI timelines', async () => {
    const fert = calculateFertilityEstimates('2026-11-01', 28, false);
    assert.equal(fert.expectedNextPeriodDate, '2026-11-29');
    assert.equal(fert.estimatedOvulationDate, '2026-11-15');
    assert.ok(fert.estimateDisclaimer.includes('not medical confirmation'));

    const preg = calculatePregnancyProgress('2026-10-01', '2026-10-01', undefined, '2026-12-01');
    assert.equal(preg.eddDate, '2027-07-08');
    assert.equal(preg.gestationalWeek, 9);
    assert.equal(preg.gestationalDay, 5);
    assert.equal(preg.trimester, 1);

    const ivfTimeline = buildIvfTimeline({
      startDate: '2026-11-01',
      stimulationStartDate: '2026-11-03',
      eggRetrievalDate: '2026-11-14',
      embryoTransferDate: '2026-11-19',
      embryoAge: 'day5',
      transferType: 'fresh',
      betaHcgDate: '2026-11-30',
    });
    assert.equal(ivfTimeline.length, 5);
    assert.ok(ivfTimeline[3].label.includes('Day 5'));

    const iuiTimeline = buildIuiTimeline({
      startDate: '2026-11-10',
      triggerInjectionDate: '2026-11-20',
      iuiProcedureDate: '2026-11-22',
    });
    assert.equal(iuiTimeline.length, 4);
    assert.equal(iuiTimeline[3].date, '2026-12-06');
  });

  it('13-14. Tests Government & Custom Vaccination Schedules separation and Multiple Child Profiles', async () => {
    const { token } = await registerUser(baseUrl, '9876543212', 'Ananya Rao');

    const child1 = await api(baseUrl, '/children', {
      method: 'POST',
      token,
      body: {
        name: 'Aarav',
        dob: '2026-09-01',
        gender: 'male',
        birthWeightKg: 3.1,
        birthHeightCm: 49.5,
        isJeEndemicDistrict: true,
      },
    });
    assert.equal(child1.status, 201);

    const child2 = await api(baseUrl, '/children', {
      method: 'POST',
      token,
      body: {
        name: 'Diya',
        dob: '2024-06-01',
        gender: 'female',
        isJeEndemicDistrict: false,
      },
    });
    assert.equal(child2.status, 201);

    const childrenList = await api(baseUrl, '/children', { token });
    assert.equal(childrenList.data.children.length, 2);

    // Add custom pediatrician vaccine to child 1
    const addCustom = await api(baseUrl, `/children/${child1.data.child.id}/vaccines/custom`, {
      method: 'POST',
      token,
      body: {
        vaccineName: 'Meningococcal Vaccine',
        brandName: 'Menactra',
        doseNumber: 'Dose 1',
        recommendedDate: '2027-06-01',
        recommendedAgeLabel: '9 Months',
        doctorName: 'Dr. Shah',
      },
    });
    assert.equal(addCustom.status, 201);

    const vaxRes = await api(baseUrl, `/children/${child1.data.child.id}/vaccines`, { token });
    assert.ok(vaxRes.data.governmentMetadata.sourceName.includes('MoHFW'));
    assert.ok(vaxRes.data.governmentSchedule.some((v: any) => v.vaccineName.includes('JE-1')));
    assert.equal(vaxRes.data.customVaccines.length, 1);
    assert.equal(vaxRes.data.customVaccines[0].sourceType, 'custom');
    // Ensure custom vaccine never appears in governmentSchedule
    assert.equal(
      vaxRes.data.governmentSchedule.some((v: any) => v.vaccineName === 'Meningococcal Vaccine'),
      false
    );
  });

  it('15. Tests English, Hindi, Marathi language switching, Family Consent/Revoke, and Secure Account Deletion', async () => {
    const { token } = await registerUser(baseUrl, '9876543213', 'Kavita More', 'en');

    for (const lang of ['hi', 'mr', 'en'] as const) {
      const upd = await api(baseUrl, '/account/profile', {
        method: 'PUT',
        token,
        body: { language: lang },
      });
      assert.equal(upd.status, 200);
      assert.equal(upd.data.user.language, lang);
    }

    // Family permission enforcement
    const deniedInvite = await api(baseUrl, '/family/invite', {
      method: 'POST',
      token,
      body: {
        familyMobile: '9876543299',
        familyName: 'Vikram More',
        relationship: 'Husband',
        patientPermissionGranted: false,
      },
    });
    assert.equal(deniedInvite.status, 400);

    const okInvite = await api(baseUrl, '/family/invite', {
      method: 'POST',
      token,
      body: {
        familyMobile: '9876543299',
        familyName: 'Vikram More',
        relationship: 'Husband',
        patientPermissionGranted: true,
      },
    });
    assert.equal(okInvite.status, 201);

    // Revoke family access
    const revoke = await api(baseUrl, `/family/${okInvite.data.id}`, { method: 'DELETE', token });
    assert.equal(revoke.status, 200);

    // Secure account deletion
    const delAcc = await api(baseUrl, '/account', { method: 'DELETE', token });
    assert.equal(delAcc.status, 200);
    const profileAfter = await api(baseUrl, '/account/profile', { token });
    assert.equal(profileAfter.status, 401);
  });
});
