// Helpers for the period and insights specs (see BRIEF.md).
import { goTab, tap, settle, screenText, pickDateInOpenCalendar, clickLikeFinger } from './qa.mjs';

/** Account > Privacy & Backup > Load sample data. The Load click blocks the page for a few seconds. */
export async function loadDemo(page) {
  await goTab(page, 'Account');
  await tap(page, 'Privacy & Backup');
  await tap(page, 'Advanced & Demo Tools');
  await tap(page, 'Load sample data (last 6 months)');
  await settle(page, 600);
  await page.getByText('Load', { exact: true }).filter({ visible: true }).last().click({ timeout: 90_000 });
  await page.getByText(/Sample data loaded/).first().waitFor({ timeout: 120_000 });
  await settle(page, 800);
}

/** Visible text inputs' values, in page order. */
export async function inputValues(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('input,textarea')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      })
      .map((el) => el.value)
  );
}

/**
 * Opens a picker field and picks a date. `n` is the index of the field's input among the visible
 * inputs (page order), or 'last' to use the last field with this label (a dialog on top).
 */
export async function pickDateNth(page, label, n, iso) {
  if (n === 'last') {
    const loc = page.getByText(label, { exact: true }).filter({ visible: true });
    await loc.first().waitFor({ timeout: 8000 });
    await clickLikeFinger(loc.last());
  } else {
    const inp = page.locator('input,textarea').filter({ visible: true }).nth(n);
    // Centre it first: the bottom tab bar floats over the lower part of the page
    await inp.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await settle(page, 250);
    await inp.click({ force: true });
  }
  await settle(page, 400);
  return pickDateInOpenCalendar(page, iso);
}

/** True when a chip / tab / legend item is drawn as selected (white text on a filled chip, or bold and not dimmed). */
export async function isSelected(page, text) {
  const loc = page.getByText(text, { exact: true }).filter({ visible: true }).last();
  return loc.evaluate((el) => {
    const btn = el.closest('[role=button]') || el.parentElement;
    const cs = getComputedStyle(el);
    if (cs.color === 'rgb(255, 255, 255)') return true;
    const op = Number(getComputedStyle(btn).opacity);
    return /Bold|ExtraBold/i.test(cs.fontFamily) && op > 0.9 && !/SemiBold/i.test(cs.fontFamily);
  });
}

/** Adds n days to YYYY-MM-DD. */
export function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function diffDays(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** App's default date format: DD-MM-YYYY. */
export function fmt(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
}

/** Same maths as shared/src/pregnancyEngine.ts calculateFertilityEstimates. */
export function expectedEstimates(lmp, avg, irregular = false) {
  const c = Math.min(45, Math.max(20, Math.round(avg || 28)));
  const next = addDays(lmp, c);
  const ov = addDays(next, -14);
  return {
    next,
    ov,
    fertileStart: addDays(ov, irregular ? -6 : -5),
    fertileEnd: addDays(ov, irregular ? 2 : 1),
  };
}

const RGB = {
  period: 'rgb(250, 210, 223)',
  fertile: 'rgb(219, 234, 254)',
  ovulation: 'rgb(29, 78, 216)',
};

/**
 * Background of each day circle in the Home Care Calendar's visible month, keyed by ISO date:
 * 'period' | 'fertile' | 'ovulation' | ''.
 */
export async function calendarMonthMarks(page) {
  const raw = await page.evaluate(() => {
    const out = {};
    for (const el of document.querySelectorAll('[aria-label]')) {
      const lab = el.getAttribute('aria-label');
      if (!/^\d{2}-\d{2}-\d{4}$/.test(lab)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const circle = el.firstElementChild;
      out[lab] = circle ? getComputedStyle(circle).backgroundColor : '';
    }
    return out;
  });
  const marks = {};
  for (const [lab, bg] of Object.entries(raw)) {
    const [d, m, y] = lab.split('-');
    const iso = `${y}-${m}-${d}`;
    marks[iso] = bg === RGB.period ? 'period' : bg === RGB.fertile ? 'fertile' : bg === RGB.ovulation ? 'ovulation' : '';
  }
  return marks;
}

/** Home calendar: step months until the header reads the month of `iso`. */
export async function calendarGoToMonth(page, iso) {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const [y, m] = iso.split('-').map(Number);
  for (let guard = 0; guard < 24; guard++) {
    const header = await page
      .getByText(new RegExp(`^(${MONTHS.join('|')}) \\d{4}$`))
      .filter({ visible: true })
      .first()
      .innerText();
    const [mn, yy] = header.split(' ');
    const cur = Number(yy) * 12 + MONTHS.indexOf(mn);
    const want = y * 12 + (m - 1);
    if (cur === want) return;
    await page.getByLabel(cur < want ? 'Next month' : 'Previous month', { exact: false }).filter({ visible: true }).first().click();
    await settle(page, 250);
  }
}

export async function scrollToText(page, text) {
  const loc = page.getByText(text, { exact: true }).filter({ visible: true }).first();
  await loc.scrollIntoViewIfNeeded();
  await settle(page, 300);
  return loc;
}

/** Lines of body text, trimmed and non-empty. */
export async function lines(page) {
  return (await screenText(page))
    .split('\n')
    .map((s) => s.trim())
    // Icon-font glyphs (private-use characters) come out as lines of their own
    .filter((s) => s && !/^[\uE000-\uF8FF\s]+$/.test(s));
}

/** The line that follows `label` in the visible text. */
export async function lineAfter(page, label, offset = 1) {
  const ls = await lines(page);
  const i = ls.indexOf(label);
  return i === -1 ? null : ls[i + offset] ?? null;
}

export { tap, settle, screenText };

/** The signed-in account's offline records (web keeps the whole DB as one AsyncStorage blob). */
export async function userData(page) {
  return page.evaluate(() => {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const v = localStorage.getItem(k);
      if (!v || v[0] !== '{' || !v.includes('userData')) continue;
      try {
        const db = JSON.parse(v);
        const users = Object.values(db.userData || {});
        if (users.length) return users[users.length - 1];
      } catch {
        // not the DB
      }
    }
    return null;
  });
}

/** Captures what the app passes to navigator.share (web Share.share). */
export async function stubShare(page) {
  await page.addInitScript(() => {
    window.__shared = [];
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: (d) => {
        window.__shared.push(d);
        return Promise.resolve();
      },
    });
  });
}
export async function sharedPayloads(page) {
  return page.evaluate(() => window.__shared || []);
}

// qa.mjs createQA now merges rows by check id across test() blocks; kept as an alias.
import { createQA } from './qa.mjs';
export function sharedQA(page, area) {
  return createQA(page, area);
}

/**
 * Like qa.mjs tap(), but scrolls the target to the middle of the screen first, so the floating
 * bottom tab bar never takes the click.
 */
export async function tapC(page, text, { exact = true, nth = 'last', timeout = 8000 } = {}) {
  const loc = page.getByText(text, { exact }).filter({ visible: true });
  await loc.first().waitFor({ state: 'visible', timeout });
  const target = nth === 'last' ? loc.last() : nth === 'first' ? loc.first() : loc.nth(nth);
  await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await settle(page, 200);
  await clickLikeFinger(target);
  await settle(page);
}
