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

test('one active mode from the records, pregnancy first', async () => {
  const { deriveActiveMode, modeToJourney } = await import('../src/state/activeMode.ts');
  assert.equal(deriveActiveMode({}, 'planning'), 'period');
  assert.equal(deriveActiveMode({}, 'ivf'), 'ivf');
  assert.equal(deriveActiveMode({ iuiCycles: [{ status: 'active' }] }, 'planning'), 'iui');
  assert.equal(deriveActiveMode({ ivfCycles: [{ status: 'active', embryoTransferDate: '2026-12-01' }] }, 'iui'), 'transfer');
  assert.equal(
    deriveActiveMode({ pregnancies: [{ isActive: true }], ivfCycles: [{ status: 'active', embryoTransferDate: '2026-12-01' }] }, 'child_care'),
    'pregnancy'
  );
  assert.equal(deriveActiveMode({ ivfCycles: [{ status: 'completed' }] }, 'planning'), 'period');
  assert.equal(modeToJourney('period', 'child_care'), 'child_care');
  assert.equal(modeToJourney('transfer'), 'embryo_transfer');
});

test('a scanned list is saved only when every medicine card is ready', async () => {
  const { medicineDraftProblem, pendingMedicineDrafts } = await import('../src/ai/actions/saveMedicines.ts');
  const drafts = parseTextToDrafts('Tab 9yp cALPOL 25ol5 1-0-1\nTab Folvite 5 mg 1-0-0', 'scan', TODAY);
  assert.equal(pendingMedicineDrafts(drafts).length, 2);
  const bad = drafts.find((d) => /cALPOL/.test(d.medicine.medicineName));
  assert.equal(medicineDraftProblem(bad), 'low_ocr');
  assert.equal(medicineDraftProblem({ ...bad, warnings: undefined, asks: [] }), null);
});

test('period predictions pause during IVF, Transfer and IUI too', async () => {
  const { getCycleSummary } = await import('../src/ai/tools/healthTools.ts');
  const base = { periodCycles: [{ id: 'p1', startDate: '2026-10-01', endDate: '2026-10-05' }] };
  const ivf = getCycleSummary(toHealthSnapshot({ ...base, ivfCycles: [{ status: 'active' }] }), {}, TODAY);
  assert.equal(ivf.predictedNextStart, null);
  assert.equal(ivf.predictionsPausedFor, 'ivf');
  const iui = getCycleSummary(toHealthSnapshot({ ...base, iuiCycles: [{ status: 'active' }] }), {}, TODAY);
  assert.equal(iui.predictionsPausedFor, 'iui');
  // A closed cycle no longer pauses them
  assert.ok(getCycleSummary(toHealthSnapshot({ ...base, iuiCycles: [{ status: 'completed' }] }), {}, TODAY).predictedNextStart);
});

test('closing a pregnancy or cycle moves the picked journey on', async () => {
  const { journeyAfterClose } = await import('../src/state/activeMode.ts');
  // A birth goes back to period tracking; the baby shows through hasChildren (PHASES-BRIEF)
  assert.equal(journeyAfterClose({}), 'planning');
  // Another active record still decides it
  assert.equal(journeyAfterClose({ iuiCycles: [{ status: 'active' }] }), 'iui');
});

test('Alphi looks at the current IVF / IUI cycle first mid-treatment', async () => {
  const { routeQuestion } = await import('../src/ai/chat/router.ts');
  const s = toHealthSnapshot({
    ivfCycles: [{ id: 'i1', status: 'active', startDate: '2026-12-01' }],
    periodCycles: [{ id: 'p1', startDate: '2026-10-01' }],
    medicines: [{ id: 'm1', status: 'active', medicineName: 'Estradiol' }],
  });
  const calls = routeQuestion('how am i doing', s).map((c) => c.name);
  assert.equal(calls[0], 'getTreatmentCycles');
  assert.ok(!calls.includes('getCycleSummary'));
});

test('scan: column fragments join the medicine above; no junk or repeated rows', () => {
  // How the photo reader returns a prescription table, one column piece per line
  const text = [
    'Inj Clexane',
    '25/50/100 mg',
    'S/C',
    'OD x 10 days',
    'Inj Progesterone',
    '0.25/',
    '200)/300/',
    'S/C',
    'Tab Folvite 5 mg 1-0-0',
    'S/C',
    'Tab Folvite 5mg',
  ].join('\n');
  const drafts = parseTextToDrafts(text, 'scan', TODAY);
  const names = drafts.map((d) => d.medicine?.medicineName);
  assert.deepEqual(names, ['Clexane', 'Progesterone', 'Folvite']);
  for (const d of drafts) assert.match(d.medicine.medicineName, /[A-Za-z]{3,}/);
  const clexane = drafts[0].medicine;
  assert.equal(clexane.form, 'Injection');
  assert.equal(clexane.strength, '25/50/100 mg');
  assert.equal(clexane.endDate, '2026-12-26');
});

test('scan: a route-only or number-only photo makes no medicine cards', () => {
  const drafts = parseTextToDrafts('25/50/\n0.25/\nS/C\nS/C\nS/C', 'scan', TODAY);
  assert.ok(drafts.every((d) => d.kind !== 'medicine'));
});

test('a medicine with no strength read is left editable, not "Don\'t know"', () => {
  const [scan] = parseTextToDrafts('Tab Dydrogesterone 1-0-1', 'scan', TODAY);
  assert.equal(scan.medicine.strength, '');
  assert.equal(scan.medicine.strengthUnknown, false);
  const [chat] = parseTextToDrafts('add medicine Dydrogesterone at 9 pm', 'chat', TODAY);
  assert.equal(chat.medicine.strengthUnknown, false);
  assert.ok(chat.asks.some((a) => a.key === 'medStrength'));
});

test('scan: "save as note" keeps the text as a note; an instruction fills every medicine', async () => {
  const text = 'Tab Folvite 5 mg\nCap Omez 20 mg';
  const note = parseTextToDrafts(text, 'scan', TODAY, { intent: 'note' });
  assert.equal(note.length, 1);
  assert.equal(note[0].kind, 'note');

  const meds = parseTextToDrafts(text, 'scan', TODAY, {
    intent: 'medicines',
    instruction: 'add this med for 2 weeks morning and night after food',
  });
  assert.equal(meds.length, 2);
  for (const d of meds) {
    assert.deepEqual(d.medicine.reminderTimes, ['08:00', '21:00']);
    assert.equal(d.medicine.frequencyType, 'twice_daily');
    assert.equal(d.medicine.foodInstruction, 'after_food');
    assert.equal(d.medicine.startDate, TODAY);
    assert.equal(d.medicine.endDate, '2026-12-30');
    assert.ok(!(d.asks ?? []).some((a) => ['medTimes', 'medFood', 'medDays'].includes(a.key)));
  }
  // Without an instruction the same photo still asks
  const plain = parseTextToDrafts(text, 'scan', TODAY, { intent: 'medicines' });
  assert.ok(plain[0].asks.some((a) => a.key === 'medTimes'));
});
