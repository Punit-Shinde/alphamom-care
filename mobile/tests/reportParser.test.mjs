// Lab and ultrasound reports read into Health Vitals and a pregnancy scan record.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReport, reportKind, reportDate } from '../src/ai/actions/reportParser.ts';
import { reportDrafts } from '../src/ai/actions/draftParser.ts';

const today = '2026-12-24';

test('an obstetric ultrasound gives weeks, due date, baby weight and heartbeat', () => {
  const text = `CITY SONOGRAPHY CENTRE
Date: 20/12/2026
OBSTETRIC USG (GROWTH SCAN)
Single live intrauterine fetus.
FHR: 148 bpm
BPD 6.1 cm  HC 22.4 cm  AC 19.8 cm  FL 4.5 cm
Gestational age: 24 weeks 3 days
EFW: 650 g
EDD by USG: 12/04/2027
Impression: No obvious anomaly seen.`;
  const r = parseReport(text, today);
  assert.equal(r.pregScan.scanType, 'Growth Scan');
  assert.equal(r.pregScan.date, '2026-12-20');
  assert.equal(r.pregScan.gaWeeks, 24);
  assert.equal(r.pregScan.gaDays, 3);
  assert.equal(r.pregScan.eddDate, '2027-04-12');
  assert.equal(r.pregScan.findings, '24 weeks 3 days • EDD 12-04-2027 • Baby weight 650 g • Heartbeat 148 bpm • Normal');
  // The baby's weight is never the mother's
  assert.equal(r.health, undefined);
});

test('short forms: GA 12W2D, NT scan', () => {
  const r = parseReport('NT SCAN report. CRL 58 mm. GA: 12W 2D. NT 1.2 mm. FHR 160/min', today);
  assert.equal(r.pregScan.scanType, 'NT Scan');
  assert.equal(r.pregScan.gaWeeks, 12);
  assert.equal(r.pregScan.gaDays, 2);
  assert.match(r.pregScan.findings, /Heartbeat 160 bpm/);
});

test('a blood report gives BP, fasting sugar and weight, with Hb and TSH in the notes', () => {
  const text = `PATHOLOGY LAB    Collected on 22-12-2026
Haemoglobin (Hb)      10.4  g/dL   11.5 - 15
Fasting Blood Sugar   92    mg/dL
Post Prandial Blood Sugar  134 mg/dL
TSH  2.85 uIU/mL
BP 118/76   Weight 61.5 kg`;
  assert.equal(reportKind(text), 'lab');
  const r = parseReport(text, today);
  assert.equal(r.pregScan, undefined);
  assert.deepEqual(r.health, { date: '2026-12-22', weightKg: '61.5', bloodPressure: '118/76', bloodSugar: '92', notes: 'Hb 10.4 g/dL, TSH 2.85, PP sugar 134 mg/dL' });
});

test('a future or impossible report date falls back to today', () => {
  assert.equal(parseReport('Date: 31/02/2026 Hb 11.2', today).health.date, today);
  assert.equal(parseReport('Date: 02/01/2027 Hb 11.2', today).health.date, today);
  assert.equal(reportDate('31', '02', '2026'), '');
  assert.equal(reportDate('5', '1', '27'), '2027-01-05');
});

test('a prescription or a bill is not a report', () => {
  assert.equal(reportKind('Tab Folic Acid 5 mg 1-0-0 x 30 days\nCap Dydrogesterone 10 mg BD'), '');
  assert.deepEqual(parseReport('Grand Total 450.00 GST 18%', today), {});
});

test('report cards: a scan record and the vitals, each its own card', () => {
  const d = reportDrafts('USG report: GA 30 weeks 1 day, EFW 1.45 kg. Mother BP 124/82', 'scan', today);
  assert.deepEqual(d.map((x) => x.kind), ['pregScan', 'health']);
  assert.match(d[0].pregScan.findings, /Baby weight 1.45 kg/);
  assert.equal(d[1].health.bloodPressure, '124/82');
  assert.equal(d[1].health.weightKg, '');
});
