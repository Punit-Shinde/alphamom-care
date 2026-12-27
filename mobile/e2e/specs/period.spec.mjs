// Period & Fertility tab: setup form, cycles, predictions, Home Care Calendar, pause in Pregnancy / IVF / IUI.
import { test } from '@playwright/test';
import { createQA, register, goTab, tap, fill, screenText, hasText, todayIst, settle, closeDialogs, pickDateInOpenCalendar, clickLikeFinger, pickQuickDateField } from '../lib/qa.mjs';
import {
  inputValues,
  pickDateNth,
  addDays,
  fmt,
  expectedEstimates,
  calendarMonthMarks,
  calendarGoToMonth,
  lines,
  lineAfter,
  isSelected,
  sharedQA,
  tapC,
} from '../lib/period-helpers.mjs';
// Pregnancy / IVF / IUI date fields are typed or quick date fields (no tap on the label)
import { pickDate as pickPregDate } from '../lib/preg-helpers.mjs';

const T = todayIst();
const START = 'Period Start Date *';
const END = 'Period End Date (Optional)';

/** The three Fertility Window dates on the Period tab. */
async function windowDates(page) {
  const ov = await lineAfter(page, 'Estimated Ovulation Date');
  const fw = await lineAfter(page, 'Estimated Fertile Window');
  const next = await lineAfter(page, 'Expected Next Period (Est.)');
  return { ov, fw, next };
}

function expectWindow(e) {
  return { ov: fmt(e.ov), fw: `${fmt(e.fertileStart)} → ${fmt(e.fertileEnd)}`, next: fmt(e.next) };
}

/** Compares expected calendar marks ({iso: 'period'|'fertile'|'ovulation'|''}) with the Home calendar. */
/** Closes the Care Calendar day page if Home is showing it. */
async function closeDayPage(page) {
  for (let i = 0; i < 3; i++) {
    if (!(await hasText(page, 'Care Calendar', { exact: true })) || (await hasText(page, 'Tap a date to view & manage'))) return;
    const back = page.getByLabel('Back', { exact: true }).filter({ visible: true });
    if (!(await back.count())) return;
    await back.first().click();
    await settle(page, 500);
  }
}

async function calendarMismatches(page, expected) {
  await goTab(page, 'Home');
  await closeDayPage(page);
  await page.getByText('Care Calendar', { exact: true }).first().scrollIntoViewIfNeeded();
  await settle(page, 500);
  const byMonth = {};
  for (const iso of Object.keys(expected)) (byMonth[iso.slice(0, 7)] ||= []).push(iso);
  const bad = [];
  for (const month of Object.keys(byMonth).sort()) {
    await calendarGoToMonth(page, `${month}-01`);
    const marks = await calendarMonthMarks(page);
    for (const iso of byMonth[month]) {
      if ((marks[iso] ?? 'missing') !== expected[iso]) bad.push(`${fmt(iso)}: expected ${expected[iso] || 'none'}, got ${marks[iso] || 'none'}`);
    }
  }
  return bad;
}

async function backToCalendarToday(page) {
  const todayChip = page.getByText('Today', { exact: true }).filter({ visible: true });
  // The month bar shows a Today chip when another month is open
  await calendarGoToMonth(page, T);
  void todayChip;
}

async function legend(page, label) {
  await page.getByText(label, { exact: true }).filter({ visible: true }).first().click();
  await settle(page, 300);
}

/** Pregnancy tab > Pregnancy > From LMP > Activate. */
async function activatePregnancy(page, lmp) {
  await goTab(page, 'Pregnancy');
  await tapC(page, 'Pregnancy', { nth: 'first' }).catch(() => {});
  const ok = await pickPregDate(page, 'Last Menstrual Period (LMP)', lmp);
  if (!ok) throw new Error('LMP date could not be picked');
  await tapC(page, 'Activate Pregnancy Mode');
  await settle(page, 1200);
  // A confirm step, if there is one
  for (const c of ['Activate', 'Confirm', 'Yes', 'Continue']) {
    const b = page.getByText(c, { exact: true }).filter({ visible: true });
    if (await b.count()) {
      await clickLikeFinger(b.last());
      await settle(page, 800);
    }
  }
}

/** Setup form: one cycle with start (and optional end), cycle length chip, then Save Cycles. */
async function setupOneCycle(page, start, end = '') {
  await goTab(page, 'Periods');
  if (!(await pickDateNth(page, START, 0, start))) throw new Error('start date could not be picked');
  if (end && !(await pickDateNth(page, END, 1, end))) throw new Error('end date could not be picked');
  await tapC(page, 'Save Cycles');
  await page.getByText('Your Cycle Overview', { exact: true }).first().waitFor({ timeout: 15000 });
  await settle(page, 500);
}

test('period: setup form, 3 cycles, predictions, calendar, edit and delete', async ({ page }) => {
  const qa = sharedQA(page, 'period');
  await register(page);

  await qa.check('PER-01', 'New account: Period tab shows the setup form with defaults', 'Setup form; Cycle 1 start = today; end empty; 28 Days chip selected; Regular Cycles; + Add Previous Cycle (1/5)', async () => {
    await goTab(page, 'Periods');
    const txt = await screenText(page);
    for (const s of ['Track Your Cycle', 'Log Last Period Cycles (Up to 5)', 'Cycle 1 (Latest)', '+ Add Previous Cycle (1/5)', 'Cycle Length (Days)', 'Save Cycles']) {
      qa.expect(txt.includes(s), `Missing "${s}"`);
    }
    const vals = await inputValues(page);
    qa.expect(vals[0] === fmt(T), `Start shows "${vals[0]}", expected ${fmt(T)}`);
    qa.expect(vals[1] === '', `End shows "${vals[1]}"`);
    qa.expect(vals.includes('Regular Cycles'), `Dropdown values: ${vals.join(' | ')}`);
    qa.expect((await isSelected(page, '28 Days')) === true, '28 Days chip not selected');
    return `Start ${vals[0]}, end empty, 28 Days selected, Regular`;
  });

  await qa.check('PER-02', 'Future start date is blocked in the setup form', 'Tomorrow is disabled in the start-date calendar', async () => {
    const ok = await pickDateNth(page, START, 0, addDays(T, 1));
    qa.expect(!ok, 'Tomorrow could be picked as a period start');
    const vals = await inputValues(page);
    qa.expect(vals[0] === fmt(T), `Start changed to ${vals[0]}`);
  });

  await qa.check('PER-03', '+ Add Previous Cycle up to 5/5', 'Counter goes 2/5, 3/5, 4/5; at 5 rows the button is gone (no 6th row)', async () => {
    const seen = [];
    for (let n = 1; n <= 4; n++) {
      await tapC(page, `+ Add Previous Cycle (${n}/5)`);
      seen.push(n + 1);
    }
    const txt = await screenText(page);
    qa.expect(!/\+ Add Previous Cycle/.test(txt), 'Add button still shown with 5 rows');
    qa.expect(txt.includes('Previous Cycle 5'), 'No "Previous Cycle 5" row');
    qa.expect(!txt.includes('Previous Cycle 6'), 'A 6th row exists');
    return `5 rows, button hidden`;
  });

  await qa.check('PER-04', 'Remove a cycle row', 'Row count drops to 4; button back as (4/5)', async () => {
    await tapC(page, 'Remove', { nth: 'last' });
    const txt = await screenText(page);
    qa.expect(txt.includes('+ Add Previous Cycle (4/5)'), 'Counter not (4/5)');
    qa.expect(!txt.includes('Previous Cycle 5'), 'Row 5 still shown');
  });

  await qa.check('PER-05', 'Save with every start date empty', 'Error "Please select the period start date." and nothing saved', async () => {
    // Remove the first row (the only one with a date): the remaining rows are empty
    await tapC(page, 'Remove', { nth: 'first' });
    await tapC(page, 'Save Cycles');
    const txt = await screenText(page);
    qa.expect(txt.includes('Please select the period start date.'), 'No error shown');
    qa.expect(txt.includes('Save Cycles') && !txt.includes('Your Cycle Overview'), 'Cycles saved anyway');
  });

  await qa.check('PER-06', 'End date before start is blocked', 'Days before the start date are disabled in the end-date calendar', async () => {
    const s = addDays(T, -10);
    qa.expect(await pickDateNth(page, START, 0, s), 'Could not set start');
    const ok = await pickDateNth(page, END, 1, addDays(s, -1));
    qa.expect(!ok, 'An end date before the start was accepted');
  });

  await qa.check('PER-07', 'Moving the start after the end clears the end date', 'End field empties when start moves past it', async () => {
    const s = addDays(T, -10);
    qa.expect(await pickDateNth(page, END, 1, addDays(s, 4)), 'Could not set end');
    let vals = await inputValues(page);
    qa.expect(vals[1] === fmt(addDays(s, 4)), `End shows ${vals[1]}`);
    qa.expect(await pickDateNth(page, START, 0, addDays(s, 6)), 'Could not move start');
    vals = await inputValues(page);
    qa.expect(vals[1] === '', `End kept as ${vals[1]} after the start moved past it`);
    // Restore
    await pickDateNth(page, START, 0, s);
    await pickDateNth(page, END, 1, addDays(s, 4));
  });

  await qa.check('PER-08', 'Cycle length chips 28 / 32 / Custom', 'Each chip becomes selected; Custom shows a number field (30)', async () => {
    await tapC(page, '32 Days');
    qa.expect((await isSelected(page, '32 Days')) === true, '32 Days not selected');
    qa.expect((await isSelected(page, '28 Days')) === false, '28 Days still selected');
    await tapC(page, 'Custom Days', { nth: 'first' });
    const vals = await inputValues(page);
    qa.expect(vals.includes('30'), `Custom field values: ${vals.join(' | ')}`);
    return 'Custom field shows 30';
  });

  const customInput = () =>
    page.locator('input[inputmode="numeric"]').filter({ visible: true }).last();

  await qa.check('PER-09', 'Custom cycle length: type 35 on the keyboard', 'Field reads 35 (a value inside 20-45 is kept)', async () => {
    const inp = customInput();
    await inp.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.type('35', { delay: 120 });
    await settle(page, 300);
    const v = await inp.inputValue().catch(() => '(field gone)');
    qa.expect(v === '35', `Typing "3" then "5" ends as "${v}": the first key is clamped to 20, the second makes 205 → 45`);
  });

  await qa.check('PER-10', 'Custom cycle length: clear the field to type a new value', 'Field stays open and empty (or keeps the value) so a new number can be typed', async () => {
    const inp = customInput();
    await inp.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Backspace');
    await settle(page, 300);
    // The field's label is also "Custom Days", so read the chip itself
    const chip = page.getByRole('button', { name: 'Custom Days', exact: true }).filter({ visible: true }).last();
    const stillCustom = (await chip.getByText('Custom Days', { exact: true }).evaluate((el) => getComputedStyle(el).color)) === 'rgb(255, 255, 255)';
    const fieldOpen = await customInput().isVisible().catch(() => false);
    qa.expect(stillCustom && fieldOpen, 'Clearing the field switches back to the 28 Days chip and hides the field');
  });

  for (const [id, val, want] of [
    ['PER-11', '0', '20'],
    ['PER-12', '1', '20'],
    ['PER-13', '200', '45'],
  ]) {
    await qa.check(id, `Custom cycle length ${val}`, `Out-of-range value limited to ${want} when the field is left (allowed 20-45), with a message`, async () => {
      if ((await isSelected(page, 'Custom Days')) !== true) await tapC(page, 'Custom Days', { nth: 'first' });
      const inp = customInput();
      await inp.fill(val);
      // The range is checked when she leaves the field, not on every key press (PER-09)
      await inp.blur();
      await settle(page, 300);
      const v = await inp.inputValue();
      qa.expect(v === want, `Field shows ${v}`);
      qa.expect(await hasText(page, `Cycle length is 20 to 45 days. Set to ${want}.`), 'No message about the 20-45 range');
      return `Field shows ${v}`;
    });
  }

  await qa.check('PER-14', 'Custom cycle length: letters', 'Letters are ignored (value unchanged)', async () => {
    const inp = customInput();
    await inp.fill('45');
    await inp.click();
    await page.keyboard.press('End');
    await page.keyboard.type('abc', { delay: 60 });
    await settle(page, 300);
    let v = await inp.inputValue();
    qa.expect(v === '45', `Letters typed after 45 turned the value into ${v}`);
    // A field holding only letters goes back to the last number when she leaves it
    await inp.fill('abc');
    await inp.blur();
    await settle(page, 300);
    v = await inp.inputValue();
    qa.expect(v === '45', `Letters only, then leaving the field, gives ${v}`);
  });

  await qa.check('PER-15', 'Irregular Period Tracking dropdown', 'Choosing "Irregular Cycles" shows it in the field', async () => {
    await tapC(page, 'Irregular Period Tracking', { nth: 'last' });
    await tapC(page, 'Irregular Cycles', { nth: 'last' });
    const vals = await inputValues(page);
    qa.expect(vals.includes('Irregular Cycles'), `Dropdown shows ${vals.join(' | ')}`);
  });

  // Three cycles 30 and 28 days apart: avg 29, irregular window (-6 / +2)
  const c1 = addDays(T, -10);
  const c2 = addDays(c1, -30);
  const c3 = addDays(c2, -28);
  const est = expectedEstimates(c1, 29, true);

  await qa.check('PER-16', 'Save 3 cycles (30 and 28 days apart) with Irregular', 'Saved message; overview 29 Days, 3 Logged, Irregular (auto-calculated length overrides the chip)', async () => {
    await tapC(page, '28 Days');
    for (let g = 0; g < 6; g++) {
      const rows = (await screenText(page)).match(/\+ Add Previous Cycle \((\d)\/5\)/);
      const n = rows ? Number(rows[1]) : 5;
      if (n === 3) break;
      if (n < 3) await tapC(page, `+ Add Previous Cycle (${n}/5)`);
      else await tapC(page, 'Remove', { nth: 'last' });
    }
    qa.expect(await pickDateNth(page, START, 0, c1), 'c1 start');
    qa.expect(await pickDateNth(page, END, 1, addDays(c1, 4)), 'c1 end');
    qa.expect(await pickDateNth(page, START, 2, c2), 'c2 start');
    qa.expect(await pickDateNth(page, END, 3, addDays(c2, 5)), 'c2 end');
    qa.expect(await pickDateNth(page, START, 4, c3), 'c3 start');
    qa.expect(await pickDateNth(page, END, 5, addDays(c3, 4)), 'c3 end');
    const vals = await inputValues(page);
    qa.expect(vals[0] === fmt(c1) && vals[2] === fmt(c2) && vals[4] === fmt(c3), `Rows read ${vals.slice(0, 6).join(', ')}`);
    await tapC(page, 'Save Cycles');
    await page.getByText('Your Cycle Overview', { exact: true }).first().waitFor({ timeout: 15000 });
    await settle(page, 600);
    const txt = await screenText(page);
    qa.expect(txt.includes('Saved! View & manage all cycle dates on your Home Care Calendar.'), 'No saved message');
    qa.expect(txt.includes('29 Days'), `Avg cycle not 29 Days: ${(await lineAfter(page, 'Your Cycle Overview', 3)) || ''}`);
    qa.expect(txt.includes('3 Logged'), 'Not "3 Logged"');
    const ls = await lines(page);
    qa.expect(ls[ls.indexOf('Cycle Pattern') - 1] === 'Irregular', `Pattern shows ${ls[ls.indexOf('Cycle Pattern') - 1]}`);
    return 'Overview 29 Days, 3 Logged, Irregular';
  });

  await qa.check('PER-17', 'Fertility Window dates (by hand: LMP + 29, ovulation = next - 14, window -6/+2 irregular)', `Ovulation ${fmt(est.ov)}, window ${fmt(est.fertileStart)} → ${fmt(est.fertileEnd)}, next period ${fmt(est.next)}`, async () => {
    const got = await windowDates(page);
    const want = expectWindow(est);
    await page.getByText('Fertility Window', { exact: true }).first().scrollIntoViewIfNeeded();
    qa.expect(got.ov === want.ov && got.fw === want.fw && got.next === want.next, `Shown: ovulation ${got.ov}, window ${got.fw}, next ${got.next}`);
  });

  await qa.check('PER-18', 'Overview boxes open their explanation', 'Avg Cycle, Cycle Entries and Cycle Pattern each open a dialog with the same value; Close closes it', async () => {
    const out = [];
    for (const [box, val] of [['Avg Cycle', '29 Days'], ['Cycle Entries', '3 Logged'], ['Cycle Pattern', 'Irregular Cycles']]) {
      await page.getByText(box, { exact: true }).filter({ visible: true }).first().click();
      await settle(page, 400);
      const txt = await screenText(page);
      out.push(`${box}: ${txt.includes(val) ? 'ok' : 'missing ' + val}`);
      await tapC(page, 'Close');
    }
    qa.expect(out.every((o) => o.endsWith('ok')), out.join('; '));
  });

  await qa.check('PER-19', 'Home journey strip shows the same window as the Period tab', `Strip: fertile ${fmt(est.fertileStart)} → ${fmt(est.fertileEnd)}, ovulation ${fmt(est.ov)}, next ${fmt(est.next)}`, async () => {
    await goTab(page, 'Home');
    await settle(page, 800);
    const txt = await page.getByTestId('journey-page').innerText();
    const want = ['Estimated Fertile Window', `${fmt(est.fertileStart)} → ${fmt(est.fertileEnd)}`, `Estimated Ovulation Date: ${fmt(est.ov)}`, `Expected Next Period (Est.): ${fmt(est.next)}`];
    const missing = want.filter((w) => !txt.includes(w));
    const strip = txt.split('\n').filter((l) => /Estimated|Expected/.test(l)).join(' / ');
    qa.expect(missing.length === 0, `Strip reads: ${strip || '(no window shown)'}`);
  });

  // Calendar: logged days, the Period tab's window and next period
  const calExpected = {};
  for (let i = 0; i <= 4; i++) calExpected[addDays(c1, i)] = 'period';
  for (let d = est.fertileStart; d <= est.fertileEnd; d = addDays(d, 1)) calExpected[d] = 'fertile';
  calExpected[est.ov] = 'ovulation';
  calExpected[est.next] = 'period';
  calExpected[addDays(c1, 5)] = '';
  calExpected[addDays(est.next, 1)] = '';

  await qa.check('PER-20', 'Home Care Calendar colours match the Period tab', 'Logged days pink, fertile window light blue, ovulation dark blue, next period pink', async () => {
    const bad = await calendarMismatches(page, calExpected);
    qa.expect(bad.length === 0, bad.slice(0, 6).join('; '));
    return `${Object.keys(calExpected).length} days checked`;
  });

  await qa.check('PER-21', 'Legend filter: Fertile Window only', 'Only fertile days coloured; period days and ovulation day lose their own colour', async () => {
    await backToCalendarToday(page);
    await calendarGoToMonth(page, c1);
    await legend(page, 'Fertile Window (Est.)');
    const marks = await calendarMonthMarks(page);
    const bad = [];
    if (marks[c1] !== '') bad.push(`period day ${fmt(c1)} = ${marks[c1]}`);
    if (est.ov.slice(0, 7) === c1.slice(0, 7) && marks[est.ov] === 'ovulation') bad.push('ovulation still dark');
    if (est.fertileStart.slice(0, 7) === c1.slice(0, 7) && marks[est.fertileStart] !== 'fertile') bad.push(`fertile ${fmt(est.fertileStart)} = ${marks[est.fertileStart]}`);
    qa.expect(bad.length === 0, bad.join('; '));
  });

  await qa.check('PER-22', 'Legend filter: Period only', 'Period days pink; fertile and ovulation days uncoloured', async () => {
    await legend(page, 'Fertile Window (Est.)');
    await legend(page, 'Period / Next Est.');
    const marks = await calendarMonthMarks(page);
    const bad = [];
    if (marks[c1] !== 'period') bad.push(`period day ${fmt(c1)} = ${marks[c1] || 'none'}`);
    if (est.fertileStart.slice(0, 7) === c1.slice(0, 7) && marks[est.fertileStart] !== '') bad.push(`fertile ${fmt(est.fertileStart)} = ${marks[est.fertileStart]}`);
    qa.expect(bad.length === 0, bad.join('; '));
  });

  await qa.check('PER-23', 'Legend filter: Ovulation only', 'Only the ovulation day coloured', async () => {
    await legend(page, 'Period / Next Est.');
    await legend(page, 'Ovulation (Est.)');
    await calendarGoToMonth(page, est.ov);
    const marks = await calendarMonthMarks(page);
    const coloured = Object.entries(marks).filter(([, v]) => v).map(([k, v]) => `${fmt(k)}=${v}`);
    qa.expect(marks[est.ov] === 'ovulation', `Ovulation day ${fmt(est.ov)} = ${marks[est.ov] || 'none'}`);
    qa.expect(coloured.every((c) => c.endsWith('ovulation')), `Other colours: ${coloured.join(', ')}`);
  });

  await qa.check('PER-24', 'Legend: All clears the filters', 'All selected again; every colour back', async () => {
    await page.getByText('All', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 300);
    const marks = await calendarMonthMarks(page);
    qa.expect(marks[est.ov] === 'ovulation', `Ovulation day = ${marks[est.ov] || 'none'}`);
    qa.expect((await isSelected(page, 'All')) === true, 'All not selected');
  });

  await qa.check('PER-25', 'Legend: picking all eight filters is the same as All', 'After the 8th filter, the calendar shows everything and All is selected', async () => {
    for (const l of ['Period / Next Est.', 'Fertile Window (Est.)', 'Ovulation (Est.)', 'Appointment', 'Vaccination', 'Medicine', 'Milestone', 'Daily log']) await legend(page, l);
    qa.expect((await isSelected(page, 'All')) === true, 'All not selected after picking all 8');
  });

  await qa.check('PER-26', 'Logged Period History lists the 3 cycles, newest first', `${fmt(c1)} → ${fmt(addDays(c1, 4))}, then ${fmt(c2)}, then ${fmt(c3)}; breadcrumb Period > Logged Period History`, async () => {
    await goTab(page, 'Periods');
    await tapC(page, 'Logged Period History');
    const txt = await screenText(page);
    const rows = txt.split('\n').filter((l) => / → /.test(l));
    qa.expect(rows.length === 3, `Rows: ${rows.join(' | ')}`);
    qa.expect(rows[0].startsWith(fmt(c1)) && rows[1].startsWith(fmt(c2)) && rows[2].startsWith(fmt(c3)), `Order: ${rows.join(' | ')}`);
    qa.expect(rows[0] === `${fmt(c1)} → ${fmt(addDays(c1, 4))}`, `Row 1 reads ${rows[0]}`);
    return rows.join(' | ');
  });

  await qa.check('PER-59', 'Logged Period History hint text', 'The hint above the list explains this page (tap Edit / Log Past Cycle)', async () => {
    const txt = await screenText(page);
    qa.expect(!txt.includes('Tap any date to view & manage periods, appointments, vaccines, medicines & milestones'), 'Hint says "Tap any date to view & manage periods, appointments, vaccines, medicines & milestones": that is the Care Calendar hint; this page has no dates to tap');
  });

  await qa.check('PER-27', 'Breadcrumb "Period" returns to the Period tab', 'Period tab root (Your Cycle Overview) shown', async () => {
    await tapC(page, 'Periods', { nth: 'first' });
    qa.expect(await hasText(page, 'Your Cycle Overview'), 'Not back on the Period root');
    await tapC(page, 'Logged Period History');
  });

  await qa.check('PER-28', 'Edit a cycle: flow, symptoms and notes', 'Saved; row shows "Flow Level: Heavy • Cramps, Bloating" and the note', async () => {
    await page.getByText('Edit', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 500);
    qa.expect(await hasText(page, 'Update Period Entry'), 'Edit dialog title missing');
    await tapC(page, 'Heavy');
    await tapC(page, 'Cramps');
    await tapC(page, 'Bloating');
    await fill(page, 'Notes', 'Pain on day 1');
    await tapC(page, 'Save');
    const txt = await screenText(page);
    qa.expect(txt.includes('Period entry updated.') || txt.includes('Flow Level: Heavy'), 'No update message');
    qa.expect(txt.includes('Flow Level: Heavy • Cramps, Bloating'), `Row markings: ${txt.split('\n').find((l) => l.includes('Flow')) || 'none'}`);
    qa.expect(txt.includes('Pain on day 1'), 'Note not shown');
  });

  await qa.check('PER-29', 'Flow chip toggles off; symptom chip toggles off', 'Tapping Heavy and Cramps again clears them; row shows only Bloating', async () => {
    await page.getByText('Edit', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 500);
    qa.expect((await isSelected(page, 'Heavy')) === true, 'Heavy not shown as selected when reopening');
    await tapC(page, 'Heavy');
    await tapC(page, 'Cramps');
    qa.expect((await isSelected(page, 'Heavy')) === false, 'Heavy still selected');
    await tapC(page, 'Save');
    const txt = await screenText(page);
    const row = txt.split('\n').find((l) => l.includes('Bloating')) || '';
    qa.expect(row.trim() === 'Bloating', `Row markings: "${row}"`);
  });

  await qa.check('PER-30', 'Edit: all flow levels and every symptom', 'Low and Medium each save; all 7 symptoms listed', async () => {
    const out = [];
    for (const f of ['Low', 'Medium']) {
      await page.getByText('Edit', { exact: true }).filter({ visible: true }).first().click();
      await settle(page, 400);
      await tapC(page, f);
      if (f === 'Medium') for (const s of ['Cramps', 'Backache', 'Headache', 'Fatigue', 'Mood Swings', 'Nausea']) await tapC(page, s);
      await tapC(page, 'Save');
      const txt = await screenText(page);
      out.push(txt.includes(`Flow Level: ${f}`) ? `${f} ok` : `${f} missing`);
    }
    const txt = await screenText(page);
    const row = txt.split('\n').find((l) => l.includes('Flow Level')) || '';
    for (const s of ['Cramps', 'Backache', 'Bloating', 'Headache', 'Fatigue', 'Mood Swings', 'Nausea']) if (!row.includes(s)) out.push(`no ${s}`);
    qa.expect(out.every((o) => o.endsWith('ok')), `${out.join('; ')} | row: ${row}`);
    return row;
  });

  await qa.check('PER-31', 'Very long note (3000 chars)', 'Saved; the list shows it shortened (or the field has a length limit) so one row does not fill the screen', async () => {
    await page.getByText('Edit', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 400);
    const long = 'Long note text '.repeat(200);
    await fill(page, 'Notes', long);
    await tapC(page, 'Save');
    const txt = await screenText(page);
    qa.expect(txt.includes(long.trim().slice(0, 200)), 'Note not shown');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    qa.expect(!overflow, 'Page scrolls sideways');
    const h = await page.getByText(long.trim().slice(0, 60), { exact: false }).first().evaluate((el) => el.getBoundingClientRect().height);
    qa.expect(h < 200, `All 3000 characters shown in the history row: the note alone is ${Math.round(h)} px tall (no length limit, no truncation)`);
    return 'Saved; shown shortened';
  });

  await qa.check('PER-32', 'Edit: future start date is blocked', 'Tomorrow disabled in the edit start calendar', async () => {
    await page.getByText('Edit', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 400);
    const ok = await pickQuickDateField(page, 'period-start', START, addDays(T, 1));
    qa.expect(!ok, 'Future start accepted');
    await tapC(page, 'Cancel');
  });

  await qa.check('PER-33', 'Edit: end date in the future for a past period', 'A past period cannot end in the future (end limited to today) or a warning is shown', async () => {
    await page.getByText('Edit', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 400);
    const future = addDays(T, 20);
    const ok = await pickQuickDateField(page, 'period-end', END, future);
    if (!ok) {
      await tapC(page, 'Cancel');
      return 'Future end blocked';
    }
    await tapC(page, 'Save');
    const txt = await screenText(page);
    const accepted = txt.includes(`${fmt(c1)} → ${fmt(future)}`);
    qa.expect(!accepted, `End ${fmt(future)} (20 days from today, a 31-day period) saved without any warning`);
  });

  await qa.check('PER-34', 'Calendar after a future end date', 'Days after today are not shown as logged period days', async () => {
    const bad = await calendarMismatches(page, { [addDays(T, 10)]: est.fertileEnd >= addDays(T, 10) ? 'fertile' : '' });
    qa.expect(bad.length === 0, `Future days painted as period: ${bad.join('; ')}`);
  });

  await qa.check('PER-35', 'Restore the end date with Clear, then Add End Date', 'Clear empties the end; row shows "End date not set" and an "Add End Date" button', async () => {
    await goTab(page, 'Periods');
    if (!(await hasText(page, 'Add End Date')) && !(await hasText(page, 'Edit'))) await tapC(page, 'Logged Period History');
    await page.getByText('Edit', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 400);
    // "Still going" leaves the end date empty
    await page.locator('[data-testid="period-end-ongoing"]').filter({ visible: true }).last().click();
    await settle(page, 300);
    await tapC(page, 'Save');
    const txt = await screenText(page);
    qa.expect(txt.includes(`${fmt(c1)} → End date not set`), `Row: ${txt.split('\n').find((l) => l.startsWith(fmt(c1))) || 'missing'}`);
    qa.expect(await hasText(page, 'Add End Date'), 'No Add End Date button');
    await tapC(page, 'Add End Date');
    qa.expect(await pickQuickDateField(page, 'period-end', END, addDays(c1, 4)), 'end');
    await tapC(page, 'Save');
  });

  await qa.check('PER-36', 'Very long period (30 days)', 'A warning or block for a 30-day period', async () => {
    // c2 lasts until the day before c1
    const edits = page.getByText('Edit', { exact: true }).filter({ visible: true });
    await edits.nth(1).click();
    await settle(page, 400);
    qa.expect(await pickQuickDateField(page, 'period-end', END, addDays(c1, -1)), 'end');
    await tapC(page, 'Save');
    let txt = await screenText(page);
    const saved = txt.includes(`${fmt(c2)} → ${fmt(addDays(c1, -1))}`);
    qa.expect(!saved, `30-day period ${fmt(c2)} → ${fmt(addDays(c1, -1))} saved with no warning`);
    qa.expect(txt.includes('This period is 30 days long.'), 'No warning about the long period');
    // A second Save keeps it (her choice), as before
    await tapC(page, 'Save');
    txt = await screenText(page);
    qa.expect(txt.includes(`${fmt(c2)} → ${fmt(addDays(c1, -1))}`), 'Second Save did not keep the period');
  });

  await qa.check('PER-37', '+ Log Past Cycle that overlaps an existing period', 'Rejected: the dates fall inside the logged period', async () => {
    const before = (await screenText(page)).split('\n').filter((l) => / → /.test(l)).length;
    await tapC(page, '+ Log Past Cycle');
    qa.expect(await hasText(page, 'Log Period Start / End'), 'Log dialog not open');
    qa.expect(await pickQuickDateField(page, 'period-start', START, addDays(c1, 2)), 'start');
    await tapC(page, 'Save');
    const txt = await screenText(page);
    const after = txt.split('\n').filter((l) => / → /.test(l)).length;
    qa.expect(after === before, `Saved: ${before} → ${after} rows, ${fmt(addDays(c1, 2))} sits inside ${fmt(c1)} → ${fmt(addDays(c1, 4))}`);
    qa.expect(txt.includes('These dates overlap a period you already logged.'), 'No message under the date');
    if (await hasText(page, 'Log Period Start / End')) await tapC(page, 'Cancel');
  });

  await qa.check('PER-38', 'Prediction after the overlapping entry', `Next period stays ${fmt(est.next)} (the overlapping entry is not a new cycle)`, async () => {
    await tapC(page, 'Periods', { nth: 'first' });
    const got = await windowDates(page);
    qa.expect(got.next === fmt(est.next), `Next period moved to ${got.next}; overview: ${(await screenText(page)).match(/\d+ Logged/)?.[0]}`);
  });

  await qa.check('PER-39', 'Log the same cycle twice', 'Rejected: a period with that start date already exists', async () => {
    await tapC(page, 'Logged Period History');
    const before = (await screenText(page)).split('\n').filter((l) => / → /.test(l)).length;
    await tapC(page, '+ Log Past Cycle');
    qa.expect(await pickQuickDateField(page, 'period-start', START, c3), 'start');
    qa.expect(await pickQuickDateField(page, 'period-end', END, addDays(c3, 4)), 'end');
    await tapC(page, 'Save');
    const txt = await screenText(page);
    const after = txt.split('\n').filter((l) => / → /.test(l)).length;
    qa.expect(after === before, `Duplicate saved: ${before} → ${after} rows`);
    qa.expect(txt.includes('A period starting on this date is already logged.'), 'No message under the date');
    if (await hasText(page, 'Log Period Start / End')) await tapC(page, 'Cancel');
  });

  await qa.check('PER-40', 'Log Past Cycle dialog: Cancel', 'Dialog closes, nothing saved', async () => {
    const before = (await screenText(page)).split('\n').filter((l) => / → /.test(l)).length;
    await tapC(page, '+ Log Past Cycle');
    await pickQuickDateField(page, 'period-start', START, addDays(T, -200));
    await tapC(page, 'Cancel');
    const after = (await screenText(page)).split('\n').filter((l) => / → /.test(l)).length;
    qa.expect(after === before && !(await hasText(page, 'Log Period Start / End')), `Rows ${before} → ${after}`);
  });

  await qa.check('PER-41', 'Delete: Remove mistaken entry, then Cancel', 'Confirm dialog "Delete this logged period entry?"; Cancel keeps the row', async () => {
    const before = (await screenText(page)).split('\n').filter((l) => / → /.test(l)).length;
    await page.getByText(/^(Edit|Add End Date)$/).filter({ visible: true }).first().click();
    await settle(page, 400);
    await tapC(page, 'Remove mistaken entry');
    qa.expect(await hasText(page, 'Delete this logged period entry?'), 'No confirm message');
    await tapC(page, 'Cancel');
    const after = (await screenText(page)).split('\n').filter((l) => / → /.test(l)).length;
    qa.expect(after === before, `Rows ${before} → ${after}`);
  });

  await qa.check('PER-42', 'Delete every extra entry, back to 3 cycles', 'Each Delete removes one row and shows "Period entry deleted."', async () => {
    // Remove the overlap (newest start) and the duplicate of c3
    let rows = (await screenText(page)).split('\n').filter((l) => / → /.test(l));
    const removeRow = async (i) => {
      await page.getByText(/^(Edit|Add End Date)$/).filter({ visible: true }).nth(i).click();
      await settle(page, 400);
      await tapC(page, 'Remove mistaken entry');
      await tapC(page, 'Delete');
      await settle(page, 600);
    };
    const start = rows.length;
    if (rows[0]?.startsWith(fmt(addDays(c1, 2)))) await removeRow(0);
    rows = (await screenText(page)).split('\n').filter((l) => / → /.test(l));
    const dup = rows.findIndex((r, i) => r.startsWith(fmt(c3)) && rows.findIndex((x) => x.startsWith(fmt(c3))) !== i);
    if (dup > -1) await removeRow(dup);
    const txt = await screenText(page);
    rows = txt.split('\n').filter((l) => / → /.test(l));
    // With PER-37 / PER-39 refused there is nothing extra to delete
    qa.expect(start === 3 || txt.includes('Period entry deleted.') || rows.length < start, 'No delete message');
    qa.expect(rows.length === 3, `Rows now ${rows.length}: ${rows.join(' | ')}`);
  });

  await qa.check('PER-43', 'Delete the newest cycle: predictions move to the previous one', `Next period = ${fmt(addDays(c2, 28))} (c2 + 28, the only gap left)`, async () => {
    await page.getByText(/^(Edit|Add End Date)$/).filter({ visible: true }).first().click();
    await settle(page, 400);
    await tapC(page, 'Remove mistaken entry');
    await tapC(page, 'Delete');
    await settle(page, 600);
    await tapC(page, 'Periods', { nth: 'first' });
    const got = await windowDates(page);
    const e = expectedEstimates(c2, 28, true);
    qa.expect(got.next === fmt(e.next) && got.ov === fmt(e.ov), `Shown: next ${got.next}, ovulation ${got.ov}`);
    const txt = await screenText(page);
    qa.expect(txt.includes('2 Logged') && txt.includes('28 Days'), `Overview: ${txt.match(/\d+ Days/)?.[0]}, ${txt.match(/\d+ Logged/)?.[0]}`);
  });

  await qa.check('PER-44', 'Overdue: next period date already passed', 'When the predicted date is in the past the tab says the period is late or rolls the estimate forward', async () => {
    const got = await windowDates(page);
    const e = expectedEstimates(c2, 28, true);
    if (e.next >= T) return 'Not in the past';
    const txt = await screenText(page);
    qa.expect(/late|overdue|delayed/i.test(txt), `"Expected Next Period (Est.)" shows ${got.next}, ${-Math.round((Date.parse(e.next) - Date.parse(T)) / 864e5)} days ago, with no note`);
  });
});

test('period: one cycle, Edit Pattern, pause in Pregnancy Mode', async ({ page }) => {
  const qa = sharedQA(page, 'period');
  await register(page, { name: 'Period One', mobile: '9876500011' });
  const s = addDays(T, -20);
  const shownAvg = async () => {
    const ls = await lines(page);
    return Number(String(ls[ls.indexOf('Avg Cycle') - 1]).replace(/\D/g, ''));
  };
  const isoOf = (dmy) => (dmy ? dmy.split('-').reverse().join('-') : null);

  await qa.check('PER-45', 'Save one cycle with no end date (28 days)', 'Overview 28 Days, 1 Logged, Regular; window from LMP + 28', async () => {
    await setupOneCycle(page, s);
    const txt = await screenText(page);
    qa.expect(txt.includes('28 Days') && txt.includes('1 Logged'), 'Overview wrong');
    const want = expectWindow(expectedEstimates(s, 28));
    const got = await windowDates(page);
    qa.expect(JSON.stringify(got) === JSON.stringify(want), `Shown ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
  });

  await qa.check('PER-46', 'Edit Pattern: 32 Days (one cycle logged)', '"Cycle settings updated."; 32 Days; window moves to LMP + 32', async () => {
    await tapC(page, 'Edit Pattern');
    qa.expect(await hasText(page, 'Hide Settings'), 'Button did not change to Hide Settings');
    await tapC(page, '32 Days', { nth: 'last' });
    await tapC(page, 'Save', { nth: 'last' });
    await settle(page, 800);
    const txt = await screenText(page);
    qa.expect(txt.includes('Cycle settings updated.'), 'No message');
    const got = await windowDates(page);
    const avg = await shownAvg();
    qa.expect(avg === 32, `"Cycle settings updated." shown, but Avg Cycle stays ${avg} Days and next period stays ${got.next} (expected ${fmt(addDays(s, 32))})`);
  });

  await qa.check('PER-47', 'Edit Pattern: Irregular', 'Pattern Irregular; fertile window = ovulation -6 to +2', async () => {
    await tapC(page, 'Edit Pattern');
    await tapC(page, 'Irregular Period Tracking', { nth: 'last' });
    await tapC(page, 'Irregular Cycles', { nth: 'last' });
    await tapC(page, 'Save', { nth: 'last' });
    await settle(page, 800);
    const got = await windowDates(page);
    const ov = isoOf(got.ov);
    const want = `${fmt(addDays(ov, -6))} → ${fmt(addDays(ov, 2))}`;
    const ls = await lines(page);
    qa.expect(ls[ls.indexOf('Cycle Pattern') - 1] === 'Irregular', 'Pattern not Irregular');
    qa.expect(got.fw === want, `Window ${got.fw}, expected ${want}`);
  });

  await qa.check('PER-48', 'Edit Pattern: Hide Settings closes without saving', 'Settings panel closes; Avg Cycle unchanged', async () => {
    const before = await shownAvg();
    await tapC(page, 'Edit Pattern');
    await tapC(page, before === 32 ? '28 Days' : '32 Days', { nth: 'last' });
    await tapC(page, 'Hide Settings');
    const txt = await screenText(page);
    const after = await shownAvg();
    qa.expect(after === before && !txt.includes('Hide Settings'), `Avg ${before} → ${after}; panel ${txt.includes('Hide Settings') ? 'still open' : 'closed'}`);
  });

  await qa.check('PER-49', 'History row without end date', 'Row reads "<start> → End date not set" with an "Add End Date" button', async () => {
    await tapC(page, 'Logged Period History');
    const txt = await screenText(page);
    qa.expect(txt.includes(`${fmt(s)} → End date not set`) && txt.includes('Add End Date'), 'Row text differs');
    await tapC(page, 'Periods', { nth: 'first' });
  });

  // Whatever length the Period tab now uses, the calendar must agree with it
  let L = 28;
  let ovShown = null;
  await qa.check('PER-50', 'Calendar: next 3 predicted periods and ovulation agree with the Period tab', 'Pink on LMP + L, + 2L, + 3L; dark blue on the Period tab ovulation date (L = Avg Cycle shown)', async () => {
    L = await shownAvg();
    const got = await windowDates(page);
    ovShown = isoOf(got.ov);
    const n1 = addDays(s, L);
    qa.expect(fmt(n1) === got.next, `Period tab next ${got.next}, LMP + ${L} = ${fmt(n1)}`);
    const want = { [s]: 'period', [n1]: 'period', [addDays(n1, L)]: 'period', [addDays(n1, 2 * L)]: 'period', [ovShown]: 'ovulation' };
    const bad = await calendarMismatches(page, want);
    qa.expect(bad.length === 0, bad.join('; '));
    return `L = ${L}`;
  });

  await qa.check('PER-51', 'Calendar day page for the ovulation day', 'Day page names the ovulation estimate', async () => {
    await calendarGoToMonth(page, ovShown);
    await page.getByLabel(fmt(ovShown), { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 700);
    const txt = await screenText(page);
    await closeDayPage(page);
    qa.expect(/ovulation/i.test(txt), 'No ovulation text on the day page');
  });

  await qa.check('PER-52', 'Pregnancy Mode: Period tab pauses predictions', 'Notice "Pregnancy Mode active: future predictions paused." and no Fertility Window card', async () => {
    await activatePregnancy(page, s);
    await goTab(page, 'Periods');
    await settle(page, 800);
    const txt = await screenText(page);
    qa.expect(txt.includes('Pregnancy Mode active: future predictions paused.'), 'No pause notice');
    qa.expect(!txt.includes('Fertility Window'), 'Fertility Window still shown');
  });

  await qa.check('PER-53', 'Pregnancy Mode: Home calendar has no predictions', 'No fertile, ovulation or predicted period colours; logged start still pink', async () => {
    const n1 = addDays(s, L);
    const want = { [s]: 'period', [n1]: '', [ovShown]: '', [addDays(ovShown, -3)]: '' };
    const bad = await calendarMismatches(page, want);
    qa.expect(bad.length === 0, bad.join('; '));
  });

  await qa.check('PER-54', 'Pregnancy Mode: Home journey strip has no period window', 'No "Expected Next Period" on Home', async () => {
    await goTab(page, 'Home');
    const txt = await screenText(page);
    qa.expect(!txt.includes('Expected Next Period (Est.):'), 'Next period still shown on Home');
  });
});

for (const mode of ['IVF', 'IUI']) {
  test(`period: pause during ${mode}`, async ({ page }) => {
    const qa = sharedQA(page, 'period');
    await register(page, { name: `Period ${mode}`, mobile: mode === 'IVF' ? '9876500022' : '9876500033' });
    const s = addDays(T, -12);
    const e = expectedEstimates(s, 28);
    const id = mode === 'IVF' ? ['PER-55', 'PER-56'] : ['PER-57', 'PER-58'];
    await setupOneCycle(page, s);

    await qa.check(id[0], `${mode} cycle started: Period tab pauses predictions`, `Notice "${mode} cycle active: future predictions paused." and no Fertility Window`, async () => {
      await goTab(page, 'Pregnancy');
      await tapC(page, mode, { nth: 'first' });
      await tapC(page, '+ Log Cycle Event');
      // A cycle now needs at least one date (PREG fixes): it starts today
      qa.expect(await pickPregDate(page, `${mode} Treatment Start Date`, T), 'start date');
      await tapC(page, mode === 'IVF' ? 'Save IVF Cycle' : 'Save IUI Cycle');
      await settle(page, 1000);
      await goTab(page, 'Periods');
      await settle(page, 800);
      const txt = await screenText(page);
      qa.expect(txt.includes(`${mode} cycle active: future predictions paused.`), `No ${mode} notice; ${txt.includes('Fertility Window') ? 'window still shown' : ''}`);
      qa.expect(!txt.includes('Fertility Window'), 'Fertility Window still shown');
    });

    await qa.check(id[1], `${mode}: Home calendar and strip have no predictions`, 'No fertile / ovulation / predicted period colours, no next period on Home', async () => {
      const bad = await calendarMismatches(page, { [s]: 'period', [e.next]: '', [e.ov]: '', [e.fertileStart]: '' });
      const txt = await screenText(page);
      if (txt.includes('Expected Next Period (Est.):')) bad.push('Home strip still shows next period');
      qa.expect(bad.length === 0, bad.join('; '));
    });
  });
}
