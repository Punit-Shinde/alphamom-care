import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getNext30Days } from '../src/ai/insightsTrends.ts';
import { toHealthSnapshot } from '../src/ai/tools/healthTools.ts';

const TODAY = '2026-12-17';

test('Next 30 days items say whose they are, and are not capped before filtering', () => {
  const s = toHealthSnapshot({
    children: [{ id: 'c1', name: 'Aarohi' }, { id: 'c2', name: 'Vihaan' }],
    appointments: [
      { appointmentDate: '2026-12-20', doctorName: 'Shah', status: 'scheduled' },
      { appointmentDate: '2026-12-21', doctorName: 'Rao', status: 'scheduled', childId: 'c2' },
    ],
    vaccineRecords: [
      ...Array.from({ length: 14 }, (_, i) => ({ childId: 'c1', vaccineName: `V${i}`, recommendedDate: '2026-12-22' })),
      { childId: 'gone', vaccineName: 'Orphan', recommendedDate: '2026-12-22' },
    ],
    medicines: [{ medicineName: 'Iron', status: 'active', endDate: '2027-01-05' }],
  });
  const items = getNext30Days(s, TODAY);
  assert.equal(items.length, 17, 'no cap, orphan vaccine dropped');
  assert.equal(items.find((i) => i.title === 'Shah').owner, 'mom');
  const rao = items.find((i) => i.title === 'Rao');
  assert.equal(rao.owner, 'c2');
  assert.equal(rao.ownerName, 'Vihaan');
  assert.equal(items.find((i) => i.kind === 'courseEnd').owner, 'meds');
  assert.ok(items.filter((i) => i.owner === 'c1').every((i) => i.ownerName === 'Aarohi'));
});

test('Next 30 days names a vaccine with its dose, like the Child Vaccines card', () => {
  const s = toHealthSnapshot({
    children: [{ id: 'c1', name: 'Aarohi' }],
    vaccineRecords: [
      { childId: 'c1', vaccineName: 'Influenza', doseNumber: 'Dose 1', recommendedDate: '2026-12-22' },
      { childId: 'c1', vaccineName: 'OPV Dose 2', doseNumber: 'Dose 2', recommendedDate: '2026-12-23' },
    ],
  });
  const titles = getNext30Days(s, TODAY).map((i) => i.title);
  assert.deepEqual(titles, ['Influenza Dose 1', 'OPV Dose 2']);
});
