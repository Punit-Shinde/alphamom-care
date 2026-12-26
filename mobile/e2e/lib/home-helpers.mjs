// Helpers for the home, appointments and contacts specs (see BRIEF.md).
import fs from 'node:fs';
import path from 'node:path';
import { openAdminTools, goTab, tap, settle, screenText, createQA, RESULTS_DIR } from './qa.mjs';

/**
 * createQA() merges rows by id into results/<area>.json. reset: true (the spec file's first
 * block) deletes the file first so ids from an older run do not linger.
 */
export function createMergedQA(page, area, { reset = false } = {}) {
  const file = path.join(RESULTS_DIR, `${area}.json`);
  if (reset && fs.existsSync(file)) fs.rmSync(file);
  return createQA(page, area);
}

/** Account > Advanced & Demo Tools > Load sample data. The Load click blocks the page for a few seconds. */
export async function loadDemo(page) {
  await goTab(page, 'Account');
  await openAdminTools(page);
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

/**
 * Calendar cells with what each shows: { 'DD-MM-YYYY': { kinds: [...shown symbols], more: N } }.
 * A day with more than three kinds shows the first two symbols and "+N" (HomeCalendarCard).
 */
export async function calendarCells(page) {
  return page.evaluate(() => {
    const out = {};
    for (const cell of document.querySelectorAll('[aria-label]')) {
      const label = cell.getAttribute('aria-label');
      if (!/^\d{2}-\d{2}-\d{4}$/.test(label) || !cell.offsetParent) continue;
      const kinds = [...cell.querySelectorAll('[data-testid^="cal-ev-"]')].map((el) => el.getAttribute('data-testid').slice(7));
      const more = [...cell.querySelectorAll('div')].map((d) => (d.children.length === 0 ? d.innerText.trim() : '')).find((s) => /^\+\d+$/.test(s));
      out[label] = { kinds, more: more ? Number(more.slice(1)) : 0 };
    }
    return out;
  });
}

/**
 * Cards of Home's "Needs attention today" carousel, each as its text lines without icon glyphs.
 * The first line is the kind: "Missed Doses", "Due now", "Next today" or "Vaccines Due".
 * Every card is in the page (the carousel scrolls sideways), so all are read, not only the one showing.
 */
export async function attentionSlides(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="attention-page"]')].map((el) =>
      el.innerText
        .split('\n')
        .map((s) => s.trim())
        .filter((s) => s && !/^\p{Co}+$/u.test(s))
    )
  );
}

/**
 * Home > Needs Attention Today: opens the full list ("See all" on the carousel, or the
 * "All caught up" card when it is empty) and, when given, opens that section ("Pending Doses",
 * "Missed Doses", "Vaccines Due"). Returns the section headers.
 */
export async function openAttention(page, section = null) {
  const seeAll = page.getByTestId('attention-see-all').filter({ visible: true });
  if (await seeAll.count()) await seeAll.first().click();
  else await page.getByText('All caught up for today', { exact: true }).filter({ visible: true }).last().click();
  await page.getByText('Open Medicines Tab ›', { exact: true }).first().waitFor({ timeout: 8000 });
  await settle(page, 400);
  let hdr = await accordionHeaders(page);
  if (section && !hdr.find((h) => h.title === section)?.expanded) {
    await tap(page, section);
    await settle(page, 300);
    hdr = await accordionHeaders(page);
  }
  return hdr;
}

/** Number on a section header of the open Needs Attention page. */
export async function attentionCount(page, section) {
  return (await accordionHeaders(page)).find((h) => h.title === section)?.count ?? null;
}

/** Dose "Taken" buttons showing (not the "Taken" status badges). */
export function takenButtons(page) {
  return page.getByRole('button').filter({ hasText: /^[^A-Za-z]*Taken\s*$/ }).filter({ visible: true });
}

/** "Taken" status badges showing (text "Taken", shown in capitals, outside a button). */
export async function takenBadges(page) {
  return page.evaluate(
    () =>
      [...document.querySelectorAll('div')].filter(
        (d) => d.children.length === 0 && /^taken$/i.test(d.innerText.trim()) && d.offsetParent && !d.closest('[role=button],button')
      ).length
  );
}
