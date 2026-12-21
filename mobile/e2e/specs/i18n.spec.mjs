// Area: i18n (I18N). Key sets of en / hi / mr, then a walk through every tab and the main dialogs
// in Hindi (new account: only UI text on screen) and in Marathi (demo data), flagging English left
// on screen, raw translation keys and text cut off.
import fs from 'node:fs';
import path from 'node:path';
import { test } from '@playwright/test';
import { register, tap, screenText, settle } from '../lib/qa.mjs';
import { createAreaQA, englishLeftovers, rawKeys, clippedTexts, loadDemo, openCard, TMP_DIR } from '../lib/account-helpers.mjs';

const SRC = path.resolve(import.meta.dirname, '../../src/i18n/translations');

/** Loads a translation file's object without running TypeScript (keys and plain string values). */
function loadStrings(lang) {
  const src = fs.readFileSync(path.join(SRC, `${lang}.ts`), 'utf8');
  const out = {};
  const re = /^\s{2}([A-Za-z_0-9]+):\s*\n?\s*(['"`])((?:\\.|(?!\2).)*)\2/gms;
  let m;
  while ((m = re.exec(src))) out[m[1]] = m[3].replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\n/g, '\n');
  return out;
}
const EN = loadStrings('en');
const T = { en: EN, hi: { ...EN, ...loadStrings('hi') }, mr: { ...EN, ...loadStrings('mr') } };
const L = (lang, key) => T[lang][key];

/** Words from the user's own records (names, notes), which stay as typed in any language. */
function dataWords(backupPath) {
  if (!backupPath || !fs.existsSync(backupPath)) return [];
  const j = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  const words = new Set();
  const walk = (v, key = '') => {
    if (Array.isArray(v)) v.forEach((x) => walk(x, key));
    else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => walk(x, k));
    else if (typeof v === 'string' && /name|title|note|desc|clinic|hospital|address|reason|purpose|message|body|text|comment|location|doctor|special|label|relation|brand|strength|dose|instruction|content/i.test(key)) {
      (v.match(/[A-Za-z]{3,}/g) || []).forEach((w) => words.add(w));
    }
  };
  walk(j);
  return [...words];
}

/** Pages and dialogs to walk; each opens itself from wherever the last one left off. */
function pages(lang) {
  const skipTour = async (page) => {
    for (let i = 0; i < 3; i++) {
      // only a tour card: Skip next to Next (a dose card has a Skip button too)
      const sk = page.getByText(L(lang, 'skip'), { exact: true }).filter({ visible: true });
      const nx = page.getByText(L(lang, 'tourNext'), { exact: true }).filter({ visible: true });
      if (!(await sk.count()) || !(await nx.count())) break;
      await sk.last().click();
      await settle(page, 500);
    }

  };
  const dismissTour = skipTour;
  const nav = async (page, key) => {
    await dismissTour(page);
    // twice: tapping the tab you are on goes back to its main page
    for (let i = 0; i < 2; i++) {
      await page.getByRole('button', { name: L(lang, key), exact: true }).filter({ visible: true }).last().click();
      await settle(page, 1200);
      await dismissTour(page);
    }
  };
  const account = async (page) => {
    await dismissTour(page);
    await page.getByRole('button', { name: L(lang, 'tab_settings'), exact: true }).first().click();
    await settle(page, 800);
  };
  const close = async (page) => {
    await page.keyboard.press('Escape');
    await settle(page, 300);
    for (const k of ['cancel', 'close']) {
      const c = page.getByText(L(lang, k), { exact: true }).filter({ visible: true });
      if (await c.count()) {
        await c.last().click().catch(() => {});
        await settle(page, 300);
      }
    }
  };
  return [
    ['Home', async (p) => nav(p, 'tab_home')],
    ['Notifications drawer', async (p) => { await nav(p, 'tab_home'); await p.getByRole('button', { name: L(lang, 'notificationsTitle'), exact: true }).first().click(); await settle(p, 900); }, close],
    ['Period', async (p) => nav(p, 'tab_fertility')],
    ['Period > Logged Period History', async (p) => { await nav(p, 'tab_fertility'); await tap(p, L(lang, 'periodHistoryTitle')); }, null, true],
    ['Period > Log Past Cycle dialog', async (p) => { await nav(p, 'tab_fertility'); await tap(p, `+ ${L(lang, 'logPastCycle')}`); }, close, true],
    ['Pregnancy', async (p) => nav(p, 'tab_pregnancy')],
    ['Children', async (p) => nav(p, 'nav_children')],
    ['Children > Add child dialog', async (p) => { await nav(p, 'nav_children'); await tap(p, `+ ${L(lang, 'add')}`); }, close],
    ['Meds & Care', async (p) => nav(p, 'tab_medicines')],
    ["Meds & Care > Today's Medicines", async (p) => { await nav(p, 'tab_medicines'); await tap(p, L(lang, 'todaysMedicines')); }],
    ['Meds & Care > All Medicines', async (p) => { await nav(p, 'tab_medicines'); await tap(p, L(lang, 'allMedicinesTab')); }],
    ['Meds & Care > Medicine History', async (p) => { await nav(p, 'tab_medicines'); await tap(p, L(lang, 'quickMedicineHistory')); }],
    ['Meds & Care > Add medicine dialog', async (p) => { await nav(p, 'tab_medicines'); await tap(p, `+ ${L(lang, 'add')}`); await settle(p, 500); const m = p.getByText(L(lang, 'addMedicine'), { exact: true }).filter({ visible: true }); if (await m.count()) { await m.last().click(); await settle(p, 600); } }, close],
    ['Account', async (p) => account(p)],
    ['Account > Account & Preferences', async (p) => { await account(p); await openCard(p, L(lang, 'prefsAndProfile'), L(lang, 'dateFormatLabel')); }],
    ['Account > Notification Settings', async (p) => { await account(p); await openCard(p, L(lang, 'notificationSettingsTitle'), L(lang, 'medAlarmsLabel')); }],
    ['Account > Snooze dropdown', async (p) => { await account(p); await openCard(p, L(lang, 'notificationSettingsTitle'), L(lang, 'medAlarmsLabel')); await tap(p, L(lang, 'snoozeDurationLabel')); }, close],
    ['Account > Privacy & Backup', async (p) => { await account(p); await openCard(p, L(lang, 'privacyBackupTitle'), L(lang, 'exportBackup')); await tap(p, L(lang, 'advancedSetup')); }],
    ['Account > Restore dialog', async (p) => { await account(p); await openCard(p, L(lang, 'privacyBackupTitle'), L(lang, 'exportBackup')); await tap(p, L(lang, 'restoreBackup')); }, close],
    ['Account > Terms dialog', async (p) => { await account(p); await openCard(p, L(lang, 'privacyBackupTitle'), L(lang, 'exportBackup')); await tap(p, L(lang, 'viewDisclaimer')); }, close],
    ['Account > Edit Profile', async (p) => { await account(p); await tap(p, L(lang, 'edit')); await tap(p, L(lang, 'advancedAccountTitle')); }, close],
    ['Account > About', async (p) => { await account(p); await tap(p, L(lang, 'aboutTitle')); }, async (p) => p.getByRole('button', { name: L(lang, 'back') }).last().click().catch(() => {})],
    ['Account > Get help', async (p) => { await account(p); await tap(p, L(lang, 'helpTitle')); }, async (p) => p.getByRole('button', { name: L(lang, 'back') }).last().click().catch(() => {})],
  ];
}

async function walk(qa, page, lang, prefix, startN, allow, { hasData = true } = {}) {
  let n = startN;
  let pendingClose = null;
  for (const [name, open, after, needsData] of pages(lang)) {
    // pages that only exist once there is data (a new account shows the log form instead)
    if (needsData && !hasData) continue;
    const id = `${prefix}-${String(n++).padStart(2, '0')}`;
    await qa.check(id, `${lang.toUpperCase()}: ${name}`, 'No English UI text, no raw keys, nothing cut off', async () => {
      // the previous page's dialog stays open for its screenshot; close it now
      if (pendingClose) await pendingClose(page).catch(() => {});
      pendingClose = null;
      await page.keyboard.press('Escape').catch(() => {});
      await open(page);
      await settle(page, 500);
      const txt = await screenText(page);
      const eng = englishLeftovers(txt, allow);
      const keys = rawKeys(txt).filter((k) => k in EN);
      const clip = (await clippedTexts(page)).filter((c) => !/^(AlphaMom Care|Care for Every)/.test(c.text));
      pendingClose = after || null;
      const parts = [];
      if (eng.length) parts.push(`English: ${eng.slice(0, 10).join(' | ')}${eng.length > 10 ? ` (+${eng.length - 10})` : ''}`);
      if (keys.length) parts.push(`Raw keys: ${keys.join(', ')}`);
      if (clip.length) parts.push(`Cut off: ${clip.slice(0, 4).map((c) => c.text).join(' | ')}`);
      qa.expect(parts.length === 0, parts.join(' || '));
    });
  }
  return n;
}

test('i18n: translation files', async ({ page }) => {
  const qa = createAreaQA(page, 'i18n');
  const enKeys = Object.keys(EN);
  for (const [lang, id] of [['hi', 'I18N-01'], ['mr', 'I18N-02']]) {
    const own = loadStrings(lang);
    const missing = enKeys.filter((k) => !(k in own));
    const extra = Object.keys(own).filter((k) => !(k in EN));
    const same = enKeys.filter((k) => k in own && own[k] === EN[k] && /[a-z]{3}/i.test(EN[k]));
    const status = missing.length || extra.length ? 'Deviates' : 'Pass';
    qa.record(id, `${lang}.ts has every key of en.ts`, 'Same key set; values translated', status,
      `${enKeys.length} keys in en; missing in ${lang}: ${missing.length ? missing.join(', ') : 'none'}; extra: ${extra.length ? extra.join(', ') : 'none'}; same as English: ${same.join(', ') || 'none'} (brand / placeholders). en.ts has ~20 more lines only because of section comments.`);
  }
  const ai = fs.readFileSync(path.resolve(SRC, '../../ai/i18n.ts'), 'utf8');
  qa.record('I18N-03', 'Alphi strings (src/ai/i18n.ts) cover hi and mr', 'hi and mr typed as Record<AiKey, string> (compiler enforces every key)', /const hi: Record<AiKey, string>/.test(ai) && /const mr: Record<AiKey, string>/.test(ai) ? 'Pass' : 'Deviates', 'Typed Record<AiKey, string>: every key present');
});

test('i18n: Hindi walk on a new account', async ({ page }) => {
  const qa = createAreaQA(page, 'i18n');
  await register(page, { name: 'Hina Hindi', mobile: '9876700011' });
  await qa.check('I18N-10', 'Switch to Hindi from Account', 'App in Hindi', async () => {
    await page.getByRole('button', { name: 'Account', exact: true }).first().click();
    await settle(page, 600);
    await openCard(page, 'Account & Preferences');
    await tap(page, 'Select Language');
    await tap(page, 'हिन्दी (Hindi)');
    await settle(page, 800);
    const txt = await screenText(page);
    qa.expect(txt.includes(L('hi', 'notificationSettingsTitle')), 'Not in Hindi');
  });
  await walk(qa, page, 'hi', 'I18N', 11, ['Asha', 'Hina', 'Hindi', 'MoHFW'], { hasData: false });
});

test('i18n: Marathi walk with demo data', async ({ page }) => {
  const qa = createAreaQA(page, 'i18n');
  await register(page, { name: 'Manda Marathi', mobile: '9876700022' });
  await loadDemo(page);
  const bpath = path.join(TMP_DIR, 'i18n-backup.json');
  // The app revokes the blob URL right after the click; under load the download is sometimes
  // cancelled, so try again once
  for (let i = 0; i < 3; i++) {
    try {
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20_000 }), tap(page, 'Download Data Backup (JSON)')]);
      await dl.saveAs(bpath);
      break;
    } catch (e) {
      if (i === 2) throw e;
    }
  }
  const allow = ['Manda', 'MoHFW', ...dataWords(bpath)];
  await qa.check('I18N-40', 'Switch to Marathi from Account', 'App in Marathi', async () => {
    await openCard(page, 'Account & Preferences');
    await tap(page, 'Select Language');
    await tap(page, 'मराठी (Marathi)');
    await settle(page, 800);
    const txt = await screenText(page);
    qa.expect(txt.includes(L('mr', 'notificationSettingsTitle')), 'Not in Marathi');
  });
  await walk(qa, page, 'mr', 'I18N', 41, allow);
});
