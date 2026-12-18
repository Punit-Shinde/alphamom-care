import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toHealthSnapshot } from '../src/ai/tools/healthTools.ts';
import { buildInsights } from '../src/ai/insights.ts';
import { expectedGainRange, slotOf } from '../src/ai/insightsTrends.ts';

const TODAY = '2026-12-18';

test('expected pregnancy weight gain band', () => {
  assert.deepEqual(expectedGainRange(13), { low: 0.5, high: 2 });
  assert.deepEqual(expectedGainRange(23), { low: 4, high: 7 });
});

test('times of day', () => {
  assert.equal(slotOf('08:00'), 'morning');
  assert.equal(slotOf('13:30'), 'afternoon');
  assert.equal(slotOf('18:00'), 'evening');
  assert.equal(slotOf('21:00'), 'night');
});

test('new insights from logs', () => {
  const s = toHealthSnapshot({
    pregnancies: [{ id: 'p1', isActive: true, lmpDate: '2026-06-01' }],
    motherHealthRecords: [
      { id: 'h1', date: '2026-06-20', weightKg: '58', bloodPressure: '110/70' },
      { id: 'h2', recordDate: '2026-12-10', weightKg: '66', bloodPressure: '142/92', bloodSugar: '95 mg/dL' },
    ],
    medicines: [{ id: 'm1', medicineName: 'Iron', status: 'active', endDate: '2026-12-30' }],
    medicineDoses: [
      { id: 'd1', medicineId: 'm1', scheduledDate: '2026-12-16', scheduledTime: '08:00', status: 'taken', actionAt: '2026-12-16T02:50:00.000Z' },
      { id: 'd2', medicineId: 'm1', scheduledDate: '2026-12-16', scheduledTime: '21:00', status: 'missed' },
      { id: 'd3', medicineId: 'm1', scheduledDate: '2026-12-17', scheduledTime: '21:00', status: 'missed' },
    ],
    careNotes: [{ id: 'n1', date: '2026-12-15', moodTag: 'tired' }, { id: 'n2', date: '2026-12-16', moodTag: 'tired' }],
    appointments: [{ id: 'a1', appointmentDate: '2026-12-22', doctorName: 'Shah', status: 'scheduled' }],
    dailyLogs: [{ id: 'l1', date: '2026-12-17', sleepHours: 7 }, { id: 'l2', date: '2026-12-18', sleepHours: 6, waterGlasses: 8 }],
  });
  const ins = buildInsights(s, '30', TODAY);
  assert.equal(ins.rangeDays, 30);
  // Vitals: only the 12-10 reading is in the last 30 days; 142/92 counts as high
  assert.deepEqual(ins.vitals.weight.map((p) => p.value), [66]);
  assert.equal(ins.vitals.highBpReadings, 1);
  assert.deepEqual(ins.vitals.sugar.map((p) => p.value), [95]);
  // Pregnancy gain uses the whole pregnancy: +8 kg by week 28 (expected 5.75 to 9.5)
  assert.equal(ins.vitals.pregnancyGain.gainKg, 8);
  assert.equal(ins.vitals.pregnancyGain.week, 28);
  assert.equal(ins.vitals.pregnancyGain.status, 'within');
  // Dose timing: night doses missed, morning taken 20 min late
  assert.equal(ins.doseTiming.worstSlot, 'night');
  assert.equal(ins.doseTiming.medianDelayMin, 20);
  // Mood, next 30 days, daily log
  assert.deepEqual(ins.mood.moods, [{ key: 'tired', count: 2 }]);
  assert.deepEqual(ins.next30.map((i) => i.kind), ['appointment', 'courseEnd']);
  assert.equal(ins.dailyLog.avgSleep, 6.5);
  assert.equal(ins.dailyLog.today.waterGlasses, 8);
  // Pregnancy range starts at LMP
  assert.equal(buildInsights(s, 'pregnancy', TODAY).rangeFrom, '2026-06-01');
});
