// Helpers for the Meds & Care QA specs (medicines area). Built on lib/qa.mjs.
import {
  tap,
  fill,
  goTab,
  settle,
  screenText,
  clickLikeFinger,
  pickDate,
  pickDateInOpenCalendar,
  pickTimeInOpenClock,
  todayIst,
} from './qa.mjs';

/** Current time in India as minutes since midnight. */
export function nowIstMinutes() {
  const d = new Date(Date.now() + 5.5 * 3600_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

export function hhmm(mins) {
  const m = ((mins % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Day of week (0 Sun) of an ISO date. */
export function dow(iso) {
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

/** "21-12-2026" (the app's default dd-mm-yyyy). */
export function dmy(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
}

/** "9:30 PM" style for a 24h time, as the app shows it in 12h mode. */
export function time12(t) {
  const [h, m] = t.split(':').map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

/** Meds & Care root, on the Medicines or Care segment. */
export async function medsRoot(page, seg = 'Medicines') {
  await goTab(page, 'Meds & Care');
  // A sub-page may be open from an earlier step: its breadcrumb goes back to the root
  for (let i = 0; i < 3; i++) {
    const crumb = page.getByText('Meds & Care', { exact: true }).filter({ visible: true });
    const segTab = page.getByText(seg === 'Care' ? 'Care' : 'Medicines', { exact: true }).filter({ visible: true });
    if ((await segTab.count()) > 0 && (await page.getByText("Today's Medicines", { exact: true }).or(page.getByText('Your Pharmacy', { exact: true })).filter({ visible: true }).count()) > 0) break;
    if ((await crumb.count()) > 1) await clickLikeFinger(crumb.first());
    else await page.keyboard.press('Escape');
    await settle(page, 400);
  }
  await tap(page, seg === 'Care' ? 'Care' : 'Medicines', { nth: 'first' });
}

export async function openSub(page, title) {
  await medsRoot(page);
  await tap(page, title, { nth: 'first' });
  await settle(page, 500);
}

export async function openAddForm(page) {
  await medsRoot(page);
  await tap(page, '+ Add', { nth: 'first' });
  await page.getByText('Add Medicine Manually', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 8000 });
}

/** Opens a SelectDropdown by its label and taps the option. */
export async function selectOption(page, fieldLabel, optionText) {
  await tap(page, fieldLabel, { exact: true });
  await settle(page, 300);
  await tap(page, optionText, { exact: true });
  await settle(page, 300);
}

/** Options listed in an open dropdown (text of every row between header and Cancel). */
export async function dropdownOptions(page, fieldLabel) {
  await tap(page, fieldLabel, { exact: true });
  await settle(page, 300);
  const txt = await screenText(page);
  // The dropdown is the last dialog: its header is the field label, then "Select an option..."
  const start = txt.lastIndexOf(fieldLabel);
  const end = txt.lastIndexOf('Cancel');
  const rows = txt
    .slice(start + fieldLabel.length, end)
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  await page.getByText('Cancel', { exact: true }).filter({ visible: true }).last().click();
  await settle(page, 300);
  return rows;
}

export async function addTime(page, t) {
  await tap(page, '+ Add Time');
  await settle(page, 400);
  await pickTimeInOpenClock(page, t);
  await settle(page, 300);
}

/** Field labels of the add form. */
export const F = {
  name: '1. Medicine Name *',
  strength: '2. Strength / Power (mg) *',
  form: '3. Medicine Form *',
  qty: '4. Quantity per Dose *',
  start: '5. Start Date *',
  end: '6. End Date *',
  food: '7. Food Instruction (Tap One – Required) *',
  freq: '8. Reminder Frequency *',
  journey: 'Journey Phase Tag (Optional)',
  route: 'How to Take This Medicine',
};

/**
 * Fills the add/edit form. Only the given keys are touched.
 * opts: name, strength, dontKnow, form, customForm, qtyChoice, start, end, food, freq, times[],
 * weekdays (labels to toggle), intervalDays, monthDays, route, routeOther, journey, child
 */
export async function fillMedForm(page, o) {
  if (o.child !== undefined) {
    await tap(page, o.child ? 'Child' : 'Me (Mom)');
    if (typeof o.child === 'string' && o.childFree) await fill(page, 'Select Person', o.child);
  }
  if (o.journey) await selectOption(page, F.journey, o.journey);
  if (o.name !== undefined) await fill(page, F.name, o.name);
  if (o.dontKnow) await tap(page, "Don't know");
  else if (o.strength !== undefined) await fill(page, F.strength, o.strength);
  if (o.form) await selectOption(page, F.form, o.form);
  if (o.customForm !== undefined) await fill(page, 'Custom Medicine Form *', o.customForm);
  if (o.qtyChoice) await selectOption(page, F.qty, o.qtyChoice);
  if (o.start) {
    const ok = await pickDate(page, F.start, o.start);
    if (!ok) throw new Error(`start date ${o.start} not pickable`);
  }
  if (o.end) {
    const ok = await pickDate(page, F.end, o.end);
    if (!ok) throw new Error(`end date ${o.end} not pickable`);
  }
  if (o.food) await selectOption(page, F.food, o.food);
  if (o.freq) await selectOption(page, F.freq, o.freq);
  if (o.weekdays) {
    await tap(page, 'Select Days of Week');
    for (const w of o.weekdays) await tap(page, w);
    await closeMultiSelect(page);
  }
  if (o.intervalMode) await selectOption(page, 'Interval Mode', o.intervalMode);
  if (o.intervalDays !== undefined) await fill(page, 'Repeat Every N Days', o.intervalDays);
  if (o.intervalHours !== undefined) await fill(page, 'Repeat Every N Hours (e.g., 8, 12, 36)', o.intervalHours);
  if (o.activeDays !== undefined) await fill(page, 'Active Days (e.g., 21)', o.activeDays);
  if (o.restDays !== undefined) await fill(page, 'Rest Days (e.g., 7)', o.restDays);
  if (o.monthDays !== undefined) await fill(page, 'Day(s) of Month (comma separated, e.g., 1,15)', o.monthDays);
  if (o.customDates) {
    for (const d of o.customDates) {
      await tap(page, '+ Add Date (Calendar)');
      await pickDateInOpenCalendar(page, d);
      await settle(page, 300);
    }
  }
  for (const t of o.times || []) await addTime(page, t);
  if (o.route || o.routeOther || o.brand || o.doctor || o.notes || o.category) {
    await openExtra(page);
    if (o.route) await selectOption(page, F.route, o.route);
    if (o.routeOther) await fill(page, 'How do you take it?', o.routeOther);
    if (o.brand) await fill(page, 'Brand Name (Optional)', o.brand);
    if (o.category) await fill(page, 'Medicine Category (Optional)', o.category);
    if (o.doctor) await fill(page, 'Doctor Name (Optional)', o.doctor);
    if (o.notes) await fill(page, 'Notes', o.notes);
  }
}

export async function openExtra(page) {
  const route = page.getByText(F.route, { exact: true }).filter({ visible: true });
  if ((await route.count()) === 0) {
    await tap(page, 'Extra Details (Optional)');
    await settle(page, 500);
  }
}

/** Multi-select dropdown: closes with its Done / OK / Cancel button or Escape. */
export async function closeMultiSelect(page) {
  for (const label of ['Done', 'OK', 'Apply', 'Save']) {
    const b = page.getByText(label, { exact: true }).filter({ visible: true });
    if (await b.count()) {
      await clickLikeFinger(b.last());
      await settle(page, 300);
      return;
    }
  }
  await page.keyboard.press('Escape');
  await settle(page, 300);
}

export async function saveForm(page) {
  // The form's Save is the last visible "Save"
  await tap(page, 'Save');
  await settle(page, 900);
}

export async function formIsOpen(page) {
  return (
    (await page.getByText(/^(Add Medicine Manually|Edit Medicine)$/).filter({ visible: true }).count()) > 0
  );
}

/** Adds a medicine with sensible defaults; returns once the form closed. */
export async function addMedicine(page, o = {}) {
  await openAddForm(page);
  await fillMedForm(page, {
    name: 'Folic Acid',
    strength: '5 mg',
    end: todayIst(10),
    food: 'After Food',
    times: ['22:00'],
    ...o,
  });
  await saveForm(page);
  if (await formIsOpen(page)) {
    const txt = await screenText(page);
    throw new Error(`form did not close: ${txt.slice(0, 300).replace(/\n/g, ' | ')}`);
  }
}

/** Number shown on a SummaryLinkCard (the count after its title). */
export async function summaryCount(page, title) {
  const txt = await screenText(page);
  const i = txt.indexOf(title);
  if (i < 0) return null;
  const after = txt.slice(i + title.length, i + title.length + 200).split('\n').map((s) => s.trim()).filter(Boolean);
  const n = after.find((s) => /^\d+$/.test(s));
  return n == null ? null : Number(n);
}

/** Reads the offline DB blob from the page (AsyncStorage on web = localStorage). */
export async function readDb(page) {
  return page.evaluate(() => {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const v = localStorage.getItem(k);
      if (v && v.includes('"medicineDoses"')) {
        try {
          return JSON.parse(v);
        } catch {
          return null;
        }
      }
    }
    return null;
  });
}

/** The signed-in user's data from the blob (the account that has medicines arrays). */
export async function userData(page) {
  const db = await readDb(page);
  if (!db) return null;
  const users = db.userData || db.users || {};
  const all = Object.values(users).filter((u) => u && Array.isArray(u.medicines));
  return all.sort((a, b) => b.medicines.length - a.medicines.length)[0] || null;
}

export { todayIst };

/** Account > Privacy & Backup > Load sample data (the Load click blocks the page a few seconds). */
export async function loadDemo(page) {
  await goTab(page, 'Account');
  await tap(page, 'Privacy & Backup');
  await tap(page, 'Advanced & Demo Tools');
  await tap(page, 'Load sample data (last 6 months)');
  await settle(page, 600);
  await page.getByText('Load', { exact: true }).filter({ visible: true }).last().click({ timeout: 90_000 });
  await page.getByText(/Sample data loaded/).first().waitFor({ timeout: 120_000 });
  await settle(page, 800);
  const ok = page.getByText('OK', { exact: true }).filter({ visible: true });
  if (await ok.count()) await ok.last().click();
  await settle(page, 400);
}
