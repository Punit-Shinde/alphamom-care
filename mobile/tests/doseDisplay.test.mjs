import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doseAmountLine, doseOwner, groupByOwner, medicineSummaryParts, medicineTitle, missedDosePreview } from '../src/utils/doseDisplay.ts';
import { doseWithForm, medicineWithStrength } from '../src/i18n/translations/index.ts';

test('the form shows once: "1 Tablet", "1 Injection • Once Daily"', () => {
  assert.equal(doseAmountLine('en', '1 Tablet', 'Tablet'), '1 Tablet');
  assert.equal(doseAmountLine('en', '2 Tablets', 'Tablet'), '2 Tablets');
  assert.equal(doseAmountLine('en', '1 Injections', 'Injection'), '1 Injection');
  assert.equal(doseAmountLine('en', '5 ml', 'Syrup'), '5 ml (Syrup)');
  assert.deepEqual(
    medicineSummaryParts('en', { quantityValue: '1', quantityUnit: 'Injections', displayForm: 'Injection', routeOfAdministration: 'injection' }),
    ['1 Injection']
  );
  // An unusual route still shows
  assert.deepEqual(
    medicineSummaryParts('en', { quantityValue: '1', quantityUnit: 'Tablet', displayForm: 'Tablet', routeOfAdministration: 'vaginal' }).length,
    2
  );
  assert.equal(doseWithForm('1 Tablet', 'Tablet'), '1 Tablet');
  assert.equal(doseWithForm('1 Injections', 'Injection'), '1 Injections');
  assert.equal(doseWithForm('5 ml', 'Syrup'), '5 ml (Syrup)');
});

test('strength shows with the name, unless unknown', () => {
  assert.equal(medicineTitle('Dydrogesterone', '10 mg'), 'Dydrogesterone (10 mg)');
  assert.equal(medicineTitle('Dydrogesterone', "Don't know"), 'Dydrogesterone');
  assert.equal(medicineTitle('Dydrogesterone', ''), 'Dydrogesterone');
  assert.equal(medicineWithStrength('Calpol', '120 mg'), 'Calpol (120 mg)');
});

test('doses group by person, Mother first, each child with its own colour', () => {
  const rows = [
    { id: 1, forMemberType: 'child', forMemberId: 'c1', forMemberName: 'Yuvan' },
    { id: 2, forMemberType: 'self' },
    { id: 3, forMemberType: 'child', forMemberId: 'c2', forMemberName: 'Trisha' },
    { id: 4, forMemberType: 'child', forMemberId: 'c1', forMemberName: 'Yuvan' },
  ];
  const groups = groupByOwner(rows, (r) => doseOwner('en', r));
  assert.deepEqual(groups.map((g) => g.owner.label), ['Mother', 'Yuvan', 'Trisha']);
  assert.deepEqual(groups[1].items.map((r) => r.id), [1, 4]);
  assert.equal(doseOwner('en', rows[0]).color, doseOwner('en', rows[3]).color);
});

test('Needs attention: missed first, then doses due by now, later ones wait; one upcoming if none due', async () => {
  const { attentionQueue } = await import('../src/utils/attentionQueue.ts');
  const pending = [
    { id: 'night', scheduledTime: '21:00' },
    { id: 'morning', scheduledTime: '08:00' },
    { id: 'lateMorning', scheduledTime: '11:30' },
    { id: 'afternoon', scheduledTime: '14:00' },
  ];
  const missed = [{ id: 'm1', scheduledTime: '20:00' }];
  const vax = [{ id: 'v1', status: 'due' }, { id: 'v2', status: 'upcoming' }];
  const at9 = attentionQueue(pending, missed, vax, '09:00');
  assert.deepEqual(
    at9.map((i) => (i.kind === 'vaccine' ? i.vaccine.id : i.dose.id)),
    ['m1', 'morning', 'lateMorning', 'v1']
  );
  const at15 = attentionQueue(pending, [], [], '15:00');
  assert.deepEqual(at15.map((i) => i.dose.id), ['morning', 'lateMorning', 'afternoon']);
  // Early morning, nothing due yet: the next dose shows as upcoming
  const early = attentionQueue([{ id: 'a', scheduledTime: '14:00' }], [], [], '06:00');
  assert.equal(early.length, 1);
  assert.equal(early[0].upcoming, true);
});

test('missed dose preview counts distinct medicines and formats unsorted date bounds', () => {
  const rows = [
    { medicineName: 'A', strength: '5 mg', scheduledDate: '2026-12-26' },
    { medicineName: 'B', scheduledDate: '2026-12-21' },
    { medicineName: 'A', strength: '5 mg', scheduledDate: '2026-12-22' },
    { medicineName: 'C', scheduledDate: '2026-12-23' },
  ];
  const day = date => date.slice(-2);
  assert.deepEqual(missedDosePreview(rows, day), { medicines: 'A (5 mg), B (+1)', dates: '21 \u2192 26' });
  assert.deepEqual(missedDosePreview([rows[0]], day), { medicines: 'A (5 mg)', dates: '26' });
  assert.deepEqual(missedDosePreview([{}], day), { medicines: '', dates: '' });
});
