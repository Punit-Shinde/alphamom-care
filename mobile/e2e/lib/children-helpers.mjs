// Helpers for the Children area specs. The expected vaccine schedule is written out here by hand
// (from the MoHFW / NHM Maharashtra UIP table) so the app's own schedule code is checked, not reused.
import { openAdminTools, tap, fill, fieldInput, pickDateInOpenCalendar, goTab, screenText, settle, clickLikeFinger, todayIst } from './qa.mjs';

// ---------------------------------------------------------------------------------------------
// Date math, done independently of shared/src/dateUtils
// ---------------------------------------------------------------------------------------------
const parse = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const iso = (dt) => dt.toISOString().slice(0, 10);

export function plusDays(isoDate, n) {
  const dt = parse(isoDate);
  dt.setUTCDate(dt.getUTCDate() + n);
  return iso(dt);
}

/** Same day n months later; the 31st becomes the last day of a shorter month. */
export function plusMonths(isoDate, n) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  const ty = Math.floor(total / 12);
  const tm = total % 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(ty, tm, Math.min(d, last))));
}

export function daysBetween(a, b) {
  return Math.round((parse(b) - parse(a)) / 86_400_000);
}

/** DD-MM-YYYY, the app's default date format. */
export function dmy(isoDate) {
  const [y, m, d] = isoDate.split('-');
  return `${d}-${m}-${y}`;
}

/** Age text the app should show: days under 1 month, months under 2 years, then years (+ months). */
export function expectedAge(dob, today = todayIst()) {
  const totalDays = daysBetween(dob, today);
  let months = 0;
  while (plusMonths(dob, months + 1) <= today) months++;
  const u = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (months < 1) return u(totalDays, 'day');
  if (months < 24) return u(months, 'month');
  const y = Math.floor(months / 12);
  const mo = months % 12;
  return mo ? `${u(y, 'year')} ${u(mo, 'month')}` : u(y, 'year');
}

// ---------------------------------------------------------------------------------------------
// National Immunization Schedule, by hand: [name, age label, unit, amount, JE-district only]
// ---------------------------------------------------------------------------------------------
const NIS = [
  ['BCG', 'At Birth', 'd', 0],
  ['bOPV-0 (Oral Polio)', 'At Birth', 'd', 0],
  ['Hepatitis B (Birth Dose)', 'At Birth', 'd', 0],
  ['bOPV-1', '6 Weeks', 'w', 6],
  ['Pentavalent-1 (DPT+HepB+Hib)', '6 Weeks', 'w', 6],
  ['fIPV-1 (Fractional IPV)', '6 Weeks', 'w', 6],
  ['Rotavirus (RVV-1)', '6 Weeks', 'w', 6],
  ['PCV-1 (Pneumococcal)', '6 Weeks', 'w', 6],
  ['bOPV-2', '10 Weeks', 'w', 10],
  ['Pentavalent-2 (DPT+HepB+Hib)', '10 Weeks', 'w', 10],
  ['Rotavirus (RVV-2)', '10 Weeks', 'w', 10],
  ['bOPV-3', '14 Weeks', 'w', 14],
  ['Pentavalent-3 (DPT+HepB+Hib)', '14 Weeks', 'w', 14],
  ['fIPV-2 (Fractional IPV)', '14 Weeks', 'w', 14],
  ['Rotavirus (RVV-3)', '14 Weeks', 'w', 14],
  ['PCV-2 (Pneumococcal)', '14 Weeks', 'w', 14],
  ['MR-1 (Measles-Rubella)', '9–12 Months', 'm', 9],
  ['fIPV-3 (Fractional IPV)', '9–12 Months', 'm', 9],
  ['PCV-Booster', '9–12 Months', 'm', 9],
  ['Vitamin A (Dose 1 - 1 lakh IU)', '9 Months', 'm', 9],
  ['JE-1 (Japanese Encephalitis)', '9–12 Months', 'm', 9, true],
  ['MR-2 (Measles-Rubella)', '16–24 Months', 'm', 16],
  ['DPT Booster-1', '16–24 Months', 'm', 16],
  ['bOPV-Booster', '16–24 Months', 'm', 16],
  ['Vitamin A (Dose 2 - 2 lakh IU)', '16–18 Months', 'm', 16],
  ['JE-2 (Japanese Encephalitis)', '16–24 Months', 'm', 16, true],
  ['Vitamin A (Dose 3 - 2 lakh IU)', '24 Months (2 Yrs)', 'm', 24],
  ['Vitamin A (Dose 4 - 2 lakh IU)', '30 Months (2.5 Yrs)', 'm', 30],
  ['Vitamin A (Dose 5 - 2 lakh IU)', '36 Months (3 Yrs)', 'm', 36],
  ['Vitamin A (Dose 6 - 2 lakh IU)', '42 Months (3.5 Yrs)', 'm', 42],
  ['Vitamin A (Dose 7 - 2 lakh IU)', '48 Months (4 Yrs)', 'm', 48],
  ['Vitamin A (Dose 8 - 2 lakh IU)', '54 Months (4.5 Yrs)', 'm', 54],
  ['Vitamin A (Dose 9 - 2 lakh IU)', '60 Months (5 Yrs)', 'm', 60],
  ['DPT Booster-2', '5–6 Years', 'm', 60],
  ['Td (Tetanus & adult Diphtheria)', '10 Years', 'm', 120],
  ['Td (Tetanus & adult Diphtheria)', '16 Years', 'm', 192],
];

/** Status rule from the in-app text: more than 14 days late = missed, within 7 days ahead = due. */
export function expectedStatus(due, today = todayIst()) {
  const delta = daysBetween(today, due);
  if (delta < -14) return 'MISSED';
  if (delta <= 7) return 'DUE';
  return 'UPCOMING';
}

export function expectedSchedule(dob, { je = false, today = todayIst() } = {}) {
  return NIS.filter((r) => je || !r[4]).map(([name, label, unit, n]) => {
    const due = unit === 'd' ? plusDays(dob, n) : unit === 'w' ? plusDays(dob, n * 7) : plusMonths(dob, n);
    return { name, label, due, status: expectedStatus(due, today) };
  });
}

// ---------------------------------------------------------------------------------------------
// Screen helpers
// ---------------------------------------------------------------------------------------------

/** Child Profiles "+ Add" (the Growth card further down has its own "+ Add"). */
export async function openAddChild(page) {
  await tap(page, '+ Add', { nth: 'first' });
  await page.getByText('Add Child Profile', { exact: true }).first().waitFor({ timeout: 8000 });
}

/** The closed "Doctor & medical details" part of the child form (pediatrician, hospital, history, JE). */
export async function openAdvanced(page) {
  const w = page.getByText('Pediatrician Name', { exact: true }).filter({ visible: true });
  if ((await w.count()) === 0) await tap(page, 'Doctor & medical details');
}

/** The JE checkbox row is a plain touchable; returns whether it is ticked after the tap. */
export async function toggleJe(page) {
  await openAdvanced(page);
  const row = page.getByText(/Maharashtra JE-Endemic District/).filter({ visible: true }).last();
  await row.scrollIntoViewIfNeeded();
  await clickLikeFinger(row);
  await settle(page, 200);
}

export async function jeTicked(page) {
  await openAdvanced(page);
  const row = page.getByText(/Maharashtra JE-Endemic District/).filter({ visible: true }).last();
  return row.evaluate((el) => (el.parentElement?.innerText || '').includes('✓'));
}

/** Gender is a row of tiles (Female / Male / Other); tapping the chosen one again clears it. */
export async function chooseGender(page, label) {
  await clickLikeFinger(page.getByTestId(`child-gender-${label.toLowerCase()}`).filter({ visible: true }).last());
  await settle(page, 200);
}

/** Blood group chips: A+, A-, B+, B-, AB+, AB-, O+, O- (saved with a plain hyphen). */
export async function chooseBlood(page, group) {
  await clickLikeFinger(page.getByTestId(`child-blood-${group}`).filter({ visible: true }).last());
  await settle(page, 200);
}

/** A typeable date field: opens its calendar by the icon button (named like the field) and picks. */
export async function pickTypedDate(page, label, iso) {
  await clickLikeFinger(page.getByRole('button', { name: label, exact: true }).filter({ visible: true }).last());
  await settle(page, 300);
  return pickDateInOpenCalendar(page, iso);
}

/** A quick date field (testID `id`): "Pick date", then the calendar. False when the day is disabled. */
export async function quickDate(page, id, label, iso) {
  await clickLikeFinger(page.getByTestId(`${id}-pick`).filter({ visible: true }).last());
  await settle(page, 200);
  return pickTypedDate(page, label, iso);
}

/** The date a quick date field holds, as DD-MM-YYYY: the chosen chip, or the typed box. */
export async function quickDateValue(page, id, label) {
  for (const [p, off] of [['today', 0], ['yesterday', -1], ['tomorrow', 1]]) {
    const chip = page.getByTestId(`${id}-${p}`).filter({ visible: true });
    if ((await chip.count()) && (await chip.first().getAttribute('aria-selected')) === 'true') return dmy(todayIst(off));
  }
  const box = fieldInput(page, label);
  return (await box.count()) ? box.inputValue() : '';
}

/** Fills and saves the child form. Leaves the form open if the app refuses to save. */
export async function addChild(page, { name, dob, gender, je, weight, height, blood, ped, hosp, history } = {}) {
  await openAddChild(page);
  await fillChildForm(page, { name, dob, gender, je, weight, height, blood, ped, hosp, history });
  await tap(page, 'Save');
  await settle(page, 900);
}

export async function fillChildForm(page, { name, dob, gender, je, weight, height, blood, ped, hosp, history } = {}) {
  if (name != null) await fill(page, 'Child Name *', name);
  if (dob) {
    const ok = await pickTypedDate(page, 'Date of Birth *', dob);
    if (!ok) throw new Error(`DOB ${dob} not selectable`);
  }
  if (gender) await chooseGender(page, gender);
  // Birth weight / height are − / + boxes and blood group chips, always shown
  if (weight != null) await fill(page, 'Birth Weight (kg)', weight);
  if (height != null) await fill(page, 'Birth Height (cm)', height);
  if (blood) await chooseBlood(page, blood);
  if (ped || hosp || history || je) await openAdvanced(page);
  if (ped) await fill(page, 'Pediatrician Name', ped);
  if (hosp) await fill(page, 'Hospital Details', hosp);
  if (history) await fill(page, 'Medical History (Optional)', history);
  if (je && !(await jeTicked(page))) await toggleJe(page);
}

export function childChip(page, name) {
  // The chip is a button holding the (cut short) name and the "(age)" as two texts
  return page.getByRole('button').filter({ hasText: new RegExp(`^${escapeRe(name)}\\s*\\(`) }).filter({ visible: true }).first();
}

export async function selectChild(page, name) {
  await clickLikeFinger(childChip(page, name));
  await settle(page, 700);
}

/** Header of the selected child: "<name>", "<age>" on the next line, then the DOB line. */
export async function selectedHeader(page) {
  const t = await screenText(page);
  // Header: name (at most two lines, cut short), the age on its own line, then the DOB line
  const m = t.match(/\n([^\n]+)\n([^\n]+)\nDate of Birth: ([0-9-]+)([^\n]*)/);
  return m ? { name: m[1], age: m[2], dob: m[3], meta: m[4] } : null;
}

/** Back to the Children root page by the "Children" breadcrumb (not the bottom tab). */
export async function crumbChildren(page) {
  await tap(page, 'Children', { nth: 'first' });
  await settle(page, 400);
}

export async function openSub(page, title) {
  await tap(page, title);
  await settle(page, 500);
}

/** Count on a summary link card ("<title>\n<subtitle>\n<count>"). */
export async function cardCount(page, title) {
  const t = await screenText(page);
  const i = t.indexOf(`${title}\n`);
  if (i < 0) return null;
  const m = t.slice(i).split('\n').slice(1, 4).find((l) => /^\d+$/.test(l.trim()));
  return m == null ? null : Number(m);
}

const STATUSES = ['MISSED', 'DUE', 'UPCOMING', 'COMPLETED'];

/** Rows of the Govt / Custom vaccine pages: name, status, meta line. */
export async function vaccineRows(page) {
  // Status badges have an icon-font glyph (private use area) on its own line: drop it
  const lines = (await screenText(page)).split('\n').map((l) => l.replace(/[\uE000-\uF8FF]|[\u{F0000}-\u{FFFFD}]/gu, '').trim()).filter(Boolean);
  const rows = [];
  // Skip the filter chip row (ALL / DUE / MISSED ...) at the top
  const start = lines.findIndex((l) => l === 'CATCH-UP');
  for (let i = Math.max(1, start + 1); i < lines.length - 1; i++) {
    if (STATUSES.includes(lines[i]) && lines[i - 1] && !STATUSES.includes(lines[i - 1])) {
      rows.push({ name: lines[i - 1], status: lines[i], meta: lines[i + 1] || '' });
    }
  }
  return rows;
}

export async function tapFilter(page, label) {
  await tap(page, label, { nth: 'first' });
  await settle(page, 300);
}

/** The card of a vaccine row (name text > row > card). */
export function vaccineCard(page, name) {
  return page.getByText(name, { exact: true }).filter({ visible: true }).first().locator('xpath=../..');
}

export async function tapInCard(page, name, buttonText) {
  const card = vaccineCard(page, name);
  await card.scrollIntoViewIfNeeded();
  await clickLikeFinger(card.getByText(buttonText, { exact: true }).first());
  await settle(page, 500);
}

export function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export { goTab, screenText, todayIst };

// ---------------------------------------------------------------------------------------------
// Several test() blocks share results/children.json: each new block keeps the rows written before
// ---------------------------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import { createQA, RESULTS_DIR } from './qa.mjs';

const RESULTS_FILE = path.join(RESULTS_DIR, 'children.json');

export function resetChildResults() {
  fs.rmSync(RESULTS_FILE, { force: true });
}

export function createChildQA(page) {
  const earlier = fs.existsSync(RESULTS_FILE) ? JSON.parse(fs.readFileSync(RESULTS_FILE, 'utf8')) : [];
  const qa = createQA(page, 'children');
  qa.rows.push(...earlier);
  return qa;
}

/** loadDemoData with a pause before "Load" (the confirm dialog fades in). */
export async function loadDemo(page) {
  await goTab(page, 'Account');
  await openAdminTools(page);
  await tap(page, 'Load sample data (last 6 months)');
  await settle(page, 1200);
  const btn = page.getByText('Load', { exact: true }).filter({ visible: true }).last();
  await btn.waitFor({ timeout: 10_000 });
  await btn.click({ timeout: 10_000 });
  await page.getByText(/Sample data loaded/).first().waitFor({ timeout: 120_000 });
  await settle(page, 800);
}
