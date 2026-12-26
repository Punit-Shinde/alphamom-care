import { test } from 'node:test';
import assert from 'node:assert/strict';

const {
  getPhaseProfile,
  getVisibleTabs,
  getVisibleCalendarLegend,
  isModuleVisible,
  profileToUserFields,
  checkPregnancyTestValue,
} = await import('../../shared/src/phaseProfile.ts');
const { handleOfflineRequest: api } = await import('../src/offline/offlineApi.ts');
const { loadDb } = await import('./stubs/offlineStorage.mjs');
const { addDays, getTodayIstDate } = await import('../../shared/src/dateUtils.ts');

const ALWAYS = ['appointment', 'medicine', 'milestone', 'dailyLog'];
const PERIOD_KEYS = ['period', 'fertile', 'ovulation'];
const sorted = (a) => [...a].sort();

// Every row of the PHASES-BRIEF table, with and without a child
const ROWS = [
  { name: 'period', choice: { stage: 'period' }, stage: 'period', method: null, view: 'periods', middle: 'fertility', legend: PERIOD_KEYS },
  { name: 'trying natural', choice: { stage: 'trying', method: 'natural' }, stage: 'trying', method: 'natural', view: 'periods', middle: 'fertility', legend: PERIOD_KEYS },
  { name: 'trying ivf', choice: { stage: 'trying', method: 'ivf' }, stage: 'trying', method: 'ivf', view: 'treatment', middle: 'pregnancy', legend: ['period'] },
  { name: 'trying iui', choice: { stage: 'trying', method: 'iui' }, stage: 'trying', method: 'iui', view: 'treatment', middle: 'pregnancy', legend: ['period'] },
  { name: 'pregnancy natural', choice: { stage: 'pregnancy', method: 'natural' }, stage: 'pregnancy', method: 'natural', view: 'pregnancy', middle: 'pregnancy', legend: [] },
  { name: 'pregnancy ivf', choice: { stage: 'pregnancy', method: 'ivf' }, stage: 'pregnancy', method: 'ivf', view: 'pregnancy', middle: 'pregnancy', legend: [] },
  { name: 'pregnancy iui', choice: { stage: 'pregnancy', method: 'iui' }, stage: 'pregnancy', method: 'iui', view: 'pregnancy', middle: 'pregnancy', legend: [] },
  { name: 'child only', choice: { stage: 'child_only' }, stage: 'child_only', method: null, view: null, middle: null, legend: [] },
];

for (const row of ROWS) {
  for (const withChild of [false, true]) {
    test(`phase profile: ${row.name}, ${withChild ? 'with' : 'without'} a child`, () => {
      const user = { ...profileToUserFields({ ...row.choice, hasChildren: withChild }), onboardingCompleted: true };
      const p = getPhaseProfile(user, {});
      const child = withChild || row.stage === 'child_only'; // child only forces the Child tab
      assert.equal(p.stage, row.stage);
      assert.equal(p.method, row.method);
      assert.equal(p.middleView, row.view);
      assert.equal(p.hasChildren, child);
      assert.equal(p.onboardingCompleted, true);
      assert.deepEqual(getVisibleTabs(p), ['home', ...(row.middle ? [row.middle] : []), ...(child ? ['children'] : []), 'medicines']);
      assert.deepEqual(sorted(getVisibleCalendarLegend(p)), sorted([...ALWAYS, ...row.legend, ...(child ? ['vaccination'] : [])]));
      assert.equal(isModuleVisible(p, 'children'), child);
      assert.equal(isModuleVisible(p, 'fertility'), row.view === 'periods');
      assert.equal(isModuleVisible(p, 'pregnancy'), row.stage === 'pregnancy');
      // In treatment the page has both IVF and IUI; in pregnancy only the method she conceived with
      const treatment = row.view === 'treatment';
      assert.equal(isModuleVisible(p, 'ivf'), treatment || row.method === 'ivf');
      assert.equal(isModuleVisible(p, 'iui'), treatment || row.method === 'iui');
    });
  }
}

test('phase profile: records win over the chosen stage', () => {
  const user = { ...profileToUserFields({ stage: 'period' }), onboardingCompleted: true };
  const preg = getPhaseProfile(user, { pregnancies: [{ isActive: true, conceptionMethod: 'ivf' }] });
  assert.equal(preg.stage, 'pregnancy');
  assert.equal(preg.method, 'ivf');
  const ivf = getPhaseProfile(user, { ivfCycles: [{ status: 'active', embryoTransferDate: '2026-08-01' }] });
  assert.deepEqual([ivf.stage, ivf.method, ivf.middleView], ['trying', 'ivf', 'treatment']);
  const iui = getPhaseProfile(user, { iuiCycles: [{ status: 'active' }] });
  assert.deepEqual([iui.stage, iui.method], ['trying', 'iui']);
});

test('phase profile: journeys from profileToUserFields', () => {
  assert.equal(profileToUserFields({ stage: 'period' }).activeJourney, 'planning');
  assert.deepEqual(profileToUserFields({ stage: 'trying', method: 'natural' }), { activeJourney: 'planning', tryingToConceive: true, conceptionMethod: 'natural' });
  assert.equal(profileToUserFields({ stage: 'trying', method: 'ivf' }).activeJourney, 'ivf');
  assert.equal(profileToUserFields({ stage: 'trying', method: 'iui' }).activeJourney, 'iui');
  assert.equal(profileToUserFields({ stage: 'pregnancy' }).activeJourney, 'pregnancy');
  assert.equal(profileToUserFields({ stage: 'pregnancy' }).conceptionMethod, 'natural');
  assert.deepEqual(profileToUserFields({ stage: 'child_only' }), { activeJourney: 'child_care', tryingToConceive: false, conceptionMethod: null, hasChildren: true });
  assert.equal(checkPregnancyTestValue('positive'), 'positive');
  assert.equal(checkPregnancyTestValue(null), null);
  assert.throws(() => checkPregnancyTestValue('maybe'));
});

async function newUser(mobile) {
  const r = await api('/auth/local-register', {
    method: 'POST',
    body: { mobile, fullName: 'Test', acceptDpdpConsent: true, acceptDisclaimer: true },
  });
  return r;
}

test('offline: a new account starts onboarding; profile fields are validated and saved', async () => {
  const { token, user } = await newUser('9876500201');
  assert.equal(user.onboardingCompleted, false);
  assert.equal(user.hasChildren, false);
  let mode = await api('/active-mode', { token });
  assert.equal(mode.profile.onboardingCompleted, false);
  assert.equal(mode.profile.stage, 'period');

  await assert.rejects(api('/account/profile', { method: 'PUT', token, body: { conceptionMethod: 'magic' } }));
  await assert.rejects(api('/account/profile', { method: 'PUT', token, body: { hasChildren: 'yes' } }));
  await api('/account/profile', {
    method: 'PUT',
    token,
    body: { ...profileToUserFields({ stage: 'trying', method: 'natural', hasChildren: false }), onboardingCompleted: true },
  });
  mode = await api('/active-mode', { token });
  assert.deepEqual([mode.profile.stage, mode.profile.method, mode.profile.onboardingCompleted], ['trying', 'natural', true]);

  // Backup keeps the fields
  const backup = await api('/account/backup', { token });
  assert.equal(backup.user.tryingToConceive, true);
  assert.equal(backup.user.onboardingCompleted, true);
});

test('offline: an existing account without onboardingCompleted is backfilled from its data', async () => {
  const { token } = await newUser('9876500202');
  await api('/children', { method: 'POST', token, body: { name: 'Aarohi', dob: addDays(getTodayIstDate(), -100) } });
  await api('/iui', { method: 'POST', token, body: { startDate: addDays(getTodayIstDate(), -5) } });
  // Make it look like an account from before onboarding existed
  const db = await loadDb();
  const uid = db.tokens[token];
  for (const k of ['onboardingCompleted', 'hasChildren', 'tryingToConceive', 'conceptionMethod']) delete db.userData[uid].user[k];

  const { user } = await api('/account/profile', { token });
  assert.equal(user.onboardingCompleted, true);
  assert.equal(user.hasChildren, true);
  assert.equal(user.tryingToConceive, true);
  assert.equal(user.conceptionMethod, 'iui');
  const mode = await api('/active-mode', { token });
  assert.deepEqual([mode.profile.stage, mode.profile.method, mode.profile.hasChildren], ['trying', 'iui', true]);
});

test('offline: adding a child turns the Child tab on and keeps the stage', async () => {
  const { token } = await newUser('9876500203');
  await api('/children', { method: 'POST', token, body: { name: 'Vihaan', dob: addDays(getTodayIstDate(), -30) } });
  const mode = await api('/active-mode', { token });
  assert.equal(mode.profile.hasChildren, true);
  assert.equal(mode.profile.stage, 'period');
  assert.equal(mode.storedJourney, 'planning');
});

test('offline: live birth turns the Child tab on and goes back to periods; ended does not add a child', async () => {
  const { token } = await newUser('9876500204');
  const lmp = addDays(getTodayIstDate(), -260);
  const { pregnancy } = await api('/pregnancy', { method: 'POST', token, body: { lmpDate: lmp } });
  assert.equal(pregnancy.conceptionMethod, 'natural');
  let mode = await api('/active-mode', { token });
  assert.deepEqual([mode.profile.stage, mode.profile.method], ['pregnancy', 'natural']);

  await assert.rejects(api(`/pregnancy/${pregnancy.id}`, { method: 'PUT', token, body: { outcome: 'twins' } }));
  const ended = await api(`/pregnancy/${pregnancy.id}`, { method: 'PUT', token, body: { outcome: 'live_birth' } });
  assert.equal(ended.pregnancy.status, 'delivered');
  mode = await api('/active-mode', { token });
  assert.deepEqual([mode.profile.stage, mode.profile.hasChildren, mode.storedJourney], ['period', true, 'planning']);

  const other = await newUser('9876500205');
  const p2 = await api('/pregnancy', { method: 'POST', token: other.token, body: { lmpDate: addDays(getTodayIstDate(), -60) } });
  await api(`/pregnancy/${p2.pregnancy.id}`, { method: 'PUT', token: other.token, body: { outcome: 'ended' } });
  mode = await api('/active-mode', { token: other.token });
  assert.deepEqual([mode.profile.stage, mode.profile.hasChildren, mode.storedJourney], ['period', false, 'planning']);
});

test('offline: positive Beta-hCG keeps IVF as the method; hidden modules have no reminders or cards', async () => {
  const { token } = await newUser('9876500206');
  const created = await api('/ivf', { method: 'POST', token, body: { embryoTransferDate: addDays(getTodayIstDate(), -3), embryoAge: 'day5' } });
  let up = await api('/reminders/upcoming', { token });
  assert.equal(up.betaHcg.length, 1);
  await api(`/ivf/${created.cycle.id}`, { method: 'PUT', token, body: { betaHcgResult: 'positive' } });
  const mode = await api('/active-mode', { token });
  assert.deepEqual([mode.profile.stage, mode.profile.method], ['pregnancy', 'ivf']);
  const preg = await api('/pregnancy', { token });
  assert.equal(preg.activePregnancy.sourceCycleId, created.cycle.id);

  // A child with the Child module switched off: no vaccine reminders, no vaccine cards
  await api('/children', { method: 'POST', token, body: { name: 'Mira', dob: getTodayIstDate() } });
  up = await api('/reminders/upcoming', { token });
  assert.ok(up.vaccines.length > 0);
  await api('/account/profile', { method: 'PUT', token, body: { hasChildren: false } });
  up = await api('/reminders/upcoming', { token });
  assert.equal(up.vaccines.length, 0);
  const db = await loadDb();
  const ud = db.userData[db.tokens[token]];
  ud.notifications.unshift({ id: 'n-vax', category: 'vaccination', ref_id: ud.vaccineRecords[0].id, meta: { kind: 'vaccination' }, status: 'sent' });
  const list = await api('/notifications', { token });
  assert.ok(!list.notifications.some((n) => n.id === 'n-vax'));
  assert.ok(ud.notifications.some((n) => n.id === 'n-vax'), 'hidden, not deleted');
});

test('offline: a daily log keeps a pregnancy test result', async () => {
  const { token } = await newUser('9876500207');
  const day = getTodayIstDate();
  const r = await api(`/daily-logs/${day}`, { method: 'PUT', token, body: { pregnancyTest: 'positive' } });
  assert.equal(r.log.pregnancyTest, 'positive');
  await assert.rejects(api(`/daily-logs/${day}`, { method: 'PUT', token, body: { pregnancyTest: 'yes' } }));
  const cleared = await api(`/daily-logs/${day}`, { method: 'PUT', token, body: { pregnancyTest: null } });
  assert.equal(cleared.log.pregnancyTest, null);
});

test('closing an IVF / IUI cycle keeps her IVF / IUI choice', async () => {
  const { journeyAfterClose } = await import('../../shared/src/activeMode.ts');
  const plan = profileToUserFields({ stage: 'trying', method: 'ivf' });
  assert.equal(journeyAfterClose({}, plan), 'ivf');
  assert.equal(journeyAfterClose({}, profileToUserFields({ stage: 'trying', method: 'iui' })), 'iui');
  assert.equal(journeyAfterClose({}, profileToUserFields({ stage: 'trying', method: 'natural' })), 'planning');
  assert.equal(journeyAfterClose({}, null), 'planning');
  // An account whose journey was already reset to planning still reads as IVF
  const p = getPhaseProfile({ ...plan, activeJourney: 'planning', onboardingCompleted: true }, {});
  assert.equal(p.method, 'ivf');
  assert.equal(p.middleView, 'treatment');
});
