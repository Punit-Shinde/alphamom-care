// Helpers for the auth, settings, i18n and help areas (Account tab, register screen, tours).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_URL, openAdminTools, openSettingsSection, settle, tap, fieldInput, clickLikeFinger, acceptTerms, fill, screenText } from './qa.mjs';

const E2E_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TMP_DIR = path.join(E2E_DIR, 'scratch', 'acct', 'tmp');
fs.mkdirSync(TMP_DIR, { recursive: true });

/** Opens the app on the register screen (fresh context, stepping past Welcome if shown). */
export async function openRegister(page) {
  await page.goto(BASE_URL);
  const getStarted = page.getByText(/^(Get Started|शुरू करें|सुरुवात करा)$/).filter({ visible: true }).first();
  const fullName = page.getByText(/^(Full Name \*|पूरा नाम \*|पूर्ण नाव \*)$/).first();
  await getStarted.or(fullName).waitFor({ timeout: 180_000 });
  await settle(page, 600);
  if ((await getStarted.count()) > 0) {
    await getStarted.click();
    await fullName.waitFor({ timeout: 15_000 });
    await settle(page, 500);
  }
}

/** Registers but leaves the first-run tour on screen (for the tour checks). */
export async function registerKeepTour(page, { name = 'Tara Tour', mobile = '9123456780' } = {}) {
  await openRegister(page);
  await fill(page, 'Full Name *', name);
  await fill(page, 'Mobile Number (India +91) *', mobile);
  await tap(page, 'Continue');
  await acceptTerms(page);
  await page.getByLabel('Notifications', { exact: false }).first().waitFor({ timeout: 30_000 });
  await settle(page, 1500);
}

/** Value shown in a picker / text field with this label. */
export async function fieldValue(page, label) {
  return fieldInput(page, label).inputValue();
}

/** Opens the dropdown labelled `label` and taps `option`. */
export async function selectOption(page, label, option) {
  await tap(page, label, { exact: true });
  await settle(page, 300);
  await tap(page, option, { exact: true });
  await settle(page, 500);
}

/** Options listed in the open dropdown (rows between the header and Cancel). */
export async function openDropdownOptions(page, label) {
  await tap(page, label, { exact: true });
  await settle(page, 300);
  const txt = await screenText(page);
  return txt;
}

/** Expands an Account card (Account & Preferences, Notification Settings, Privacy & Backup). */
const CARD_BODY = {
  'Account & Preferences': 'Date Format',
  'Notification Settings': 'Medicine Dose Alarms',
  'Privacy & Backup': 'Download Data Backup (JSON)',
};
export async function openCard(page, title, marker = CARD_BODY[title]) {
  if (marker && (await page.getByText(marker, { exact: true }).filter({ visible: true }).count()) > 0) return;
  // These two open in place inside Account > Settings
  if (title === 'Account & Preferences' || title === 'Notification Settings') return openSettingsSection(page, title);
  const btn = page.getByRole('button', { name: title, exact: true }).filter({ visible: true }).first();
  if ((await btn.count()) === 0) await tap(page, title);
  else {
    await clickLikeFinger(btn);
    await settle(page, 500);
  }
}

export async function goAccount(page) {
  await goTab(page, 'Account');
  // Account opens on its main page; sub pages (About / Help) may be open from before
  const back = page.getByLabel('Back', { exact: true }).filter({ visible: true });
  if ((await back.count()) > 0 && (await page.getByText('Account & Preferences').filter({ visible: true }).count()) === 0) {
    await back.last().click();
    await settle(page, 500);
  }
}

/** Saves a small PNG to upload as a profile photo. */
export function samplePng() {
  const p = path.join(TMP_DIR, 'photo.png');
  // 8x8 red PNG
  const b64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC';
  fs.writeFileSync(p, Buffer.from(b64, 'base64'));
  return p;
}

export function writeTmp(name, content) {
  const p = path.join(TMP_DIR, name);
  fs.writeFileSync(p, content);
  return p;
}

/** Elements whose text is cut off (scrollWidth > clientWidth with hidden overflow) or off screen. */
export async function clippedTexts(page) {
  return page.evaluate(() => {
    const out = [];
    const vw = window.innerWidth;
    for (const el of document.querySelectorAll('div, span')) {
      if (el.children.length > 0) continue;
      const txt = (el.innerText || '').trim();
      if (!txt) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden') continue;
      // Text scrolled out of a horizontal carousel (another page of it) is not cut off: skip it
      let hiddenByScroller = false;
      for (let a = el.parentElement; a; a = a.parentElement) {
        const ox = getComputedStyle(a).overflowX;
        if (ox === 'auto' || ox === 'scroll' || ox === 'hidden') {
          const ar = a.getBoundingClientRect();
          if (r.left >= ar.right - 2 || r.right <= ar.left + 2) hiddenByScroller = true;
          break;
        }
      }
      if (hiddenByScroller) continue;
      const ellipsed = cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1;
      const offRight = r.right > vw + 2 && r.left < vw;
      if (ellipsed || offRight) out.push({ text: txt.slice(0, 80), ellipsed, offRight: offRight ? Math.round(r.right) : false });
    }
    return out;
  });
}

/** Latin words (3+ letters) left in visible text, after removing allowed brand / unit words. */
export function englishLeftovers(text, allow = []) {
  const ALLOW = new Set(
    [
      'AlphaMom', 'Care', 'Alphi', 'WhatsApp', 'DPDP', 'JSON', 'IVF', 'IUI', 'Beta', 'hCG', 'LiteRT', 'LM', 'RMP',
      'EDD', 'LMP', 'BCG', 'OPV', 'DTP', 'Hep', 'PCV', 'MMR', 'IPV', 'Hib', 'JE', 'WHO', 'BMI', 'Google', 'Drive',
      'AM', 'PM', 'DD', 'MM', 'YYYY', 'kg', 'cm', 'mg', 'ml', 'Hindi', 'Marathi', 'English',
      // Medical test / vaccine abbreviations doctors use as-is in Hindi and Marathi
      'TIFFA', 'OGTT', 'Tdap',
      // The custom medicine form name the sample data types in: the user's own text, never translated
      'Vaginal', 'pessary',
      ...allow,
    ].map((w) => w.toLowerCase())
  );
  const lines = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const words = line.match(/[A-Za-z]{3,}/g) || [];
    const bad = words.filter((w) => !ALLOW.has(w.toLowerCase()));
    if (bad.length) lines.push(line.slice(0, 120));
  }
  return [...new Set(lines)];
}

/** Raw translation keys on screen (camelCase identifiers like "msgProfileSaved" or "journey_x"). */
export function rawKeys(text) {
  const m = text.match(/\b([a-z]+[A-Z][A-Za-z]+|[a-z]+_[a-z_]+)\b/g) || [];
  return [...new Set(m.filter((w) => !/^(iPhone|eSanjeevani|mAh)$/.test(w)))];
}

// qa.mjs writes results/<area>.json from one createQA's rows, so a second test() in the same
// file would overwrite the first one's rows. This keeps every row of an area: rows already in the
// file (an earlier or partial run, e.g. `-g`) stay unless the same check id runs again.
import { createQA, RESULTS_DIR } from './qa.mjs';
const AREA_STATE = new Map();
export function createAreaQA(page, area) {
  const qa = createQA(page, area);
  const file = path.join(RESULTS_DIR, `${area}.json`);
  if (!AREA_STATE.has(area)) {
    let base = [];
    try {
      base = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      base = [];
    }
    AREA_STATE.set(area, { base, qas: [] });
  }
  const st = AREA_STATE.get(area);
  st.qas.push(qa);
  const write = () => {
    const byId = new Map(st.base.map((r) => [r.id, r]));
    for (const q of st.qas) for (const r of q.rows) byId.set(r.id, r);
    const rows = [...byId.values()].sort((x, y) => x.id.localeCompare(y.id, 'en', { numeric: true }));
    fs.writeFileSync(file, JSON.stringify(rows, null, 2));
  };
  const origCheck = qa.check.bind(qa);
  const origRecord = qa.record.bind(qa);
  qa.check = async (...a) => { const s = await origCheck(...a); write(); return s; };
  qa.record = (...a) => { origRecord(...a); write(); };
  return qa;
}

/**
 * Like qa.mjs loadDemoData, but tolerant of the page freezing while the sample data is written
 * (the Load click then times out although it landed).
 */
export async function loadDemo(page) {
  await goAccount(page);
  await openAdminTools(page);
  await tap(page, 'Load sample data (last 6 months)');
  await page.getByText('Load', { exact: true }).filter({ visible: true }).last().click({ timeout: 60_000, noWaitAfter: true }).catch(() => {});
  await page.getByText(/Sample data loaded/).first().waitFor({ timeout: 180_000 });
  await settle(page, 800);
}

/**
 * Skips a tour only when one shows (Skip next to Next). qa.mjs dismissTour taps any "Skip" or
 * "Close" on screen, which also hits a dose card's Skip button and opens the skip dialog.
 */
export async function skipTourOnly(page) {
  for (let i = 0; i < 4; i++) {
    const next = page.getByText(/^(Next|Done)$/).filter({ visible: true });
    const skip = page.getByText('Skip', { exact: true }).filter({ visible: true });
    if (!(await next.count()) || !(await skip.count())) return;
    await skip.last().click();
    await settle(page, 500);
  }
}

/** Bottom navigation by accessibility label, without qa.mjs's Skip / Close tapping. */
export async function goTab(page, label) {
  await skipTourOnly(page);
  await page.getByLabel(label, { exact: true }).filter({ visible: true }).last().click();
  await settle(page, 900);
  await skipTourOnly(page);
}

/** Opens a bottom tab on its main page (tapping the tab you are on resets its sub pages). */
export async function goTabMain(page, label) {
  await goTab(page, label);
  await goTab(page, label);
}
