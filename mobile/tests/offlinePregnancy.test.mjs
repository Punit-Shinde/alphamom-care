import { test } from 'node:test';
import assert from 'node:assert/strict';

const { handleOfflineRequest: api } = await import('../src/offline/offlineApi.ts');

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
  await api('/pregnancy', { method: 'POST', token, body: { lmpDate: '2026-01-01' } });
  await api('/pregnancy', { method: 'POST', token, body: { lmpDate: '2026-10-01', previousOutcome: 'delivered' } });
  let list = await api('/pregnancy', { token });
  list = list.history;
  assert.equal(list.length, 2);
  assert.equal(list.filter((p) => p.status === 'active' || p.isActive).length, 1);
  const old = list.find((p) => p.lmpDate === '2026-01-01');
  assert.equal(old.status, 'delivered');

  await api(`/pregnancy/${old.id}`, { method: 'PUT', token, body: { isActive: true } });
  list = await api('/pregnancy', { token });
  list = list.history;
  const actives = list.filter((p) => p.isActive);
  assert.equal(actives.length, 1);
  assert.equal(actives[0].id, old.id);
  assert.equal(list.filter((p) => p.status === 'active').length, 1);

  // Editing the LMP moves the due date
  await api(`/pregnancy/${old.id}`, { method: 'PUT', token, body: { lmpDate: '2026-07-10' } });
  list = await api('/pregnancy', { token });
  list = list.history;
  assert.equal(list.find((p) => p.id === old.id).eddDate, '2027-04-16');
});
