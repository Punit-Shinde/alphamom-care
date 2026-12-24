// QA fixes, data layer (2026-12-21): input checks, restore, dashboard totals, new routes.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { handleOfflineRequest: api } = await import('../src/offline/offlineApi.ts');
const { addDays, getTodayIstDate } = await import('../../shared/src/dateUtils.ts');
const { INPUT_ERRORS, inputErrorCodeFor } = await import('../../shared/src/inputRules.ts');
const { getCycleSummary } = await import('../src/ai/tools/healthTools.ts');

const today = getTodayIstDate();
const d = (n) => addDays(today, n);
let seq = 200;
async function newUser() {
  seq += 1;
  const r = await api('/auth/local-register', {
    method: 'POST',
    body: { mobile: `98765${String(seq).padStart(5, '0')}`, fullName: 'Test', acceptDpdpConsent: true, acceptDisclaimer: true },
  });
  return r.token;
}
/** Asserts the call is refused with the given input-check code. */
async function refused(promise, code) {
  await assert.rejects(promise, (e) => {
    assert.equal(inputErrorCodeFor(e.message), code, `expected ${code}, got "${e.message}"`);
    return true;
  });
}
const med = (over = {}) => ({
  medicineName: 'Test med',
  strength: '5 mg',
  form: 'Tablet',
  quantityValue: '1',
  quantityUnit: 'Tablet',
  startDate: today,
  endDate: d(30),
  foodInstruction: 'after_food',
  frequencyType: 'once_daily',
  frequencyConfig: {},
  reminderTimes: ['23:59'],
  ...over,
});

test('AUTH-D01/D02: only Indian mobiles register; a profile name cannot be emptied', async () => {
  await assert.rejects(
    api('/auth/local-register', { method: 'POST', body: { mobile: '1234567890', fullName: 'X', acceptDpdpConsent: true, acceptDisclaimer: true } }),
    /Invalid mobile number/
  );
  const beforeStatus = await api('/auth/local-status', { method: 'GET' });
  assert.equal(beforeStatus.hasLocalAccounts, false);
  await assert.rejects(
    api('/auth/local-login', { method: 'POST', body: { mobile: '9123456780' } }),
    /No account found on this device/
  );
  const ok = await api('/auth/local-register', {
    method: 'POST',
    body: { mobile: '+91 91234 56780', fullName: 'X', acceptDpdpConsent: true, acceptDisclaimer: true },
  });
  assert.equal(ok.user.mobile, '+919123456780');
  const afterStatus = await api('/auth/local-status', { method: 'GET' });
  assert.equal(afterStatus.hasLocalAccounts, true);
  const loggedIn = await api('/auth/local-login', { method: 'POST', body: { mobile: '09123456780' } });
  assert.equal(loggedIn.user.id, ok.user.id);
  const again = await api('/auth/local-register', { method: 'POST', body: { mobile: '09123456780' } });
  assert.equal(again.user.id, ok.user.id);
  await refused(api('/account/profile', { method: 'PUT', token: ok.token, body: { fullName: '   ' } }), 'inputNameRequired');
});

test('MED-D01/D02/D03/D04/D10: medicine entry checks', async () => {
  const token = await newUser();
  const post = (over) => api('/medicines', { method: 'POST', token, body: med(over) });
  await refused(post({ frequencyType: 'once_a_week', frequencyConfig: { weekdays: [1, 4] } }), 'inputOnceWeekOneDay');
  await refused(post({ frequencyType: 'once_a_month', frequencyConfig: { monthDays: [1, 15] } }), 'inputOnceMonthOneDay');
  await refused(post({ frequencyType: 'custom_alternate_day_interval', frequencyConfig: { intervalDays: 1 } }), 'inputRepeatInterval');
  await refused(post({ frequencyType: 'custom_alternate_day_interval', frequencyConfig: { intervalDays: NaN } }), 'inputRepeatInterval');
  await refused(post({ quantityValue: '-5' }), 'inputQuantityInvalid');
  await refused(post({ quantityValue: '0' }), 'inputQuantityInvalid');
  await refused(post({ forMemberType: 'child', forMemberName: '' }), 'inputChildRequired');
  const weekly = await post({ frequencyType: 'once_a_week', frequencyConfig: { weekdays: [1] }, endDate: d(13) });
  const days = new Set(weekly.upcomingDoses.map((x) => x.scheduledDate));
  assert.ok(days.size <= 2, 'one dose a week');
});

test('PER-D01: Edit Pattern wins over the stored length when only one period is logged', async () => {
  const token = await newUser();
  await api('/fertility/cycles', { method: 'POST', token, body: { startDate: d(-20), cycleLength: 28 } });
  await api('/fertility/profile', { method: 'PUT', token, body: { lmpDate: d(-20), avgCycleLength: 32 } });
  const f = await api('/fertility', { token });
  assert.equal(f.profile.avgCycleLength, 32);
  assert.equal(f.estimates.expectedNextPeriodDate, d(12));
});

test('PER-D03/D04/D05: overlapping, duplicate and future periods are refused', async () => {
  const token = await newUser();
  const a = await api('/fertility/cycles', { method: 'POST', token, body: { startDate: d(-10), endDate: d(-6) } });
  await refused(api('/fertility/cycles', { method: 'POST', token, body: { startDate: d(-8) } }), 'inputPeriodOverlap');
  await refused(api('/fertility/cycles', { method: 'POST', token, body: { startDate: d(-10), endDate: d(-6) } }), 'inputPeriodDuplicate');
  await refused(api(`/fertility/cycles/${a.id}`, { method: 'PUT', token, body: { endDate: d(10) } }), 'inputPeriodEndFuture');
  await api(`/fertility/cycles/${a.id}`, { method: 'PUT', token, body: { endDate: d(-5) } });
  await api('/fertility/cycles', { method: 'POST', token, body: { startDate: d(-40), endDate: d(-36) } });
});

test('INS-D01/D02: Insights uses the Period tab gap rule and its whole-day average', async () => {
  const s = {
    periodCycles: [{ startDate: d(-100) }, { startDate: d(-35) }, { startDate: d(-5) }],
    fertilityProfile: null,
    pregnancies: [],
    ivfCycles: [],
    iuiCycles: [],
    user: { activeJourney: 'planning' },
  };
  const sum = getCycleSummary(s, { months: 6 }, today);
  assert.equal(sum.cycleLengthDays.avg, 30);
  assert.equal(sum.predictedNextStart, d(25));
});

test('SET-D01/D04: restore keeps today\'s open doses; the same backup again adds nothing', async () => {
  const token = await newUser();
  const medId = 'm-restore-1';
  const backup = {
    medicines: [{ ...med({ reminderTimes: ['00:00', '23:59'], startDate: d(-5) }), id: medId, status: 'active', displayForm: 'Tablet' }],
    medicineDoses: [
      { id: 'dz-1', medicineId: medId, scheduledDate: today, scheduledTime: '00:00', status: 'pending' },
      { id: 'dz-2', medicineId: medId, scheduledDate: d(-1), scheduledTime: '00:00', status: 'taken' },
      { id: 'dz-3', medicineId: medId, scheduledDate: d(-2), scheduledTime: '00:00', status: 'pending' },
    ],
  };
  const first = await api('/account/restore', { method: 'POST', token, body: backup });
  assert.equal(first.restoredCounts.medicines, 1);
  const todays = (await api('/medicines/doses/today', { token })).doses;
  assert.deepEqual(todays.map((x) => x.scheduledTime), ['00:00', '23:59']);
  assert.equal(todays[0].status, 'pending');
  const second = await api('/account/restore', { method: 'POST', token, body: backup });
  assert.ok(Object.values(second.restoredCounts).every((n) => n === 0), JSON.stringify(second.restoredCounts));
  assert.equal((await api('/medicines/doses/today', { token })).doses.length, 2);
});

test('HOME-D01/D02, MED-D06/D07: missed doses are all counted, newest first; history pages', async () => {
  const token = await newUser();
  const medId = 'm-missed-1';
  const doses = Array.from({ length: 15 }, (_, i) => ({
    id: `mx-${i}`,
    medicineId: medId,
    scheduledDate: d(-(i + 1)),
    scheduledTime: '08:00',
    status: 'missed',
  }));
  await api('/account/restore', {
    method: 'POST',
    token,
    body: { medicines: [{ ...med({ startDate: d(-20) }), id: medId, status: 'active' }], medicineDoses: doses.reverse() },
  });
  const dash = await api('/dashboard', { token });
  assert.equal(dash.missedDosesCount, 15);
  assert.equal(dash.missedMedicineDoses.length, 15);
  assert.equal(dash.missedMedicineDoses[0].scheduledDate, d(-1));
  const page1 = await api('/medicines/history?limit=10', { token });
  const page2 = await api('/medicines/history?limit=10&offset=10', { token });
  assert.equal(page1.total, 15);
  assert.equal(page1.history.length + page2.history.length, 15);
});

test('CHILD-D01: Vaccines Due counts every child, most urgent first', async () => {
  const token = await newUser();
  await api('/children', { method: 'POST', token, body: { name: 'Six Mo', dob: d(-182) } });
  await api('/children', { method: 'POST', token, body: { name: 'Baby New', dob: d(-3) } });
  const dash = await api('/dashboard', { token });
  assert.ok(dash.vaccinesDueCount > 6, String(dash.vaccinesDueCount));
  assert.ok(dash.upcomingVaccinations.some((v) => v.childName === 'Baby New'));
  const dates = dash.upcomingVaccinations.map((v) => v.recommendedDate);
  assert.deepEqual(dates, [...dates].sort());
});

test('CHILD-D02/D03/D04/D05/D06/D10: growth, vaccine dates, delete child', async () => {
  const token = await newUser();
  const { child } = await api('/children', { method: 'POST', token, body: { name: 'Asha', dob: d(-100) } });
  const g = (body) => api(`/children/${child.id}/growth`, { method: 'POST', token, body: { recordedDate: d(-1), ...body } });
  await refused(g({}), 'inputGrowthEmpty');
  await refused(g({ weightKg: 500 }), 'inputGrowthWeight');
  await refused(g({ weightKg: -5 }), 'inputGrowthWeight');
  await refused(g({ weightKg: 'abc' }), 'inputGrowthWeight');
  await refused(g({ heightCm: -40 }), 'inputGrowthHeight');
  await refused(g({ weightKg: 3, recordedDate: d(-120) }), 'inputDateBeforeBirth');
  const rec = await g({ weightKg: 5.2, heightCm: 58 });
  const put = await api(`/children/${child.id}/growth/${rec.id}`, { method: 'PUT', token, body: { weightKg: 5.4 } });
  assert.equal(put.record.weightKg, 5.4);
  await refused(api(`/children/${child.id}/growth/${rec.id}`, { method: 'PUT', token, body: { weightKg: 0 } }), 'inputGrowthWeight');
  await api(`/children/${child.id}/growth/${rec.id}`, { method: 'DELETE', token });
  assert.equal((await api(`/children/${child.id}/growth`, { token })).records.length, 0);

  const vax = (await api(`/children/${child.id}/vaccines`, { token })).governmentSchedule[0];
  await refused(
    api(`/children/${child.id}/vaccines/${vax.id}/complete`, { method: 'POST', token, body: { actualDate: d(-105) } }),
    'inputDateBeforeBirth'
  );
  await refused(
    api(`/children/${child.id}/vaccines/custom`, {
      method: 'POST',
      token,
      body: { vaccineName: 'Flu', doseNumber: 'Dose 1', recommendedAgeLabel: '6 months', recommendedDate: d(10), reminderDate: d(20) },
    }),
    'inputReminderAfterVaccine'
  );

  const m = await api('/medicines', {
    method: 'POST',
    token,
    body: med({ forMemberType: 'child', forMemberId: child.id, forMemberName: 'Asha' }),
  });
  await api(`/children/${child.id}`, { method: 'DELETE', token });
  assert.equal((await api('/children', { token })).children.length, 0);
  const kept = (await api('/medicines', { token })).all.find((x) => x.id === m.medicine.id);
  assert.equal(kept.forMemberName, 'Asha');
  assert.equal(kept.forMemberId, '');
});

test('IVF-D03/D04/D05/D06/D07: treatment cycle checks and delete', async () => {
  const token = await newUser();
  await refused(api('/ivf', { method: 'POST', token, body: {} }), 'inputIvfEmpty');
  await refused(api('/iui', { method: 'POST', token, body: { clinicName: 'x' } }), 'inputIuiEmpty');
  await refused(api('/ivf', { method: 'POST', token, body: { startDate: d(-30), eggsRetrieved: 'abc' } }), 'inputCountWhole');
  await refused(api('/ivf', { method: 'POST', token, body: { startDate: d(-30), embryosFrozen: -3 } }), 'inputCountWhole');
  await refused(api('/ivf', { method: 'POST', token, body: { startDate: d(-30), embryoTransferDate: d(-40) } }), 'inputTransferBeforeStart');
  await refused(
    api('/ivf', { method: 'POST', token, body: { startDate: d(-30), eggRetrievalDate: d(-16), transferType: 'fresh', embryoTransferDate: d(-20) } }),
    'inputTransferBeforeRetrieval'
  );
  await refused(api('/iui', { method: 'POST', token, body: { iuiProcedureDate: d(-6), triggerInjectionDate: d(-2) } }), 'inputTriggerAfterIui');
  const { cycle } = await api('/ivf', { method: 'POST', token, body: { startDate: d(-10), eggsRetrieved: '8' } });
  assert.equal(cycle.eggsRetrieved, 8);
  assert.equal((await api('/active-mode', { token })).storedJourney, 'ivf');
  await api(`/ivf/${cycle.id}`, { method: 'DELETE', token });
  assert.equal((await api('/ivf', { token })).cycles.length, 0);
  assert.equal((await api('/active-mode', { token })).storedJourney, 'planning');
});

test('PREG-D01/D02/D08/D09: pregnancy dates, mother vitals, milestone edit and delete', async () => {
  const token = await newUser();
  await refused(api('/pregnancy', { method: 'POST', token, body: { eddDate: d(-10) } }), 'inputEddRange');
  await refused(api('/pregnancy', { method: 'POST', token, body: { eddDate: d(300) } }), 'inputEddRange');
  await refused(api('/pregnancy', { method: 'POST', token, body: { lmpDate: d(-300) } }), 'inputLmpRange');
  const { pregnancy } = await api('/pregnancy', { method: 'POST', token, body: { lmpDate: d(-70) } });
  await refused(api('/health-records', { method: 'POST', token, body: {} }), 'inputVitalsEmpty');
  await refused(api('/health-records', { method: 'POST', token, body: { weightKg: 'abc' } }), 'inputVitalsWeight');
  await refused(api('/health-records', { method: 'POST', token, body: { bloodSugar: '9999' } }), 'inputVitalsSugar');
  await refused(api('/health-records', { method: 'POST', token, body: { bloodPressure: 'hello' } }), 'inputVitalsBp');
  await refused(api('/health-records', { method: 'POST', token, body: { bloodPressure: '400/300' } }), 'inputVitalsBp');
  const { record } = await api('/health-records', { method: 'POST', token, body: { bloodPressure: '118/76' } });
  await refused(api(`/health-records/${record.id}`, { method: 'PUT', token, body: { weightKg: '-5' } }), 'inputVitalsWeight');

  await api(`/pregnancy/${pregnancy.id}`, { method: 'PUT', token, body: { milestones: [{ date: d(-5), title: 'Kicks', notes: '' }] } });
  const ms = (await api('/pregnancy', { token })).activePregnancy.milestones[0];
  assert.ok(ms.id);
  const edited = await api(`/pregnancy/${pregnancy.id}/milestones/${ms.id}`, { method: 'PUT', token, body: { title: 'First kicks' } });
  assert.equal(edited.pregnancy.milestones[0].title, 'First kicks');
  await api(`/pregnancy/${pregnancy.id}/milestones/${ms.id}`, { method: 'DELETE', token });
  assert.equal((await api('/pregnancy', { token })).activePregnancy.milestones.length, 0);
});

test('ALPHI-D01, CON-D06: daily log out of range is refused, not capped; doctor phone and email checked', async () => {
  const token = await newUser();
  await refused(api(`/daily-logs/${today}`, { method: 'PUT', token, body: { sleepHours: 30 } }), 'inputSleepRange');
  await refused(api(`/daily-logs/${today}`, { method: 'PUT', token, body: { waterGlasses: 9999 } }), 'inputWaterRange');
  assert.equal((await api(`/daily-logs/${today}`, { token })).log, null);
  const ok = await api(`/daily-logs/${today}`, { method: 'PUT', token, body: { sleepHours: 7.5, waterGlasses: 8 } });
  assert.equal(ok.log.sleepHours, 7.5);
  await refused(api('/doctors', { method: 'POST', token, body: { doctorName: 'Dr A', phone: 'call me' } }), 'inputPhoneInvalid');
  await refused(api('/doctors', { method: 'POST', token, body: { doctorName: 'Dr A', phone: '12ab' } }), 'inputPhoneInvalid');
  await refused(api('/doctors', { method: 'POST', token, body: { doctorName: 'Dr A', email: 'not-an-email' } }), 'inputEmailInvalid');
  await api('/doctors', { method: 'POST', token, body: { doctorName: 'Dr A', phone: '+91 98220 00101', email: 'a@b.in' } });
});

test('every input-check message maps back to its code', () => {
  for (const [code, msg] of Object.entries(INPUT_ERRORS)) assert.equal(inputErrorCodeFor(msg), code);
});
