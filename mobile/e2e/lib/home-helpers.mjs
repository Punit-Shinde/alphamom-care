// Helpers for the home, appointments and contacts specs (see BRIEF.md).
import fs from 'node:fs';
import path from 'node:path';
import { goTab, tap, settle, screenText, createQA, RESULTS_DIR } from './qa.mjs';

/**
 * createQA() merges rows by id into results/<area>.json. reset: true (the spec file's first
 * block) deletes the file first so ids from an older run do not linger.
 */
export function createMergedQA(page, area, { reset = false } = {}) {
  const file = path.join(RESULTS_DIR, `${area}.json`);
  if (reset && fs.existsSync(file)) fs.rmSync(file);
  return createQA(page, area);
}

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

/**
 * Records every URL the app tries to open. Linking.openURL on web builds `new URL(url)` and then
 * sets window.location (tel:) or calls window.open (others); both are caught here and blocked.
 */
export async function trackOpenedUrls(page) {
  await page.addInitScript(() => {
    window.__opened = [];
    window.open = (url) => {
      if (!String(url).startsWith('x-recorded:')) window.__opened.push(String(url));
      return null;
    };
    // tel: links set window.location, which leaves the page stuck on a pending external
    // navigation; the spy records them and hands Linking a URL that goes to window.open instead
    const NativeURL = window.URL;
    class SpyURL extends NativeURL {
      constructor(u, base) {
        super(u, base);
        this.__raw = String(u);
        if (/^(tel|mailto|sms|geo|whatsapp):/i.test(this.__raw)) window.__opened.push(this.__raw);
      }
      toString() {
        return /^tel:/i.test(this.__raw) ? `x-recorded:${this.__raw}` : super.toString();
      }
    }
    window.URL = SpyURL;
  });
}
export async function openedUrls(page) {
  return page.evaluate(() => window.__opened || []);
}
export async function clearOpened(page) {
  await page.evaluate(() => { window.__opened = []; });
}

/** Home > scroll to top. */
export async function goHome(page) {
  await goTab(page, 'Home');
  await settle(page, 500);
}

/** Reads the app's stored offline database (AsyncStorage on web = localStorage). */
export async function readDb(page) {
  return page.evaluate(() => {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      out[k] = localStorage.getItem(k);
    }
    return out;
  });
}

export async function textOf(page) {
  return screenText(page);
}

/** Number shown next to a label: finds `label` then the next line that is a number. */
export function numberAfter(text, label) {
  const lines = text.split('\n').map((s) => s.trim()).filter(Boolean);
  const i = lines.findIndex((l) => l === label);
  if (i === -1) return null;
  for (let j = i + 1; j < Math.min(lines.length, i + 4); j++) {
    if (/^\d+$/.test(lines[j])) return Number(lines[j]);
  }
  return null;
}

/** The signed-in user's offline records (the app's own stored copy). */
export async function userDb(page) {
  return page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('alphamom_offline_db_v1') || '{}');
    const token = localStorage.getItem('alphamom_auth_token');
    const uid = db.tokens?.[token];
    return db.userData?.[uid] || null;
  });
}

/** DD-MM-YYYY, the app's default date format. */
export function fmtDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
}

export function addDaysIso(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const DOT_COLORS = {
  'rgb(224, 74, 20)': 'appointment',
  'rgb(126, 34, 206)': 'vaccination',
  'rgb(22, 163, 74)': 'medicine',
  'rgb(51, 65, 85)': 'milestone',
  'rgb(8, 145, 178)': 'dailyLog',
};

/** Event dots under each day cell of the Home calendar: { 'DD-MM-YYYY': ['appointment', ...] } */
export async function calendarDots(page) {
  return page.evaluate((colors) => {
    const out = {};
    for (const cell of document.querySelectorAll('[aria-label]')) {
      const label = cell.getAttribute('aria-label');
      if (!/^\d{2}-\d{2}-\d{4}$/.test(label)) continue;
      if (!cell.offsetParent) continue;
      const kinds = [];
      for (const el of cell.querySelectorAll('div')) {
        const bg = getComputedStyle(el).backgroundColor;
        const r = el.getBoundingClientRect();
        if (colors[bg] && r.width <= 8 && r.height <= 8) kinds.push(colors[bg]);
        // Event symbols (icons) carry their kind in data-testid
        const id = el.getAttribute('data-testid') || '';
        if (id.startsWith('cal-ev-')) kinds.push(id.slice(7));
      }
      out[label] = kinds;
    }
    return out;
  }, DOT_COLORS);
}

/**
 * Accordion section headers on the open sub page: [{ title, count, expanded }].
 * react-native-web here does not emit aria-expanded, so a header is a button holding a 2-line
 * clamped title and a number pill; it is open when its background is not white.
 */
export async function accordionHeaders(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('button,[role=button]')]
      .filter((el) => el.offsetParent)
      .map((el) => {
        const leaves = [...el.querySelectorAll('div')].filter((d) => d.children.length === 0 && d.innerText.trim());
        const title = leaves.find((d) => (d.getAttribute('style') || '').includes('line-clamp: 2'));
        const count = leaves.find((d) => /^\d+$/.test(d.innerText.trim()));
        if (!title || !count) return null;
        return {
          title: title.innerText.trim(),
          count: Number(count.innerText.trim()),
          expanded: getComputedStyle(el).backgroundColor !== 'rgb(255, 255, 255)',
        };
      })
      .filter(Boolean)
  );
}

/** Legend chip on the Home calendar is selected when its background is white. */
export async function legendSelected(page, label) {
  return page.evaluate((label) => {
    const leaf = [...document.querySelectorAll('div')].find((d) => d.children.length === 0 && d.innerText === label && d.offsetParent && d.closest('button'));
    if (!leaf) return null;
    return getComputedStyle(leaf.closest('button')).backgroundColor === 'rgb(255, 255, 255)';
  }, label);
}

/** Opens a SelectDropdown by its label and picks the option text. */
export async function selectOption(page, label, option) {
  await tap(page, label);
  await settle(page, 300);
  await page.getByText(option, { exact: true }).filter({ visible: true }).last().click();
  await settle(page, 400);
}
