// Shared helpers for the browser QA run: one result row per check, a screenshot per check,
// and every browser error seen while the check ran.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const E2E_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const RESULTS_DIR = path.join(E2E_DIR, 'results');
export const SHOTS_DIR = path.join(E2E_DIR, 'screenshots');

/** Browser messages that are known noise on web and say nothing about the app. */
const NOISE = [
  /Require cycle/i,
  /expo-notifications/i,
  /useNativeDriver/i,
  /shadow\*" style props are deprecated/i,
  /props\.pointerEvents is deprecated/i,
  /textShadow\*" style props are deprecated/i,
  /Download the React DevTools/i,
  /\[HMR\]/i,
  /Animated: /i,
  /accessibilityLabel is deprecated/i,
];

/** Thrown by `qa.deviates()`: the app was reached but behaved differently from what is expected. */
export class Deviation extends Error {
  constructor(actual) {
    super(actual);
    this.actual = actual;
  }
}

/** Collects console errors, warnings and uncaught exceptions from the page. */
export function watchConsole(page) {
  const buffer = [];
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    const text = m.text();
    if (NOISE.some((re) => re.test(text))) return;
    buffer.push({ kind: m.type(), text: text.slice(0, 400) });
  });
  page.on('pageerror', (e) => buffer.push({ kind: 'pageerror', text: String(e.message).slice(0, 400) }));
  return buffer;
}

/**
 * One area's checks. `check()` runs steps, takes a screenshot and appends one row to
 * results/<area>.json. Status: Pass, Deviates (qa.deviates() called, or an uncaught page error)
 * or Blocked (a step could not be done, so the expected result was never reached).
 */
export function createQA(page, area) {
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  fs.mkdirSync(path.join(SHOTS_DIR, area), { recursive: true });
  const file = path.join(RESULTS_DIR, `${area}.json`);
  const rows = [];
  const logs = watchConsole(page);

  // Several test() blocks in one spec share the area file: keep rows written by the others
  // (same id = replaced by the newer row). Delete results/<area>.json before a full fresh run.
  const flush = () => {
    let prev = [];
    try {
      prev = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      prev = [];
    }
    const mine = new Set(rows.map((r) => r.id));
    fs.writeFileSync(file, JSON.stringify([...prev.filter((r) => !mine.has(r.id)), ...rows], null, 2));
  };

  const qa = {
    page,
    area,
    rows,
    /** Marks the check as deviating; `actual` says what the app did instead. */
    deviates(actual) {
      throw new Deviation(actual);
    },
    /** Deviates unless `cond`; keeps going when it holds. */
    expect(cond, actualWhenFalse) {
      if (!cond) throw new Deviation(actualWhenFalse);
    },
    /** Records a check without running steps (e.g. a fact already observed). */
    record(id, title, expected, status, actual, extra = {}) {
      rows.push({ id, area, title, expected, status, actual, screenshot: extra.screenshot || null, errors: extra.errors || [] });
      flush();
    },
    async check(id, title, expected, steps) {
      const start = logs.length;
      let status = 'Pass';
      let actual = '';
      try {
        const out = await steps();
        actual = typeof out === 'string' ? out : 'As expected';
      } catch (e) {
        if (e instanceof Deviation) {
          status = 'Deviates';
          actual = e.actual;
        } else {
          status = 'Blocked';
          actual = `Step failed: ${String(e?.message || e).split('\n')[0].slice(0, 300)}`;
        }
      }
      const errors = logs.slice(start);
      const crashed = errors.filter((x) => x.kind === 'pageerror');
      if (status === 'Pass' && crashed.length) {
        status = 'Deviates';
        actual = `Page error: ${crashed[0].text}`;
      }
      const shot = path.join(SHOTS_DIR, area, `${id}.png`);
      try {
        await page.screenshot({ path: shot });
      } catch {
        // page closed
      }
      rows.push({
        id,
        area,
        title,
        expected,
        status,
        actual,
        screenshot: `mobile/e2e/screenshots/${area}/${id}.png`,
        errors,
      });
      flush();
      // A blocked step often leaves a dialog open; close it so the next check starts clean
      if (status !== 'Pass') await closeDialogs(page).catch(() => {});
      return status;
    },
  };
  return qa;
}

// ---------------------------------------------------------------------------------------------
// App helpers. The app has no test ids, so everything is found by the text a user sees.
// ---------------------------------------------------------------------------------------------

export const BASE_URL = process.env.E2E_URL || 'http://localhost:8091';

/** Today's date in India as YYYY-MM-DD, as the app computes it. */
export function todayIst(offsetDays = 0) {
  const now = new Date(Date.now() + 5.5 * 3600_000 + offsetDays * 86_400_000);
  return now.toISOString().slice(0, 10);
}

export async function settle(page, ms = 400) {
  await page.waitForTimeout(ms);
}

/** Visible body text, for "is this on screen" checks. */
export async function screenText(page) {
  return page.evaluate(() => document.body.innerText);
}

export async function hasText(page, text, { exact = false } = {}) {
  const loc = page.getByText(text, { exact }).filter({ visible: true });
  return (await loc.count()) > 0;
}

/** Clicks the last visible element with this exact text (dialogs render after the page). */
export async function tap(page, text, { exact = true, nth = 'last', timeout = 8000 } = {}) {
  const loc = page.getByText(text, { exact }).filter({ visible: true });
  await loc.first().waitFor({ state: 'visible', timeout });
  const target = nth === 'last' ? loc.last() : nth === 'first' ? loc.first() : loc.nth(nth);
  await clickLikeFinger(target);
  await settle(page);
}

/**
 * Clicks the element; when a parent touchable covers it (labels inside picker fields), taps the
 * same spot anyway, the way a finger would.
 */
export async function clickLikeFinger(locator) {
  try {
    await locator.click({ timeout: 2500 });
  } catch (e) {
    if (!/intercepts pointer events|Timeout/.test(String(e?.message))) throw e;
    await locator.click({ force: true, timeout: 5000 });
  }
}

/** Clicks an element by its accessibility label. */
export async function tapLabel(page, label, { exact = true } = {}) {
  const loc = page.getByLabel(label, { exact }).filter({ visible: true });
  await loc.last().click();
  await settle(page);
}

/**
 * The text input of the field labelled `label` (react-native-paper draws the label as a
 * separate element, so the input is found inside the smallest box holding both).
 */
export function fieldInput(page, label, { exact = true } = {}) {
  const labelLoc = page.getByText(label, { exact }).filter({ visible: true });
  return page
    .locator('div')
    .filter({ has: labelLoc })
    .filter({ has: page.locator('input, textarea') })
    .last()
    .locator('input, textarea')
    .first();
}

/** Types into the text input labelled `label` (or with that placeholder). */
export async function fill(page, label, value, { exact = true } = {}) {
  let input = page.getByPlaceholder(label, { exact }).filter({ visible: true }).last();
  if ((await input.count()) === 0) input = fieldInput(page, label, { exact });
  await input.click({ force: true });
  await input.fill('');
  if (value !== '' && value != null) await input.fill(String(value));
  await settle(page, 150);
}

/** Presses the Cancel button of the dialog on top. */
export async function cancelDialog(page) {
  const c = page.getByText('Cancel', { exact: true }).filter({ visible: true });
  if (await c.count()) await clickLikeFinger(c.last());
  await settle(page, 300);
}

/** Closes whatever dialog is open with Escape, then Cancel / Close if one is still showing. */
export async function closeDialogs(page) {
  await page.keyboard.press('Escape').catch(() => {});
  await settle(page, 300);
}

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * Picks `iso` (YYYY-MM-DD) in the app's calendar dialog for the field labelled `label`.
 * Returns false when the day is disabled (outside the field's allowed range).
 */
export async function pickDate(page, label, iso) {
  await tap(page, label, { exact: true, nth: 'last' });
  return pickDateInOpenCalendar(page, iso);
}

export async function pickDateInOpenCalendar(page, iso) {
  const [y, m, d] = iso.split('-').map(Number);
  // The header reads "<Month> <Year>"; open the year grid and choose the year first
  const header = page.getByText(new RegExp(`^(${MONTHS_EN.join('|')}) \\d{4}$`)).filter({ visible: true }).last();
  await header.waitFor({ timeout: 8000 });
  let [curMonthName, curYear] = (await header.innerText()).split(' ');
  if (Number(curYear) !== y) {
    await header.click();
    await settle(page, 300);
    const yearCell = page.getByText(String(y), { exact: true }).filter({ visible: true }).last();
    if ((await yearCell.count()) === 0) {
      await cancelDialog(page);
      return false;
    }
    await yearCell.click();
    await settle(page, 300);
    [curMonthName, curYear] = (await header.innerText()).split(' ');
  }
  let cur = MONTHS_EN.indexOf(curMonthName);
  const target = m - 1;
  // Month arrows are the two round buttons either side of the header
  const bar = header.locator('xpath=../..');
  const prev = bar.locator('xpath=./*[1]');
  const next = bar.locator('xpath=./*[last()]');
  let guard = 0;
  while (cur !== target && guard++ < 24) {
    if (cur < target) {
      await next.click();
      cur++;
    } else {
      await prev.click();
      cur--;
    }
    await page.waitForTimeout(80);
  }
  // Day cells: the grid lies under the weekday row; pick the cell with the exact day number
  const dayCell = page
    .locator('div[tabindex]', { hasText: new RegExp(`^${d}$`) })
    .filter({ visible: true })
    .last();
  const disabled = (await dayCell.count()) === 0 || (await dayCell.evaluate((el) => el.getAttribute('aria-disabled') === 'true'));
  if (disabled) {
    await cancelDialog(page);
    return false;
  }
  await dayCell.click();
  await settle(page, 300);
  return true;
}

/** Picks a time in the app's clock dialog for the field labelled `label`. `hhmm` is 24h "HH:MM". */
export async function pickTime(page, label, hhmm) {
  await tap(page, label, { exact: true, nth: 'last' });
  await pickTimeInOpenClock(page, hhmm);
}

export async function pickTimeInOpenClock(page, hhmm) {
  const [h, mi] = hhmm.split(':').map(Number);
  // The readout has AM / PM buttons in 12h mode
  const am = page.getByText('AM', { exact: true }).filter({ visible: true });
  const is12h = (await am.count()) > 0;
  if (is12h) {
    await tap(page, h >= 12 ? 'PM' : 'AM');
    const h12 = h % 12 === 0 ? 12 : h % 12;
    await tap(page, String(h12));
  } else {
    await page.getByText(h < 12 ? String(h).padStart(2, '0') : String(h), { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 200);
  }
  // Minute dial has 5-minute steps; fine-tune with the minute arrows
  const base = Math.floor(mi / 5) * 5;
  await page.getByText(String(base).padStart(2, '0'), { exact: true }).filter({ visible: true }).last().click();
  for (let i = 0; i < mi - base; i++) await page.getByLabel(/increase minute/i).last().click();
  await tap(page, 'Save');
}

/**
 * Fresh account: fills the register form, accepts the terms and completes onboarding with
 * `phase` ({ stage: 'period' | 'trying' | 'pregnancy' | 'child_only', method?: 'natural' | 'ivf' | 'iui',
 * hasChildren?: boolean }), completing the required setup. The default keeps
 * the Period and Child Care tabs, like accounts before onboarding. `phase: null` stops on onboarding.
 */
export async function register(
  page,
  { name = 'Asha Test', mobile = '9876543210', dob = '', phase = { stage: 'period', hasChildren: true } } = {}
) {
  await page.goto(BASE_URL);
  const getStarted = page.getByText('Get Started', { exact: true }).filter({ visible: true }).first();
  const fullName = page.getByPlaceholder('e.g., Priya Sharma').or(page.getByText('Full Name *', { exact: true })).first();
  await getStarted.or(fullName).waitFor({ timeout: 180_000 });
  await settle(page, 600);
  if ((await getStarted.count()) > 0) {
    await getStarted.click();
    await fullName.waitFor({ timeout: 15_000 });
    await settle(page, 500);
  }
  await fill(page, 'Full Name *', name);
  if (dob) await pickDate(page, 'Your date of birth', dob);
  await fill(page, 'Mobile Number (India +91) *', mobile);
  await tap(page, 'Continue');
  // Terms dialog: both consents, then accept
  await acceptTerms(page);
  await page.getByText(ONB.stageTitle).first().waitFor({ timeout: 30_000 });
  if (phase === null) return;
  await completeOnboarding(page, phase);
}

/** English labels of the onboarding and My Phase & Modules pages. */
export const ONB = {
  stageTitle: 'Where are you in your journey?',
  stages: { period: 'Track my periods', trying: 'Trying to conceive', pregnancy: "I'm pregnant", child_only: 'Just my child / family meds' },
  methods: { natural: 'Natural', ivf: 'IVF', iui: 'IUI' },
  childTitle: 'Do you already have a child whose records you want to track?',
  myPhase: 'My Phase & Modules',
  childSwitch: 'I have a child to track',
};

/** Onboarding through the UI: the stage, the method, the child answer, Finish. */
export async function completeOnboarding(page, { stage = 'period', method = 'natural', hasChildren = false } = {}) {
  await tap(page, ONB.stages[stage]);
  await tap(page, 'Continue');
  if (stage !== 'child_only') {
    if (stage === 'trying' || stage === 'pregnancy') await tap(page, ONB.methods[method]);
    if (stage === 'period' || (stage === 'trying' && method === 'natural')) {
      await pickDate(page, 'Last period start date', todayIst(-12));
      await pickDate(page, 'Last period end date', todayIst(-8));
    } else if (stage === 'pregnancy') {
      const { pickDate: pickPregDate } = await import('./preg-helpers.mjs');
      await pickPregDate(page, method === 'ivf' ? 'Transfer Date' : 'Last Menstrual Period (LMP)', todayIst(-20));
    }
    await tap(page, 'Continue');
    await page.getByText(ONB.childTitle).first().waitFor({ timeout: 10_000 });
    await tap(page, hasChildren ? 'Yes' : 'No');
    await tap(page, 'Finish');
  }
  await page.getByLabel('Notifications', { exact: false }).first().waitFor({ timeout: 30_000 });
  await settle(page, 1200);
  await dismissTour(page);
}

/**
 * Account > My Phase & Modules: picks the stage, method and child switch, then Save changes.
 * Does not answer a conflict dialog (an active pregnancy / open cycle): the caller does.
 * Returns false when nothing needed saving.
 */
/**
 * Account > Settings, then opens one of its cards in place (Account & Preferences, My Phase &
 * Modules, Notification Settings). Settings has no deeper pages: one card is open at a time.
 */
export async function openSettingsSection(page, title) {
  await goTab(page, 'Account');
  const settingsLink = page.getByText('Settings', { exact: true }).filter({ visible: true });
  const sectionBtn = page.getByRole('button', { name: title, exact: true }).filter({ visible: true });
  if ((await sectionBtn.count()) === 0 && (await settingsLink.count()) > 0) {
    await clickLikeFinger(settingsLink.last());
    await settle(page, 500);
  }
  const btn = sectionBtn.first();
  if ((await btn.getAttribute('aria-expanded')) !== 'true') {
    await clickLikeFinger(btn);
    await settle(page, 500);
  }
}

export async function setPhase(page, { stage, method = 'natural', hasChildren } = {}) {
  await openSettingsSection(page, ONB.myPhase);
  await page.getByText(ONB.stages.period).first().waitFor({ timeout: 10_000 });
  if (stage) await tap(page, ONB.stages[stage]);
  if (stage === 'trying' || stage === 'pregnancy') await tap(page, ONB.methods[method]);
  if (hasChildren !== undefined && stage !== 'child_only') {
    const sw = page.getByRole('switch', { name: ONB.childSwitch }).last();
    if ((await sw.isChecked()) !== hasChildren) {
      await sw.click();
      await settle(page, 300);
    }
  }
  // Save only shows once something changed
  const save = page.getByText('Save changes', { exact: true }).filter({ visible: true }).last();
  if ((await save.count()) === 0) return false;
  await clickLikeFinger(save);
  await settle(page, 800);
  return true;
}

export async function acceptTerms(page) {
  // The two consent rows are plain touchables; tap their text
  await tap(page, /I explicitly consent to AlphaMom Care/, { exact: false });
  await tap(page, /I have read and accept the AlphaMom Care Terms/, { exact: false });
  await tap(page, /^Accept & Continue$/, { exact: false });
  await settle(page, 800);
}

/**
 * The first-run tour covers the screen; skip it. Only when the tour's own Next / Done button is
 * showing: dose cards also have a "Skip" button, which must never be tapped here.
 */
export async function dismissTour(page) {
  for (let i = 0; i < 4; i++) {
    const next = page.getByText(/^(Next|Done)$/).filter({ visible: true });
    const skip = page.getByText('Skip', { exact: true }).filter({ visible: true });
    if (!(await next.count()) || !(await skip.count())) return;
    await skip.last().click();
    await settle(page, 500);
  }
}

/** Bottom navigation, by its accessibility label (English). */
export async function goTab(page, label) {
  // Account is a drawer: once open, its own pages cover the header button. Go back to its main
  // page instead of clicking the button underneath.
  if (label === 'Account') {
    const root = page.getByText('Manage profile, preferences & settings', { exact: true }).filter({ visible: true });
    for (let i = 0; i < 3 && !(await root.count()); i++) {
      const back = page.getByLabel('Back', { exact: true }).filter({ visible: true });
      if (!(await back.count()) || !(await page.getByLabel('Close', { exact: true }).filter({ visible: true }).count())) break;
      await back.last().click();
      await settle(page, 500);
    }
    if (await root.count()) return;
  }
  await page.getByLabel(label, { exact: true }).filter({ visible: true }).last().click();
  await settle(page, 700);
  await dismissTour(page);
}

/**
 * Account > Advanced & Demo Tools, opened, with the Load sample data button showing. The card is
 * admin only: when Account doesn't show it, admin tools are turned on first by tapping the
 * version in About 7 times.
 */
export async function openAdminTools(page) {
  const load = page.getByText('Load sample data (last 6 months)', { exact: true }).filter({ visible: true });
  if (await load.count()) return;
  const card = page.getByText('Advanced & Demo Tools', { exact: true }).filter({ visible: true });
  if (!(await card.count())) {
    await tap(page, 'About AlphaMom Care');
    const v = page.getByTestId('about-version');
    await v.waitFor({ timeout: 10_000 });
    for (let i = 0; i < 7; i++) await v.click();
    await page.getByText(/Admin tools are on/).first().waitFor({ timeout: 5000 });
    await goTab(page, 'Account');
  }
  await tap(page, 'Advanced & Demo Tools');
}

export const DEMO_SCENARIO_LABELS = {
  full: 'Everything (all modules)',
  period: 'Period tracking',
  trying: 'Trying naturally',
  ivf: 'IVF cycle in progress',
  iui: 'IUI cycle in progress',
  pregnancy_natural: 'Natural pregnancy (24 weeks)',
  pregnancy_ivf: 'IVF pregnancy (14 weeks)',
  pregnancy_iui: 'IUI pregnancy (10 weeks)',
  child: 'Child care only',
};

/**
 * Account > Advanced & Demo Tools > Load sample data. `scenario` picks one module's data (and
 * switches her phase to it); the default loads everything. Waits until the app says it is loaded.
 */
export async function loadDemoData(page, { scenario = 'full', withChildren = false } = {}) {
  await goTab(page, 'Account');
  await openAdminTools(page);
  if (scenario !== 'full') {
    await tap(page, 'Sample data for');
    await settle(page, 300);
    await tap(page, DEMO_SCENARIO_LABELS[scenario]);
    await settle(page, 400);
    if (withChildren) await page.getByRole('switch').filter({ visible: true }).last().click();
  }
  await tap(page, 'Load sample data (last 6 months)');
  // Wait for the confirm dialog before pressing its Load button
  await page.getByText(scenario === 'full' ? /This adds a full sample set/ : /sample data dated around today and switches/).first().waitFor({ timeout: 10_000 });
  await settle(page, 500);
  // The page freezes while the sample data is written, so the click can time out although it
  // landed: don't wait on it, wait for the "loaded" message instead
  await page
    .getByText('Load', { exact: true })
    .filter({ visible: true })
    .last()
    .click({ timeout: 60_000, noWaitAfter: true })
    .catch(() => {});
  await page.getByText(/Sample data loaded/).first().waitFor({ timeout: 120_000 });
  await settle(page, 800);
}

/**
 * Quick date field (FormKit QuickDateField, testID `id`): taps "Pick date" when the typed box is
 * hidden, then opens the calendar from the box's calendar button (labelled `label`) and picks `iso`.
 * Returns false when the day is disabled.
 */
export async function pickQuickDateField(page, id, label, iso) {
  const pick = page.locator(`[data-testid="${id}-pick"]`).filter({ visible: true });
  if (await pick.count()) {
    await clickLikeFinger(pick.last());
    await settle(page, 300);
  }
  await page.getByRole('button', { name: label, exact: true }).filter({ visible: true }).last().click();
  await settle(page, 400);
  return pickDateInOpenCalendar(page, iso);
}

/** Quick time field (FormKit QuickTimeField, testID `id`): a preset chip when there is one, else the clock. */
export async function pickQuickTimeField(page, id, hhmm) {
  const chip = page.locator(`[data-testid="${id}-${hhmm}"]`).filter({ visible: true });
  if (await chip.count()) {
    await clickLikeFinger(chip.last());
    await settle(page);
    return;
  }
  await clickLikeFinger(page.locator(`[data-testid="${id}-other"]`).filter({ visible: true }).last());
  await settle(page, 300);
  await pickTimeInOpenClock(page, hhmm);
}

/** Types a number into a − n + stepper (FormKit NumberStepper, testID `id`); '' empties it. */
export async function fillStepper(page, id, value) {
  const input = page.locator(`[data-testid="${id}"] input`).filter({ visible: true }).last();
  await input.click({ force: true });
  await input.fill('');
  if (value !== '' && value != null) await input.fill(String(value));
  await settle(page, 150);
}
