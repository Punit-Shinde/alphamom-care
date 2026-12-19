import { test } from 'node:test';
import assert from 'node:assert/strict';
import { looksGarbled, parseTextToDrafts } from '../src/ai/actions/draftParser.ts';
import { buildRoutedMessage, cutRepetition } from '../src/ai/chat/replyGuards.ts';
import { getAppointments, toHealthSnapshot } from '../src/ai/tools/healthTools.ts';

const TODAY = '2026-12-17';

test('misread scan names are flagged, real names are not', () => {
  for (const n of ['Calcium + Vitamin D31 ()', '9yp cALPOL 25ol5) QGH', 'cALPOL 250']) assert.equal(looksGarbled(n), true, n);
  for (const n of ['Folvite 5 mg', 'Vitamin B12 injection', 'Calcium + Vitamin D3', 'Progesterone 200mg', 'Dolo 650', 'Thyronorm 50mcg', 'DHA', 'Iron 100mg'])
    assert.equal(looksGarbled(n), false, n);
});

test('a garbled scanned medicine carries the low_ocr warning', () => {
  const drafts = parseTextToDrafts('Tab 9yp cALPOL 25ol5 1-0-1\nTab Folvite 5 mg 1-0-0', 'scan', TODAY);
  const bad = drafts.find((d) => /cALPOL/.test(d.medicine?.medicineName ?? ''));
  const good = drafts.find((d) => /Folvite/i.test(d.medicine?.medicineName ?? ''));
  assert.ok(bad?.warnings?.includes('low_ocr'));
  assert.ok(!good?.warnings?.includes('low_ocr'));
});

test('a looping reply is cut before the repeats', () => {
  const s = 'Your week looks good. I was celebrating the pregnancy. I was celebrating the pregnancy. I was celebrating the pregnancy.';
  assert.equal(cutRepetition(s), 'Your week looks good. I was celebrating the pregnancy.');
  assert.equal(cutRepetition('Take iron after lunch. Take folic acid in the morning.'), null);
});

test('routed facts keep today, the mother and the children apart', () => {
  const msg = buildRoutedMessage(
    TODAY,
    [
      { name: 'getMedicines', text: 'Medicines added:\n- iron' },
      { name: 'getChildSummary', text: 'Children:\n- Aarav, age months 36' },
    ],
    'how are we doing'
  );
  assert.match(msg, /^TODAY'S DATE: 2026-12-17/);
  assert.ok(msg.indexOf("THE MOTHER'S RECORDS") < msg.indexOf("HER CHILDREN'S RECORDS"));
  assert.match(msg, /HER CHILDREN'S RECORDS[^]*Aarav/);
});

test('appointments skip cancelled visits and say whose they are', () => {
  const s = toHealthSnapshot({
    children: [{ id: 'c1', name: 'Aarav' }],
    appointments: [
      { id: 'a1', appointmentDate: '2026-12-20', doctorName: 'Shah', status: 'scheduled' },
      { id: 'a2', appointmentDate: '2026-12-21', doctorName: 'Rao', status: 'cancelled' },
      { id: 'a3', appointmentDate: '2026-12-22', doctorName: 'Mehta', status: 'scheduled', childId: 'c1' },
    ],
  });
  const r = getAppointments(s, { status: 'upcoming' }, TODAY);
  assert.deepEqual(r.appointments.map((a) => a.doctor), ['Shah', 'Mehta']);
  assert.equal(r.appointments[1].for, 'child Aarav');
});

test('no next period is predicted during a pregnancy', async () => {
  const { getCycleSummary } = await import('../src/ai/tools/healthTools.ts');
  const base = { periodCycles: [{ id: 'p1', startDate: '2026-10-01', endDate: '2026-10-05' }] };
  assert.ok(getCycleSummary(toHealthSnapshot(base), {}, TODAY).predictedNextStart);
  const preg = getCycleSummary(toHealthSnapshot({ ...base, pregnancies: [{ id: 'g', isActive: true, lmpDate: '2026-10-01' }] }), {}, TODAY);
  assert.equal(preg.predictedNextStart, null);
  assert.equal(preg.predictionsPausedForPregnancy, true);
});
