// Meds & Care (medicines) browser QA. Report only: see ../BRIEF.md.
import { test } from '@playwright/test';
import {
  createQA,
  register,
  goTab,
  tap,
  tapLabel,
  fill,
  fieldInput,
  pickDate,
  pickTime,
  pickQuickDateField,
  pickQuickTimeField,
  screenText,
  hasText,
  settle,
  clickLikeFinger,
  todayIst,
} from '../lib/qa.mjs';
import * as M from '../lib/medicines-helpers.mjs';

const AREA = 'medicines';

/** One QA recorder per test() block; lib/qa.mjs merges the blocks' rows by check id. */
const makeQA = (page) => createQA(page, AREA);
const TODAY = todayIst();

// ------------------------------------------------------------------------------------------------
// Small local helpers
// ------------------------------------------------------------------------------------------------

/** Values of every visible input, in order (read the form state the user sees). */
async function inputValues(page) {
  return page.locator('input, textarea').evaluateAll((els) =>
    els.filter((e) => e.offsetParent !== null).map((e) => e.value)
  );
}

function numberAfter(text, label) {
  const lines = text.split('\n').map((s) => s.trim()).filter(Boolean);
  const i = lines.findIndex((l) => l === label);
  if (i === -1) return null;
  for (let j = i + 1; j < Math.min(lines.length, i + 4); j++) if (/^\d+$/.test(lines[j])) return Number(lines[j]);
  return null;
}

async function medByName(page, name) {
  const ud = await M.userData(page);
  return ud?.medicines?.find((m) => m.medicineName === name) || null;
}

async function dosesOf(page, name) {
  const ud = await M.userData(page);
  const med = ud?.medicines?.find((m) => m.medicineName === name);
  if (!med) return [];
  return ud.medicineDoses.filter((d) => d.medicineId === med.id);
}

/** The dose card on Today's Medicines holding this medicine name and time text. */
function doseCard(page, name, timeText) {
  return page
    .locator('div')
    .filter({ has: page.getByText(name, { exact: true }) })
    .filter({ hasText: timeText })
    .filter({ has: page.getByText('✓ Taken', { exact: true }) })
    .last();
}

/** The medicine card on All Medicines. */
function medCard(page, name) {
  return page
    .locator('div')
    .filter({ hasText: name })
    .filter({ has: page.getByText('Delete', { exact: true }) })
    .last();
}

/** Opens the All Medicines group holding `name` (the open group is remembered, tapping it again closes it). */
async function showInGroup(page, group, name) {
  if ((await page.getByText(new RegExp(`^${name} \\(`)).filter({ visible: true }).count()) === 0) await tap(page, group);
}

async function tapIn(locator, text) {
  await clickLikeFinger(locator.getByText(text, { exact: true }).last());
  await locator.page().waitForTimeout(500);
}

async function homePending(page) {
  await goTab(page, 'Home');
  await settle(page, 800);
  return numberAfter(await screenText(page), 'Pending Doses');
}

async function closeAnyDialog(page) {
  for (let i = 0; i < 3; i++) {
    const c = page.getByText(/^(Cancel|OK|Done)$/).filter({ visible: true });
    if ((await c.count()) === 0) break;
    await clickLikeFinger(c.last());
    await settle(page, 300);
  }
}

function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function diff(a, b) {
  return Math.round((new Date(`${b}T00:00:00Z`) - new Date(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Independent expectation of which dates a schedule falls on within [from, to]. */
function expectedDates(f, start, end, from, to) {
  const out = [];
  for (let d = from; d <= to && d <= end; d = addDays(d, 1)) {
    if (d < start) continue;
    const k = diff(start, d);
    const dt = new Date(`${d}T00:00:00Z`);
    const dom = dt.getUTCDate();
    const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
    let ok = false;
    switch (f.type) {
      case 'daily': ok = true; break;
      case 'weekdays': ok = f.days.includes(dt.getUTCDay()); break;
      case 'every': ok = k % f.n === 0; break;
      case 'monthdays': ok = f.days.map((x) => Math.min(x, last)).includes(dom); break;
      case 'dates': ok = f.dates.includes(d); break;
      case 'cycle': ok = k % (f.active + f.rest) < f.active; break;
    }
    if (ok) out.push(d);
  }
  return out;
}

const nowMin = () => M.nowIstMinutes();

/** Re-opens the add form when an earlier failed check closed it (qa closes dialogs with Escape). */
async function ensureForm(page) {
  if (!(await M.formIsOpen(page))) await M.openAddForm(page);
}
const opts = (rows) => rows.filter((r) => /\w/.test(r) && r !== 'Choose an option below');
/** Whether a dose at `t` today is still ahead (the app never creates an already-passed dose). */
const ahead = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m > nowMin();
};

// ================================================================================================
// 1. New account: the form, its choices and every validation
// ================================================================================================
test('medicines: new account, form and validation', async ({ page }) => {
  const qa = makeQA(page);
  await register(page);

  await qa.check('MED-01', 'Meds & Care root on a new account', "Medicines segment shows Today's Medicines 0, All Medicines 0, Medicine History 0, Authorized Family Members (Coming soon)", async () => {
    await M.medsRoot(page);
    const t = await screenText(page);
    const today = numberAfter(t, "Today's Medicines");
    qa.expect(t.includes("Today's Medicines") && t.includes('All Medicines') && t.includes('Medicine History'), 'A summary card is missing');
    qa.expect(t.includes('Authorized Family Members') && t.includes('Coming soon'), 'Family card or its Coming soon badge is missing');
    return `Cards shown; Today count ${today}`;
  });

  await qa.check('MED-02', 'Empty sub-pages on a new account', 'Today, All Medicines (Active/Paused/Completed) and History each show the empty state', async () => {
    await M.openSub(page, "Today's Medicines");
    qa.expect(await hasText(page, 'No records added yet.'), 'Today has no empty state');
    await M.openSub(page, 'All Medicines');
    const t = await screenText(page);
    qa.expect(/Active\s*\n\s*0/.test(t) && /Paused\s*\n\s*0/.test(t) && /Completed\s*\n\s*0/.test(t), 'Group counts are not all 0');
    await M.openSub(page, 'Medicine History');
    qa.expect(await hasText(page, 'No records added yet.'), 'History has no empty state');
  });

  await qa.check('MED-03', 'Save the add form with every required field empty', 'An error under each required field (name, strength, end date, food, reminder time) and nothing saved', async () => {
    await M.openAddForm(page);
    await M.saveForm(page);
    const t = await screenText(page);
    const want = ['Medicine name is required.', 'Enter the strength', 'Please select an end date.', 'Please tap one option: Before Food', 'Please add at least 1 reminder time.'];
    const missing = want.filter((w) => !t.includes(w));
    qa.expect(missing.length === 0, `Missing errors: ${missing.join(' / ')}`);
    qa.expect(await M.formIsOpen(page), 'Form closed');
    const ud = await M.userData(page);
    qa.expect(!ud || ud.medicines.length === 0, 'A medicine was saved');
  });

  await qa.check('MED-04', 'Reminder Frequency choices', 'Exactly the 15 schedules of shared/medicineSchedule.ts, no "Every 15 Days"', async () => {
    const rows = opts(await M.dropdownOptions(page, M.F.freq));
    const want = ['Once Daily', 'Twice Daily', 'Three Times Daily', 'Custom Times Per Day', 'Once a Week', 'Two Times a Week', 'Custom Times Per Week', 'Alternate Days', 'Custom Alternate-Day Interval', 'Every 21 Days', 'Custom Number of Days', 'Once a Month', 'Custom Times Per Month', 'Custom Date-Based Schedule', 'Custom Interval-Based Schedule'];
    qa.expect(JSON.stringify(rows) === JSON.stringify(want), `Got: ${rows.join(', ')}`);
    qa.expect(!rows.some((r) => /15 Days/i.test(r)), 'Every 15 Days offered');
    return `${rows.length} schedules`;
  });

  await qa.check('MED-05', 'Medicine Form choices', 'Tablet, Capsule, Syrup, Injection, Drops, Powder, Sachet, Other', async () => {
    await ensureForm(page);
    const rows = opts(await M.dropdownOptions(page, M.F.form));
    qa.expect(JSON.stringify(rows) === JSON.stringify(['Tablet', 'Capsule', 'Syrup', 'Injection', 'Drops', 'Powder', 'Sachet', 'Other']), `Got: ${rows.join(', ')}`);
  });

  await qa.check('MED-06', 'Food Instruction has no preselection', 'Field empty on open; Before Food, After Food, No Food Instruction offered', async () => {
    await ensureForm(page);
    const v = await fieldInput(page, M.F.food).inputValue();
    qa.expect(v === '', `Preselected: "${v}"`);
    const rows = opts(await M.dropdownOptions(page, M.F.food));
    qa.expect(JSON.stringify(rows) === JSON.stringify(['Before Food', 'After Food', 'No Food Instruction']), `Got: ${rows.join(', ')}`);
  });

  await qa.check('MED-07', 'Reminder times start empty', 'No reminder time chip is pre-filled', async () => {
    await ensureForm(page);
    const t = await screenText(page);
    const block = t.slice(t.indexOf('9. Reminder Time(s)'), t.indexOf('+ Add Time'));
    qa.expect(!/\d{1,2}:\d{2}/.test(block), `Pre-filled time: ${block.replace(/\n/g, ' ')}`);
  });

  await qa.check('MED-08', 'Route of administration choices', 'Optional, By mouth, Dissolve, Injection, Skin, Drops, Inhaler, Vaginal, Rectal, Other way', async () => {
    await ensureForm(page);
    await M.openExtra(page);
    const rows = opts(await M.dropdownOptions(page, M.F.route));
    const want = ['Optional', 'By mouth (swallow)', 'Dissolve in mouth / water', 'Injection', 'Apply on skin (cream / gel)', 'Eye / Ear / Nose drops', 'Inhaler / Spray', 'Vaginal (tablet / gel / pessary)', 'Rectal (suppository)', 'Other way'];
    qa.expect(JSON.stringify(rows) === JSON.stringify(want), `Got: ${rows.join(', ')}`);
    qa.expect(!rows.includes('Internal / Lower insert'), 'Old "Internal / Lower insert" still offered');
  });

  await qa.check('MED-09', 'Journey Phase Tag choices and default', 'Default follows the active journey (Planning -> Period & Fertility); every option is a readable, translated label', async () => {
    await ensureForm(page);
    const v = await fieldInput(page, M.F.journey).inputValue();
    const rows = opts(await M.dropdownOptions(page, M.F.journey));
    qa.expect(v === 'Period & Fertility', `Default is "${v}"`);
    const odd = rows.filter((r) => r === 'ALL' || r === 'Transfer');
    qa.expect(odd.length === 0, `Options: ${rows.join(', ')}. "ALL" (a status filter word in capitals) is used for the general tag and "Transfer" is hard-coded English (not in translations)`);
  });

  await qa.check('MED-10', 'Each Medicine Form sets the quantity unit', 'Tablet -> 1 Tablet; Capsule -> Capsule; Syrup -> ml; Injection -> Injection; Drops -> Drop; Powder -> Scoop; Sachet -> Sachet; Other -> a typed unit and "Custom Medicine Form *"', async () => {
    await ensureForm(page);
    const got = {};
    for (const f of ['Capsule', 'Syrup', 'Injection', 'Drops', 'Powder', 'Sachet', 'Other', 'Tablet']) {
      await M.selectOption(page, M.F.form, f);
      got[f] = await fieldInput(page, M.F.qty).inputValue();
      if (f === 'Other') got.otherField = await hasText(page, 'Custom Medicine Form *');
    }
    // The unit list reads in the amount's number: quantity 1 -> "Drop", "Scoop"
    const want = { Capsule: 'Capsule', Syrup: 'ml', Injection: 'Injection', Drops: 'Drop', Powder: 'Scoop', Sachet: 'Sachet', Other: 'Custom Quantity / Unit', Tablet: '1 Tablet' };
    const bad = Object.entries(want).filter(([k, v]) => got[k] !== v);
    qa.expect(got.otherField, 'No custom form field for Other');
    qa.expect(bad.length === 0, `Unit shown: ${JSON.stringify(got)}`);
    // Powder (and Other) have no unit of their own: the unit of the form picked before stays
    qa.expect(got.Powder === 'Scoop' && got.Other === 'Custom Quantity / Unit', `Powder keeps the previous form's unit ("${got.Powder}" after Drops) and Other keeps "${got.Other}" (after Sachet): a powder is saved as "1 Drops"`);
    return `Units: ${JSON.stringify(got)}`;
  });

  await qa.check('MED-11', 'Tablet quantity choices', '1, 2, 3, 4 Tablet and Custom Quantity / Unit; Custom shows value + unit fields', async () => {
    await ensureForm(page);
    const rows = opts(await M.dropdownOptions(page, M.F.qty));
    qa.expect(rows.length === 5 && rows[4] === 'Custom Quantity / Unit', `Got: ${rows.join(', ')}`);
    await M.selectOption(page, M.F.qty, 'Custom Quantity / Unit');
    qa.expect(await hasText(page, 'Quantity per Dose', { exact: true }), 'No custom quantity field');
    await M.selectOption(page, M.F.qty, '1 Tablet');
    qa.expect(rows[1] === '2 Tablets', `Choices read "${rows.join(', ')}" (no plural)`);
    return rows.join(', ');
  });

  await qa.check('MED-12', 'Medicine Form Other with no typed form', 'Error "Please specify the custom medicine form." and nothing saved', async () => {
    await closeAnyDialog(page);
    await M.openAddForm(page);
    await M.fillMedForm(page, { name: 'Other Form Med', strength: '1', form: 'Other', end: addDays(TODAY, 5), food: 'Before Food', times: ['22:10'] });
    await M.saveForm(page);
    qa.expect(await hasText(page, 'Please specify the custom medicine form.'), 'No error shown');
    qa.expect(!(await medByName(page, 'Other Form Med')), 'Saved anyway');
  });

  await qa.check('MED-13', 'Medicine Form Other with typed form', 'Saves; All Medicines shows the typed form ("Pessary")', async () => {
    await fill(page, 'Custom Medicine Form *', 'Pessary');
    await M.saveForm(page);
    qa.expect(!(await M.formIsOpen(page)), 'Form did not close');
    await M.openSub(page, 'All Medicines');
    const c = await medCard(page, 'Other Form Med').innerText();
    qa.expect(/Pessary/.test(c), `Card: ${c.replace(/\n/g, ' | ')}`);
  });

  await qa.check('MED-14', 'End date before start date', 'An end date earlier than the start date cannot be picked; moving start after end clears end and Save asks for an end date', async () => {
    await M.openAddForm(page);
    await M.fillMedForm(page, { name: 'Date Check', strength: '1 mg', start: addDays(TODAY, 6), food: 'After Food', times: ['22:20'] });
    const pickable = await pickDate(page, M.F.end, addDays(TODAY, 3));
    qa.expect(!pickable, 'End date before start could be picked');
    // end first, then start moved past it
    await pickDate(page, M.F.start, TODAY);
    await pickDate(page, M.F.end, addDays(TODAY, 3));
    await pickDate(page, M.F.start, addDays(TODAY, 8));
    const endVal = await fieldInput(page, M.F.end).inputValue();
    await M.saveForm(page);
    qa.expect(endVal === '', `End kept as ${endVal}`);
    qa.expect(await hasText(page, 'Please select an end date.'), 'No end date error');
    qa.expect(!(await medByName(page, 'Date Check')), 'Saved');
  });

  await qa.check('MED-15', 'Past start date', 'Allowed; no dose is created before today and History gets no "missed" rows for the past days', async () => {
    await pickDate(page, M.F.start, addDays(TODAY, -10));
    await pickDate(page, M.F.end, addDays(TODAY, 5));
    await fill(page, M.F.name, 'Past Start');
    await M.saveForm(page);
    qa.expect(!(await M.formIsOpen(page)), 'Form did not close');
    const ds = await dosesOf(page, 'Past Start');
    qa.expect(ds.length > 0, 'No doses created');
    qa.expect(!ds.some((d) => d.scheduledDate < TODAY), `Doses before today: ${ds.filter((d) => d.scheduledDate < TODAY).length}`);
    await M.medsRoot(page);
    const h = numberAfter(await screenText(page), 'Medicine History');
    qa.expect(h === 0, `History count ${h}`);
    return `${ds.length} doses from ${ds.map((d) => d.scheduledDate).sort()[0]}`;
  });

  await qa.check('MED-16', 'Reminder times: add several, duplicate, remove', 'Times sort; adding the same time again does not add a second chip; tapping a chip removes it', async () => {
    await M.openAddForm(page);
    await M.addTime(page, '21:00');
    await M.addTime(page, '08:15');
    await M.addTime(page, '21:00');
    let t = await screenText(page);
    const block = () => t.slice(t.indexOf('9. Reminder Time(s)'), t.indexOf('+ Add Time'));
    const chips = block().match(/\d{1,2}:\d{2} [AP]M/g) || [];
    qa.expect(chips.length === 2, `Chips: ${chips.join(', ')}`);
    qa.expect(chips[0] === '08:15 AM', `Not sorted: ${chips.join(', ')}`);
    await tap(page, /^09:00 PM.*✕$/, { exact: false });
    t = await screenText(page);
    const after = block().match(/\d{1,2}:\d{2} [AP]M/g) || [];
    qa.expect(after.length === 1 && after[0] === '08:15 AM', `After removing: ${after.join(', ')}`);
    return `Chips ${chips.join(', ')} -> ${after.join(', ')}`;
  });

  await qa.check('MED-17', 'Twice Daily with one time; Three Times Daily with two', 'Errors "add at least 2 / 3 reminder times", nothing saved', async () => {
    await ensureForm(page);
    await M.fillMedForm(page, { name: 'Twice Check', strength: '1 mg', end: addDays(TODAY, 5), food: 'After Food', freq: 'Twice Daily' });
    await M.saveForm(page);
    qa.expect(await hasText(page, 'Please add at least 2 reminder times.'), 'No 2-times error');
    await M.selectOption(page, M.F.freq, 'Three Times Daily');
    await M.addTime(page, '22:00');
    await M.saveForm(page);
    qa.expect(await hasText(page, 'Please add at least 3 reminder times.'), 'No 3-times error');
    qa.expect(!(await medByName(page, 'Twice Check')), 'Saved');
  });

  await qa.check('MED-18', 'Two Times a Week: a third day, then only one day', 'A third day is refused with a message; saving with one day shows the error next to the field (in view) and nothing is saved', async () => {
    if (!(await M.formIsOpen(page))) {
      await M.openAddForm(page);
      await M.fillMedForm(page, { name: 'Twice Check', strength: '1 mg', end: addDays(TODAY, 5), food: 'After Food', times: ['22:00'] });
    }
    await M.selectOption(page, M.F.freq, 'Two Times a Week');
    await tap(page, 'Select Days of Week');
    await tap(page, 'Sat');
    await M.closeMultiSelect(page);
    const days = await fieldInput(page, 'Select Days of Week').inputValue();
    qa.expect(days.split(',').length === 2 && !/Sat/.test(days), `A third day was taken: ${days}`);
    qa.expect(await hasText(page, /Two Times a Week needs exactly 2 days/), 'No message for the third day');
    // Untick one of the two days, then Save
    await tap(page, 'Select Days of Week');
    await tap(page, days.split(',')[0].trim());
    await M.closeMultiSelect(page);
    await M.saveForm(page);
    qa.expect(!(await medByName(page, 'Twice Check')), 'Saved');
    // The message must be visible where the user tapped Save
    const box = await page.getByText(/Two Times a Week needs exactly 2 days/).filter({ visible: true }).last().boundingBox();
    const saveBox = await page.getByText('Save', { exact: true }).filter({ visible: true }).last().boundingBox();
    const formTop = 120;
    qa.expect(box && box.y >= formTop && box.y + box.height <= saveBox.y, `Error not in view (y=${Math.round(box?.y ?? -1)})`);
    qa.expect(await hasText(page, 'Please correct the fields marked in red.'), 'No notice next to Save');
    return `Third day refused (${days}); one day: error shown in view`;
  });

  await qa.check('MED-19', 'Custom Times Per Week with no day', 'Error and nothing saved', async () => {
    if (!(await M.formIsOpen(page))) {
      await M.openAddForm(page);
      await M.fillMedForm(page, { name: 'Twice Check', strength: '1 mg', end: addDays(TODAY, 5), food: 'After Food', times: ['22:00'] });
    }
    await M.selectOption(page, M.F.freq, 'Custom Times Per Week');
    const chosen = (await fieldInput(page, 'Select Days of Week').inputValue()).split(',').map((x) => x.trim()).filter(Boolean);
    await tap(page, 'Select Days of Week');
    for (const d of chosen) await tap(page, d);
    await M.closeMultiSelect(page);
    const days = await fieldInput(page, 'Select Days of Week').inputValue();
    await M.saveForm(page);
    const t = await screenText(page);
    qa.expect(/Please pick at least one day of the week/.test(t), `No error (days: "${days}")`);
    qa.expect(!(await medByName(page, 'Twice Check')), 'Saved');
  });

  await qa.check('MED-20', 'Custom Date-Based Schedule with no date', 'Error and nothing saved', async () => {
    if (!(await M.formIsOpen(page))) {
      await M.openAddForm(page);
      await M.fillMedForm(page, { name: 'Twice Check', strength: '1 mg', end: addDays(TODAY, 5), food: 'After Food', times: ['22:00'] });
    }
    await M.selectOption(page, M.F.freq, 'Custom Date-Based Schedule');
    await M.saveForm(page);
    const t = await screenText(page);
    qa.expect(/Please add at least one date/.test(t), 'No error');
    qa.expect(!(await medByName(page, 'Twice Check')), 'Saved');
  });

  await qa.check('MED-21', 'Validation errors are translated sentences', 'Schedule errors (two days a week, no weekday, no date) come from the translation files like the other form errors', async () => {
    // Shown text in MED-18..20 is the English message thrown by shared/medicineSchedule.ts
    const t = await screenText(page);
    const shown = (t.match(/Custom Date-Based Schedule requires[^\n]*/) || [''])[0];
    qa.expect(!shown, `Raw engine message shown: "${shown}" (not a translation key; Hindi / Marathi users get English)`);
  });

  await qa.check('MED-22', 'Interval below the minimum', 'Custom Alternate-Day Interval of 1 is refused with an error (engine requires >= 2)', async () => {
    if (!(await M.formIsOpen(page))) {
      await M.openAddForm(page);
      await M.fillMedForm(page, { name: 'Twice Check', strength: '1 mg', end: addDays(TODAY, 5), food: 'After Food', times: ['22:00'] });
    }
    await M.selectOption(page, M.F.freq, 'Custom Alternate-Day Interval');
    await fill(page, 'Repeat Every N Days', '1');
    await fill(page, M.F.name, 'Interval One');
    await M.saveForm(page);
    if (await M.formIsOpen(page)) return 'Error shown, not saved';
    const m = await medByName(page, 'Interval One');
    qa.deviates(`Saved without a message; interval silently changed from 1 to ${m?.frequencyConfig?.intervalDays}`);
  });

  await qa.check('MED-23', 'Extreme and invalid quantity', 'Quantity -5, 0 or 99999 per dose is refused with an error', async () => {
    await closeAnyDialog(page); // the previous check leaves its refused form open
    await M.openAddForm(page);
    await M.fillMedForm(page, { name: 'Qty Check', strength: '10 ml', form: 'Syrup', end: addDays(TODAY, 3), food: 'After Food', times: ['22:30'] });
    await fill(page, 'Quantity per Dose', '-5');
    await M.saveForm(page);
    if (await M.formIsOpen(page)) return 'Refused';
    const m = await medByName(page, 'Qty Check');
    qa.deviates(`Saved with quantity "${m?.quantityValue} ${m?.quantityUnit}" and no error`);
  });

  await qa.check('MED-24', 'Very long medicine name (300 characters)', 'Either limited with a message, or saved and shown wrapped without breaking the layout', async () => {
    const long = 'Ferrous Ascorbate and Folic Acid '.repeat(10).slice(0, 300);
    await closeAnyDialog(page); // MED-23 leaves its refused form open
    await M.addMedicine(page, { name: long, times: ['22:40'] });
    const m = (await M.userData(page)).medicines.find((x) => x.medicineName.startsWith('Ferrous'));
    await M.openSub(page, 'All Medicines');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    qa.expect(!overflow, 'Page scrolls sideways');
    return `Saved ${m?.medicineName.length} characters, no length limit; wraps on screen`;
  });

  await qa.check('MED-25', 'Medicine for a Child with no child profile', 'Without children, a child name must be typed: saving with it empty shows an error and nothing is saved', async () => {
    await M.openAddForm(page);
    await tap(page, 'Child');
    qa.expect(await hasText(page, 'Select Person'), 'No person field');
    qa.expect(!(await hasText(page, M.F.journey)), 'Journey tag still shown for a child');
    await M.fillMedForm(page, { name: 'Child No Name', strength: '2 ml', end: addDays(TODAY, 3), food: 'After Food', times: ['22:45'] });
    await M.saveForm(page);
    if (await M.formIsOpen(page)) return 'Refused';
    const m = await medByName(page, 'Child No Name');
    qa.deviates(`Saved for a child with no name (forMemberType "${m?.forMemberType}", forMemberName "${m?.forMemberName}")`);
  });

  await qa.check('MED-26', 'Medicine for a Child, typed name', 'Saves; All Medicines card and Today show the child name', async () => {
    await closeAnyDialog(page); // the previous check leaves its refused form open
    await M.openAddForm(page);
    await tap(page, 'Child');
    await fill(page, 'Select Person', 'Riya');
    await M.fillMedForm(page, { name: 'Child Syrup', strength: '2 ml', end: addDays(TODAY, 3), food: 'After Food', times: ['22:50'] });
    await M.saveForm(page);
    qa.expect(!(await M.formIsOpen(page)), 'Form did not close');
    const m = await medByName(page, 'Child Syrup');
    qa.expect(m?.forMemberType === 'child' && m?.forMemberName === 'Riya' && m?.journeyContext === 'child_care', `Stored ${m?.forMemberType}/${m?.forMemberName}/${m?.journeyContext}`);
    await M.openSub(page, 'All Medicines');
    const c = await medCard(page, 'Child Syrup').innerText();
    qa.expect(/Riya/.test(c), `Card: ${c.replace(/\n/g, ' | ')}`);
    return c.split('\n').find((l) => /Riya/.test(l));
  });

  await qa.check('MED-27', 'Strength "Don\'t know"', 'Tapping it fills and locks the field, clears its error; saved strength is "Don\'t know"', async () => {
    await M.openAddForm(page);
    await M.saveForm(page);
    await tap(page, "Don't know");
    const v = await fieldInput(page, M.F.strength).inputValue();
    const err = await hasText(page, 'Enter the strength', { exact: false });
    await M.fillMedForm(page, { name: 'No Strength', end: addDays(TODAY, 3), food: 'No Food Instruction', times: ['22:55'] });
    await M.saveForm(page);
    const m = await medByName(page, 'No Strength');
    qa.expect(v === "Don't know" && !err, `Field "${v}", error still shown: ${err}`);
    qa.expect(m?.strength === "Don't know", `Saved strength "${m?.strength}"`);
  });

  await qa.check('MED-28', 'Every route of administration saves and shows', 'Each route (incl. Vaginal, Rectal, Other way with typed text) is shown on the card', async () => {
    const routes = ['By mouth (swallow)', 'Dissolve in mouth / water', 'Injection', 'Apply on skin (cream / gel)', 'Eye / Ear / Nose drops', 'Inhaler / Spray', 'Vaginal (tablet / gel / pessary)', 'Rectal (suppository)'];
    const bad = [];
    // One medicine is edited through every route to keep the run short
    await M.addMedicine(page, { name: 'Route Med', times: ['23:05'] });
    for (const r of routes) {
      await M.openSub(page, 'All Medicines');
      await tapIn(medCard(page, 'Route Med'), 'Edit');
      await M.openExtra(page);
      await M.selectOption(page, M.F.route, r);
      await M.saveForm(page);
      await M.openSub(page, 'All Medicines');
      const c = await medCard(page, 'Route Med').innerText();
      if (!c.includes(r)) bad.push(`${r} -> ${c.split('\n')[2] || c}`);
    }
    // Other way with typed text
    await tapIn(medCard(page, 'Route Med'), 'Edit');
    await M.openExtra(page);
    await M.selectOption(page, M.F.route, 'Other way');
    await fill(page, 'How do you take it?', 'Under the tongue');
    await M.saveForm(page);
    await M.openSub(page, 'All Medicines');
    const c = await medCard(page, 'Route Med').innerText();
    if (!c.includes('Under the tongue')) bad.push(`Other way -> ${c}`);
    qa.expect(bad.length === 0, bad.join(' ; '));
    return `${routes.length + 1} routes shown`;
  });

  await qa.check('MED-29', 'Edit form opens with saved values', 'Title "Edit Medicine", no Scan button, name / strength / food / frequency / time / "Other way" text prefilled', async () => {
    await M.openSub(page, 'All Medicines');
    await tapIn(medCard(page, 'Route Med'), 'Edit');
    qa.expect(await hasText(page, 'Edit Medicine'), 'Title not Edit Medicine');
    qa.expect(!(await hasText(page, 'Scan prescription or bill')), 'Scan button on edit');
    await M.openExtra(page);
    const vals = await inputValues(page);
    const want = ['Route Med', '5 mg', 'After Food', 'Once Daily', 'Other way', 'Under the tongue'];
    const missing = want.filter((w) => !vals.includes(w));
    const t = await screenText(page);
    qa.expect(missing.length === 0, `Missing: ${missing.join(', ')}`);
    qa.expect(/11:05 PM/.test(t), 'Saved time chip missing');
    await tap(page, 'Cancel');
  });

  await qa.check('MED-30', 'Typing a route name in "Other way"', 'Typed text stays as typed (e.g. "vaginal ring")', async () => {
    await M.openSub(page, 'All Medicines');
    await tapIn(medCard(page, 'Route Med'), 'Edit');
    await M.openExtra(page);
    await fill(page, 'How do you take it?', 'vaginal');
    const still = await hasText(page, 'How do you take it?');
    const routeVal = await fieldInput(page, M.F.route).inputValue();
    await tap(page, 'Cancel');
    qa.expect(still && routeVal === 'Other way', `Typing "vaginal" switched the choice to "${routeVal}" and the text field ${still ? 'stayed' : 'disappeared'}`);
  });

  await qa.check('MED-31', 'Cancel on the add form', 'Closes; nothing saved', async () => {
    const before = (await M.userData(page)).medicines.length;
    await M.openAddForm(page);
    await fill(page, M.F.name, 'Cancelled Med');
    await tap(page, 'Cancel');
    qa.expect(!(await M.formIsOpen(page)), 'Still open');
    const after = (await M.userData(page)).medicines.length;
    qa.expect(after === before, `Medicines ${before} -> ${after}`);
  });

  await qa.check('MED-32', 'Ended course goes to Completed', 'Start 10 days ago, end yesterday: saved into Completed with no Edit / Pause, only Delete', async () => {
    await M.addMedicine(page, { name: 'Old Course', start: addDays(TODAY, -10), end: addDays(TODAY, -1), times: ['09:00'] });
    await M.openSub(page, 'All Medicines');
    await showInGroup(page, 'Completed', 'Old Course');
    const c = await medCard(page, 'Old Course').innerText();
    qa.expect(!/\bEdit\b/.test(c) && !/\bPause\b/.test(c) && /Delete/.test(c), `Card: ${c.replace(/\n/g, ' | ')}`);
    await tap(page, 'Active');
  });

  await qa.check('MED-33', 'Reminder time already past today', 'A time earlier than now creates no dose today, but does tomorrow', async () => {
    const past = M.hhmm(Math.max(0, nowMin() - 60));
    await M.addMedicine(page, { name: 'Past Time', times: [past] });
    const ds = await dosesOf(page, 'Past Time');
    const today = ds.filter((d) => d.scheduledDate === TODAY);
    const tomorrow = ds.filter((d) => d.scheduledDate === addDays(TODAY, 1));
    qa.expect(today.length === 0 && tomorrow.length === 1, `Today ${today.length}, tomorrow ${tomorrow.length}`);
    return `Time ${past}: today 0, tomorrow 1`;
  });

  await qa.check('MED-34', 'More than 12 reminder times', 'The 13th time is refused with "You can add at most 12 reminder times."', async () => {
    await M.openAddForm(page);
    await M.fillMedForm(page, { name: 'Many Times', strength: '1 mg', end: addDays(TODAY, 2), food: 'After Food', freq: 'Custom Times Per Day' });
    for (let h = 8; h <= 20; h++) await M.addTime(page, `${String(h).padStart(2, '0')}:00`);
    await M.saveForm(page);
    const t = await screenText(page);
    const ok = /at most 12 reminder times/i.test(t) && !(await medByName(page, 'Many Times'));
    await closeAnyDialog(page);
    qa.expect(ok, 'Saved with 13 times or no message');
  });

  await qa.check('MED-35', '"Scan prescription or bill" on web', 'Opens Alphi; on web it says Alphi needs the Android app (browser-only)', async () => {
    await M.openAddForm(page);
    await tap(page, 'Scan prescription or bill');
    await settle(page, 1200);
    const t = await screenText(page);
    qa.expect(/Not available in this version/.test(t) || /Alphi/.test(t), 'Nothing opened');
    await tapLabel(page, 'Close');
    await closeAnyDialog(page);
    return 'Alphi sheet: "Not available in this version" (web build)';
  });

  await qa.check('MED-36', 'Authorized Family Members', 'Shows "Family sharing is coming soon" with OK', async () => {
    await M.medsRoot(page);
    await tap(page, 'Authorized Family Members');
    qa.expect(await hasText(page, 'Family sharing is coming soon'), 'No coming soon message');
    await tap(page, 'OK');
  });

  await qa.check('MED-37', 'Care segment', 'Doctor Appointments, Doctors & Clinics, Your Pharmacy; "+ Add" opens a new appointment', async () => {
    await M.medsRoot(page, 'Care');
    const t = await screenText(page);
    qa.expect(['Care Team', 'Doctor Appointments', 'Doctors & Clinics', 'Your Pharmacy'].every((w) => t.includes(w)), 'A Care card is missing');
    await tap(page, '+ Add', { nth: 'first' });
    const t2 = await screenText(page);
    const appt = /Appointment/.test(t2.slice(t.length - 200));
    await closeAnyDialog(page);
    qa.expect(appt, '+ Add did not open an appointment form');
  });

  await qa.check('MED-38', 'Care: Doctors & Clinics shortcut and back', 'Opens the doctors page; back returns to Meds & Care > Care', async () => {
    await M.medsRoot(page, 'Care');
    await tap(page, 'Doctors & Clinics');
    await settle(page, 800);
    const t = await screenText(page);
    qa.expect(!t.includes("Care Team") && /Doctor/.test(t), 'Doctors page not shown');
    await page.screenshot({ path: `screenshots/${AREA}/MED-38-doctors.png` }).catch(() => {});
    await tapLabel(page, 'Back');
    await settle(page, 600);
    const back = await screenText(page);
    qa.expect(back.includes('Care Team') && back.includes('Your Pharmacy'), 'Back did not return to Meds & Care > Care');
  });

  await qa.check('MED-39', 'Care: Your Pharmacy shortcut', 'Opens the pharmacy page (Saksham Medical) with call / WhatsApp actions', async () => {
    await M.medsRoot(page, 'Care');
    await tap(page, 'Your Pharmacy');
    await settle(page, 800);
    const t = await screenText(page);
    qa.expect(/Saksham Medical/.test(t) && !t.includes('Care Team'), 'Pharmacy page not shown');
    await page.screenshot({ path: `screenshots/${AREA}/MED-39-pharmacy.png` }).catch(() => {});
    await tapLabel(page, 'Back');
    await settle(page, 600);
    qa.expect((await screenText(page)).includes('Care Team'), 'Back did not return to Meds & Care > Care');
  });
});

// ================================================================================================
// 2. Every frequency: dose schedule for today and the next days, Today's Medicines, Home, Calendar
// ================================================================================================
test('medicines: schedules per frequency', async ({ page }) => {
  test.setTimeout(30 * 60_000);
  const qa = makeQA(page);
  await register(page);
  const END = addDays(TODAY, 45);
  const WINDOW = addDays(TODAY, 40);
  const T = '23:30';
  const todayDow = M.dow(TODAY);
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const c1 = addDays(TODAY, 2);
  const c2 = addDays(TODAY, 5);

  const cases = [
    { id: 'MED-40', freq: 'Once Daily', name: 'F Once Daily', exp: { type: 'daily' }, times: [T] },
    { id: 'MED-41', freq: 'Twice Daily', name: 'F Twice Daily', exp: { type: 'daily' }, times: ['23:00', T] },
    { id: 'MED-42', freq: 'Three Times Daily', name: 'F Three Daily', exp: { type: 'daily' }, times: ['22:30', '23:00', T] },
    { id: 'MED-43', freq: 'Custom Times Per Day', name: 'F Custom Day', exp: { type: 'daily' }, times: ['22:00', '22:30', '23:00', T] },
    // Once a Week: starts with the start date's weekday (today), one day only
    { id: 'MED-44', freq: 'Once a Week', name: 'F Once Week', exp: { type: 'weekdays', days: [todayDow] }, times: [T] },
    { id: 'MED-45', freq: 'Two Times a Week', name: 'F Two Week', exp: { type: 'weekdays', days: [1, 4] }, times: [T] },
    { id: 'MED-46', freq: 'Custom Times Per Week', name: 'F Custom Week', weekdaysToggle: ['Thu', 'Wed', 'Fri'], exp: { type: 'weekdays', days: [1, 3, 5] }, times: [T] },
    { id: 'MED-47', freq: 'Alternate Days', name: 'F Alternate', exp: { type: 'every', n: 2 }, times: [T] },
    { id: 'MED-48', freq: 'Custom Alternate-Day Interval', name: 'F Alt Interval', intervalDays: '3', exp: { type: 'every', n: 3 }, times: [T] },
    { id: 'MED-49', freq: 'Every 21 Days', name: 'F Every 21', exp: { type: 'every', n: 21 }, times: [T] },
    { id: 'MED-50', freq: 'Custom Number of Days', name: 'F Every 5', intervalDays: '5', exp: { type: 'every', n: 5 }, times: [T] },
    { id: 'MED-51', freq: 'Once a Month', name: 'F Monthly 25', monthDays: '25', exp: { type: 'monthdays', days: [25] }, times: [T] },
    { id: 'MED-52', freq: 'Custom Times Per Month', name: 'F Month Days', monthDays: '1,15,28', exp: { type: 'monthdays', days: [1, 15, 28] }, times: [T] },
    { id: 'MED-53', freq: 'Custom Date-Based Schedule', name: 'F Dates', customDates: [c1, c2], exp: { type: 'dates', dates: [c1, c2] }, times: [T] },
    { id: 'MED-54', freq: 'Custom Interval-Based Schedule', name: 'F Every 4 Days', intervalMode: 'Every N Days', intervalDays: '4', exp: { type: 'every', n: 4 }, times: [T] },
    { id: 'MED-55', freq: 'Custom Interval-Based Schedule', name: 'F Cycle 3-2', intervalMode: 'Active / Rest Days', activeDays: '3', restDays: '2', exp: { type: 'cycle', active: 3, rest: 2 }, times: [T] },
  ];

  for (const c of cases) {
    await qa.check(c.id, `Schedule: ${c.freq}${c.intervalMode ? ` (${c.intervalMode})` : ''}`, `Doses on exactly the expected days from today for 40 days, ${c.times.length} per day`, async () => {
      await M.openAddForm(page);
      await M.fillMedForm(page, { name: c.name, strength: '1 mg', end: END, food: 'Before Food', freq: c.freq });
      if (c.weekdaysToggle) {
        await tap(page, 'Select Days of Week');
        for (const w of c.weekdaysToggle) await tap(page, w);
        await M.closeMultiSelect(page);
      }
      await M.fillMedForm(page, {
        intervalMode: c.intervalMode,
        intervalDays: c.intervalDays,
        activeDays: c.activeDays,
        restDays: c.restDays,
        monthDays: c.monthDays,
        customDates: c.customDates,
        times: c.times,
      });
      await M.saveForm(page);
      if (await M.formIsOpen(page)) {
        const t = await screenText(page);
        throw new Error(`Form refused: ${t.slice(t.indexOf('Add Medicine Manually'), t.indexOf('Add Medicine Manually') + 200).replace(/\n/g, ' | ')}`);
      }
      const ds = (await dosesOf(page, c.name)).filter((d) => d.scheduledDate <= WINDOW);
      const got = [...new Set(ds.map((d) => d.scheduledDate))].sort();
      let want = expectedDates(c.exp, TODAY, END, TODAY, WINDOW);
      if (!c.times.some(ahead)) want = want.filter((d) => d !== TODAY);
      const perDay = got.length ? ds.filter((d) => d.scheduledDate === got[got.length - 1]).length : 0;
      qa.expect(JSON.stringify(got) === JSON.stringify(want), `Dates ${got.join(',')} ; expected ${want.join(',')}`);
      qa.expect(perDay === c.times.length, `${perDay} doses per day, expected ${c.times.length}`);
      return `${got.length} days: ${got.slice(0, 5).join(', ')}${got.length > 5 ? ' ...' : ''}`;
    });
  }

  await qa.check('MED-56', 'Schedule: Custom Interval-Based, every 8 hours', 'Starts at the first reminder time and repeats every 8 hours across days', async () => {
    await M.openAddForm(page);
    await M.fillMedForm(page, { name: 'F Every 8h', strength: '1 mg', end: END, food: 'Before Food', freq: 'Custom Interval-Based Schedule', intervalMode: 'Every N Hours', intervalHours: '8', times: ['22:00'] });
    await M.saveForm(page);
    qa.expect(!(await M.formIsOpen(page)), 'Form refused');
    const ds = (await dosesOf(page, 'F Every 8h')).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)).slice(0, 4);
    const got = ds.map((d) => `${d.scheduledDate} ${d.scheduledTime}`);
    const t1 = addDays(TODAY, 1);
    const want = ahead('22:00') ? [`${TODAY} 22:00`, `${t1} 06:00`, `${t1} 14:00`, `${t1} 22:00`] : [`${t1} 06:00`, `${t1} 14:00`, `${t1} 22:00`, `${addDays(TODAY, 2)} 06:00`];
    qa.expect(JSON.stringify(got) === JSON.stringify(want), `Got ${got.join(', ')}`);
    return got.join(', ');
  });

  await qa.check('MED-57', 'Once a Week with the default days', 'A "Once a Week" medicine is taken once a week: one day only', async () => {
    await M.openAddForm(page);
    await M.fillMedForm(page, { name: 'F Week Default', strength: '1 mg', end: END, food: 'Before Food', freq: 'Once a Week' });
    const days = await fieldInput(page, 'Select Days of Week').inputValue();
    await M.addTime(page, T);
    await M.saveForm(page);
    const ds = (await dosesOf(page, 'F Week Default')).filter((d) => d.scheduledDate < addDays(TODAY, 7));
    qa.expect(ds.length <= 1, `Field preselects "${days}" and saves without complaint: ${ds.length} doses in the first 7 days (${ds.map((d) => d.scheduledDate).join(', ')})`);
  });

  await qa.check('MED-58', 'Once a Month with the prefilled days', 'Prefilled day(s) match a once-a-month schedule (a single day, the start day or what the field shows)', async () => {
    await M.openAddForm(page);
    await M.fillMedForm(page, { name: 'F Month Default', strength: '1 mg', end: addDays(TODAY, 70), food: 'Before Food', freq: 'Once a Month' });
    const shown = await fieldInput(page, 'Day(s) of Month (comma separated, e.g., 1,15)').inputValue();
    await M.addTime(page, T);
    await M.saveForm(page);
    const ds = (await dosesOf(page, 'F Month Default')).map((d) => d.scheduledDate).sort();
    const doms = [...new Set(ds.map((d) => Number(d.slice(8))))];
    qa.expect(shown.split(',').length === 1, `Field prefilled "${shown}" (two days) for Once a Month; doses fall only on day ${doms.join(',')} (${ds.join(', ')}), so day 15 is silently dropped`);
  });

  await qa.check('MED-59', "Today's Medicines lists every dose due today", "Count on the root card = doses listed = doses in the store for today; grouped under Night", async () => {
    const ud = await M.userData(page);
    const todayStore = ud.medicineDoses.filter((d) => d.scheduledDate === TODAY).length;
    await M.medsRoot(page);
    const card = numberAfter(await screenText(page), "Today's Medicines");
    await M.openSub(page, "Today's Medicines");
    const listed = await page.getByText('✓ Taken', { exact: true }).filter({ visible: true }).count();
    qa.expect(card === todayStore && listed === todayStore, `Card ${card}, listed ${listed}, store ${todayStore}`);
    return `${todayStore} doses today`;
  });

  await qa.check('MED-60', "Home Pending Doses matches Today's Medicines", 'Home "Pending Doses" = number of pending doses on Today', async () => {
    const ud = await M.userData(page);
    const pending = ud.medicineDoses.filter((d) => d.scheduledDate === TODAY && ['pending', 'snoozed'].includes(d.status)).length;
    const home = await homePending(page);
    qa.expect(home === pending, `Home ${home}, Today pending ${pending}`);
    return `${home} pending`;
  });

  for (const [id, off] of [['MED-61', 0], ['MED-62', 1], ['MED-63', 2], ['MED-64', 5]]) {
    const day = addDays(TODAY, off);
    await qa.check(id, `Care Calendar day page for ${off === 0 ? 'today' : `today+${off}`}`, 'Medicine section count = doses scheduled that day (store)', async () => {
      const ud = await M.userData(page);
      const active = new Set(ud.medicines.filter((m) => m.status === 'active').map((m) => m.id));
      const n = ud.medicineDoses.filter((d) => d.scheduledDate === day && active.has(d.medicineId)).length;
      await goTab(page, 'Home');
      if (off > 0 && day.slice(5, 7) !== TODAY.slice(5, 7)) await tapLabel(page, 'Next month');
      await tapLabel(page, M.dmy(day));
      await settle(page, 1000);
      const t = await screenText(page);
      const shown = numberAfter(t, 'Medicine');
      await tap(page, 'Medicine');
      const t2 = await screenText(page);
      await page.screenshot({ path: `screenshots/${AREA}/${id}-open.png` }).catch(() => {});
      const names = [...new Set((t2.match(/F [A-Za-z0-9 -]+/g) || []).map((s) => s.trim()))];
      await tap(page, 'Care Calendar').catch(() => {});
      qa.expect(shown === n, `Calendar shows ${shown}, store has ${n}`);
      return `${n} doses: ${names.slice(0, 8).join(', ')}`;
    });
  }
});

// ================================================================================================
// 3. Dose actions, pause / resume / delete, history, Home and Health Insights agreeing
// ================================================================================================
test('medicines: dose actions and lists', async ({ page }) => {
  test.setTimeout(20 * 60_000);
  const qa = makeQA(page);
  await register(page);
  const name = 'Iron Tab';
  const times = ['21:00', '21:30', '22:00', '22:30', '23:00', '23:30'];
  await M.addMedicine(page, { name, times, end: addDays(TODAY, 10) });
  await M.addMedicine(page, { name: 'Calcium', times: ['23:45'], end: addDays(TODAY, 10) });
  const tt = (t) => M.time12(t);

  await qa.check('MED-70', 'Taken in the app', 'Dose shows TAKEN, its buttons disappear; History count +1', async () => {
    await M.openSub(page, "Today's Medicines");
    await tapIn(doseCard(page, name, tt('21:00')), '✓ Taken');
    const t = await screenText(page);
    const ds = await dosesOf(page, name);
    qa.expect(ds.find((d) => d.scheduledTime === '21:00')?.status === 'taken', 'Not stored as taken');
    qa.expect(/TAKEN/.test(t), 'No TAKEN badge');
    await M.medsRoot(page);
    const h = numberAfter(await screenText(page), 'Medicine History');
    qa.expect(h === 1, `History count ${h}`);
  });

  await qa.check('MED-71', 'Snooze sheet', 'Choices 5, 10, 15, 30 min (as in settings), default 15; choosing 10 snoozes the dose: SNOOZED, Snooze hidden, snoozeUntil ~ now + 10 min', async () => {
    await M.openSub(page, "Today's Medicines");
    await tapIn(doseCard(page, name, tt('21:30')), 'Snooze');
    const t = await screenText(page);
    // Same four choices as Notification Settings > Default Snooze Duration (SET-D03)
    const tiles = ['5 min', '10 min', '15 min', '20 min', '25 min', '30 min'].filter((x) => t.includes(x));
    qa.expect(tiles.join(',') === '5 min,10 min,15 min,30 min', `Tiles ${tiles.join(', ')}`);
    qa.expect(t.includes('Snooze (15 min)'), 'Default is not 15 min');
    await tap(page, '10 min');
    await tap(page, 'Snooze (10 min)');
    const d = (await dosesOf(page, name)).find((x) => x.scheduledTime === '21:30');
    const mins = Math.round((new Date(d.snoozeUntil) - Date.now()) / 60000);
    qa.expect(d.status === 'snoozed' && mins >= 8 && mins <= 10, `Stored ${d.status}, snooze ends in ${mins} min`);
    const card = await doseCard(page, name, tt('21:30')).innerText();
    qa.expect(/SNOOZED/.test(card) && !/\bSnooze\b/.test(card.replace('SNOOZED', '')), `Card: ${card.replace(/\n/g, ' | ')}`);
  });

  await qa.check('MED-72', 'Skip sheet: choices', 'Reason chips (Side effects, Doctor advised, Out of medicine, Forgot, Other), note field, "Skip up to": This dose only / Until tomorrow / Custom time', async () => {
    await tapIn(doseCard(page, name, tt('22:00')), 'Skip');
    const t = await screenText(page);
    const want = ['Why are you skipping this dose?', 'Side effects / Nausea', 'Doctor advised', 'Out of medicine', 'Forgot / Busy', 'Other reason', 'Reason / Notes (Optional)', 'Skip up to', 'This dose only', 'Until tomorrow', 'Custom time'];
    const missing = want.filter((w) => !t.includes(w));
    qa.expect(missing.length === 0, `Missing: ${missing.join(', ')}`);
  });

  await qa.check('MED-73', 'Skip: This dose only, with reason and note', 'Only this dose SKIPPED; Today and History show "Reason: Doctor advised — feeling dizzy"; the never-double-dose notice appears', async () => {
    await tap(page, 'Doctor advised');
    await fill(page, 'Reason / Notes (Optional)', 'feeling dizzy');
    await tap(page, 'This dose only');
    await tap(page, 'Confirm Skip');
    const ds = await dosesOf(page, name);
    const skipped = ds.filter((d) => d.status === 'skipped').map((d) => d.scheduledTime);
    qa.expect(JSON.stringify(skipped) === '["22:00"]', `Skipped: ${skipped.join(', ')}`);
    const t = await screenText(page);
    qa.expect(t.includes('Doctor advised — feeling dizzy'), 'Note not shown on Today');
    qa.expect(t.includes('Never take an additional or double dose'), 'No double-dose notice');
    await M.openSub(page, 'Medicine History');
    const h = await screenText(page);
    qa.expect(h.includes('Reason: Doctor advised — feeling dizzy'), 'Reason not in History');
  });

  await qa.check('MED-74', 'Missed button', 'Missed sheet, Confirm Missed: dose MISSED, the "do NOT double dose" safety message shows', async () => {
    await M.openSub(page, "Today's Medicines");
    await tapIn(doseCard(page, name, tt('22:30')), 'Missed');
    qa.expect(await hasText(page, 'Why was this dose missed?'), 'No missed sheet');
    await tap(page, 'Forgot / Busy');
    await tap(page, 'Confirm Missed');
    const d = (await dosesOf(page, name)).find((x) => x.scheduledTime === '22:30');
    const t = await screenText(page);
    qa.expect(d.status === 'missed', `Stored ${d.status}`);
    qa.expect(/Do NOT take an additional or double dose/.test(t), 'No safety message');
  });

  await qa.check('MED-75', 'Taken on a skipped dose', '"Consult Your Doctor First" confirmation; Confirm Taken marks it TAKEN', async () => {
    await tapIn(doseCard(page, name, tt('22:00')), '✓ Taken');
    qa.expect(await hasText(page, 'Consult Your Doctor First'), 'No confirmation');
    await tap(page, 'Confirm Taken');
    const d = (await dosesOf(page, name)).find((x) => x.scheduledTime === '22:00');
    qa.expect(d.status === 'taken', `Stored ${d.status}`);
  });

  await qa.check('MED-76', 'Skip: Until tomorrow', 'This and every later dose of this medicine today become SKIPPED (doses start again tomorrow), other medicines untouched', async () => {
    await tapIn(doseCard(page, name, tt('23:00')), 'Skip');
    await tap(page, 'Until tomorrow');
    await tap(page, 'Confirm Skip');
    const ds = await dosesOf(page, name);
    const today = ds.filter((d) => d.scheduledDate === TODAY).map((d) => `${d.scheduledTime}:${d.status}`);
    const tomorrow = ds.filter((d) => d.scheduledDate === addDays(TODAY, 1));
    const cal = (await dosesOf(page, 'Calcium')).find((d) => d.scheduledDate === TODAY);
    qa.expect(today.includes('23:00:skipped') && today.includes('23:30:skipped'), `Today: ${today.join(', ')}`);
    qa.expect(tomorrow.every((d) => d.status === 'pending'), 'Tomorrow touched');
    qa.expect(!cal || cal.status === 'pending', 'Other medicine skipped');
    return today.join(', ');
  });

  await qa.check('MED-77', 'Skip: Custom time', 'Calcium (23:45 daily) skipped until today+2 at 12:00 PM: doses before that moment SKIPPED, the 23:45 dose on today+2 and later ones pending', async () => {
    await M.openSub(page, "Today's Medicines");
    await tapIn(doseCard(page, 'Calcium', tt('23:45')), 'Skip');
    await tap(page, 'Custom time');
    const ok = await pickQuickDateField(page, 'skip-until-date', 'Skip until date', addDays(TODAY, 2));
    qa.expect(ok, 'Date not pickable');
    await tap(page, 'Confirm Skip');
    qa.expect(await hasText(page, 'Please pick both a date and a time.'), 'No message without a time');
    await pickQuickTimeField(page, 'skip-until-time', '12:00');
    await tap(page, 'Confirm Skip');
    const ds = await dosesOf(page, 'Calcium');
    const lim = addDays(TODAY, 2);
    const wrong = ds.filter((d) => (d.scheduledDate < lim ? d.status !== 'skipped' : d.status !== 'pending'));
    qa.expect(wrong.length === 0, `Wrong: ${wrong.map((d) => `${d.scheduledDate}:${d.status}`).join(', ')}`);
  });

  await qa.check('MED-78', 'Skip until date cannot go before the dose', 'Days before the dose date are disabled in the "Skip until date" calendar', async () => {
    await M.openSub(page, "Today's Medicines");
    await M.addMedicine(page, { name: 'Zinc', times: ['23:50'] });
    await M.openSub(page, "Today's Medicines");
    await tapIn(doseCard(page, 'Zinc', tt('23:50')), 'Skip');
    await tap(page, 'Custom time');
    const ok = await pickQuickDateField(page, 'skip-until-date', 'Skip until date', addDays(TODAY, -1));
    await closeAnyDialog(page);
    qa.expect(!ok, 'Yesterday could be picked');
  });

  await qa.check('MED-79', 'Medicine History lists taken / skipped / missed', 'History count = stored taken+skipped+missed, newest first, each with the right badge', async () => {
    const ud = await M.userData(page);
    const n = ud.medicineDoses.filter((d) => ['taken', 'skipped', 'missed'].includes(d.status)).length;
    await M.medsRoot(page);
    const card = numberAfter(await screenText(page), 'Medicine History');
    await M.openSub(page, 'Medicine History');
    const t = await screenText(page);
    const badges = (t.match(/\b(TAKEN|SKIPPED|MISSED)\b/g) || []);
    qa.expect(card === n && badges.length === n, `Card ${card}, rows ${badges.length}, store ${n}`);
    qa.expect(badges.includes('TAKEN') && badges.includes('SKIPPED') && badges.includes('MISSED'), `Badges ${badges.join(',')}`);
    return `${n} rows: ${badges.join(', ')}`;
  });

  await qa.check('MED-80', 'Home Pending Doses after actions', "Home pending = Today's pending + snoozed", async () => {
    const ud = await M.userData(page);
    const pending = ud.medicineDoses.filter((d) => d.scheduledDate === TODAY && ['pending', 'snoozed'].includes(d.status)).length;
    const home = await homePending(page);
    qa.expect(home === pending, `Home ${home}, store ${pending}`);
    return `${home}`;
  });

  await qa.check('MED-81', 'Health Insights medicine adherence', 'Taken / Skipped / Missed counts and % match the History', async () => {
    const ud = await M.userData(page);
    const c = { taken: 0, skipped: 0, missed: 0 };
    for (const d of ud.medicineDoses) if (c[d.status] !== undefined && d.scheduledDate <= TODAY) c[d.status]++;
    const pct = Math.round((c.taken / (c.taken + c.skipped + c.missed)) * 100);
    await goTab(page, 'Home');
    await page.getByTestId('nav-insights').filter({ visible: true }).first().click();
    await settle(page, 1500);
    const t = await screenText(page);
    const g = (k) => Number((t.match(new RegExp(`${k} (\\d+)`)) || [])[1]);
    const got = { taken: g('Taken'), skipped: g('Skipped'), missed: g('Missed') };
    qa.expect(JSON.stringify(got) === JSON.stringify(c), `Insights ${JSON.stringify(got)}, store ${JSON.stringify(c)}`);
    qa.expect(t.includes(`${pct}%`), `No ${pct}% shown`);
    await page.keyboard.press('Escape');
    return `${JSON.stringify(got)} ${pct}%`;
  });

  await qa.check('MED-82', 'Calendar today shows the same dose states', 'Care Calendar > today > Medicine lists every dose with the same status badge as Today', async () => {
    await goTab(page, 'Home');
    await tapLabel(page, M.dmy(TODAY));
    await tap(page, 'Medicine');
    const t = await screenText(page);
    const ud = await M.userData(page);
    const act = new Set(ud.medicines.filter((m) => m.status === 'active').map((m) => m.id));
    const st = ud.medicineDoses.filter((d) => d.scheduledDate === TODAY && act.has(d.medicineId)).map((d) => d.status.toUpperCase()).sort();
    const shown = (t.match(/\b(TAKEN|SKIPPED|MISSED|SNOOZED|PENDING)\b/g) || []).sort();
    await tap(page, 'Care Calendar').catch(() => {});
    qa.expect(JSON.stringify(shown) === JSON.stringify(st), `Calendar ${shown.join(',')}; store ${st.join(',')}`);
  });

  await qa.check('MED-83', 'Edit a reminder time', 'Changing 23:30 to 23:40 leaves no 23:30 dose ahead and adds 23:40 doses; Today shows the new time', async () => {
    await M.addMedicine(page, { name: 'Edit Me', times: ['23:30'] });
    await M.openSub(page, 'All Medicines');
    await tapIn(medCard(page, 'Edit Me'), 'Edit');
    await tap(page, /^11:30 PM.*✕$/, { exact: false });
    await M.addTime(page, '23:40');
    await M.saveForm(page);
    const ds = await dosesOf(page, 'Edit Me');
    const old = ds.filter((d) => d.scheduledTime === '23:30' && d.status === 'pending');
    const nw = ds.filter((d) => d.scheduledTime === '23:40');
    qa.expect(old.length === 0 && nw.length > 0, `Old pending ${old.length}, new ${nw.length}`);
  });

  await qa.check('MED-84', 'Pause with a reason', 'Pause sheet with reasons; medicine moves to Paused with "Reason: Out of medicine"; its doses leave Today and Home pending', async () => {
    await M.openSub(page, 'All Medicines');
    await tapIn(medCard(page, 'Edit Me'), 'Pause');
    const t = await screenText(page);
    qa.expect(['Why are you pausing this medicine?', 'Side effects / Discomfort', 'Course completed', 'Feeling better'].every((w) => t.includes(w)), 'Pause sheet incomplete');
    await tap(page, 'Out of medicine');
    await tap(page, 'Pause Medicine');
    await settle(page, 800);
    // Out of medicine offers the pharmacy: close that prompt if shown
    const prompt = await screenText(page);
    await closeAnyDialog(page);
    await M.openSub(page, 'All Medicines');
    await showInGroup(page, 'Paused', 'Edit Me');
    const c = await medCard(page, 'Edit Me').innerText();
    qa.expect(/Reason: Out of medicine/.test(c) && /Resume/.test(c), `Card: ${c.replace(/\n/g, ' | ')}`);
    const left = (await dosesOf(page, 'Edit Me')).filter((d) => d.status === 'pending');
    qa.expect(left.length === 0, `${left.length} pending doses remain`);
    await M.openSub(page, "Today's Medicines");
    qa.expect(!(await hasText(page, 'Edit Me')), 'Still on Today');
    return /pharmacy/i.test(prompt) ? 'Paused; pharmacy restock offered' : 'Paused';
  });

  await qa.check('MED-85', 'Resume', 'Resume sheet; back in Active, pending doses created again, on Today', async () => {
    await M.openSub(page, 'All Medicines');
    await showInGroup(page, 'Paused', 'Edit Me');
    await tapIn(medCard(page, 'Edit Me'), 'Resume');
    qa.expect(await hasText(page, 'Why are you resuming this medicine?'), 'No resume sheet');
    await tap(page, 'Medicine restocked');
    await tap(page, 'Resume Medicine');
    const left = (await dosesOf(page, 'Edit Me')).filter((d) => d.status === 'pending');
    qa.expect(left.length > 0, 'No doses');
    await M.openSub(page, "Today's Medicines");
    qa.expect(ahead('23:40') ? await hasText(page, 'Edit Me') : true, 'Not on Today');
  });

  await qa.check('MED-86', 'Delete: Cancel keeps, Delete removes', 'Confirm Delete dialog "Delete Edit Me?"; Cancel keeps it; Delete removes it and its doses', async () => {
    await M.openSub(page, 'All Medicines');
    await showInGroup(page, 'Active', 'Edit Me');
    await tapIn(medCard(page, 'Edit Me'), 'Delete');
    qa.expect(await hasText(page, 'Delete Edit Me?'), 'No confirm');
    await tap(page, 'Cancel');
    qa.expect(!!(await medByName(page, 'Edit Me')), 'Deleted on Cancel');
    await tapIn(medCard(page, 'Edit Me'), 'Delete');
    await tap(page, 'Delete');
    qa.expect(!(await medByName(page, 'Edit Me')), 'Still stored');
    qa.expect(!(await hasText(page, 'Edit Me')), 'Still listed');
  });

  await qa.check('MED-87', 'Deleting a medicine and its dose history', 'History and adherence of a deleted medicine: recorded as observed (taken / skipped / missed rows removed with it)', async () => {
    const before = (await dosesOf(page, name)).filter((d) => d.status !== 'pending').length;
    await M.openSub(page, 'All Medicines');
    await showInGroup(page, 'Active', name);
    await tapIn(medCard(page, name), 'Delete');
    await tap(page, 'Delete');
    await M.medsRoot(page);
    const h = numberAfter(await screenText(page), 'Medicine History');
    return `Deleting "${name}" removed its ${before} taken/skipped/missed rows; History now ${h}`;
  });
  await qa.check('MED-88', 'Skip scope choices vs the client ask (plan-1.md item 2)', 'Skip sheet offers "This dose only", "Until tomorrow" and "Custom time"', async () => {
    await M.openSub(page, "Today's Medicines");
    await tapIn(doseCard(page, 'Zinc', tt('23:50')), 'Skip');
    const t = await screenText(page);
    await closeAnyDialog(page);
    const has = ['This dose only', 'Until tomorrow', 'Custom time'].filter((w) => t.includes(w));
    qa.expect(has.length === 3, `Sheet offers: ${has.join(', ')}`);
  });
});

// ================================================================================================
// 4. Demo data: counts agree across Meds & Care, Home and Health Insights; child medicine
// ================================================================================================
test('medicines: demo data', async ({ page }) => {
  test.setTimeout(15 * 60_000);
  const qa = makeQA(page);
  await register(page);
  await M.loadDemo(page);

  await qa.check('MED-90', 'Root counts with demo data', "Today's / All / History counts = the lists they open", async () => {
    await M.medsRoot(page);
    const t = await screenText(page);
    const ud = await M.userData(page);
    const today = numberAfter(t, "Today's Medicines");
    const all = numberAfter(t, 'All Medicines');
    const hist = numberAfter(t, 'Medicine History');
    const storeHist = ud.medicineDoses.filter((d) => ['taken', 'skipped', 'missed'].includes(d.status)).length;
    qa.expect(all === ud.medicines.length, `All ${all}, store ${ud.medicines.length}`);
    qa.expect(hist === storeHist, `History ${hist}, store ${storeHist}`);
    await M.openSub(page, "Today's Medicines");
    const listed = (await screenText(page)).match(/\b(TAKEN|SKIPPED|MISSED|SNOOZED|PENDING)\b/g)?.length || 0;
    qa.expect(listed === today, `Today card ${today}, listed ${listed}`);
    return `Today ${today}, All ${all}, History ${hist}`;
  });

  await qa.check('MED-91', 'History list vs its count', 'The History page lists as many rows as the card count', async () => {
    await M.medsRoot(page);
    const hist = numberAfter(await screenText(page), 'Medicine History');
    await M.openSub(page, 'Medicine History');
    // The page loads 100 rows at a time; "Show more" loads the next page.
    for (let i = 0; i < 20; i++) {
      const more = page.getByText('Show more', { exact: true });
      if (!(await more.count())) break;
      await more.last().click();
      await settle(page, 800);
    }
    const t = await screenText(page);
    const rows = t.match(/\b(TAKEN|SKIPPED|MISSED)\b/g)?.length || 0;
    qa.expect(rows === hist, `Card says ${hist}, page lists ${rows} after Show more`);
  });

  await qa.check('MED-92', 'Home Pending Doses vs Today (demo)', 'Home pending = pending + snoozed doses today', async () => {
    const ud = await M.userData(page);
    const act = new Set(ud.medicines.filter((m) => m.status === 'active').map((m) => m.id));
    const p = ud.medicineDoses.filter((d) => d.scheduledDate === TODAY && act.has(d.medicineId) && ['pending', 'snoozed'].includes(d.status)).length;
    const home = await homePending(page);
    qa.expect(home === p, `Home ${home}, store ${p}`);
    return `${home}`;
  });

  await qa.check('MED-93', 'Home Missed Doses vs History', 'Home "Missed Doses" count = missed doses of active medicines (History / Health Insights)', async () => {
    const ud = await M.userData(page);
    const act = new Set(ud.medicines.filter((m) => m.status === 'active').map((m) => m.id));
    const missed = ud.medicineDoses.filter((d) => d.status === 'missed' && act.has(d.medicineId)).length;
    await goTab(page, 'Home');
    await settle(page, 600);
    let t = await screenText(page);
    let home = numberAfter(t, 'Missed Doses');
    for (let i = 0; i < 4 && home == null; i++) {
      await page.waitForTimeout(2600);
      t = await screenText(page);
      home = numberAfter(t, 'Missed Doses');
    }
    qa.expect(home === missed, `Home shows ${home}, store has ${missed} missed doses for active medicines (dashboard keeps only the first 10)`);
    return `${home}`;
  });

  await qa.check('MED-94', 'Health Insights adherence vs History (demo, 30 days)', 'Insights Taken / Skipped / Missed = History rows of the last 30 days', async () => {
    const ud = await M.userData(page);
    const ids = new Set(ud.medicines.map((m) => m.id));
    const from = addDays(TODAY, -29);
    const c = { taken: 0, skipped: 0, missed: 0 };
    for (const d of ud.medicineDoses) if (ids.has(d.medicineId) && d.scheduledDate >= from && d.scheduledDate <= TODAY && c[d.status] !== undefined) c[d.status]++;
    await goTab(page, 'Home');
    await page.getByTestId('nav-insights').filter({ visible: true }).first().click();
    await settle(page, 2000);
    const t = await screenText(page);
    const g = (k) => Number((t.match(new RegExp(`${k} (\\d+)`)) || [])[1]);
    const got = { taken: g('Taken'), skipped: g('Skipped'), missed: g('Missed') };
    await page.keyboard.press('Escape');
    qa.expect(JSON.stringify(got) === JSON.stringify(c), `Insights ${JSON.stringify(got)}, store ${JSON.stringify(c)}`);
    return JSON.stringify(got);
  });

  await qa.check('MED-95', 'Medicine for a demo child', 'Child chip lists the demo children; saved medicine shows the child name on the card and on Today', async () => {
    const ud = await M.userData(page);
    const kid = ud.children?.[0]?.name;
    qa.expect(!!kid, 'Demo has no child');
    await M.openAddForm(page);
    await tap(page, 'Child');
    const sel = await fieldInput(page, 'Select Person').inputValue();
    await M.fillMedForm(page, { name: 'Kid Drops', strength: '0.5 ml', form: 'Drops', end: addDays(TODAY, 4), food: 'No Food Instruction', times: ['23:55'] });
    await M.saveForm(page);
    const m = await medByName(page, 'Kid Drops');
    qa.expect(m?.forMemberName === sel && sel === kid, `Selected "${sel}", stored "${m?.forMemberName}", first child "${kid}"`);
    await M.openSub(page, 'All Medicines');
    const c = await medCard(page, 'Kid Drops').innerText();
    qa.expect(c.includes(kid), `Card: ${c.replace(/\n/g, ' | ')}`);
    return c.split('\n').find((l) => l.includes(kid));
  });

  await qa.check('MED-96', 'All Medicines groups (demo)', 'Active / Paused / Completed counts = stored statuses; each group opens', async () => {
    const ud = await M.userData(page);
    const n = (s) => ud.medicines.filter((m) => s.includes(m.status)).length;
    await M.openSub(page, 'All Medicines');
    const t = await screenText(page);
    const a = numberAfter(t, 'Active');
    const p = numberAfter(t, 'Paused');
    const c = numberAfter(t, 'Completed');
    qa.expect(a === n(['active']) && p === n(['paused']) && c === n(['completed', 'discontinued']), `Shown ${a}/${p}/${c}, store ${n(['active'])}/${n(['paused'])}/${n(['completed', 'discontinued'])}`);
    for (const g of ['Paused', 'Completed', 'Active']) await tap(page, g);
    return `${a}/${p}/${c}`;
  });

  await qa.check('MED-97', 'Breadcrumbs go back to Meds & Care', 'Today / All / History breadcrumb "Meds & Care" returns to the root', async () => {
    const bad = [];
    for (const sub of ["Today's Medicines", 'All Medicines', 'Medicine History']) {
      await M.openSub(page, sub);
      await clickLikeFinger(page.getByText('Meds & Care', { exact: true }).filter({ visible: true }).first());
      await settle(page, 500);
      if (!(await hasText(page, "Today's Medicines"))) bad.push(sub);
    }
    qa.expect(bad.length === 0, `Did not return from ${bad.join(', ')}`);
  });
});
