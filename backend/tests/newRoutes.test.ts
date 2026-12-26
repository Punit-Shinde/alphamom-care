import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { config } from '../src/config.js';
import { createDatabase } from '../src/db.js';
import { createApp } from '../src/app.js';
import { addDays, getTodayIstDate } from '../../shared/src/dateUtils.js';
import { buildPortableBackup, restorePortableBackup } from '../src/services/backupPortable.js';

config.exposeDevOtp = true;

async function api(baseUrl: string, path: string, opts: { method?: string; token?: string; body?: unknown } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

async function registerUser(baseUrl: string, mobile: string, fullName: string) {
  const otpReq = await api(baseUrl, '/auth/request-otp', { method: 'POST', body: { mobile, purpose: 'register' } });
  assert.equal(otpReq.status, 200);
  const verify = await api(baseUrl, '/auth/verify-otp', {
    method: 'POST',
    body: {
      sessionId: otpReq.data.sessionId,
      mobile,
      otp: otpReq.data.devOtp,
      fullName,
      language: 'en',
      activeJourney: 'planning',
      acceptDpdpConsent: true,
      acceptDisclaimer: true,
    },
  });
  assert.equal(verify.status, 200);
  return { token: verify.data.token as string, user: verify.data.user };
}

const tomorrow = () => addDays(getTodayIstDate(), 1);
const medicineBody = (name: string, extra: Record<string, unknown> = {}) => ({
  medicineName: name,
  strength: '5 mg',
  form: 'Tablet',
  quantityValue: '1',
  quantityUnit: 'Tablet',
  startDate: tomorrow(),
  endDate: addDays(tomorrow(), 6),
  foodInstruction: 'after_food',
  frequencyType: 'twice_daily',
  reminderTimes: ['08:00', '20:00'],
  ...extra,
});

describe('Routes the app needs beyond the offline handler', () => {
  let db: ReturnType<typeof createDatabase>;
  let server: http.Server;
  let baseUrl: string;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    server = http.createServer(createApp(db));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  it('POST /medicines/batch saves all or nothing, only for the caller', async () => {
    const a = await registerUser(baseUrl, '9876500001', 'Asha');
    const b = await registerUser(baseUrl, '9876500002', 'Bina');

    const ok = await api(baseUrl, '/medicines/batch', {
      method: 'POST',
      token: a.token,
      body: { medicines: [medicineBody('Folic Acid'), medicineBody('Iron', { frequencyType: 'once_daily', reminderTimes: ['09:00'] })] },
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.data.medicines.length, 2);
    assert.deepEqual(ok.data.medicines.map((m: any) => m.medicine.medicineName), ['Folic Acid', 'Iron']);
    assert.ok(ok.data.medicines[0].upcomingDoses.length > 0);

    // One bad entry: nothing is added
    const bad = await api(baseUrl, '/medicines/batch', {
      method: 'POST',
      token: a.token,
      body: { medicines: [medicineBody('Calcium'), medicineBody('Bad', { form: 'Other', customForm: '' })] },
    });
    assert.equal(bad.status, 400);
    const empty = await api(baseUrl, '/medicines/batch', { method: 'POST', token: a.token, body: { medicines: [] } });
    assert.equal(empty.status, 400);
    const badDates = await api(baseUrl, '/medicines/batch', {
      method: 'POST',
      token: a.token,
      body: { medicines: [medicineBody('Late', { endDate: addDays(tomorrow(), -5) })] },
    });
    assert.equal(badDates.status, 400);

    const mine = await api(baseUrl, '/medicines', { token: a.token });
    assert.deepEqual(mine.data.all.map((m: any) => m.medicineName).sort(), ['Folic Acid', 'Iron']);
    const theirs = await api(baseUrl, '/medicines', { token: b.token });
    assert.equal(theirs.data.all.length, 0);
    const noAuth = await api(baseUrl, '/medicines/batch', { method: 'POST', body: { medicines: [medicineBody('X')] } });
    assert.equal(noAuth.status, 401);
  });

  it('Daily logs: partial updates, range checks without capping, no future dates, per user', async () => {
    const a = await registerUser(baseUrl, '9876500003', 'Asha');
    const b = await registerUser(baseUrl, '9876500004', 'Bina');
    const today = getTodayIstDate();

    const put = await api(baseUrl, `/daily-logs/${today}`, { method: 'PUT', token: a.token, body: { sleepHours: 7.3, waterGlasses: '8' } });
    assert.equal(put.status, 200);
    assert.deepEqual([put.data.log.date, put.data.log.sleepHours, put.data.log.waterGlasses, put.data.log.kickCount], [today, 7.5, 8, null]);

    // Only sent keys change; null clears one
    const more = await api(baseUrl, `/daily-logs/${today}`, {
      method: 'PUT',
      token: a.token,
      body: { kickCount: 12, waterGlasses: null, pregnancyTest: 'positive' },
    });
    assert.deepEqual(
      [more.data.log.sleepHours, more.data.log.waterGlasses, more.data.log.kickCount, more.data.log.pregnancyTest],
      [7.5, null, 12, 'positive']
    );
    assert.equal(more.data.log.id, put.data.log.id);

    // Out of range is refused and nothing changes
    for (const body of [{ sleepHours: 25 }, { waterGlasses: -1 }, { kickCount: 201 }, { sleepHours: 'lots' }, { pregnancyTest: 'maybe' }]) {
      const r = await api(baseUrl, `/daily-logs/${today}`, { method: 'PUT', token: a.token, body });
      assert.equal(r.status, 400, JSON.stringify(body));
    }
    const future = await api(baseUrl, `/daily-logs/${addDays(today, 1)}`, { method: 'PUT', token: a.token, body: { sleepHours: 8 } });
    assert.equal(future.status, 400);
    const badDate = await api(baseUrl, '/daily-logs/2026-02-30', { method: 'PUT', token: a.token, body: { sleepHours: 8 } });
    assert.equal(badDate.status, 400);
    assert.equal((await api(baseUrl, '/daily-logs/not-a-date', { token: a.token })).status, 400);

    await api(baseUrl, `/daily-logs/${addDays(today, -3)}`, { method: 'PUT', token: a.token, body: { sleepHours: 6 } });
    await api(baseUrl, `/daily-logs/${addDays(today, -100)}`, { method: 'PUT', token: a.token, body: { sleepHours: 6 } });
    const one = await api(baseUrl, `/daily-logs/${today}`, { token: a.token });
    assert.deepEqual([one.data.log.sleepHours, one.data.log.kickCount], [7.5, 12]);
    const list = await api(baseUrl, '/daily-logs', { token: a.token });
    assert.deepEqual(list.data.logs.map((l: any) => l.date), [addDays(today, -3), today]);
    const year = await api(baseUrl, '/daily-logs?days=366', { token: a.token });
    assert.equal(year.data.logs.length, 3);

    // Another user sees none of it, and writing the same date makes her own row
    assert.equal((await api(baseUrl, `/daily-logs/${today}`, { token: b.token })).data.log, null);
    assert.equal((await api(baseUrl, '/daily-logs?days=366', { token: b.token })).data.logs.length, 0);
    await api(baseUrl, `/daily-logs/${today}`, { method: 'PUT', token: b.token, body: { sleepHours: 3 } });
    assert.equal((await api(baseUrl, `/daily-logs/${today}`, { token: a.token })).data.log.sleepHours, 7.5);

    // Backups carry daily logs (in the app's shape) and restore them once
    const backup = buildPortableBackup(db, String(a.user.id));
    assert.equal(backup.dailyLogs.length, 3);
    db.prepare('DELETE FROM daily_logs WHERE user_id = ?').run(String(a.user.id));
    assert.equal(restorePortableBackup(db, String(a.user.id), backup).dailyLogs, 3);
    assert.equal(restorePortableBackup(db, String(a.user.id), backup).dailyLogs, 0);
    assert.equal((await api(baseUrl, `/daily-logs/${today}`, { token: a.token })).data.log.kickCount, 12);
  });

  it('Alphi snapshot + restore: a deleted medicine comes back as it was, once, and only for its owner', async () => {
    const a = await registerUser(baseUrl, '9876500005', 'Asha');
    const b = await registerUser(baseUrl, '9876500006', 'Bina');
    const created = await api(baseUrl, '/medicines', { method: 'POST', token: a.token, body: medicineBody('Folic Acid') });
    const medId = created.data.medicine.id;
    const dosesBefore = (db.prepare('SELECT id FROM medicine_doses WHERE medicine_id = ? ORDER BY id').all(medId) as any[]).map((d) => d.id);
    db.prepare(
      `INSERT INTO notification_logs (id, user_id, category, ref_id, dedupe_key, title, body, scheduled_for, created_at)
       VALUES ('n1', ?, 'medicine', ?, 'dk1', 't', 'b', '2026-01-01', '2026-01-01')`
    ).run(String(a.user.id), medId);

    // Validation and ownership on snapshot
    assert.equal((await api(baseUrl, '/alphi/snapshot', { method: 'POST', token: a.token, body: { kind: 'vaccine', id: medId } })).status, 400);
    assert.equal((await api(baseUrl, '/alphi/snapshot', { method: 'POST', token: b.token, body: { kind: 'medicine', id: medId } })).status, 404);

    const snap = await api(baseUrl, '/alphi/snapshot', { method: 'POST', token: a.token, body: { kind: 'medicine', id: medId } });
    assert.equal(snap.status, 200);
    assert.equal(snap.data.rows.medicines[0].id, medId);
    assert.equal(snap.data.rows.medicineDoses.length, dosesBefore.length);
    assert.equal(snap.data.rows.notifications[0].id, 'n1');
    assert.equal((await api(baseUrl, `/medicines/${medId}`, { method: 'DELETE', token: a.token })).status, 200);

    // Another user replaying the rows gets nothing, and the medicine is not created for her
    const stolen = await api(baseUrl, '/alphi/restore', { method: 'POST', token: b.token, body: { rows: snap.data.rows } });
    assert.equal(stolen.status, 404);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM medicines').get()!.n, 0);

    // Table names come from an allow-list
    const badTable = await api(baseUrl, '/alphi/restore', { method: 'POST', token: a.token, body: { rows: { users: [{ id: String(a.user.id) }] } } });
    assert.equal(badTable.status, 400);
    assert.equal((await api(baseUrl, '/alphi/restore', { method: 'POST', token: a.token, body: { rows: 'x' } })).status, 400);

    // Edited contents and user ids in the body are ignored: the server's copy is what returns
    const tampered = structuredClone(snap.data.rows);
    tampered.medicines[0].medicineName = 'Changed';
    tampered.medicines[0].userId = String(b.user.id);
    tampered.medicines[0].user_id = String(b.user.id);
    const restore = await api(baseUrl, '/alphi/restore', { method: 'POST', token: a.token, body: { rows: tampered } });
    assert.equal(restore.status, 200);
    assert.equal(restore.data.medicine.id, medId);
    assert.equal(restore.data.medicine.medicineName, 'Folic Acid');
    assert.ok(restore.data.upcomingDoses.length > 0);
    const row = db.prepare('SELECT user_id FROM medicines WHERE id = ?').get(medId) as { user_id: string };
    assert.equal(row.user_id, String(a.user.id));
    const dosesAfter = (db.prepare('SELECT id FROM medicine_doses WHERE medicine_id = ? ORDER BY id').all(medId) as any[]).map((d) => d.id);
    assert.deepEqual(dosesAfter, dosesBefore);
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM notification_logs WHERE ref_id = ?`).get(medId)!.n, 1);

    // Twice is safe: nothing is added again
    const again = await api(baseUrl, '/alphi/restore', { method: 'POST', token: a.token, body: { rows: snap.data.rows } });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.restored, {});
    assert.equal(again.data.medicine.id, medId);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM medicines').get()!.n, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM medicine_doses WHERE medicine_id = ?').get(medId)!.n, dosesBefore.length);

    // A copy past its time is not used
    await api(baseUrl, `/medicines/${medId}`, { method: 'DELETE', token: a.token });
    db.prepare(`UPDATE alphi_snapshots SET expires_at = '2000-01-01T00:00:00.000Z'`).run();
    assert.equal((await api(baseUrl, '/alphi/restore', { method: 'POST', token: a.token, body: { rows: snap.data.rows } })).status, 404);
  });

  it('Alphi snapshot + restore for a note and an appointment with its reminders', async () => {
    const a = await registerUser(baseUrl, '9876500007', 'Asha');
    const b = await registerUser(baseUrl, '9876500008', 'Bina');
    const note = await api(baseUrl, '/notes', { method: 'POST', token: a.token, body: { content: 'Felt dizzy', title: 'Morning' } });
    const noteId = note.data.note.id;
    const appt = await api(baseUrl, '/appointments', {
      method: 'POST',
      token: a.token,
      body: {
        appointmentType: 'Gynecologist',
        doctorName: 'Dr. Rao',
        appointmentDate: addDays(getTodayIstDate(), 10),
        appointmentTime: '10:30',
      },
    });
    const apptId = appt.data.appointment.id;
    db.prepare(
      `INSERT INTO notification_logs (id, user_id, category, ref_id, dedupe_key, title, body, scheduled_for, created_at)
       VALUES ('n2', ?, 'appointment', ?, 'dk2', 't', 'b', '2026-01-01', '2026-01-01')`
    ).run(String(a.user.id), apptId);

    const noteSnap = await api(baseUrl, '/alphi/snapshot', { method: 'POST', token: a.token, body: { kind: 'note', id: noteId } });
    const apptSnap = await api(baseUrl, '/alphi/snapshot', { method: 'POST', token: a.token, body: { kind: 'appointment', id: apptId } });
    assert.equal(apptSnap.data.rows.notifications.length, 1);
    await api(baseUrl, `/notes/${noteId}`, { method: 'DELETE', token: a.token });
    await api(baseUrl, `/appointments/${apptId}`, { method: 'DELETE', token: a.token });

    assert.equal((await api(baseUrl, '/alphi/restore', { method: 'POST', token: b.token, body: { rows: noteSnap.data.rows } })).status, 404);
    for (let i = 0; i < 2; i++) {
      const r1 = await api(baseUrl, '/alphi/restore', { method: 'POST', token: a.token, body: { rows: noteSnap.data.rows } });
      const r2 = await api(baseUrl, '/alphi/restore', { method: 'POST', token: a.token, body: { rows: apptSnap.data.rows } });
      assert.deepEqual([r1.status, r2.status, r1.data.medicine], [200, 200, null]);
    }
    const notes = await api(baseUrl, '/notes', { token: a.token });
    assert.deepEqual(notes.data.notes.map((n: any) => [n.id, n.content]), [[noteId, 'Felt dizzy']]);
    const appts = await api(baseUrl, '/appointments', { token: a.token });
    assert.deepEqual(appts.data.appointments.map((x: any) => x.id), [apptId]);
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM notification_logs WHERE ref_id = ?`).get(apptId)!.n, 1);
    assert.equal((await api(baseUrl, '/notes', { token: b.token })).data.notes.length, 0);
  });

  it('Dose action: Alphi snooze up to 240 minutes, late taken time kept within bounds', async () => {
    const a = await registerUser(baseUrl, '9876500009', 'Asha');
    const created = await api(baseUrl, '/medicines', { method: 'POST', token: a.token, body: medicineBody('Folic Acid') });
    const [d1, d2] = db
      .prepare('SELECT id, scheduled_at FROM medicine_doses WHERE medicine_id = ? ORDER BY scheduled_at')
      .all(created.data.medicine.id) as Array<{ id: string; scheduled_at: string }>;

    const snooze = await api(baseUrl, `/medicines/doses/${d1.id}/action`, { method: 'POST', token: a.token, body: { action: 'snooze', snoozeMinutes: 240 } });
    assert.equal(snooze.status, 200);
    const tooLong = await api(baseUrl, `/medicines/doses/${d1.id}/action`, { method: 'POST', token: a.token, body: { action: 'snooze', snoozeMinutes: 241 } });
    assert.equal(tooLong.status, 400);

    // A past dose taken late keeps the time she gave; a time in the future is ignored
    const pastDue = new Date(Date.now() - 3 * 3600_000).toISOString();
    db.prepare('UPDATE medicine_doses SET scheduled_at = ? WHERE id = ?').run(pastDue, d2.id);
    const takenAt = new Date(Date.now() - 3600_000).toISOString();
    const late = await api(baseUrl, `/medicines/doses/${d2.id}/action`, { method: 'POST', token: a.token, body: { action: 'taken', takenAt } });
    assert.equal(late.status, 200);
    assert.equal(late.data.dose.actionAt, takenAt);
    const future = new Date(Date.now() + 3600_000).toISOString();
    const r = await api(baseUrl, `/medicines/doses/${d2.id}/action`, { method: 'POST', token: a.token, body: { action: 'taken', takenAt: future } });
    assert.notEqual(r.data.dose.actionAt, future);
  });
});
