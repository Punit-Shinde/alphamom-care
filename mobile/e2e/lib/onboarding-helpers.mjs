// Helpers for the onboarding area: app strings by language, registering in Hindi, the phase tabs.
import fs from 'node:fs';
import path from 'node:path';
import { acceptTerms, BASE_URL, fill, settle, tap } from './qa.mjs';

const SRC = path.resolve(import.meta.dirname, '../../src/i18n/translations');

/** A translation file's plain string values (keys at two-space indent). */
function loadStrings(file) {
  const src = fs.readFileSync(path.join(SRC, file), 'utf8');
  const out = {};
  const re = /^\s{2,4}([A-Za-z_0-9]+):\s*\n?\s*(['"`])((?:\\.|(?!\2).)*)\2/gms;
  let m;
  while ((m = re.exec(src))) if (!(m[1] in out)) out[m[1]] = m[3].replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\n/g, '\n');
  return out;
}

/** The onboarding group's own strings, per language (en / hi / mr blocks of fixes/onboarding.ts). */
function loadOnboarding() {
  const src = fs.readFileSync(path.join(SRC, 'fixes/onboarding.ts'), 'utf8');
  const blocks = {};
  for (const lang of ['en', 'hi', 'mr']) {
    const start = src.indexOf(`\n  ${lang}: {`);
    const end = src.indexOf('\n  },', start);
    const body = src.slice(start, end);
    const out = {};
    const re = /^\s{4}([A-Za-z_0-9]+):\s*(['"])((?:\\.|(?!\2).)*)\2/gm;
    let m;
    while ((m = re.exec(body))) out[m[1]] = m[3].replace(/\\'/g, "'");
    blocks[lang] = out;
  }
  return blocks;
}

const EN = loadStrings('en.ts');
const ONB = loadOnboarding();
const T = {
  en: { ...EN, ...ONB.en },
  hi: { ...EN, ...loadStrings('hi.ts'), ...ONB.hi },
  mr: { ...EN, ...loadStrings('mr.ts'), ...ONB.mr },
};
/** The app's text for `key` in `lang`. */
export const L = (lang, key) => T[lang][key];

/** Registers with the app in Hindi or Marathi from the first screen; stops on onboarding. */
export async function registerInLang(page, lang, { name = 'Asha Test', mobile = '9876543210' } = {}) {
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
  await page.getByLabel('Select Language', { exact: true }).first().click();
  await settle(page, 400);
  await tap(page, lang === 'hi' ? 'हिन्दी (Hindi)' : 'मराठी (Marathi)');
  await fill(page, L(lang, 'phFullName'), name);
  await fill(page, '9876543210', mobile);
  await tap(page, L(lang, 'localRegisterBtn'));
  await tap(page, L(lang, 'dpdpConsentLabel'), { exact: false });
  await tap(page, L(lang, 'disclaimerAcceptLabel'), { exact: false });
  await tap(page, L(lang, 'acceptAndContinue'));
  await settle(page, 800);
  await page.getByText(L(lang, 'onbStageTitle')).first().waitFor({ timeout: 30_000 });
}

/** Labels of the bottom navigation buttons, in order. */
export async function navLabels(page) {
  return page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('[role="button"][aria-label], button[aria-label]')) {
      const r = el.getBoundingClientRect();
      // The bottom bar: buttons in the last 110 px of the screen that are on top (not the page under it)
      if (!r.width || r.top < window.innerHeight - 110) continue;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (hit && el.contains(hit)) out.push(el.getAttribute('aria-label'));
    }
    return out;
  });
}

/** Opens the bottom tab whose label matches `re`. */
export async function goTabMatching(page, re) {
  await page.getByRole('button', { name: re }).filter({ visible: true }).last().click();
  await settle(page, 800);
}

/** The text of the onboarding step counter ("Step 2 of 3"). */
export async function stepText(page) {
  const loc = page.getByText(/^Step \d of 3$/).filter({ visible: true });
  return (await loc.count()) ? loc.first().innerText() : '';
}

/** Start dates listed on Period > Logged Period History (DD-MM-YYYY), then back to the Period page. */
export async function loggedPeriodStarts(page, isoDates) {
  await tap(page, 'Logged Period History');
  const txt = await page.evaluate(() => document.body.innerText);
  await page.getByLabel('Back', { exact: true }).filter({ visible: true }).first().click();
  await settle(page, 500);
  return isoDates.filter((d) => txt.includes(ddmmyyyy(d)));
}

/** DD-MM-YYYY, the app's default date format. */
export const ddmmyyyy = (iso) => iso.split('-').reverse().join('-');
