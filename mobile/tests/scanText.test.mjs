// The scan screen's text actions (select, find medicines, build a medicine) and the parser that
// turns a picked row into a medicine card. Rows below are shaped like ML Kit's output for a
// printed pharmacy bill and a typed prescription.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  pageWords,
  rangeIds,
  rowIds,
  selectionText,
  findMedicineRows,
  builtMedicineLine,
  hiddenBoxes,
  readPoorly,
  looksLikeMedicineRow,
} from '../src/components/ai/ScanStudio/textActions.ts';
import { parseScanRow } from '../src/ai/actions/draftParser.ts';

/** A page from plain rows: every word gets a box on its row (60 px per word, 40 px per row). */
function page(rows) {
  return {
    uri: 'p.jpg',
    width: 1000,
    height: 1400,
    layout: {
      width: 1000,
      height: 1400,
      rows: rows.map((text, r) => {
        const words = text.split(/\s+/).map((w, i) => ({ text: w, box: [20 + i * 60, 40 + r * 40, 70 + i * 60, 70 + r * 40] }));
        return { text, box: [20, 40 + r * 40, 20 + words.length * 60, 70 + r * 40], words };
      }),
    },
  };
}

const RX = page([
  'Dr. Mehta Clinic Pune',
  'Patient: Asha Patil Age 29',
  'Tab Folic Acid 5 mg 1-0-0 x 30 days',
  'Inj Enoxaparin 40 mg',
  'S/C OD',
  'Cap Dydrogesterone 10 mg BD after food',
  'Grand Total 450.00',
]);

test('words come in reading order, row by row', () => {
  const w = pageWords(RX, 0);
  assert.equal(w[0].text, 'Dr.');
  assert.equal(w[0].id, '0:0');
  assert.ok(w.every((x, i) => x.order === i));
  assert.equal(new Set(w.map((x) => x.row)).size, 7);
});

test('drag selects every word between, either direction; double tap selects the row', () => {
  const w = pageWords(RX, 0);
  const tab = w.find((x) => x.text === 'Tab');
  const mg = w.find((x) => x.text === 'Enoxaparin');
  const down = rangeIds(w, tab.id, mg.id);
  const up = rangeIds(w, mg.id, tab.id);
  assert.deepEqual(down, up);
  assert.equal(down.length, 11);
  assert.equal(rowIds(w, tab.id).length, 9);
});

test('selected text keeps rows on their own lines, uses fixed words and leaves hidden ones out', () => {
  const w = pageWords(RX, 0);
  const sel = new Set([...rowIds(w, w.find((x) => x.text === 'Patient:').id), ...rowIds(w, w.find((x) => x.text === 'Inj').id)]);
  const asha = w.find((x) => x.text === 'Asha');
  const enox = w.find((x) => x.text === 'Enoxaparin');
  const text = selectionText(w, sel, { [enox.id]: 'Enoxaparine' }, new Set([asha.id]));
  assert.equal(text, 'Patient: Patil Age 29\nInj Enoxaparine 40 mg');
});

test('find medicines skips the doctor, patient and total rows and joins S/C OD to the injection', () => {
  const w = pageWords(RX, 0);
  const found = findMedicineRows(w).map((r) => r.map((x) => x.text).join(' '));
  assert.deepEqual(found, [
    'Tab Folic Acid 5 mg 1-0-0 x 30 days',
    'Inj Enoxaparin 40 mg S/C OD',
    'Cap Dydrogesterone 10 mg BD after food',
  ]);
});

test('a hidden row is not found as a medicine', () => {
  const w = pageWords(RX, 0);
  const hide = new Set(rowIds(w, w.find((x) => x.text === 'Cap').id));
  assert.equal(findMedicineRows(w, {}, hide).length, 2);
  assert.equal(hiddenBoxes(w, hide, 0).length, hide.size);
  assert.equal(hiddenBoxes(w, hide, 1).length, 0);
});

test('bill noise is not a medicine row', () => {
  for (const t of ['Grand Total 450.00', 'GSTIN 27ABCDE1234', 'Dr. Mehta MBBS', 'Patient name Asha', '25/50', 'S/C']) {
    assert.equal(looksLikeMedicineRow(t), false, t);
  }
  assert.equal(looksLikeMedicineRow('Syp Calcium 5 ml HS'), true);
});

test('a medicine built field by field reads as one line', () => {
  assert.equal(builtMedicineLine({ name: 'Iron', strength: '100 mg', howOften: 'BD', days: '15', doctor: 'Dr. Rao' }), 'Iron 100 mg BD for 15 days dr Rao');
  assert.equal(builtMedicineLine({ name: 'Calcium', days: '2 weeks' }), 'Calcium 2 weeks');
});

test('a handwritten or blurred photo reads poorly', () => {
  assert.equal(readPoorly([page(['~~ ii /', '1 2', 'ab'])]), true);
  assert.equal(readPoorly([RX]), false);
});

test('found rows become medicine cards with strength, times and days', () => {
  const today = '2026-12-24';
  const folic = parseScanRow('Tab Folic Acid 5 mg 1-0-0 x 30 days', today);
  assert.equal(folic.kind, 'medicine');
  assert.match(folic.medicine.medicineName, /folic acid/i);
  assert.equal(folic.medicine.strength, '5 mg');
  assert.equal(folic.medicine.reminderTimes.length, 1);
  assert.equal(folic.medicine.endDate, '2027-01-22');

  const dyd = parseScanRow('Cap Dydrogesterone 10 mg BD after food', today);
  assert.match(dyd.medicine.medicineName, /dydrogesterone/i);
  assert.equal(dyd.medicine.reminderTimes.length, 2);
  assert.equal(dyd.medicine.foodInstruction, 'after_food');

  const inj = parseScanRow('Inj Enoxaparin 40 mg S/C OD', today);
  assert.equal(inj.medicine.form, 'Injection');
  assert.match(inj.medicine.medicineName, /enoxaparin/i);
  assert.doesNotMatch(inj.medicine.medicineName, /s\/c/i);

  // HS is bedtime on a prescription
  assert.deepEqual(parseScanRow('Syp Calcium 5 ml HS', today).medicine.reminderTimes, ['21:00']);
  assert.equal(parseScanRow('Iron 100 mg BD for 15 days dr Rao', today).medicine.doctorName.toLowerCase(), 'rao');
});
