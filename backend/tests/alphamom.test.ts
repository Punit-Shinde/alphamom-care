import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { config } from '../src/config.js';
import { createDatabase } from '../src/db.js';
import { createApp } from '../src/app.js';
import {
  ALLOWED_FREQUENCY_TYPES,
  generateScheduledOccurrences,
} from '../../shared/src/medicineSchedule.js';
import { runNotificationTick } from '../src/services/notificationEngine.js';
import { restorePortableBackup } from '../src/services/backupPortable.js';
import { addDays, getTodayIstDate } from '../../shared/src/dateUtils.js';
import {
  buildIuiTimeline,
  buildIvfTimeline,
  calculateFertilityEstimates,
  calculatePregnancyProgress,
} from '../../shared/src/pregnancyEngine.js';

// Tests log in through the dev OTP path, which is opt-in.
config.exposeDevOtp = true;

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

    // Create medicine starting tomorrow (doses whose time already passed today are never created)
    const today = addDays(getTodayIstDate(), 1);
    const medRes = await api(baseUrl, '/medicines', {
      method: 'POST',
      token,
      body: {
        medicineName: 'Folic Acid',
        strength: '5 mg',
        form: 'Tablet',
        quantityValue: '1',
        quantityUnit: 'Tablet',
        startDate: today,
        endDate: addDays(today, 9),
        foodInstruction: 'after_food',
        frequencyType: 'twice_daily',
        reminderTimes: ['08:00', '20:00'],
        doctorName: 'Dr. Kulkarni',
      },
    });
    assert.equal(medRes.status, 201);
    const medId = medRes.data.medicine.id;

    // Trigger notification tick at 08:40 IST (triggers 08:00 reminder + 30+ min unconfirmed follow-up)
    const tick = runNotificationTick(db, today, '08:40');
    assert.ok(tick.queuedMedicines >= 1);
    assert.ok(tick.followUpAlerts >= 1);

    const notifs = await api(baseUrl, '/notifications', { token });
    const medNotif = notifs.data.notifications.find((n: any) => n.ref_id === medId && n.dedupe_key.endsWith(':due'));
    assert.ok(medNotif);
    assert.ok(medNotif.body.includes('After Food'));
    assert.ok(medNotif.body.includes('1 Tablet'));

    // Check today's doses and test Taken, Snooze, Skip, Missed
    const todayRes = await api(baseUrl, `/medicines/doses/today?date=${today}`, { token });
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
    // 61 days: 8 completed weeks and 5 days (8w5d), shown as "8 weeks 5 days"
    assert.equal(preg.completedWeeks, 8);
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
  it('Review fixes: interval doses after old start, rolling top-up, snooze re-reminder, edit keeps sent doses', async () => {
    const today = getTodayIstDate();
    const occ = generateScheduledOccurrences(
      {
        startDate: addDays(today, -50),
        endDate: addDays(today, 30),
        frequencyType: 'custom_interval_based',
        frequencyConfig: { intervalHours: 1 },
        reminderTimes: ['08:00'],
      },
      today,
      2
    );
    assert.ok(occ.length >= 48);
    assert.equal(occ[0].scheduledDate, today);

    const { token } = await registerUser(baseUrl, '9876500001', 'Asha Rao');
    const medRes = await api(baseUrl, '/medicines', {
      method: 'POST',
      token,
      body: {
        medicineName: 'Iron',
        strength: '100 mg',
        form: 'Tablet',
        quantityValue: '1',
        quantityUnit: 'Tablet',
        startDate: today,
        endDate: addDays(today, 200),
        foodInstruction: 'after_food',
        frequencyType: 'once_daily',
        reminderTimes: ['00:00'],
      },
    });
    assert.equal(medRes.status, 201);
    const medId = medRes.data.medicine.id;

    // Rolling horizon: drop doses beyond 10 days, the tick tops them up again
    db.prepare('DELETE FROM medicine_doses WHERE medicine_id = ? AND scheduled_date > ?').run(medId, addDays(today, 10));
    runNotificationTick(db, today, '00:05');
    const last = db.prepare('SELECT MAX(scheduled_date) AS d FROM medicine_doses WHERE medicine_id = ?').get(medId) as { d: string };
    assert.ok(last.d > addDays(today, 30));

    // A dose whose time already passed today (its reminder went out before the edit)
    const doseId = 'passed-dose';
    db.prepare(
      `INSERT INTO medicine_doses (id, medicine_id, user_id, scheduled_date, scheduled_time, scheduled_at, status, created_at, updated_at)
       SELECT ?, id, user_id, ?, '00:00', ?, 'pending', ?, ? FROM medicines WHERE id = ?`
    ).run(doseId, today, `${today}T00:00:00+05:30`, today, today, medId);

    // Editing something else keeps it (same id, so its reminder is not sent again)
    await api(baseUrl, `/medicines/${medId}`, { method: 'PUT', token, body: { doctorName: 'Dr. New' } });
    assert.ok(db.prepare('SELECT id FROM medicine_doses WHERE id = ?').get(doseId));

    // Snooze: once snooze_until passes, a second reminder is sent
    const past = new Date(Date.now() - 60_000).toISOString();
    db.prepare(`UPDATE medicine_doses SET status = 'snoozed', snooze_until = ? WHERE id = ?`).run(past, doseId);
    const tick = runNotificationTick(db, today, '00:20');
    assert.equal(tick.queuedMedicines, 1);

    // Moving the time to later today drops the old passed dose instead of leaving two doses today
    await api(baseUrl, `/medicines/${medId}`, { method: 'PUT', token, body: { reminderTimes: ['23:59'] } });
    const todays = db
      .prepare('SELECT scheduled_time FROM medicine_doses WHERE medicine_id = ? AND scheduled_date = ?')
      .all(medId, today) as Array<{ scheduled_time: string }>;
    assert.deepEqual(todays.map((d) => d.scheduled_time), ['23:59']);
  });

  it('Review fixes: appointment child ownership, delete scoping, cross-format restore', async () => {
    const victim = await registerUser(baseUrl, '9876500002', 'Victim');
    const attacker = await registerUser(baseUrl, '9876500003', 'Attacker');
    const child = await api(baseUrl, '/children', {
      method: 'POST',
      token: victim.token,
      body: { name: 'Kid', dob: '2025-01-01', gender: 'female', isJeEndemicDistrict: false },
    });
    const childId = child.data.child?.id ?? child.data.id;
    assert.ok(childId);

    const apptBody = {
      appointmentType: 'Gynecologist',
      doctorName: 'Meera',
      appointmentDate: addDays(getTodayIstDate(), 3),
      appointmentTime: '11:00',
      childId,
    };
    const bad = await api(baseUrl, '/appointments', { method: 'POST', token: attacker.token, body: apptBody });
    assert.equal(bad.status, 400);

    const good = await api(baseUrl, '/appointments', { method: 'POST', token: victim.token, body: apptBody });
    assert.equal(good.status, 201);
    runNotificationTick(db);
    const before = db.prepare(`SELECT COUNT(*) AS c FROM notification_logs WHERE ref_id = ?`).get(good.data.appointment.id) as { c: number };
    assert.ok(before.c > 0);
    const del = await api(baseUrl, `/appointments/${good.data.appointment.id}`, { method: 'DELETE', token: attacker.token });
    assert.equal(del.status, 404);
    const after = db.prepare(`SELECT COUNT(*) AS c FROM notification_logs WHERE ref_id = ?`).get(good.data.appointment.id) as { c: number };
    assert.equal(after.c, before.c);

    // Offline-style (camelCase, plaintext) backup restores every table and schedules doses
    const today = getTodayIstDate();
    const restore = await api(baseUrl, '/account/restore', {
      method: 'POST',
      token: attacker.token,
      body: {
        schemaVersion: '1.0',
        mode: 'offline',
        fertilityProfile: { lmpDate: '2026-11-01', avgCycleLength: 30, avgPeriodDuration: 5, irregularCycles: false },
        periodCycles: [{ id: 'pc-1', startDate: '2026-11-01', notes: 'ok' }],
        pregnancies: [{ id: 'pr-1', lmpDate: '2026-11-01', pregnancyStartDate: '2026-11-15', eddDate: '2027-08-08', isActive: true }],
        ivfCycles: [{ id: 'ivf-1', startDate: '2026-10-01', follicleRecords: [{ size: '18' }] }],
        medicines: [
          {
            id: 'med-1',
            medicineName: 'Folic',
            strength: '5 mg',
            form: 'Tablet',
            quantityValue: '1',
            quantityUnit: 'Tablet',
            startDate: today,
            endDate: addDays(today, 20),
            foodInstruction: 'after_food',
            frequencyType: 'once_daily',
            frequencyConfig: {},
            reminderTimes: ['23:59'],
            status: 'active',
          },
        ],
        appointments: [{ id: 'ap-1', appointmentType: 'Other Doctor Appointments', doctorName: 'X', appointmentDate: today, appointmentTime: '10:00', childId }],
        vaccineRecords: [{ id: 'vx-1', childId, sourceType: 'custom', vaccineName: 'X', recommendedDate: today }],
      },
    });
    assert.equal(restore.status, 200);
    const c = restore.data.restoredCounts;
    assert.equal(c.fertilityProfile, 1);
    assert.equal(c.periodCycles, 1);
    assert.equal(c.pregnancies, 1);
    assert.equal(c.ivfCycles, 1);
    assert.equal(c.medicines, 1);
    assert.equal(c.appointments, 1);
    assert.equal(c.vaccineRecords, 0); // child belongs to another user
    const appt = db.prepare('SELECT child_id FROM appointments WHERE id = ?').get('ap-1') as { child_id: string | null };
    assert.equal(appt.child_id, null);
    const doses = db.prepare('SELECT COUNT(*) AS c FROM medicine_doses WHERE medicine_id = ?').get('med-1') as { c: number };
    assert.ok(doses.c > 0);

    // Malformed rows are skipped and cannot break the reminder tick for everyone
    const badRestore = await api(baseUrl, '/account/restore', {
      method: 'POST',
      token: attacker.token,
      body: {
        schemaVersion: '2.0',
        children: [{ id: 'ch-bad', name: 'Bad', dob: 'oops' }],
        appointments: [{ id: 'ap-bad', appointmentType: 'Other Doctor Appointments', doctorName: 'X', appointmentDate: today, appointmentTime: '10:00', reminderOffsets: 'garbage' }],
        medicineDoses: [{ id: 'd-old', medicineId: 'med-1', scheduledDate: addDays(today, -5), scheduledTime: '08:00', scheduledAt: 'x', status: 'pending' }],
      },
    });
    assert.equal(badRestore.status, 200);
    assert.equal(badRestore.data.restoredCounts.children, 0);
    assert.equal(badRestore.data.restoredCounts.appointments, 0);
    assert.equal(badRestore.data.restoredCounts.medicineDoses, 0);
    assert.doesNotThrow(() => runNotificationTick(db));

    // Round trip: the server backup is portable and decrypted
    const backup = await api(baseUrl, '/account/backup', { token: attacker.token });
    assert.equal(backup.data.periodCycles[0].notes, 'ok');
    assert.deepEqual(backup.data.ivfCycles[0].follicleRecords, [{ size: '18' }]);
    assert.deepEqual(backup.data.medicines[0].reminderTimes, ['23:59']);

    // Restoring a backup into a new account while the old one still exists: ids collide, rows get new ids
    const kid = await api(baseUrl, '/children', {
      method: 'POST',
      token: attacker.token,
      body: { name: 'Kid2', dob: '2025-02-01', gender: 'male', isJeEndemicDistrict: false },
    });
    const kidId = kid.data.child?.id ?? kid.data.id;
    const full = await api(baseUrl, '/account/backup', { token: attacker.token });
    const fresh = await registerUser(baseUrl, '9876500004', 'Fresh');
    const moved = await api(baseUrl, '/account/restore', { method: 'POST', token: fresh.token, body: full.data });
    assert.equal(moved.status, 200);
    const m = moved.data.restoredCounts;
    assert.equal(m.periodCycles, 1);
    assert.equal(m.medicines, 1);
    assert.equal(m.children, 1);
    assert.ok(m.vaccineRecords > 0);
    const kidOwner = db.prepare('SELECT user_id FROM children WHERE id = ?').get(kidId) as { user_id: string };
    const copies = db.prepare('SELECT COUNT(*) AS c FROM children WHERE id <> ? AND user_id <> ?').get(kidId, kidOwner.user_id) as { c: number };
    assert.ok(copies.c >= 1);
    const vax = db
      .prepare('SELECT COUNT(*) AS c FROM vaccine_records v JOIN children c ON c.id = v.child_id WHERE v.user_id <> c.user_id')
      .get() as { c: number };
    assert.equal(vax.c, 0); // every restored vaccine points at the new account's own child
    const medDoses = db
      .prepare('SELECT COUNT(*) AS c FROM medicine_doses d JOIN medicines m ON m.id = d.medicine_id WHERE d.user_id <> m.user_id')
      .get() as { c: number };
    assert.equal(medDoses.c, 0);

    // Restoring the same backup again into the same account adds nothing
    const again = await api(baseUrl, '/account/restore', { method: 'POST', token: fresh.token, body: full.data });
    assert.equal(Object.values(again.data.restoredCounts as Record<string, number>).reduce((a, b) => a + b, 0), 0);
  });
  it('Security: reminder cap, restore row cap, tick limit, no stack traces', async () => {
    const { token } = await registerUser(baseUrl, '9876500011', 'Sec');
    const today = getTodayIstDate();
    const manyTimes = Array.from({ length: 13 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
    const med = await api(baseUrl, '/medicines', {
      method: 'POST',
      token,
      body: {
        medicineName: 'Flood',
        strength: '1 mg',
        form: 'Tablet',
        quantityValue: '1',
        quantityUnit: 'Tablet',
        startDate: today,
        endDate: addDays(today, 30),
        foodInstruction: 'after_food',
        frequencyType: 'once_daily',
        reminderTimes: manyTimes,
      },
    });
    assert.equal(med.status, 400);
    assert.match(String(med.data.error), /too_big|At most/);

    // A partial update keeps fields it does not send (Zod 4 .partial() would reset them to defaults)
    const ok = await api(baseUrl, '/medicines', {
      method: 'POST',
      token,
      body: {
        medicineName: 'Iron',
        strength: '1 mg',
        form: 'Tablet',
        quantityValue: '1',
        quantityUnit: 'Tablet',
        startDate: today,
        endDate: addDays(today, 5),
        foodInstruction: 'after_food',
        frequencyType: 'once_daily',
        reminderTimes: ['09:00'],
        doctorName: 'Dr. Rao',
      },
    });
    assert.equal(ok.status, 201, JSON.stringify(ok.data));
    const upd = await api(baseUrl, `/medicines/${ok.data.medicine.id}`, { method: 'PUT', token, body: { strength: '2 mg' } });
    assert.equal(upd.status, 200);
    const row = db.prepare('SELECT doctor_name, strength FROM medicines WHERE id = ?').get(ok.data.medicine.id) as Record<string, string>;
    assert.equal(row.doctor_name, 'Dr. Rao');
    assert.equal(row.strength, '2 mg');

    const backup = await api(baseUrl, '/account/backup', { token });
    const huge = { ...backup.data, periodCycles: Array.from({ length: 2001 }, () => ({})) };
    const restore = await api(baseUrl, '/account/restore', { method: 'POST', token, body: huge });
    assert.equal(restore.status, 400);
    assert.match(String(restore.data.error), /too many/);

    const codes: number[] = [];
    for (let i = 0; i < 4; i++) codes.push((await api(baseUrl, '/notifications/tick', { method: 'POST', token, body: {} })).status);
    assert.deepEqual(codes, [200, 200, 200, 429]);

    const bad = await fetch(`${baseUrl}/children`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: '{not json',
    });
    assert.equal(bad.status, 400);
    const text = await bad.text();
    assert.doesNotMatch(text, /at .*\.(js|ts):\d+/);
    assert.equal(JSON.parse(text).error, 'Invalid JSON body.');
  });

  it('New features: 28/32 cycle recalculation, flow/symptoms, pregnancy mid-start & pause cycles, skip-upto, 2h overdue missed, notes, doctors, global health, family profiles', async () => {
    const { token } = await registerUser(baseUrl, '9876500022', 'Ananya Joshi');
    const today = getTodayIstDate();

    // 1. Period cycle with 32 days & flow/symptoms, then next input recalculates
    const c1 = await api(baseUrl, '/fertility/cycles', {
      method: 'POST',
      token,
      body: {
        startDate: addDays(today, -64),
        endDate: addDays(today, -60),
        cycleLength: 32,
        flowIntensity: 'heavy',
        symptoms: ['cramps', 'backache'],
        notes: 'Heavy day 1',
      },
    });
    assert.equal(c1.status, 201);
    assert.equal(c1.data.avgCycleLength, 32);

    const c2 = await api(baseUrl, '/fertility/cycles', {
      method: 'POST',
      token,
      body: {
        startDate: addDays(today, -30),
        flowIntensity: 'medium',
        symptoms: ['bloating'],
      },
    });
    assert.equal(c2.status, 201);
    assert.equal(c2.data.avgCycleLength, 34); // diff between -64 and -30

    const fertBefore = await api(baseUrl, '/fertility', { token });
    assert.equal(fertBefore.data.hasActivePregnancy, false);
    assert.ok(fertBefore.data.estimates);
    assert.equal(fertBefore.data.periodHistory[0].flowIntensity, 'medium');

    // 2. Start pregnancy in the middle (16 weeks 2 days, as on a scan report) -> stops future period predictions
    const pregMid = await api(baseUrl, '/pregnancy', {
      method: 'POST',
      token,
      body: { currentWeek: 16, currentDay: 2 },
    });
    assert.equal(pregMid.status, 201);
    assert.equal(pregMid.data.pregnancy.progress.completedWeeks, 16);
    assert.equal(pregMid.data.pregnancy.progress.gestationalWeek, 17);
    assert.equal(pregMid.data.pregnancy.progress.gestationalDay, 2);

    const fertAfter = await api(baseUrl, '/fertility', { token });
    assert.equal(fertAfter.data.hasActivePregnancy, true);
    assert.equal(fertAfter.data.estimates, null);

    // 3. Global Mother Health Record + Note
    const hr = await api(baseUrl, '/health-records', {
      method: 'POST',
      token,
      body: { date: today, weightKg: '61.5', bloodPressure: '116/76', bloodSugar: '92', notes: 'Feeling energetic' },
    });
    assert.equal(hr.status, 201);
    assert.equal(hr.data.record.notes, 'Feeling energetic');

    // 4. Care Notes (Period, Mood, For Dr Next Visit)
    const noteRes = await api(baseUrl, '/notes', {
      method: 'POST',
      token,
      body: { category: 'doctor_visit', date: today, title: 'Iron question', content: 'Ask about calcium timing' },
    });
    assert.equal(noteRes.status, 201);
    const notesList = await api(baseUrl, '/notes?category=doctor_visit', { token });
    assert.equal(notesList.data.notes.length, 1);

    // 5. Doctor Contact & Family Care Profile
    const docRes = await api(baseUrl, '/doctors', {
      method: 'POST',
      token,
      body: { doctorName: 'Deshmukh', specialty: 'Gynecologist', phone: '9876543210', clinicOrHospital: 'Care Clinic' },
    });
    assert.equal(docRes.status, 201);
    const famProf = await api(baseUrl, '/family/profiles', {
      method: 'POST',
      token,
      body: { name: 'Rohan', relationship: 'Husband' },
    });
    assert.equal(famProf.status, 201);

    // 6. Medicine route, recipient, "Don't know" strength, skip-upto, and 2h overdue missed logic
    const tomorrow = addDays(today, 1);
    const medRes = await api(baseUrl, '/medicines', {
      method: 'POST',
      token,
      body: {
        medicineName: 'Calcium',
        strength: "Don't know",
        form: 'Tablet',
        routeOfAdministration: 'by_mouth',
        quantityValue: '1',
        quantityUnit: 'Tablet',
        startDate: tomorrow,
        endDate: addDays(tomorrow, 3),
        foodInstruction: 'after_food',
        frequencyType: 'twice_daily',
        reminderTimes: ['08:00', '20:00'],
        forMemberType: 'family',
        forMemberId: famProf.data.profile.id,
        forMemberName: 'Rohan',
      },
    });
    assert.equal(medRes.status, 201);
    assert.equal(medRes.data.medicine.routeOfAdministration, 'by_mouth');
    assert.equal(medRes.data.medicine.forMemberName, 'Rohan');

    // 2h overdue same-day missed marking: run tick at 10:05 IST on tomorrow -> 08:00 dose becomes missed!
    const tickRes = runNotificationTick(db, tomorrow, '10:05');
    assert.ok(tickRes.missedMarked >= 1);
    const tomorrowDoses = await api(baseUrl, `/medicines/doses/today?date=${tomorrow}`, { token });
    assert.equal(tomorrowDoses.data.doses[0].status, 'missed');
    assert.equal(tomorrowDoses.data.doses[1].status, 'pending');

    // Skip-upto: skip 20:00 dose until day after tomorrow
    const skipRes = await api(baseUrl, `/medicines/doses/${tomorrowDoses.data.doses[1].id}/action`, {
      method: 'POST',
      token,
      body: {
        action: 'skip',
        notes: 'Travelling',
        skipScope: 'until_date',
        skipUntilDate: addDays(tomorrow, 1),
      },
    });
    assert.equal(skipRes.status, 200);
    assert.ok((skipRes.data.skippedIds || []).length >= 3);

    // Backup includes new entities
    const backup = await api(baseUrl, '/account/backup', { token });
    assert.equal(backup.data.motherHealthRecords.length, 1);
    assert.equal(backup.data.careNotes.length, 1);
    assert.equal(backup.data.doctorContacts.length, 1);
    assert.equal(backup.data.familyCareProfiles.length, 1);
  });

  it('Transfer-only IVF has no made-up start date; a positive test turns on Pregnancy Mode', async () => {
    const { token } = await registerUser(baseUrl, '9876500077', 'Transfer Only');
    const created = await api(baseUrl, '/ivf', {
      method: 'POST',
      token,
      body: { startDate: null, transferType: 'fresh', embryoAge: 'day5', embryoTransferDate: '2026-07-31' },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.cycle.startDate, null);
    assert.ok(!created.data.cycle.timeline.some((s: any) => ['start', 'stim', 'retrieval'].includes(s.key)));
    assert.equal(created.data.pregnancyActivated, false);

    const positive = await api(baseUrl, `/ivf/${created.data.cycle.id}`, {
      method: 'PUT',
      token,
      body: { startDate: null, betaHcgResult: 'positive' },
    });
    assert.equal(positive.status, 200);
    assert.equal(positive.data.pregnancyActivated, true);
    assert.equal(positive.data.cycle.status, 'completed');
    assert.equal(positive.data.cycle.startDate, null);

    const preg = await api(baseUrl, '/pregnancy', { token });
    // Day 5 transfer = 2w5d, so LMP is 19 days before the transfer
    assert.equal(preg.data.activePregnancy.lmpDate, '2026-07-12');
    assert.equal(preg.data.activePregnancy.pregnancyStartDate, '2026-08-11');

    // Saving the same positive result again does not start a second pregnancy
    const again = await api(baseUrl, `/ivf/${created.data.cycle.id}`, { method: 'PUT', token, body: { betaHcgResult: 'positive' } });
    assert.equal(again.data.pregnancyActivated, false);

    const iui = await api(baseUrl, '/iui', {
      method: 'POST',
      token,
      body: { startDate: '2026-11-01', iuiProcedureDate: '2026-11-15', pregnancyTestResult: 'positive' },
    });
    assert.equal(iui.status, 201);
    assert.equal(iui.data.pregnancyActivated, false); // a pregnancy is already active
  });
  it('One active pregnancy: a new one closes the old with an outcome; restart and edit dates', async () => {
    const { token } = await registerUser(baseUrl, '9876500078', 'Two Pregnancies');
    const a = await api(baseUrl, '/pregnancy', { method: 'POST', token, body: { lmpDate: '2026-07-01' } });
    const b = await api(baseUrl, '/pregnancy', { method: 'POST', token, body: { lmpDate: '2026-10-01', previousOutcome: 'delivered' } });
    assert.equal(b.status, 201);
    let list = await api(baseUrl, '/pregnancy', { token });
    const oldA = list.data.history.find((p: any) => p.id === a.data.pregnancy.id);
    assert.equal(oldA.isActive, false);
    assert.equal(oldA.status, 'delivered');
    assert.ok(oldA.endedAt);
    assert.equal(list.data.history.filter((p: any) => p.status === 'active').length, 1);

    // Restart the first one: the running one is closed, never two active
    const re = await api(baseUrl, `/pregnancy/${a.data.pregnancy.id}`, { method: 'PUT', token, body: { isActive: true } });
    assert.equal(re.data.pregnancy.status, 'active');
    assert.equal(re.data.pregnancy.endedAt, null);
    list = await api(baseUrl, '/pregnancy', { token });
    assert.equal(list.data.activePregnancy.id, a.data.pregnancy.id);
    assert.equal(list.data.history.find((p: any) => p.id === b.data.pregnancy.id).status, 'ended');
    assert.equal(list.data.history.filter((p: any) => p.isActive).length, 1);

    // Edit dates: a new LMP moves the due date with it
    const ed = await api(baseUrl, `/pregnancy/${a.data.pregnancy.id}`, { method: 'PUT', token, body: { lmpDate: '2026-07-10', pregnancyStartDate: '2026-08-15' } });
    assert.equal(ed.data.pregnancy.eddDate, '2027-04-16');
    assert.equal(ed.data.pregnancy.status, 'active');
  });

  it('Backups keep a missing IVF / IUI start date missing, both ways', async () => {
    const { token } = await registerUser(baseUrl, '9876500078', 'Backup Start');
    await api(baseUrl, '/ivf', { method: 'POST', token, body: { startDate: null, embryoAge: 'day5', embryoTransferDate: '2026-07-31' } });
    const backup = await api(baseUrl, '/account/backup', { token });
    assert.equal(backup.data.ivfCycles[0].startDate, null);
    assert.equal(backup.data.ivfCycles[0].startDateKnown, undefined);

    // A phone backup (offline mode) with no start date restores instead of being skipped
    const other = await registerUser(baseUrl, '9876500079', 'Phone Restore');
    // Called directly: the restore route is rate limited and the suite already uses it
    const counts = restorePortableBackup(db, other.user.id, {
      ivfCycles: [{ id: 'ivf-ph-1', startDate: null, embryoAge: 'day3', embryoTransferDate: '2026-08-02' }],
      iuiCycles: [{ id: 'iui-ph-1', iuiProcedureDate: '2026-06-10' }],
    });
    assert.equal(counts.ivfCycles, 1);
    assert.equal(counts.iuiCycles, 1);
    const ivf = await api(baseUrl, '/ivf', { token: other.token });
    assert.equal(ivf.data.cycles[0].startDate, null);
    const iui = await api(baseUrl, '/iui', { token: other.token });
    assert.equal(iui.data.cycles[0].startDate, null);
  });

  it('Vaccines: undo a mark made by mistake; switching JE district adds or drops JE doses', async () => {
    const { token } = await registerUser(baseUrl, '9876500080', 'Vax Undo');
    const made = await api(baseUrl, '/children', { method: 'POST', token, body: { name: 'Riyansh', dob: '2018-12-04', gender: 'male', isJeEndemicDistrict: false } });
    const childId = made.data.child?.id ?? made.data.id;
    const list = async () => (await api(baseUrl, `/children/${childId}/vaccines`, { token })).data.governmentSchedule as any[];
    const before = await list();
    const v = before[0];
    await api(baseUrl, `/children/${childId}/vaccines/${v.id}/complete`, { method: 'POST', token, body: { actualDate: '2019-01-01' } });
    const undo = await api(baseUrl, `/children/${childId}/vaccines/${v.id}/uncomplete`, { method: 'POST', token });
    assert.equal(undo.status, 200);
    assert.equal(undo.data.vaccine.actualDate, null);
    assert.notEqual(undo.data.vaccine.status, 'completed');

    await api(baseUrl, `/children/${childId}`, { method: 'PUT', token, body: { isJeEndemicDistrict: true } });
    const withJe = await list();
    assert.equal(withJe.length, before.length + 2);
    const je1 = withJe.find((x) => x.govVaccineId === 'nis_je_1');
    await api(baseUrl, `/children/${childId}/vaccines/${je1.id}/complete`, { method: 'POST', token, body: { actualDate: '2019-09-10' } });
    await api(baseUrl, `/children/${childId}`, { method: 'PUT', token, body: { isJeEndemicDistrict: false } });
    const after = await list();
    assert.equal(after.length, before.length + 1);
  });

  it('Phase profile: new accounts onboard, older ones are backfilled, child and birth turn the Child tab on', async () => {
    // Signed in directly: the OTP route's rate limit is used up by the tests above
    const { signAuthToken, hashTokenId, hashMobile, encryptText } = await import('../src/security.js');
    const crypto = await import('node:crypto');
    const now = new Date().toISOString();
    const user = { id: crypto.randomUUID() };
    db.prepare(
      `INSERT INTO users (id, mobile_hash, mobile_encrypted, full_name, created_at, updated_at, onboarding_completed) VALUES (?, ?, ?, 'Phase', ?, ?, 0)`
    ).run(user.id, hashMobile('+919876500081'), encryptText('+919876500081'), now, now);
    const signed = signAuthToken(user.id);
    db.prepare('INSERT INTO auth_tokens (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)').run(
      crypto.randomUUID(), user.id, hashTokenId(signed.jti), signed.expiresAt, now
    );
    const token = signed.token;
    assert.equal((await api(baseUrl, '/account/profile', { token })).data.user.onboardingCompleted, false);
    let mode = await api(baseUrl, '/active-mode', { token });
    assert.deepEqual([mode.data.profile.stage, mode.data.profile.onboardingCompleted], ['period', false]);
    assert.equal((await api(baseUrl, '/account/profile', { method: 'PUT', token, body: { conceptionMethod: 'magic' } })).status, 400);
    await api(baseUrl, '/account/profile', {
      method: 'PUT',
      token,
      body: { activeJourney: 'iui', tryingToConceive: true, conceptionMethod: 'iui', onboardingCompleted: true },
    });
    mode = await api(baseUrl, '/active-mode', { token });
    assert.deepEqual([mode.data.profile.stage, mode.data.profile.method, mode.data.profile.middleView], ['trying', 'iui', 'treatment']);

    // A child: Child tab on, stage kept
    await api(baseUrl, '/children', { method: 'POST', token, body: { name: 'Aarohi', dob: addDays(getTodayIstDate(), -40) } });
    mode = await api(baseUrl, '/active-mode', { token });
    assert.deepEqual([mode.data.profile.hasChildren, mode.data.storedJourney], [true, 'iui']);

    // Pregnancy from the IUI plan keeps the method; a live birth goes back to periods
    const preg = await api(baseUrl, '/pregnancy', { method: 'POST', token, body: { lmpDate: addDays(getTodayIstDate(), -250) } });
    assert.equal(preg.data.pregnancy.conceptionMethod, 'iui');
    const ended = await api(baseUrl, `/pregnancy/${preg.data.pregnancy.id}`, { method: 'PUT', token, body: { outcome: 'live_birth' } });
    assert.equal(ended.data.pregnancy.status, 'delivered');
    mode = await api(baseUrl, '/active-mode', { token });
    assert.deepEqual([mode.data.profile.stage, mode.data.storedJourney], ['period', 'planning']);
    const me = await api(baseUrl, '/account/profile', { token });
    assert.deepEqual([me.data.user.tryingToConceive, me.data.user.conceptionMethod], [false, 'iui']);

    // An account from before onboarding: marked completed with a profile from its data
    db.prepare('UPDATE users SET onboarding_completed = NULL, has_children = 0 WHERE id = ?').run(String(user.id));
    const { backfillPhaseProfiles } = await import('../src/db.js');
    backfillPhaseProfiles(db);
    const after = await api(baseUrl, '/account/profile', { token });
    assert.deepEqual([after.data.user.onboardingCompleted, after.data.user.hasChildren], [true, true]);

    // Child module off: vaccine cards are left out of the list
    runNotificationTick(db);
    await api(baseUrl, '/account/profile', { method: 'PUT', token, body: { hasChildren: false } });
    const list = await api(baseUrl, '/notifications', { token });
    assert.ok(!list.data.notifications.some((n: { category: string }) => n.category === 'vaccination'));
  });
});
