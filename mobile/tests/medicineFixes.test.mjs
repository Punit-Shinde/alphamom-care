// QA fixes, medicines (2026-12-21): skip "Custom time", dose units, scanned medicine quantity.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { handleOfflineRequest: api } = await import('../src/offline/offlineApi.ts');
const { addDays, getTodayIstDate } = await import('../../shared/src/dateUtils.ts');
const { medicineDraftProblem } = await import('../src/ai/actions/saveMedicines.ts');

const today = getTodayIstDate();
const d = (n) => addDays(today, n);

async function newUser(n) {
  const r = await api('/auth/local-register', {
    method: 'POST',
    body: { mobile: `97765${String(n).padStart(5, '0')}`, fullName: 'Test', acceptDpdpConsent: true, acceptDisclaimer: true },
  });
  return r.token;
}

test('MED-D13: skip with a custom time skips doses up to that date and time only', async () => {
  const token = await newUser(301);
  const res = await api('/medicines', {
    method: 'POST',
    token,
    body: {
      medicineName: 'Skip med',
      strength: '5 mg',
      form: 'Tablet',
      quantityValue: '1',
      quantityUnit: 'Tablet',
      startDate: d(1),
      endDate: d(10),
      foodInstruction: 'after_food',
      frequencyType: 'twice_daily',
      frequencyConfig: {},
      reminderTimes: ['08:00', '20:00'],
    },
  });
  const first = res.upcomingDoses[0];
  assert.equal(first.scheduledDate, d(1));
  assert.equal(first.scheduledTime, '08:00');
  // Until day 3 at 12:00: day 1 (both), day 2 (both) and day 3 08:00 are skipped; day 3 20:00 is not
  const out = await api(`/medicines/doses/${first.id}/action`, {
    method: 'POST',
    token,
    body: { action: 'skip', skipScope: 'until_date', skipUntilDate: d(3), skipUntilTime: '12:00' },
  });
  assert.equal(out.skippedIds.length, 5);
  const day3 = (await api(`/medicines/doses/today?date=${d(3)}`, { token })).doses;
  assert.deepEqual(
    day3.map((x) => `${x.scheduledTime}:${x.status}`),
    ['08:00:skipped', '20:00:pending']
  );
});

test('Scan: a medicine whose quantity is not a number is flagged on its own card', () => {
  const draft = (quantityValue) => ({
    id: 'x',
    kind: 'medicine',
    status: 'pending',
    medicine: { medicineName: 'Dolo', quantityValue, frequencyType: 'once_daily', reminderTimes: ['08:00'] },
  });
  assert.equal(medicineDraftProblem(draft('1')), null);
  assert.equal(medicineDraftProblem(draft('1/2')), null);
  assert.equal(medicineDraftProblem(draft('.')), 'quantity');
  assert.equal(medicineDraftProblem(draft('0')), 'quantity');
});
