import { test } from 'node:test';
import assert from 'node:assert/strict';

const { handleOfflineRequest: api } = await import('../src/offline/offlineApi.ts');
const { addDays, getTodayIstDate } = await import('../../shared/src/dateUtils.ts');

async function newUser(mobile) {
  const r = await api('/auth/local-register', {
    method: 'POST',
    body: { mobile, fullName: 'Test', acceptDpdpConsent: true, acceptDisclaimer: true },
  });
  return r.token;
}

test('offline: transfer-only IVF has no start date; positive Beta-hCG starts one pregnancy', async () => {
  const token = await newUser('9876500101');
  const created = await api('/ivf', {
    method: 'POST',
    token,
    body: { embryoTransferDate: '2026-08-01', embryoAge: 'day5', betaHcgDate: '2026-08-11' },
  });
  const cycle = created.cycle ?? created;
  assert.equal(cycle.startDate ?? null, null);
  assert.ok(!created.pregnancyActivated);

  const pos = await api(`/ivf/${cycle.id}`, { method: 'PUT', token, body: { betaHcgResult: 'positive' } });
  assert.equal(pos.pregnancyActivated, true);
  const preg = await api('/pregnancy', { token });
  const list = preg.history;
  const active = list.filter((p) => p.isActive);
  assert.equal(active.length, 1);
  assert.equal(active[0].lmpDate, '2026-07-13');

  // Saving positive again does not start a second one
  const again = await api(`/ivf/${cycle.id}`, { method: 'PUT', token, body: { betaHcgResult: 'positive', notes: 'x' } });
  assert.ok(!again.pregnancyActivated);
});

test('offline: only one pregnancy is ever Active; ended ones can be restarted', async () => {
  const token = await newUser('9876500102');
  // A running pregnancy's LMP must be within 42 weeks of today, so the dates are relative
  const firstLmp = addDays(getTodayIstDate(), -250);
  await api('/pregnancy', { method: 'POST', token, body: { lmpDate: firstLmp } });
  await api('/pregnancy', { method: 'POST', token, body: { lmpDate: addDays(getTodayIstDate(), -60), previousOutcome: 'delivered' } });
  let list = await api('/pregnancy', { token });
  list = list.history;
  assert.equal(list.length, 2);
  assert.equal(list.filter((p) => p.status === 'active' || p.isActive).length, 1);
  const old = list.find((p) => p.lmpDate === firstLmp);
  assert.equal(old.status, 'delivered');

  await api(`/pregnancy/${old.id}`, { method: 'PUT', token, body: { isActive: true } });
  list = await api('/pregnancy', { token });
  list = list.history;
  const actives = list.filter((p) => p.isActive);
  assert.equal(actives.length, 1);
  assert.equal(actives[0].id, old.id);
  assert.equal(list.filter((p) => p.status === 'active').length, 1);

  // Editing the LMP moves the due date
  const newLmp = addDays(getTodayIstDate(), -100);
  await api(`/pregnancy/${old.id}`, { method: 'PUT', token, body: { lmpDate: newLmp } });
  list = await api('/pregnancy', { token });
  list = list.history;
  assert.equal(list.find((p) => p.id === old.id).eddDate, addDays(newLmp, 280));
});

test('offline: a vaccine marked done by mistake can be undone; JE district switch adds or drops JE doses', async () => {
  const token = await newUser('9876500103');
  const made = await api('/children', { method: 'POST', token, body: { name: 'Riyansh', dob: '2018-12-04', gender: 'male', isJeEndemicDistrict: false } });
  const child = made.child ?? made;
  const list = async () => (await api(`/children/${child.id}/vaccines`, { token })).governmentSchedule;
  const before = await list();
  assert.ok(!before.some((v) => /^nis_je_/.test(v.govVaccineId)));

  const v = before[0];
  await api(`/children/${child.id}/vaccines/${v.id}/complete`, { method: 'POST', token, body: { actualDate: '2019-01-01' } });
  assert.equal((await list()).find((x) => x.id === v.id).status, 'completed');
  await api(`/children/${child.id}/vaccines/${v.id}/uncomplete`, { method: 'POST', token });
  const undone = (await list()).find((x) => x.id === v.id);
  assert.notEqual(undone.status, 'completed');
  assert.equal(undone.actualDate, null);

  await api(`/children/${child.id}`, { method: 'PUT', token, body: { isJeEndemicDistrict: true } });
  const withJe = await list();
  assert.equal(withJe.length, before.length + 2);
  // Given JE-1 is kept when the district is switched off again; JE-2 (not given) goes
  const je1 = withJe.find((x) => x.govVaccineId === 'nis_je_1');
  await api(`/children/${child.id}/vaccines/${je1.id}/complete`, { method: 'POST', token, body: { actualDate: '2019-09-10' } });
  await api(`/children/${child.id}`, { method: 'PUT', token, body: { isJeEndemicDistrict: false } });
  const after = await list();
  assert.equal(after.length, before.length + 1);
  assert.ok(after.some((x) => x.govVaccineId === 'nis_je_1'));
});

test('offline: a child saved with JE on but missing JE doses (older build) gets them back', async () => {
  const { loadDb } = await import('./stubs/offlineStorage.mjs');
  const token = await newUser('9876500109');
  const made = await api('/children', { method: 'POST', token, body: { name: 'Yuvan', dob: '2025-06-01', gender: 'male', isJeEndemicDistrict: true } });
  const child = made.child ?? made;
  const list = async () => (await api(`/children/${child.id}/vaccines`, { token })).governmentSchedule;
  const full = (await list()).length;
  // Simulate the old build: JE flag saved, JE rows never inserted
  const db = await loadDb();
  for (const ud of Object.values(db.userData)) {
    ud.vaccineRecords = ud.vaccineRecords.filter((v) => !(v.childId === child.id && /^nis_je_/.test(v.govVaccineId ?? '')));
  }
  // Saving the profile again with JE still on (no change) must add them
  await api(`/children/${child.id}`, { method: 'PUT', token, body: { isJeEndemicDistrict: true } });
  assert.equal((await list()).length, full);
  // And just opening the list repairs it too
  for (const ud of Object.values(db.userData)) {
    ud.vaccineRecords = ud.vaccineRecords.filter((v) => !(v.childId === child.id && /^nis_je_/.test(v.govVaccineId ?? '')));
  }
  assert.equal((await list()).length, full);
  // Saving twice never duplicates
  await api(`/children/${child.id}`, { method: 'PUT', token, body: { isJeEndemicDistrict: true } });
  assert.equal((await list()).length, full);
});

test('offline: renaming a child renames her medicines too', async () => {
  const token = await newUser('9876500110');
  const made = await api('/children', { method: 'POST', token, body: { name: 'Trisha', dob: '2025-01-01', gender: 'female' } });
  const child = made.child ?? made;
  await api('/medicines', {
    method: 'POST',
    token,
    body: {
      medicineName: 'Calpol', strength: '120 mg', form: 'Syrup', quantityValue: '5', quantityUnit: 'ml',
      foodInstruction: 'after_food', frequencyType: 'once_daily', reminderTimes: ['09:00'],
      startDate: getTodayIstDate(), endDate: addDays(getTodayIstDate(), 3),
      forMemberType: 'child', forMemberId: child.id, forMemberName: 'Trisha',
    },
  });
  await api(`/children/${child.id}`, { method: 'PUT', token, body: { name: 'Trisha S' } });
  const meds = (await api('/medicines', { token })).all;
  assert.equal(meds.find((m) => m.medicineName === 'Calpol').forMemberName, 'Trisha S');
});

test('offline: an ongoing medicine keeps its end date a year ahead; strength may be empty', async () => {
  const token = await newUser('9876500177');
  const today = getTodayIstDate();
  const made = await api('/medicines', {
    method: 'POST',
    token,
    body: {
      medicineName: 'Thyronorm', strength: '', form: 'Tablet', quantityValue: '1', quantityUnit: 'Tablet',
      foodInstruction: 'before_food', frequencyType: 'once_daily', reminderTimes: ['07:00'],
      // Saved as a year ahead; pretend it was saved long ago and is now close to its end
      startDate: today, endDate: addDays(today, 10), ongoing: true,
    },
  });
  assert.equal(made.medicine.strength, '');
  assert.equal(made.medicine.ongoing, true);
  const med = (await api('/medicines', { token })).all.find((m) => m.medicineName === 'Thyronorm');
  assert.equal(med.status, 'active');
  assert.equal(med.endDate, addDays(today, 364));
});

test('offline: a "taken at" time before the dose was due or in the future is ignored', async () => {
  const token = await newUser('9876500188');
  const today = getTodayIstDate();
  const made = await api('/medicines', {
    method: 'POST',
    token,
    body: {
      medicineName: 'Iron', strength: '', form: 'Tablet', quantityValue: '1', quantityUnit: 'Tablet',
      foodInstruction: 'after_food', frequencyType: 'once_daily', reminderTimes: ['23:59'],
      startDate: today, endDate: addDays(today, 3),
    },
  });
  const list = await api('/medicines/doses/today', { token });
  const dose = (list.doses ?? list).find((d) => d.medicineId === made.medicine.id);
  if (!dose) return; // created after 23:59: nothing open today
  // Due at 23:59 today, so an hour ago is before it was due, and tomorrow is in the future
  for (const takenAt of [new Date(Date.now() - 3600_000).toISOString(), new Date(Date.now() + 86_400_000).toISOString()]) {
    const before = Date.now();
    await api(`/medicines/doses/${dose.id}/action`, { method: 'POST', token, body: { action: 'taken', takenAt } });
    const after = (await api('/medicines/doses/today', { token }));
    const saved = (after.doses ?? after).find((d) => d.id === dose.id);
    assert.ok(Date.parse(saved.actionAt) >= before - 1000, 'stamped now, not the given time');
  }
});
