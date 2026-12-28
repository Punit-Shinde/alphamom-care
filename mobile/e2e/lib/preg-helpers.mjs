// Helpers for the pregnancy and ivf specs (see BRIEF.md). Expected values are computed the same
// way as shared/src/pregnancyEngine.ts, by hand, so the app's numbers can be checked against them.
import fs from 'node:fs';
import path from 'node:path';
import {
  createQA,
  RESULTS_DIR,
  fieldInput,
  tap,
  settle,
  screenText,
  goTab,
  todayIst,
  clickLikeFinger,
  pickDate as pickDateByLabel,
  pickDateInOpenCalendar,
  pickTimeInOpenClock,
  openSettingsSection,
} from './qa.mjs';

/**
 * createQA() starts an empty results file per call. A spec with several test() blocks would keep
 * only the last block's rows, so this keeps the rows of earlier blocks of the same run.
 * Call resetResults(area) once at the top of the spec file.
 */
export function resetResults(area) {
  // QA_KEEP=1 keeps earlier rows (when re-running one test with -g)
  if (process.env.QA_KEEP) return;
  const f = path.join(RESULTS_DIR, `${area}.json`);
  if (fs.existsSync(f)) fs.unlinkSync(f);
}
export function createAreaQA(page, area) {
  const f = path.join(RESULTS_DIR, `${area}.json`);
  const prev = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
  const qa = createQA(page, area);
  qa.rows.push(...prev);
  return qa;
}

// ---------------------------------------------------------------- dates

export const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const diffDays = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
/** App default date format DD-MM-YYYY. */
export const fmt = (iso) => (iso ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}` : '');

/** Week / day / trimester the way pregnancyEngine.calculatePregnancyProgress does it. */
export function expectedProgress(lmp, today = todayIst()) {
  const raw = Math.max(0, diffDays(lmp, today));
  const days = Math.min(294, raw);
  const week = Math.floor(days / 7) + 1;
  const day = days % 7;
  // Weeks 1-13 are the first trimester (the guide marks "2nd Trimester begins" at week 14)
  const trimester = week <= 13 ? 1 : week <= 27 ? 2 : 3;
  return { week, day, trimester, edd: addDays(lmp, 280) };
}

// ---------------------------------------------------------------- form controls

/**
 * The pregnancy, IVF and IUI forms have no dropdowns: one-tap chips / tiles, steppers and quick
 * dates (Today / Yesterday / Pick date). These map a field's label to the testIDs of its control
 * (testID renders as data-testid on web), so the specs keep using labels.
 */
const QUICK_DATES = {
  'Pregnancy Confirmation / Start Date': 'preg-start-date',
  Date: 'preg-log-date',
  'IVF Treatment Start Date': 'ivf-start-date',
  'Egg Retrieval Date': 'ivf-egg-date',
  'Transfer Date': 'ivf-transfer-date',
  'Beta-hCG Blood Test Reminder (Date)': 'ivf-betahcg-date',
  'Ovarian Stimulation Start Date': 'ivf-stim-date',
  'IUI Treatment Start Date': 'iui-start-date',
  'Trigger Injection Date': 'iui-trigger-date',
  'IUI Procedure Date': 'iui-proc-date',
  'Pregnancy Test Reminder Date': 'iui-test-date',
};
const CHIP_GROUPS = {
  'Embryo Age Selection': ['preg-embryo-age-', 'ivf-embryo-age-'],
  'Transfer Type': ['ivf-transfer-type-'],
  'Pregnancy Test / Beta-hCG Result': ['ivf-result-'],
  'Pregnancy Test Result': ['iui-result-'],
  'Trigger Injection Time': ['iui-trigger-time-'],
  'Scan Type': ['scan-type-'],
};

/** The visible container with this testID, or null. */
async function visibleById(page, id) {
  const loc = page.locator(`[data-testid="${id}"]`).filter({ visible: true });
  return (await loc.count()) ? loc.last() : null;
}

/** The visible chips / tiles of the group labelled `label`, or null when it is not a chip group. */
async function chipsOf(page, label) {
  for (const prefix of CHIP_GROUPS[label] || []) {
    const loc = page.locator(`[data-testid^="${prefix}"]`).filter({ visible: true });
    if (await loc.count()) return loc;
  }
  return null;
}

/** A chosen chip is filled deep teal; a chosen tile is soft aqua (FormKit styles). */
const isChosen = (el) => ['rgb(43, 110, 112)', 'rgb(238, 248, 246)'].includes(getComputedStyle(el).backgroundColor);

/**
 * Value shown in the field with this label: a text or typed date box, the chosen chip of a chip
 * group, or the date of a quick date field ('' when none is chosen).
 */
export async function inputVal(page, label) {
  const chips = await chipsOf(page, label);
  if (chips) {
    for (const el of await chips.all()) if (await el.evaluate(isChosen)) return (await el.innerText()).trim();
    return '';
  }
  const box = QUICK_DATES[label] ? await visibleById(page, QUICK_DATES[label]) : null;
  if (box) {
    const typed = box.locator('input');
    if (await typed.count()) return typed.first().inputValue();
    for (const p of ['today', 'yesterday', 'tomorrow']) {
      const chip = box.locator(`[data-testid="${QUICK_DATES[label]}-${p}"]`);
      if ((await chip.count()) && (await chip.evaluate(isChosen))) return fmt(todayIst({ today: 0, yesterday: -1, tomorrow: 1 }[p]));
    }
    return '';
  }
  const inp = fieldInput(page, label);
  if ((await inp.count()) === 0) return null;
  return inp.inputValue();
}

/** Picks `option` (by visible text) in the chip group labelled `label` (or the old dropdown). */
export async function choose(page, label, option) {
  const chips = await chipsOf(page, label);
  if (chips) {
    await clickLikeFinger(chips.filter({ hasText: option }).first());
    await settle(page, 300);
    return;
  }
  await tap(page, label);
  await settle(page, 300);
  await tap(page, option);
  await settle(page, 300);
}

/** The option texts of the chip group labelled `label`, one per line. */
export async function dropdownOptions(page, label) {
  const chips = await chipsOf(page, label);
  if (!chips) return '';
  return (await chips.allInnerTexts()).map((x) => x.trim()).join('\n');
}

/**
 * Picks a date on the calendar of the field labelled `label`: a quick date field opens its typed
 * box with "Pick date" first; a typed date box opens the calendar from its icon. False when the
 * day is disabled (outside the field's min / max).
 */
export async function pickDate(page, label, iso) {
  const id = QUICK_DATES[label];
  const box = id ? await visibleById(page, id) : null;
  if (box) {
    await clickLikeFinger(box.locator(`[data-testid="${id}-pick"]`));
    await settle(page, 300);
  }
  const scope = box || page;
  const icon = scope.getByRole('button', { name: label, exact: true }).filter({ visible: true });
  if (await icon.count()) {
    await clickLikeFinger(icon.last());
    await settle(page, 300);
    return pickDateInOpenCalendar(page, iso);
  }
  return pickDateByLabel(page, label, iso);
}

/** A time from the quick time chips of the field labelled `label`, or "Other time" and the clock. */
export async function pickTime(page, label, hhmm) {
  const chips = await chipsOf(page, label);
  const prefix = (CHIP_GROUPS[label] || [])[0];
  if (!chips || !prefix) throw new Error(`No quick time field "${label}"`);
  const preset = page.locator(`[data-testid="${prefix}${hhmm}"]`).filter({ visible: true });
  if (await preset.count()) {
    await clickLikeFinger(preset.last());
    await settle(page, 300);
    return;
  }
  await clickLikeFinger(page.locator(`[data-testid="${prefix}other"]`).filter({ visible: true }).last());
  await settle(page, 300);
  await pickTimeInOpenClock(page, hhmm);
}

/** Clicks the visible button / text matching a regex (last match). */
export async function tapRe(page, re) {
  const loc = page.getByText(re).filter({ visible: true });
  await loc.first().waitFor({ state: 'visible', timeout: 8000 });
  await clickLikeFinger(loc.last());
  await settle(page);
}

// ---------------------------------------------------------------- reading the app

/**
 * The tracker card shows completed weeks and days ("12 weeks 3 days"); week here is the current
 * week counted from 1 (completed + 1), as expectedProgress gives it.
 */
const GA_RE = /(\d+) weeks?(?: (\d+) days?)?/;
const gaWeek = (m) => (m ? Number(m[1]) + 1 : null);
const gaDay = (m) => (m ? Number(m[2] ?? 0) : null);

export async function trackerState(page) {
  const txt = await screenText(page);
  const wk = GA_RE.exec(txt);
  const edd = /Estimated Delivery Date \(EDD\): (\d{2}-\d{2}-\d{4})/.exec(txt);
  const tri = /Trimester (\d)/.exec(txt);
  return {
    week: gaWeek(wk),
    day: gaDay(wk),
    edd: edd ? edd[1] : null,
    trimester: tri ? Number(tri[1]) : null,
    text: txt,
  };
}

/** Home's journey strip and status line. */
export async function homeState(page) {
  await goTab(page, 'Home');
  await settle(page, 800);
  const txt = await screenText(page);
  const strip = /(\d+) weeks?(?: (\d+) days?)? • Estimated Delivery Date \(EDD\): (\d{2}-\d{2}-\d{4})/.exec(txt);
  const pill = /Pregnancy Mode • (\d+) weeks?/.exec(txt);
  return {
    week: gaWeek(strip),
    day: gaDay(strip),
    edd: strip ? strip[3] : null,
    pillWeek: pill ? Number(pill[1]) + 1 : null,
    text: txt,
  };
}

/** The phone's stored data (web: AsyncStorage blob in localStorage) for the signed-in user. */
export async function userData(page) {
  const raw = await page.evaluate(() => localStorage.getItem('alphamom_offline_db_v1'));
  if (!raw) return null;
  const db = JSON.parse(raw);
  const all = db.userData || db.data || {};
  const vals = Object.values(all);
  return vals.find((u) => u && Array.isArray(u.pregnancies)) || null;
}

/** Pregnancy tab, Pregnancy sub-tab, root page. */
export async function openPregTab(page, sub = 'Pregnancy') {
  await goTab(page, 'Pregnancy');
  await backToRoot(page);
  // Sub-tabs are the segmented control in the hero card (first match on the page)
  const seg = page.getByText(sub, { exact: true }).filter({ visible: true });
  await clickLikeFinger(seg.first());
  await settle(page, 600);
}

/** Leaves a sub-page by its breadcrumb when one is showing. */
export async function backToRoot(page) {
  for (let i = 0; i < 2; i++) {
    const hero = page.getByText('Pregnancy & IVF Tracker', { exact: true }).filter({ visible: true });
    if (await hero.count()) return;
    const back = page.getByLabel(/^(Back|Go back)$/i).filter({ visible: true });
    if (await back.count()) await clickLikeFinger(back.first());
    else await page.getByText('Pregnancy', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 500);
  }
}

/** Fills the empty-state (or dialog) start form in the given way and presses Activate. */
export async function startForm(page, mode) {
  const label = {
    lmp: 'From Last Period (LMP)',
    week: 'From Current Week',
    edd: 'From Due Date (EDD)',
    transfer: 'From Embryo Transfer',
  }[mode];
  await tap(page, label);
  await settle(page, 300);
}

export async function pressActivate(page) {
  await tap(page, 'Activate Pregnancy Mode', { nth: 'last' });
  await settle(page, 1200);
}

/** Period > logs one past period (start date only), so the Period page has predictions to pause. */
export async function logPeriod(page, startIso) {
  const { pickDate } = await import('./qa.mjs');
  await goTab(page, 'Periods');
  await pickDate(page, 'Period Start Date *', startIso);
  await tap(page, 'Save Cycles');
  await settle(page, 1200);
}

/** Clicks an element after scrolling it to the middle of its scroll containers (timeline cards). */
export async function tapCentered(page, locator) {
  await locator.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
  await settle(page, 300);
  await locator.click();
  await settle(page, 600);
}

/** Account > Account & Preferences > Select Language > Hindi. Leaves the app in Hindi. */
export async function switchToHindi(page) {
  await openSettingsSection(page, 'Account & Preferences');
  await tap(page, 'Select Language');
  await tap(page, 'हिन्दी (Hindi)');
  await settle(page, 1200);
}

/** Bottom navigation by position (0 Home … 2 Pregnancy …), for when labels are not English. */
export async function goTabAt(page, i) {
  const labels = ['Home', 'Period', 'Pregnancy', 'Children', 'Meds & Care'];
  const hi = ['होम', 'पीरियड', 'प्रेग्नेंसी', 'बच्चे', 'दवाइयाँ'];
  for (const l of [labels[i], hi[i]]) {
    const loc = page.getByLabel(l, { exact: true }).filter({ visible: true });
    if (await loc.count()) {
      await loc.last().click();
      await settle(page, 800);
      return;
    }
  }
  // Fallback: the i-th button of the tab bar (last row of buttons on the page)
  const bar = page.locator('[role="tablist"] [role="tab"], [role="tablist"] [role="button"]');
  await bar.nth(i).click();
  await settle(page, 800);
}
