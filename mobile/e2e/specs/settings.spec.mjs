// Area: settings (SET). Account & Preferences (language, date and time format and where they show),
// Notification Settings, Privacy & Backup (export, restore, broken files, demo data, terms),
// and the app mode (journey) picked in Edit Profile.
import fs from 'node:fs';
import { test } from '@playwright/test';
import { register, tap, fill, pickDate, screenText, hasText, todayIst, settle, BASE_URL } from '../lib/qa.mjs';
import {
  createAreaQA, openCard, goAccount, fieldValue, selectOption, loadDemo, writeTmp, TMP_DIR, goTabMain,
  goTab,
} from '../lib/account-helpers.mjs';

const fmtDate = (iso, f) => {
  const [y, m, d] = iso.split('-');
  return f === 'YYYY-MM-DD' ? `${y}-${m}-${d}` : f === 'MM-DD-YYYY' ? `${m}-${d}-${y}` : `${d}-${m}-${y}`;
};
const DMY = /\b\d{2}-\d{2}-\d{4}\b/g;
const YMD = /\b\d{4}-\d{2}-\d{2}\b/g;
const AMPM = /\b\d{1,2}:\d{2}\s?(AM|PM)\b/g;
const H24 = /\b\d{2}:\d{2}\b(?!\s?(AM|PM))/g;

/** Counts read off Home, Meds & Care, Children, Period and Pregnancy, to compare accounts. */
async function readCounts(page) {
  const c = {};
  await goTabMain(page, 'Home');
  await settle(page, 800);
  let txt = await screenText(page);
  c.pendingDoses = txt.match(/Pending Doses\n(\d+)/)?.[1] ?? null;
  c.missedDoses = txt.match(/Missed Doses\n(\d+)/)?.[1] ?? null;
  c.vaccinesDue = txt.match(/Vaccines Due\n(\d+)/)?.[1] ?? null;
  c.homeMode = txt.match(/Hello, [^\n]+\n([^\n]+)/)?.[1] ?? null;
  await goTabMain(page, 'Meds & Care');
  txt = await screenText(page);
  c.todayMeds = txt.match(/Today's Medicines\nScheduled doses for today\n(\d+)/)?.[1] ?? null;
  c.allMeds = txt.match(/All Medicines\nDoses, schedules & reminders\n(\d+)/)?.[1] ?? null;
  c.history = txt.match(/Medicine History\nTaken, skipped & missed log\n(\d+)/)?.[1] ?? null;
  await goTabMain(page, 'Children');
  txt = await screenText(page);
  c.children = new Set(txt.match(/^[^\n•]+ \(\d+ (years?|months?|weeks?|days?)\)$/gm) || []).size;
  await goTabMain(page, 'Period');
  txt = await screenText(page);
  c.periodEntries = txt.match(/(\d+) Logged/)?.[1] ?? null;
  await goTabMain(page, 'Pregnancy');
  txt = await screenText(page);
  c.edd = txt.match(/Estimated Delivery Date \(EDD\): ([\d-]+)/)?.[1] ?? null;
  return c;
}

/** Shared between the demo-data test and the restore test (same worker, run in order). */
const shared = { backupPath: null, counts: null, bellText: null };

test('settings: demo account, formats, notifications, backup', async ({ page }) => {
  const qa = createAreaQA(page, 'settings');
  await register(page, { name: 'Sita Settings', mobile: '9876600011', dob: '1991-08-05' });

  await qa.check('SET-01', 'Account card lists every sub-page', 'Account & Preferences, Notification Settings, Privacy & Backup, About, Get help', async () => {
    await goAccount(page);
    const txt = await screenText(page);
    const need = ['Account & Preferences', 'Notification Settings', 'Privacy & Backup', 'About AlphaMom Care', 'Get help'];
    const miss = need.filter((n) => !txt.includes(n));
    qa.expect(miss.length === 0, `Missing ${miss.join(', ')}`);
  });

  await qa.check('SET-02', 'Only one card open at a time', 'Opening Notification Settings closes Account & Preferences', async () => {
    await openCard(page, 'Account & Preferences');
    qa.expect(await hasText(page, 'Date Format', { exact: true }), 'Preferences did not open');
    await openCard(page, 'Notification Settings');
    qa.expect(!(await hasText(page, 'Date Format', { exact: true })), 'Preferences still open');
    await page.getByRole('button', { name: 'Notification Settings', exact: true }).first().click();
    await settle(page, 400);
    qa.expect(!(await hasText(page, 'Medicine Dose Alarms', { exact: true })), 'Card did not close on second tap');
  });

  await qa.check('SET-03', 'Defaults on a new account', 'English, DD-MM-YYYY, 12-Hour (AM / PM)', async () => {
    await openCard(page, 'Account & Preferences');
    const v = [await fieldValue(page, 'Select Language'), await fieldValue(page, 'Date Format'), await fieldValue(page, 'Time Format')];
    qa.expect(v.join('|') === 'English|DD-MM-YYYY|12-Hour (AM / PM)', `Shows ${v.join(' | ')}`);
  });

  await qa.check('SET-04', 'Date format dropdown lists three formats', 'DD-MM-YYYY, MM-DD-YYYY, YYYY-MM-DD with Cancel', async () => {
    await tap(page, 'Date Format');
    const txt = await screenText(page);
    for (const f of ['DD-MM-YYYY', 'MM-DD-YYYY', 'YYYY-MM-DD']) qa.expect(txt.includes(f), `Missing ${f}`);
    await tap(page, 'Cancel');
    qa.expect((await fieldValue(page, 'Date Format')) === 'DD-MM-YYYY', 'Cancel changed the value');
  });

  await qa.check('SET-05', 'Load demo data', 'Sample data loaded message', async () => {
    await loadDemo(page);
    qa.expect(await hasText(page, /Sample data loaded/), 'No message');
  });

  await qa.check('SET-06', 'Home dates in DD-MM-YYYY (default)', `Home shows today as ${fmtDate(todayIst(), 'DD-MM-YYYY')}`, async () => {
    await goTabMain(page, 'Home');
    const txt = await screenText(page);
    qa.expect(txt.includes(fmtDate(todayIst(), 'DD-MM-YYYY')), 'Today not shown in DD-MM-YYYY');
    qa.expect(!(txt.match(YMD) || []).length, `YYYY-MM-DD dates on Home: ${(txt.match(YMD) || []).slice(0, 3)}`);
  });

  for (const [i, f] of [[7, 'YYYY-MM-DD'], [10, 'MM-DD-YYYY']]) {
    await qa.check(`SET-${String(i).padStart(2, '0')}`, `Switch date format to ${f}`, `Message "Date format updated to ${f}"; Home shows today as ${fmtDate(todayIst(), f)} and no DD-MM-YYYY date`, async () => {
      await goAccount(page);
      await openCard(page, 'Account & Preferences');
      await selectOption(page, 'Date Format', f);
      qa.expect(await hasText(page, `Date format updated to ${f}`), 'No message');
      await goTabMain(page, 'Home');
      const txt = await screenText(page);
      qa.expect(txt.includes(fmtDate(todayIst(), f)), `Today not shown as ${fmtDate(todayIst(), f)}`);
      const old = f === 'YYYY-MM-DD' ? txt.match(DMY) || [] : (txt.match(DMY) || []).filter((d) => Number(d.slice(0, 2)) > 12);
      qa.expect(old.length === 0, `Dates left in DD-MM-YYYY on Home: ${old.slice(0, 4).join(', ')}`);
    });

    await qa.check(`SET-${String(i + 1).padStart(2, '0')}`, `Period history follows ${f}`, `Logged Period History dates in ${f}`, async () => {
      await goTabMain(page, 'Period');
      await tap(page, 'Logged Period History');
      const txt = await screenText(page);
      const ranges = txt.match(/[\d-]{10} → [\d-]{10}/g) || [];
      qa.expect(ranges.length > 0, 'No period dates found');
      const ok = f === 'YYYY-MM-DD' ? /^\d{4}-/.test(ranges[0]) : /^(0\d|1[0-2])-\d{2}-\d{4}/.test(ranges[0]);
      qa.expect(ok, `First entry: ${ranges[0]}`);
      return `First entry: ${ranges[0]}`;
    });

    await qa.check(`SET-${String(i + 2).padStart(2, '0')}`, `Date picker field follows ${f}`, `Edit Profile date of birth shows ${fmtDate('1991-08-05', f)}`, async () => {
      await goAccount(page);
      await tap(page, 'Edit');
      const v = await fieldValue(page, 'Your date of birth');
      await tap(page, 'Cancel');
      qa.expect(v === fmtDate('1991-08-05', f), `Shows ${v}`);
    });
  }

  await qa.check('SET-13', 'Meds & Care dates follow the format', 'Medicine History dates in MM-DD-YYYY', async () => {
    await goTabMain(page, 'Meds & Care');
    await tap(page, 'Medicine History');
    const txt = await screenText(page);
    const ymd = txt.match(YMD) || [];
    const dmy = (txt.match(DMY) || []).filter((d) => Number(d.slice(0, 2)) > 12);
    qa.expect(ymd.length === 0 && dmy.length === 0, `Other formats: ${[...ymd, ...dmy].slice(0, 4).join(', ')}`);
    return `Dates: ${(txt.match(DMY) || []).slice(0, 3).join(', ')}`;
  });

  await qa.check('SET-14', 'Date format back to DD-MM-YYYY', 'Home today shows DD-MM-YYYY again', async () => {
    await goAccount(page);
    await openCard(page, 'Account & Preferences');
    await selectOption(page, 'Date Format', 'DD-MM-YYYY');
    await goTabMain(page, 'Home');
    qa.expect(await hasText(page, fmtDate(todayIst(), 'DD-MM-YYYY')), 'Not back');
  });

  await qa.check('SET-15', 'Time format 12h (default) on Home and Meds', 'Times show with AM / PM', async () => {
    await goTabMain(page, 'Meds & Care');
    await tap(page, "Today's Medicines");
    const txt = await screenText(page);
    qa.expect((txt.match(AMPM) || []).length > 0, 'No AM/PM times');
  });

  await qa.check('SET-16', 'Switch time format to 24-Hour', 'Message; Home, Today\'s Medicines and the bell show 24h times, no AM / PM', async () => {
    await goAccount(page);
    await openCard(page, 'Account & Preferences');
    await selectOption(page, 'Time Format', '24-Hour');
    qa.expect(await hasText(page, 'Time format updated to 24-Hour'), 'No message');
    await goTabMain(page, 'Home');
    const home = await screenText(page);
    await goTabMain(page, 'Meds & Care');
    await tap(page, "Today's Medicines");
    const meds = await screenText(page);
    await page.getByLabel('Notifications', { exact: true }).last().click();
    await settle(page, 800);
    const bell = await screenText(page);
    await tap(page, 'Close').catch(() => page.keyboard.press('Escape'));
    const left = [...(home.match(AMPM) || []).map((x) => `Home ${x}`), ...(meds.match(AMPM) || []).map((x) => `Meds ${x}`), ...(bell.match(AMPM) || []).map((x) => `Bell ${x}`)];
    qa.expect((meds.match(H24) || []).length > 0, 'No 24h times in Today\'s Medicines');
    qa.expect(left.length === 0, `AM/PM times left: ${[...new Set(left)].slice(0, 5).join(', ')}`);
  });

  await qa.check('SET-17', 'Time picker follows 24-Hour', 'Add Medicine time field / clock has no AM / PM', async () => {
    await goTabMain(page, 'Meds & Care');
    await tap(page, "Today's Medicines");
    await tap(page, '+ Add Medicine');
    const txt = await screenText(page);
    const ampm = txt.match(AMPM) || [];
    await page.keyboard.press('Escape');
    await settle(page, 300);
    await tap(page, 'Cancel').catch(() => {});
    qa.expect(ampm.length === 0, `AM/PM in the add form: ${ampm.slice(0, 3).join(', ')}`);
  });

  await qa.check('SET-18', 'Formats survive a reload', 'After reload: DD-MM-YYYY and 24-Hour still selected', async () => {
    await page.reload();
    await page.getByLabel('Notifications', { exact: true }).first().waitFor({ timeout: 60_000 });
    await settle(page, 1000);
    await goAccount(page);
    await openCard(page, 'Account & Preferences');
    const v = [await fieldValue(page, 'Date Format'), await fieldValue(page, 'Time Format')];
    qa.expect(v.join('|') === 'DD-MM-YYYY|24-Hour', `After reload: ${v.join(' | ')}`);
  });

  await qa.check('SET-19', 'Time format back to 12-Hour', 'Home times with AM / PM', async () => {
    await selectOption(page, 'Time Format', '12-Hour (AM / PM)');
    qa.expect(await hasText(page, 'Time format updated to 12-Hour (AM / PM)'), 'No message');
  });

  await qa.check('SET-20', 'Language: Hindi from Account', 'Whole app switches to Hindi (tabs, Account); kept after reload', async () => {
    await selectOption(page, 'Select Language', 'हिन्दी (Hindi)');
    const txt = await screenText(page);
    qa.expect(!txt.includes('Notification Settings'), 'Account cards still English');
    await page.reload();
    await page.getByLabel(/नोटिफिकेशन|Notifications/).first().waitFor({ timeout: 60_000 });
    await settle(page, 1000);
    const after = await screenText(page);
    qa.expect(!/Hello,|Needs Attention Today/.test(after), 'English after reload');
  });

  await qa.check('SET-21', 'Language: back to English', 'App in English', async () => {
    await page.getByLabel('अकाउंट', { exact: true }).last().click();
    await settle(page, 600);
    await openCard(page, 'अकाउंट और प्रेफ़रेंस', 'भाषा चुनें');
    await selectOption(page, 'भाषा चुनें', 'English');
    qa.expect(await hasText(page, 'Notification Settings'), 'Not English');
  });

  // ---- Notification settings
  const toggles = ['Medicine Dose Alarms', 'Appointment Reminders', 'Vaccination Reminders', 'Alarm Sound & Chime'];
  const switchFor = (label) =>
    page.locator('div').filter({ has: page.getByText(label, { exact: true }) }).filter({ has: page.locator('input[type="checkbox"], [role="switch"]') }).last().locator('input[type="checkbox"], [role="switch"]').first();
  const isOn = async (label) => {
    const s = switchFor(label);
    const aria = await s.getAttribute('aria-checked');
    if (aria != null) return aria === 'true';
    return s.isChecked();
  };

  await qa.check('SET-22', 'Notification Settings: four switches, all on by default', 'Medicine, appointment, vaccination and sound all on', async () => {
    await goAccount(page);
    await openCard(page, 'Notification Settings');
    const states = [];
    for (const l of toggles) states.push(`${l}=${await isOn(l)}`);
    qa.expect(states.every((s) => s.endsWith('true')), states.join(', '));
  });

  let n = 23;
  for (const l of toggles) {
    await qa.check(`SET-${n++}`, `Turn off ${l}`, 'Switch turns off', async () => {
      await openCard(page, 'Notification Settings');
      await switchFor(l).click({ force: true });
      await settle(page, 500);
      qa.expect(!(await isOn(l)), 'Still on');
    });
  }

  await qa.check('SET-27', 'Switches stay off after a reload', 'All four still off', async () => {
    await page.reload();
    await page.getByLabel('Notifications', { exact: true }).first().waitFor({ timeout: 60_000 });
    await settle(page, 1000);
    await goAccount(page);
    await openCard(page, 'Notification Settings');
    const states = [];
    for (const l of toggles) states.push(`${l}=${await isOn(l)}`);
    qa.expect(states.every((s) => s.endsWith('false')), states.join(', '));
  });

  await qa.check('SET-28', 'Turn every switch back on', 'All on', async () => {
    for (const l of toggles) {
      await switchFor(l).click({ force: true });
      await settle(page, 400);
    }
    const states = [];
    for (const l of toggles) states.push(`${l}=${await isOn(l)}`);
    qa.expect(states.every((s) => s.endsWith('true')), states.join(', '));
  });

  await qa.check('SET-29', 'Snooze duration choices', 'Default 15 min; options match the snooze dialog (5-30 min)', async () => {
    const v = await fieldValue(page, 'Default Snooze Duration');
    await tap(page, 'Default Snooze Duration');
    const txt = await screenText(page);
    await tap(page, 'Cancel');
    const opts = (txt.match(/\b(\d+) min\b/g) || []).filter((x, i, a) => a.indexOf(x) === i);
    qa.expect(v === '15 min', `Default ${v}`);
    // Same choices as the dose Snooze dialog (SNOOZE_MINUTE_CHOICES in preferences/notificationPrefs.ts)
    qa.expect(opts.join(',') === '5 min,10 min,15 min,30 min', `Settings offers ${opts.join(', ')}; the dose Snooze dialog offers 5, 10, 15, 30 min`);
  });

  for (const [i, m] of [[30, 5], [31, 10], [32, 30]]) {
    await qa.check(`SET-${i}`, `Snooze duration ${m} min`, `Saved with message; dose Snooze dialog defaults to ${m} min`, async () => {
      await goAccount(page);
      await openCard(page, 'Notification Settings');
      await selectOption(page, 'Default Snooze Duration', `${m} min`);
      qa.expect(await hasText(page, `Default Snooze Duration: ${m} min`), 'No message');
      await goTabMain(page, 'Home');
      await tap(page, 'Pending Doses');
      await tap(page, 'Snooze', { exact: false });
      const ok = await hasText(page, `Snooze (${m} min)`);
      await tap(page, 'Cancel').catch(() => page.keyboard.press('Escape'));
      await page.keyboard.press('Escape');
      qa.expect(ok, `Snooze dialog does not default to ${m} min`);
    });
  }

  await qa.check('SET-33', 'Snooze duration survives a reload', '30 min after reload', async () => {
    await page.reload();
    await page.getByLabel('Notifications', { exact: true }).first().waitFor({ timeout: 60_000 });
    await settle(page, 1000);
    await goAccount(page);
    await openCard(page, 'Notification Settings');
    const v = await fieldValue(page, 'Default Snooze Duration');
    qa.expect(v === '30 min', `Shows ${v}`);
  });

  await qa.check('SET-34', 'Enable / Check Device Permissions (web)', 'A message says whether notifications are allowed', async () => {
    await tap(page, 'Enable / Check Device Permissions');
    await settle(page, 1500);
    const txt = await screenText(page);
    const msg = txt.includes('Device notification permissions are enabled.') ? 'enabled' : txt.includes('Notifications are disabled in system settings.') ? 'disabled' : null;
    qa.expect(msg, 'No message');
    return `Message: notifications ${msg}`;
  });

  // ---- Privacy & Backup
  await qa.check('SET-35', 'Privacy & Backup card', 'Privacy notes, Download backup, Restore, View Terms, Advanced & Demo Tools', async () => {
    await goAccount(page);
    await openCard(page, 'Privacy & Backup');
    const txt = await screenText(page);
    const need = ['Download Data Backup (JSON)', 'Restore from Backup (JSON)', 'View Terms and Conditions', 'Advanced & Demo Tools'];
    const miss = need.filter((x) => !txt.includes(x));
    qa.expect(miss.length === 0, `Missing ${miss.join(', ')}`);
  });

  await qa.check('SET-36', 'View Terms and Conditions', 'Terms dialog with the full text and Close', async () => {
    await tap(page, 'View Terms and Conditions');
    const txt = await screenText(page);
    qa.expect(/TERMS AND CONDITIONS/.test(txt) && txt.includes('Registered Medical Practitioner'), 'Terms text missing');
    await tap(page, 'Close');
    qa.expect(!(await hasText(page, /TERMS AND CONDITIONS/)), 'Did not close');
  });

  await qa.check('SET-37', 'Load sample data: Cancel', 'Confirm dialog closes, nothing added', async () => {
    await goTabMain(page, 'Meds & Care');
    const before = (await screenText(page)).match(/All Medicines\nDoses, schedules & reminders\n(\d+)/)?.[1];
    await goAccount(page);
    await openCard(page, 'Privacy & Backup');
    if (!(await hasText(page, 'Load sample data (last 6 months)', { exact: true }))) await tap(page, 'Advanced & Demo Tools');
    await tap(page, 'Load sample data (last 6 months)');
    qa.expect(await hasText(page, /It adds a new set each time/), 'No confirm text');
    await tap(page, 'Cancel');
    await goTabMain(page, 'Meds & Care');
    const after = (await screenText(page)).match(/All Medicines\nDoses, schedules & reminders\n(\d+)/)?.[1];
    qa.expect(before === after, `Medicines ${before} -> ${after}`);
  });

  await qa.check('SET-38', 'Read counts of the demo account', 'Counts recorded', async () => {
    shared.counts = await readCounts(page);
    return JSON.stringify(shared.counts);
  });

  await qa.check('SET-39', 'Download Data Backup on web', 'A .json file named alphamom-care-backup-<date>.json downloads; message shows the name', async () => {
    await goAccount(page);
    await openCard(page, 'Privacy & Backup');
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20_000 }), tap(page, 'Download Data Backup (JSON)')]);
    const name = dl.suggestedFilename();
    const p = `${TMP_DIR}/settings-backup.json`;
    await dl.saveAs(p);
    shared.backupPath = p;
    qa.expect(/^alphamom-care-backup-\d{4}-\d{2}-\d{2}\.json$/.test(name), `File name ${name}`);
    qa.expect(await hasText(page, `Backup downloaded as ${name}.`), 'No message');
    const j = JSON.parse(fs.readFileSync(p, 'utf8'));
    qa.expect(j.settings && j.settings.notificationPrefs && j.settings.dateFormat, 'Settings missing from the backup');
    return `${name}: medicines ${j.medicines?.length}, children ${j.children?.length}, periods ${j.periodCycles?.length}, settings snooze ${j.settings?.notificationPrefs?.snoozeMinutes}`;
  });

  await qa.check('SET-40', 'Backup file name uses the India date', `File dated ${todayIst()}`, async () => {
    const name = shared.backupPath && JSON.parse(fs.readFileSync(shared.backupPath, 'utf8')).exportedAt;
    const [dlName] = [fs.readdirSync(TMP_DIR).find((f) => f === 'settings-backup.json')];
    qa.expect(dlName, 'No backup');
    // exportedAt is UTC; the file name comes from new Date().toISOString()
    const utcDay = new Date().toISOString().slice(0, 10);
    qa.expect(utcDay === todayIst(), `File name day is the UTC day ${utcDay}, India day is ${todayIst()} (between 00:00 and 05:30 IST)`);
    return `exportedAt ${name}`;
  });

  await qa.check('SET-41', 'Restore: tap Restore with nothing chosen', 'Error "Please choose a .json backup file…"', async () => {
    await tap(page, 'Restore from Backup (JSON)');
    await tap(page, 'Restore', { exact: true });
    qa.expect(await hasText(page, /Please choose a \.json backup file/), 'No error');
  });

  await qa.check('SET-42', 'Restore: broken file', 'Error "This backup is incomplete or damaged", nothing restored', async () => {
    const p = writeTmp('broken.json', '{"schemaVersion":"1.0","medicines":[{"id":"x"');
    const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), tap(page, 'Choose .json Backup File')]);
    await fc.setFiles(p);
    await settle(page, 800);
    qa.expect(await hasText(page, 'broken.json', { exact: true }), 'File name not shown on the button');
    await tap(page, 'Restore', { exact: true });
    qa.expect(await hasText(page, /incomplete or damaged/), 'No error');
  });

  await qa.check('SET-43', 'Restore: JSON that is not a backup', 'Error "This file is not an AlphaMom Care backup."', async () => {
    const p = writeTmp('other.json', '{"hello":"world"}');
    const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), tap(page, /\.json/, { exact: false })]);
    await fc.setFiles(p);
    await settle(page, 800);
    await tap(page, 'Restore', { exact: true });
    qa.expect(await hasText(page, 'This file is not an AlphaMom Care backup.'), 'No error');
  });

  await qa.check('SET-44', 'Restore: empty file', 'Error that the file is empty', async () => {
    const p = writeTmp('empty.json', '');
    const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), tap(page, /\.json/, { exact: false })]);
    await fc.setFiles(p);
    await settle(page, 800);
    const txt = await screenText(page);
    qa.expect(/empty/i.test(txt), 'No empty-file error');
  });

  await qa.check('SET-45', 'Restore: pasted text that is not JSON', 'Error, nothing restored', async () => {
    await fill(page, 'Or Paste Full Backup JSON', 'not json at all');
    await tap(page, 'Restore', { exact: true });
    qa.expect(await hasText(page, /incomplete or damaged/), 'No error');
  });

  await qa.check('SET-46', 'Restore: Cancel', 'Dialog closes', async () => {
    await tap(page, 'Cancel');
    qa.expect(!(await hasText(page, 'Or Paste Full Backup JSON')), 'Still open');
  });

  await qa.check('SET-47', 'Restore the same backup into the same account', '"Everything in it was already here" (no duplicates); counts unchanged', async () => {
    await tap(page, 'Restore from Backup (JSON)');
    const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), tap(page, 'Choose .json Backup File')]);
    await fc.setFiles(shared.backupPath);
    await settle(page, 800);
    await tap(page, 'Restore', { exact: true });
    await settle(page, 2000);
    const txt = await screenText(page);
    const msg = txt.match(/Backup (restored|checked)[^\n]*/)?.[0] || '(no message)';
    const counts = await readCounts(page);
    const diff = Object.keys(shared.counts).filter((k) => String(shared.counts[k]) !== String(counts[k]));
    qa.expect(diff.length === 0, `Counts changed: ${diff.map((k) => `${k} ${shared.counts[k]}->${counts[k]}`).join(', ')}`);
    qa.expect(/already here/.test(msg), `Message: "${msg}" although nothing new was added`);
  });

  await qa.check('SET-48', 'Bell list in the demo account', 'Recorded for the alerts-off comparison', async () => {
    await goTabMain(page, 'Home');
    await page.getByLabel('Notifications', { exact: true }).last().click();
    await settle(page, 800);
    shared.bellText = await screenText(page);
    await tap(page, 'Close').catch(() => page.keyboard.press('Escape'));
    return shared.bellText.match(/Notifications \(\d+\)/)?.[0] || 'no count';
  });
});

test('settings: restore into a fresh account', async ({ page }) => {
  const qa = createAreaQA(page, 'settings');
  await register(page, { name: 'Rita Restore', mobile: '9876600022' });

  await qa.check('SET-50', 'Fresh account before restore', 'Empty: no medicines, no children', async () => {
    const c = await readCounts(page);
    qa.expect(c.children === 0 && (c.allMeds === null || c.allMeds === '0'), JSON.stringify(c));
    return JSON.stringify(c);
  });

  await qa.check('SET-51', 'Restore the demo backup from a file', '"Backup restored (…)" listing what was added', async () => {
    if (!shared.backupPath) throw new Error('No backup from the demo test');
    await goAccount(page);
    await openCard(page, 'Privacy & Backup');
    await tap(page, 'Restore from Backup (JSON)');
    const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), tap(page, 'Choose .json Backup File')]);
    await fc.setFiles(shared.backupPath);
    await settle(page, 800);
    await tap(page, 'Restore', { exact: true });
    await page.getByText(/Backup restored/).first().waitFor({ timeout: 60_000 });
    return (await screenText(page)).match(/Backup restored[^\n]*/)?.[0];
  });

  await qa.check('SET-52', 'Restored account matches the demo account', 'Same counts on Home, Meds & Care, Children, Period, Pregnancy', async () => {
    const c = await readCounts(page);
    const diff = Object.keys(shared.counts || {}).filter((k) => String(shared.counts[k]) !== String(c[k]));
    qa.expect(diff.length === 0, `Differs: ${diff.map((k) => `${k} ${shared.counts[k]} -> ${c[k]}`).join(', ')}`);
    return JSON.stringify(c);
  });

  await qa.check('SET-53', 'Restore keeps the name typed at sign-up', 'Account shows Rita Restore', async () => {
    await goAccount(page);
    qa.expect(await hasText(page, 'Rita Restore'), 'Name replaced by the backup');
  });

  await qa.check('SET-54', 'Restore brings back the settings', 'Snooze 30 min from the backup', async () => {
    await openCard(page, 'Notification Settings');
    const v = await fieldValue(page, 'Default Snooze Duration');
    qa.expect(v === '30 min', `Snooze ${v}`);
  });

  await qa.check('SET-55', 'Restored data in the notes and doctors lists', 'My Notes and Doctors show the backup entries', async () => {
    const j = JSON.parse(fs.readFileSync(shared.backupPath, 'utf8'));
    await goTabMain(page, 'Home');
    const txt = await screenText(page);
    const note = j.careNotes?.[0]?.title;
    return `Backup has ${j.careNotes?.length} notes, ${j.doctorContacts?.length} doctors; first note "${note}" on Home: ${note ? txt.includes(note) : 'n/a'}`;
  });
});

test('settings: restore keeps doses due earlier today', async ({ page }) => {
  const qa = createAreaQA(page, 'settings');
  await register(page, { name: 'Dina Doses', mobile: '9876600066' });
  await qa.check('SET-56', "Restore a backup whose doses due earlier today are not marked yet", "Today's Medicines shows every dose of today from the backup, the unmarked ones still pending", async () => {
    if (!shared.backupPath) throw new Error('No backup from the demo test');
    const j = JSON.parse(fs.readFileSync(shared.backupPath, 'utf8'));
    const today = todayIst();
    const now = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(11, 16);
    const active = new Set(j.medicines.filter((m) => m.status === 'active').map((m) => m.id));
    const todays = j.medicineDoses.filter((d) => d.scheduledDate === today && active.has(d.medicineId));
    // She has not marked this morning's doses yet: they are still pending in her backup
    let unmarked = 0;
    for (const d of todays) if (d.scheduledTime <= now && d.status === 'taken') { d.status = 'pending'; d.actionAt = null; unmarked++; }
    const p = writeTmp('unmarked-backup.json', JSON.stringify(j));
    await goAccount(page);
    await openCard(page, 'Privacy & Backup');
    await tap(page, 'Restore from Backup (JSON)');
    const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), tap(page, 'Choose .json Backup File')]);
    await fc.setFiles(p);
    await settle(page, 800);
    await tap(page, 'Restore', { exact: true });
    await page.getByText(/Backup restored/).first().waitFor({ timeout: 60_000 });
    await goTabMain(page, 'Meds & Care');
    const txt = await screenText(page);
    const shown = Number(txt.match(/Today's Medicines\nScheduled doses for today\n(\d+)/)?.[1]);
    qa.expect(unmarked > 0, `No dose due before ${now} today in the backup`);
    qa.expect(shown === todays.length, `Backup has ${todays.length} doses today (${unmarked} due before ${now} and not marked); Today's Medicines shows ${shown}: the unmarked ones are gone`);
    return `${shown} of ${todays.length}`;
  });
});

test('settings: app mode from Edit Profile', async ({ page }) => {
  const qa = createAreaQA(page, 'settings');
  await register(page, { name: 'Mala Mode', mobile: '9876600033' });
  const modes = [
    ['IVF Treatment', 'IVF Treatment'],
    ['IUI Treatment', 'IUI Treatment'],
    ['Embryo Transfer', 'Embryo Transfer'],
    ['Pregnancy Mode', 'Pregnancy Mode'],
    ['Child Care & Vaccination', 'Child Care & Vaccination'],
    ['Period & Fertility Tracking', 'Period & Fertility Tracking'],
  ];

  await qa.check('SET-60', 'Journey dropdown lists six journeys', 'Period & Fertility, IVF, IUI, Embryo Transfer, Pregnancy, Child Care', async () => {
    await goAccount(page);
    await tap(page, 'Edit');
    await tap(page, 'Select Your Current Journey');
    const txt = await screenText(page);
    await tap(page, 'Cancel');
    const miss = modes.map((m) => m[0]).filter((m) => !txt.includes(m));
    qa.expect(miss.length === 0, `Missing ${miss.join(', ')}`);
  });

  let i = 61;
  for (const [opt, badge] of modes) {
    await qa.check(`SET-${i++}`, `App mode: ${opt}`, `Account badge and Home strip show "${badge}"`, async () => {
      if (!(await hasText(page, 'Edit Profile'))) {
        await goAccount(page);
        await tap(page, 'Edit');
      }
      await selectOption(page, 'Select Your Current Journey', opt);
      await tap(page, 'Save');
      await settle(page, 800);
      const acct = await screenText(page);
      await goTabMain(page, 'Home');
      const home = await screenText(page);
      const homeMode = home.match(/Hello, [^\n]+\n([^\n]+)/)?.[1];
      await goAccount(page);
      qa.expect(acct.includes(badge), `Account badge: ${acct.match(/\*+\d{4}\n([^\n]+)/)?.[1]}`);
      qa.expect(homeMode && homeMode.startsWith(badge), `Home strip: ${homeMode}`);
      return `Home: ${homeMode}`;
    });
  }

  await qa.check('SET-67', 'Mode with an active pregnancy', 'Picking IVF shows the hint that the active pregnancy sets the mode; badge stays Pregnancy', async () => {
    await loadDemo(page);
    await goAccount(page);
    await tap(page, 'Edit');
    await selectOption(page, 'Select Your Current Journey', 'IVF Treatment');
    const hint = await hasText(page, /Your active records set the mode to/);
    await tap(page, 'Save');
    const txt = await screenText(page);
    qa.expect(hint, 'No hint');
    qa.expect(/Pregnancy Mode/.test(txt), `Badge: ${txt.match(/\*+\d{4}\n([^\n]+)/)?.[1]}`);
  });
});

test('settings: alerts off before demo data', async ({ page }) => {
  const qa = createAreaQA(page, 'settings');
  await register(page, { name: 'Nina Notify', mobile: '9876600044' });

  await qa.check('SET-70', 'Appointment and vaccination alerts off, then load demo data', 'Bell has no appointment or vaccine alerts', async () => {
    await goAccount(page);
    await openCard(page, 'Notification Settings');
    for (const l of ['Appointment Reminders', 'Vaccination Reminders', 'Medicine Dose Alarms']) {
      const sw = page.locator('div').filter({ has: page.getByText(l, { exact: true }) }).filter({ has: page.locator('input[type="checkbox"], [role="switch"]') }).last().locator('input[type="checkbox"], [role="switch"]').first();
      await sw.click({ force: true });
      await settle(page, 300);
    }
    await loadDemo(page);
    await goTabMain(page, 'Home');
    await page.getByLabel('Notifications', { exact: true }).last().click();
    await settle(page, 800);
    const txt = await screenText(page);
    await tap(page, 'Close').catch(() => page.keyboard.press('Escape'));
    const appt = (txt.match(/^APPOINTMENT$/gm) || []).length;
    const vax = (txt.match(/^VACCIN\w*$/gm) || []).length;
    const med = (txt.match(/^MEDICINE$/gm) || []).length;
    qa.expect(appt + vax + med === 0, `Bell still shows ${appt} appointment, ${vax} vaccine, ${med} medicine alerts`);
    return `${txt.match(/Notifications \(\d+\)/)?.[0] || 'Notifications (0)'}; demo account with alerts on: ${shared.bellText?.match(/Notifications \(\d+\)/)?.[0]}`;
  });
});

test('settings: backup file name just after midnight in India', async ({ page }) => {
  const qa = createAreaQA(page, 'settings');
  // 01:00 in India on the 22nd is still the 21st in UTC
  await page.clock.setFixedTime(new Date('2026-12-21T19:30:00Z'));
  await register(page, { name: 'Usha Utc', mobile: '9876600055' });
  await qa.check('SET-80', 'Backup at 01:00 India time', 'File named with the India date (2026-12-22)', async () => {
    await goAccount(page);
    await openCard(page, 'Privacy & Backup');
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20_000 }), tap(page, 'Download Data Backup (JSON)')]);
    const name = dl.suggestedFilename();
    const homeDate = await (async () => { await goTabMain(page, 'Home'); return (await screenText(page)).match(/\b\d{2}-\d{2}-\d{4}\b/)?.[0]; })();
    qa.expect(name.includes('2026-12-22'), `File ${name} while Home shows today as ${homeDate}`);
    return name;
  });
});
