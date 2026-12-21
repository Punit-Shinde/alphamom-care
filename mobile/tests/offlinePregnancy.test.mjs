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
