// My Notes, Health Vitals, Doctors & Clinics, Your Pharmacy, Add Family (coming soon), and the
// breadcrumb / Back of each sub page back to where it was opened (Home, Meds & Care).
import { test } from '@playwright/test';
import {
  cancelDialog,
  createQA,
  register,
  goTab,
  tap,
  fill,
  settle,
  screenText,
  hasText,
  todayIst,
  dismissTour,
  pickQuickDateField,
  fillStepper,
} from '../lib/qa.mjs';
import { userDb, fmtDate, addDaysIso, trackOpenedUrls, openedUrls, clearOpened } from '../lib/home-helpers.mjs';
import { createMergedQA } from '../lib/home-helpers.mjs';

const TODAY = todayIst();

async function back(page) {
  const b = page.getByLabel('Back', { exact: true }).filter({ visible: true });
  if (await b.count()) {
    await b.last().click();
    await settle(page, 500);
  }
}

async function homeTop(page) {
  await dismissTour(page);
  await goTab(page, 'Home');
  for (let i = 0; i < 3; i++) {
    const b = page.getByLabel('Back', { exact: true }).filter({ visible: true });
    if ((await b.count()) === 0) break;
    await b.last().click();
    await settle(page, 400);
  }
}

/** Home's shortcut cards may use the short names ("Doctors", "Pharmacy"). */
const HOME_CARD = { 'Doctors & Clinics': /^(Doctors & Clinics|Doctors)$/, 'Your Pharmacy': /^(Your Pharmacy|Pharmacy)$/ };

async function openFromHome(page, card) {
  await homeTop(page);
  const c = page.getByText(HOME_CARD[card] || card, { exact: true }).filter({ visible: true }).first();
  await c.scrollIntoViewIfNeeded();
  await c.click();
  await settle(page, 700);
  await dismissTour(page);
}

/** Edit (0) or Delete (1) button next to a doctor's name (labelled "Edit Dr. Name"). */
function docIcon(page, name, idx) {
  return page.getByLabel(`${idx === 0 ? 'Edit' : 'Delete'} ${name}`, { exact: true }).filter({ visible: true }).first();
}

/** The card (white box) holding `text` on a list page. */
function cardOf(page, text) {
  return page
    .getByText(text, { exact: true })
    .filter({ visible: true })
    .first()
    .locator('xpath=ancestor::div[.//*[normalize-space(text())="Edit" or normalize-space(text())="Delete"] or .//*[@aria-label]][1]');
}

/** Clicks the Edit / Delete button inside the card that holds `text`. */
async function cardButton(page, text, button) {
  const holder = page.locator('div').filter({ has: page.getByText(text, { exact: true }) }).filter({ has: page.getByText(button, { exact: true }) }).last();
  await holder.getByText(button, { exact: true }).first().click();
  await settle(page, 400);
}

/** Fills the vitals form: weight, blood pressure "top/bottom" (two steppers) and sugar. */
async function fillVitals(page, { w, bp, s }) {
  if (w !== undefined) await fillStepper(page, 'vitals-weight', w);
  if (bp !== undefined) {
    const [top = '', bottom = ''] = bp.split('/');
    await fillStepper(page, 'vitals-bp-top', top);
    await fillStepper(page, 'vitals-bp-bottom', bottom);
  }
  if (s !== undefined) await fillStepper(page, 'vitals-sugar', s);
}

async function chipActive(page, label) {
  // active chips are deep teal with white bold text
  const el = page.getByText(label, { exact: true }).filter({ visible: true }).last();
  return el.evaluate((n) => getComputedStyle(n).color === 'rgb(255, 255, 255)');
}

// --------------------------------------------------------------------------------------------
test('contacts: notes and vitals', async ({ page }) => {
  test.setTimeout(20 * 60_000);
  const qa = createMergedQA(page, 'contacts', { reset: true });
  await register(page, { name: 'Notes Mom' });

  await qa.check('CON-01', 'My Notes opens from Home', 'Breadcrumb "Home > My Notes", "+ Add Note", chips All / Period / Moods / For Dr Next Visit / General, empty state', async () => {
    await openFromHome(page, 'My Notes');
    const txt = await screenText(page);
    for (const s of ['My Notes', '+ Add Note', 'All', 'Period', 'Moods', 'For Dr Next Visit', 'General', 'No notes yet']) qa.expect(txt.includes(s), `"${s}" missing`);
    qa.expect(await chipActive(page, 'All'), '"All" chip not active');
  });

  await qa.check('CON-02', 'Save a note with no details', '"Please enter note details." and nothing saved', async () => {
    await tap(page, '+ Add Note');
    await tap(page, 'Save');
    const txt = await screenText(page);
    const db = await userDb(page);
    qa.expect(txt.includes('Please enter note details.'), 'No error');
    qa.expect((db.careNotes || []).length === 0, 'Saved anyway');
  });

  await qa.check('CON-03', 'Note details of only spaces', 'Treated as empty', async () => {
    await fill(page, 'Note Details *', '     ');
    await tap(page, 'Save');
    const db = await userDb(page);
    qa.expect((db.careNotes || []).length === 0, 'Saved a blank note');
  });

  await qa.check('CON-04', 'Add form defaults', 'Category Period selected, date today, mood chips shown', async () => {
    const txt = await screenText(page);
    // The date is the "Today" chip (the typed box only shows for another day)
    const today = await page.locator('[data-testid="note-date-today"]').filter({ visible: true }).last().evaluate((el) => el.getAttribute('aria-selected'));
    qa.expect(today === 'true', `Today chip selected: ${today}`);
    qa.expect(txt.includes('How are you feeling?'), 'Mood chips not shown for Period');
    for (const m of ['Calm', 'Happy', 'Tired', 'Anxious', 'Irritable', 'Emotional']) qa.expect(txt.includes(m), `Mood "${m}" missing`);
  });

  await qa.check('CON-05', 'Mood chips toggle', 'Each mood selects alone; tapping again clears', async () => {
    const bad = [];
    for (const m of ['Calm', 'Happy', 'Tired', 'Anxious', 'Irritable', 'Emotional']) {
      await tap(page, m);
      if (!(await chipActive(page, m))) bad.push(`${m} not selected`);
      await tap(page, m);
      if (await chipActive(page, m)) bad.push(`${m} not cleared`);
    }
    qa.expect(bad.length === 0, bad.join('; '));
  });

  await qa.check('CON-06', 'Mood chips per category', 'Shown for Period and Moods, hidden for For Dr Next Visit and General', async () => {
    const res = {};
    for (const c of ['Moods', 'For Dr Next Visit', 'General', 'Period']) {
      await page.getByText(c, { exact: true }).filter({ visible: true }).last().click();
      await settle(page, 200);
      res[c] = await hasText(page, 'How are you feeling?', { exact: true });
    }
    qa.expect(res.Moods && res.Period && !res['For Dr Next Visit'] && !res.General, JSON.stringify(res));
  });

  await qa.check('CON-07', 'Save a Period note with title and mood', 'Card shows Period badge, today\'s date, title, "Anxious", details', async () => {
    await tap(page, 'Anxious');
    await fill(page, 'Title (Optional)', 'Cramps day 1');
    await fill(page, 'Note Details *', 'Heavy flow in the morning');
    await tap(page, 'Save');
    await settle(page, 600);
    const txt = await screenText(page);
    for (const s of ['Cramps day 1', 'Anxious', 'Heavy flow in the morning', fmtDate(TODAY)]) qa.expect(txt.includes(s), `"${s}" missing`);
    const db = await userDb(page);
    const n = db.careNotes[0];
    qa.expect(n.category === 'period' && n.moodTag === 'anxious', `Stored ${JSON.stringify(n)}`);
  });

  await qa.check('CON-08', 'Note without a title', 'Saved; card has no empty title line', async () => {
    await tap(page, '+ Add Note');
    await page.getByText('General', { exact: true }).filter({ visible: true }).last().click();
    await fill(page, 'Note Details *', 'Untitled general note');
    await tap(page, 'Save');
    await settle(page, 600);
    const db = await userDb(page);
    qa.expect(db.careNotes.some((n) => n.content === 'Untitled general note' && n.title === ''), 'Not saved');
  });

  const cats = [
    ['Moods', 'mood', 'Mood note'],
    ['For Dr Next Visit', 'doctor_visit', 'Ask about iron dose'],
  ];
  for (const [i, [label, key, body]] of cats.entries()) {
    await qa.check(`CON-${String(9 + i).padStart(2, '0')}`, `Save a "${label}" note`, `Stored with category ${key}`, async () => {
      await tap(page, '+ Add Note');
      await page.getByText(label, { exact: true }).filter({ visible: true }).last().click();
      await fill(page, 'Note Details *', body);
      await tap(page, 'Save');
      await settle(page, 600);
      const db = await userDb(page);
      qa.expect(db.careNotes.some((n) => n.content === body && n.category === key), 'Wrong category');
    });
  }

  await qa.check('CON-11', 'Category filter chips', 'Each chip shows only its notes; All shows every note', async () => {
    const want = { Period: 'Heavy flow in the morning', Moods: 'Mood note', 'For Dr Next Visit': 'Ask about iron dose', General: 'Untitled general note' };
    const bad = [];
    for (const [chip, body] of Object.entries(want)) {
      await page.getByText(chip, { exact: true }).filter({ visible: true }).first().click();
      await settle(page, 300);
      const txt = await screenText(page);
      for (const [c2, b2] of Object.entries(want)) {
        if (c2 === chip && !txt.includes(b2)) bad.push(`${chip}: own note missing`);
        if (c2 !== chip && txt.includes(b2)) bad.push(`${chip}: shows ${c2} note`);
      }
    }
    await page.getByText('All', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 300);
    const all = await screenText(page);
    for (const b of Object.values(want)) if (!all.includes(b)) bad.push(`All: missing ${b}`);
    qa.expect(bad.length === 0, bad.join('; '));
  });

  await qa.check('CON-12', 'Add from a filtered list picks that category', 'With "Moods" chip on, + Add Note starts on Moods', async () => {
    await page.getByText('Moods', { exact: true }).filter({ visible: true }).first().click();
    await tap(page, '+ Add Note');
    const active = await chipActive(page, 'Moods');
    await tap(page, 'Cancel');
    await page.getByText('All', { exact: true }).filter({ visible: true }).first().click();
    qa.expect(active, 'Moods not preselected');
  });

  await qa.check('CON-13', 'Very long note (3000 chars)', 'Saved in full; text wraps inside the card', async () => {
    await tap(page, '+ Add Note');
    const long = 'Long note text. '.repeat(190);
    await fill(page, 'Note Details *', long);
    await tap(page, 'Save');
    await settle(page, 700);
    const db = await userDb(page);
    const n = db.careNotes.find((x) => x.content.startsWith('Long note text.'));
    qa.expect(n && n.content.length === long.trim().length, `Stored length ${n?.content.length}`);
    const over = await page.evaluate(() => [...document.querySelectorAll('div')].filter((el) => el.offsetParent && el.children.length === 0 && el.innerText.startsWith('Long note text.')).map((el) => el.getBoundingClientRect().right));
    qa.expect(over.every((r) => r <= 412), `Overflows to x=${over.join(',')}`);
  });

  await qa.check('CON-14', 'Edit a note', 'Form titled Edit with saved values; change title, category and mood; saved', async () => {
    await cardButton(page, 'Cramps day 1', 'Edit');
    const vals = await page.locator('input, textarea').evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => e.value));
    qa.expect(vals.includes('Cramps day 1') && vals.includes('Heavy flow in the morning'), `Prefill ${vals.join(' | ')}`);
    qa.expect(await chipActive(page, 'Anxious'), 'Mood not preselected');
    await page.getByText('Moods', { exact: true }).filter({ visible: true }).last().click();
    await tap(page, 'Calm');
    await fill(page, 'Title (Optional)', 'Cramps edited');
    await tap(page, 'Save');
    await settle(page, 600);
    const db = await userDb(page);
    const n = db.careNotes.find((x) => x.content === 'Heavy flow in the morning');
    qa.expect(n.title === 'Cramps edited' && n.category === 'mood' && n.moodTag === 'calm', `Stored ${JSON.stringify(n)}`);
    qa.expect(db.careNotes.filter((x) => x.content === 'Heavy flow in the morning').length === 1, 'Duplicated on edit');
  });

  await qa.check('CON-15', 'Change a mood note to General', 'Mood is dropped (General has no mood) and the card shows no mood', async () => {
    await cardButton(page, 'Cramps edited', 'Edit');
    await page.getByText('General', { exact: true }).filter({ visible: true }).last().click();
    await tap(page, 'Save');
    await settle(page, 600);
    const db = await userDb(page);
    const n = db.careNotes.find((x) => x.content === 'Heavy flow in the morning');
    const txt = await screenText(page);
    const i = txt.indexOf('Cramps edited');
    qa.expect(!n.moodTag && !txt.slice(i, i + 40).includes('Calm'), `General note keeps mood "${n.moodTag}" and shows it`);
  });

  await qa.check('CON-16', 'Note date in the future', 'A note can be dated ahead (e.g. for the next visit) or the picker blocks it; whichever, the card shows the stored date', async () => {
    await tap(page, '+ Add Note');
    const d = addDaysIso(TODAY, 10);
    const ok = await pickQuickDateField(page, 'note-date', 'Date', d);
    await fill(page, 'Note Details *', 'Future dated');
    await tap(page, 'Save');
    await settle(page, 600);
    const db = await userDb(page);
    const n = db.careNotes.find((x) => x.content === 'Future dated');
    return `Future date ${ok ? 'allowed' : 'blocked'}; stored ${n?.date}`;
  });

  await qa.check('CON-17', 'Notes order', 'Newest date first', async () => {
    const db = await userDb(page);
    const txt = await screenText(page);
    const dates = [...txt.matchAll(/\n(\d{2}-\d{2}-\d{4})\n/g)].map((m) => m[1].split('-').reverse().join('-'));
    qa.expect(JSON.stringify(dates) === JSON.stringify([...dates].sort().reverse()), `Order ${dates.join(', ')}`);
    return `${db.careNotes.length} notes`;
  });

  await qa.check('CON-18', 'Delete a note: confirm text and Cancel', 'Dialog asks to confirm deleting the note; Cancel keeps it', async () => {
    await cardButton(page, 'Untitled general note', 'Delete');
    const txt = await screenText(page);
    const i = txt.lastIndexOf('Confirm Delete');
    const msg = txt.slice(i, i + 80).replace(/\n+/g, ' | ');
    await tap(page, 'Cancel');
    const db = await userDb(page);
    qa.expect(db.careNotes.some((n) => n.content === 'Untitled general note'), 'Deleted on Cancel');
    qa.expect(!/Confirm Delete \| Delete \| Cancel/.test(msg), `Dialog reads "${msg}": the message is just "Delete", it does not say what is deleted`);
  });

  await qa.check('CON-19', 'Delete a note', 'Removed from list and storage', async () => {
    await cardButton(page, 'Untitled general note', 'Delete');
    await page.getByText('Delete', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 600);
    const db = await userDb(page);
    qa.expect(!db.careNotes.some((n) => n.content === 'Untitled general note') && !(await hasText(page, 'Untitled general note')), 'Still present');
  });

  qa.record('CON-20', 'Search notes', 'A search box filters notes', 'Blocked', 'My Notes has no search field (only category chips); nothing to test');

  await qa.check('CON-21', 'My Notes Back and breadcrumb', 'Back returns Home; breadcrumb "Home" returns Home', async () => {
    await back(page);
    qa.expect(await hasText(page, 'Care Calendar'), 'Back did not return Home');
    await openFromHome(page, 'My Notes');
    await page.getByText('Home', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 500);
    qa.expect(await hasText(page, 'Care Calendar'), 'Breadcrumb did not return Home');
  });

  // ---- Health Vitals ----
  await qa.check('CON-30', 'Health Vitals opens from Home', 'Breadcrumb "Home > Health Vitals", "+ Add Health Record", empty state', async () => {
    await openFromHome(page, 'Health Vitals');
    const txt = await screenText(page);
    for (const s of ['Health Vitals', '+ Add Health Record', 'No readings yet']) qa.expect(txt.includes(s), `"${s}" missing`);
  });

  await qa.check('CON-31', 'Save an empty vitals record', '"Enter at least one measurement or note." and nothing saved', async () => {
    await tap(page, '+ Add Health Record');
    await tap(page, 'Save');
    const txt = await screenText(page);
    const db = await userDb(page);
    qa.expect(txt.includes('Enter at least one measurement or note.'), 'No error');
    qa.expect((db.motherHealthRecords || []).length === 0, 'Saved');
  });

  await qa.check('CON-32', 'Vitals date cannot be in the future', 'Tomorrow is disabled in the picker', async () => {
    const ok = await pickQuickDateField(page, 'vitals-date', 'Date', addDaysIso(TODAY, 1));
    qa.expect(!ok, 'Future date accepted');
  });

  await qa.check('CON-33', 'Save every vitals field', 'Saved; card shows date, weight, BP, sugar and notes', async () => {
    // The "Today" chip puts the date back after the calendar test above
    await page.locator('[data-testid="vitals-date-today"]').filter({ visible: true }).last().click();
    await fillVitals(page, { w: '62.5', bp: '118/76', s: '95' });
    await tap(page, 'Notes'); // opens the closed Notes section
    await fill(page, 'Notes', 'Fasting reading');
    await tap(page, 'Save');
    await settle(page, 600);
    const txt = await screenText(page);
    for (const s of ['62.5', '118/76', '95', 'Fasting reading', fmtDate(TODAY)]) qa.expect(txt.includes(s), `"${s}" missing`);
  });

  await qa.check('CON-34', 'Vitals card labels', 'Card labels read "Weight (kg): 62.5 • Blood Pressure: 118/76 • Blood Sugar (mg/dL): 95" (no form hint text)', async () => {
    const txt = await screenText(page);
    const line = txt.split('\n').find((l) => l.includes('62.5')) || '';
    qa.expect(!line.includes('(e.g.,'), `Card reads "${line}"`);
  });

  const extremes = [
    ['CON-35', 'Weight 999 kg', { w: '999' }],
    ['CON-36', 'Weight -5', { w: '-5' }],
    ['CON-37', 'Weight "abc"', { w: 'abc' }],
    ['CON-38', 'Blood pressure "hello"', { bp: 'hello' }],
    ['CON-39', 'Blood pressure 400/300', { bp: '400/300' }],
    ['CON-40', 'Blood sugar 5000', { s: '5000' }],
  ];
  for (const [id, title, v] of extremes) {
    await qa.check(id, `Impossible vitals: ${title}`, 'Refused with a message; nothing saved', async () => {
      const before = ((await userDb(page)).motherHealthRecords || []).length;
      await tap(page, '+ Add Health Record');
      // The boxes take digits only, so "abc" / "hello" arrive empty and the save is refused as empty
      await fillVitals(page, { w: v.w || '', bp: v.bp || '', s: v.s || '' });
      await tap(page, 'Save');
      await settle(page, 500);
      const after = ((await userDb(page)).motherHealthRecords || []).length;
      if (await hasText(page, 'Cancel', { exact: true })) await tap(page, 'Cancel');
      qa.expect(after === before, `Saved as a record (${after - before} new)`);
    });
  }

  await qa.check('CON-41', 'Reopen the form after Cancel', 'Form opens empty, not with the cancelled values', async () => {
    await tap(page, '+ Add Health Record');
    await fillStepper(page, 'vitals-weight', '70');
    await tap(page, 'Cancel');
    await tap(page, '+ Add Health Record');
    const vals = await page.locator('input, textarea').evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => e.value));
    await tap(page, 'Cancel');
    qa.expect(!vals.includes('70'), `Reopened with ${vals.filter(Boolean).join(' | ')}`);
  });

  await qa.check('CON-42', 'Edit a vitals record', 'Each record has an Edit action to correct a value', async () => {
    const txt = await screenText(page);
    const i = txt.indexOf('Fasting reading');
    const block = txt.slice(Math.max(0, i - 200), i + 50);
    qa.expect(/Edit/.test(block), 'Only Delete is offered; a mistyped value cannot be corrected');
    // Edit opens the record filled in; a changed value is stored on the same record
    const before = (await userDb(page)).motherHealthRecords;
    await page.getByText('Edit', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 500);
    const vals = await page.locator('input, textarea').evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => e.value));
    qa.expect(vals.includes('62.5') && vals.includes('118') && vals.includes('76'), `Edit form opened with ${vals.filter(Boolean).join(' | ')}`);
    await fillStepper(page, 'vitals-weight', '63');
    await tap(page, 'Save');
    await settle(page, 600);
    const after = (await userDb(page)).motherHealthRecords;
    const rec = after.find((r) => r.notes === 'Fasting reading');
    qa.expect(after.length === before.length && rec?.weightKg === '63', `Records ${before.length} → ${after.length}, weight "${rec?.weightKg}"`);
    return 'Edit opens filled; weight 62.5 → 63 on the same record';
  });

  await qa.check('CON-43', 'Delete a vitals record', 'Confirm then removed', async () => {
    const before = (await userDb(page)).motherHealthRecords.length;
    await page.getByText('Delete', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 400);
    await page.getByText('Delete', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 600);
    const after = (await userDb(page)).motherHealthRecords.length;
    qa.expect(after === before - 1, `${before} → ${after}`);
  });

  await qa.check('CON-44', 'Health Vitals Back', 'Returns Home', async () => {
    await back(page);
    qa.expect(await hasText(page, 'Care Calendar'), 'Not Home');
  });
});

// --------------------------------------------------------------------------------------------
test('contacts: doctors, pharmacy, family', async ({ page }) => {
  test.setTimeout(20 * 60_000);
  const qa = createMergedQA(page, 'contacts');
  await trackOpenedUrls(page);
  await register(page, { name: 'Contacts Mom' });

  await qa.check('CON-50', 'Doctors & Clinics opens from Home', 'Breadcrumb "Home > Doctors & Clinics", "+ Add Doctor", empty state', async () => {
    await openFromHome(page, 'Doctors & Clinics');
    const txt = await screenText(page);
    for (const s of ['Doctors & Clinics', '+ Add Doctor', 'No doctors saved yet']) qa.expect(txt.includes(s), `"${s}" missing`);
    const crumbs = txt.slice(0, txt.indexOf('+ Add Doctor'));
    qa.expect(crumbs.includes('Home'), 'Breadcrumb does not start at Home');
  });

  await qa.check('CON-51', 'Save a doctor with no name', '"Doctor name is required." and nothing saved', async () => {
    await tap(page, '+ Add Doctor');
    await tap(page, 'Save');
    const txt = await screenText(page);
    const db = await userDb(page);
    qa.expect(txt.includes('Doctor name is required.') && (db.doctorContacts || []).length === 0, 'No error or saved');
  });

  await qa.check('CON-52', 'Save a doctor with every field', 'Card: Dr. name, specialty, clinic, address, notes, email; Call / WhatsApp / Open Maps buttons', async () => {
    await fill(page, 'Doctor Name *', 'Kavita Rao');
    // Specialty is a one-tap chip (testIDs render as data-testid on web); shown as "Gynaecologist"
    await page.getByTestId('doc-spec-Gynecologist').filter({ visible: true }).last().click();
    await fill(page, 'Clinic or Hospital Name', 'Rao Clinic');
    await fill(page, 'Phone Number (Tap to Call)', '9876543210');
    await fill(page, 'WhatsApp', '');
    await fill(page, 'Email', 'kavita@example.com');
    await fill(page, 'Address', 'MG Road, Pune');
    await fill(page, 'Notes', 'Mon-Sat 10-1');
    await tap(page, 'Save');
    await settle(page, 600);
    const txt = await screenText(page);
    const missing = ['Dr. Kavita Rao', 'Gynaecologist', 'Rao Clinic', 'MG Road, Pune', 'Mon-Sat 10-1', 'Call', 'WhatsApp', 'Open Maps'].filter((s) => !txt.includes(s));
    qa.expect(missing.length === 0, `Missing: ${missing.join(', ')}`);
    qa.expect(txt.includes('kavita@example.com'), 'Saved email is not shown anywhere on the card');
  });

  await qa.check('CON-53', 'Call button', 'Opens tel:9876543210', async () => {
    await clearOpened(page);
    await tap(page, 'Call');
    const urls = await openedUrls(page);
    qa.expect(urls.includes('tel:9876543210'), `Opened ${JSON.stringify(urls)}`);
  });

  await qa.check('CON-54', 'WhatsApp button falls back to the phone number', 'Opens https://wa.me/919876543210', async () => {
    await clearOpened(page);
    await tap(page, 'WhatsApp');
    const urls = await openedUrls(page);
    qa.expect(urls.includes('https://wa.me/919876543210'), `Opened ${JSON.stringify(urls)}`);
  });

  await qa.check('CON-55', 'Open Maps button', 'Opens Google Maps searching "Rao Clinic, MG Road, Pune"', async () => {
    await clearOpened(page);
    await tap(page, 'Open Maps');
    const urls = await openedUrls(page);
    qa.expect(urls.some((u) => u.startsWith('https://www.google.com/maps/search/') && decodeURIComponent(u).includes('Rao Clinic, MG Road, Pune')), `Opened ${JSON.stringify(urls)}`);
  });

  await qa.check('CON-56', 'Edit a doctor', 'Form "Edit Doctor" prefilled; WhatsApp "+91 98220 11223" saved; WhatsApp opens wa.me/919822011223', async () => {
    await docIcon(page, 'Dr. Kavita Rao', 0).click();
    await settle(page, 600);
    qa.expect(await hasText(page, 'Edit Doctor', { exact: true }), 'Edit form not open');
    const vals = await page.locator('input, textarea').evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => e.value));
    qa.expect(vals.includes('Kavita Rao') && vals.includes('9876543210'), `Prefill ${vals.join(' | ')}`);
    await fill(page, 'WhatsApp', '+91 98220 11223');
    await tap(page, 'Save');
    await settle(page, 600);
    await clearOpened(page);
    await tap(page, 'WhatsApp');
    const urls = await openedUrls(page);
    qa.expect(urls.includes('https://wa.me/919822011223'), `Opened ${JSON.stringify(urls)}`);
    const db = await userDb(page);
    qa.expect(db.doctorContacts.length === 1, `${db.doctorContacts.length} doctors after edit`);
  });

  await qa.check('CON-57', 'Phone number that is not a number', '"call me" is refused as a phone number', async () => {
    await tap(page, '+ Add Doctor');
    await fill(page, 'Doctor Name *', 'Bad Phone');
    await fill(page, 'Phone Number (Tap to Call)', 'call me');
    await tap(page, 'Save');
    await settle(page, 600);
    const db = await userDb(page);
    const d = db.doctorContacts.find((x) => x.doctorName === 'Bad Phone');
    if (await hasText(page, 'Edit Doctor', { exact: true }) || (await hasText(page, 'Add Doctor', { exact: true }))) await tap(page, 'Cancel').catch(() => {});
    qa.expect(!d, `Saved with phone "${d?.phone}"; Call would open tel:${d?.phone}`);
  });

  await qa.check('CON-58', 'Email that is not an email', '"not-an-email" is refused', async () => {
    await tap(page, '+ Add Doctor');
    await fill(page, 'Doctor Name *', 'Bad Email');
    await fill(page, 'Email', 'not-an-email');
    await tap(page, 'Save');
    await settle(page, 600);
    const db = await userDb(page);
    const d = db.doctorContacts.find((x) => x.doctorName === 'Bad Email');
    qa.expect(!d, `Saved with email "${d?.email}"`);
  });

  await qa.check('CON-59', 'Doctor with no phone or address', 'No Call / WhatsApp / Open Maps buttons on that card', async () => {
    // The previous check leaves its refused form (bad email) open: close it first
    if (await hasText(page, 'Add Doctor', { exact: true })) await cancelDialog(page);
    await tap(page, '+ Add Doctor').catch(() => {});
    if (!(await hasText(page, 'Doctor Name *', { exact: true }))) await tap(page, '+ Add Doctor');
    await fill(page, 'Doctor Name *', 'Aaron Plain');
    await tap(page, 'Save');
    await settle(page, 600);
    const card = page.getByText('Dr. Aaron Plain', { exact: true }).filter({ visible: true }).first().locator('xpath=../../..');
    const t = await card.innerText();
    qa.expect(!/Call|WhatsApp|Open Maps/.test(t), `Card shows: ${t.replace(/\n/g, ' | ')}`);
  });

  await qa.check('CON-60', 'Doctors sorted by name', 'A to Z', async () => {
    const txt = await screenText(page);
    const names = [...txt.matchAll(/\nDr\. ([^\n]+)/g)].map((m) => m[1]);
    qa.expect(JSON.stringify(names) === JSON.stringify([...names].sort((a, b) => a.localeCompare(b))), `Order ${names.join(', ')}`);
  });

  await qa.check('CON-61', 'Very long doctor name', 'Card text wraps; edit and delete icons stay on screen', async () => {
    await tap(page, '+ Add Doctor');
    await fill(page, 'Doctor Name *', 'Z'.repeat(120));
    await tap(page, 'Save');
    await settle(page, 600);
    const r = await page.evaluate(() => [...document.querySelectorAll('div')].filter((el) => el.offsetParent && el.children.length === 0 && el.innerText.startsWith('Dr. ZZZZ')).map((el) => el.getBoundingClientRect().right));
    qa.expect(r.every((x) => x <= 412), `Name runs to x=${r.join(',')}`);
  });

  await qa.check('CON-62', 'Delete a doctor', 'Confirm, then removed', async () => {
    const before = (await userDb(page)).doctorContacts.length;
    await docIcon(page, 'Dr. Aaron Plain', 1).click();
    await settle(page, 400);
    await page.getByText('Delete', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 600);
    const db = await userDb(page);
    qa.expect(db.doctorContacts.length === before - 1 && !db.doctorContacts.some((d) => d.doctorName === 'Aaron Plain'), `${before} → ${db.doctorContacts.length}`);
  });

  qa.record('CON-63', 'Search doctors', 'A search box filters doctors', 'Blocked', 'Doctors & Clinics has no search field; nothing to test');

  await qa.check('CON-64', 'Doctors Back returns Home', 'Home shown', async () => {
    await back(page);
    qa.expect(await hasText(page, 'Care Calendar'), 'Not Home');
  });

  await qa.check('CON-65', 'Doctors & Clinics from Meds & Care', 'Breadcrumb "Meds & Care > Doctors & Clinics"; Back returns to Meds & Care', async () => {
    await dismissTour(page);
    await goTab(page, 'Meds & Care');
    await dismissTour(page);
    await tap(page, 'Care');
    await tap(page, 'Doctors & Clinics');
    await settle(page, 600);
    const txt = await screenText(page);
    const crumbs = txt.slice(0, txt.indexOf('+ Add Doctor'));
    qa.expect(crumbs.includes('Meds & Care'), `Breadcrumb: ${crumbs.replace(/\n+/g, ' | ').slice(-120)}`);
    await back(page);
    qa.expect(await hasText(page, 'Doctor Appointments'), 'Back did not return to Meds & Care > Care');
  });

  // ---- Pharmacy ----
  // Her own pharmacy, saved on the phone: empty on a new account (no built-in store)
  await qa.check('CON-70', 'Your Pharmacy opens from Home, empty', 'Breadcrumb "Home > Your Pharmacy", "Add your pharmacy" and "+ Add Pharmacy"; no built-in store', async () => {
    await openFromHome(page, 'Your Pharmacy');
    const txt = await screenText(page);
    for (const s of ['Your Pharmacy', 'Add your pharmacy', '+ Add Pharmacy']) qa.expect(txt.includes(s), `"${s}" missing`);
    qa.expect(!/Saksham|Nagpur/.test(txt), 'Built-in store still shown');
  });

  await qa.check('CON-71', 'Add a pharmacy', 'Name and phone needed; saved store shows name, phone, email and address', async () => {
    await tap(page, '+ Add Pharmacy');
    await tap(page, 'Save');
    qa.expect(await hasText(page, 'Please enter the pharmacy name.', { exact: true }), 'Empty form saved');
    await fill(page, 'Pharmacy name *', 'Asha Medicals');
    await fill(page, 'Phone number *', '+91 98765 43210');
    await fill(page, 'Email', 'asha.medicals@example.com');
    await fill(page, 'Address', '12 FC Road, Pune');
    await tap(page, 'Save');
    await settle(page, 600);
    const txt = await screenText(page);
    for (const s of ['Asha Medicals', '+91 98765 43210', 'asha.medicals@example.com', '12 FC Road, Pune']) qa.expect(txt.includes(s), `"${s}" missing`);
  });

  await qa.check('CON-72', 'Pharmacy actions show once each', 'One Call Now, one WhatsApp, one Open Maps', async () => {
    for (const s of ['Call Now', 'WhatsApp', 'Open Maps']) {
      const n = await page.getByText(s, { exact: true }).filter({ visible: true }).count();
      qa.expect(n === 1, `"${s}" shown ${n} times`);
    }
  });

  await qa.check('CON-73', 'Pharmacy Call Now and WhatsApp', 'tel:+919876543210; wa.me/919876543210 with "Hello Asha Medicals"', async () => {
    await clearOpened(page);
    await tap(page, 'Call Now');
    await page.getByText('WhatsApp', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 300);
    const urls = await openedUrls(page);
    qa.expect(urls[0] === 'tel:+919876543210', `Opened ${JSON.stringify(urls)}`);
    qa.expect((urls[1] || '').startsWith('https://wa.me/919876543210?text=') && decodeURIComponent(urls[1]).includes('Hello Asha Medicals'), `Opened ${JSON.stringify(urls)}`);
  });

  await qa.check('CON-74', 'Pharmacy email and Maps', 'mailto link; Open Maps asks first, Cancel opens nothing, confirm opens Google Maps', async () => {
    await clearOpened(page);
    await tap(page, 'asha.medicals@example.com');
    qa.expect((await openedUrls(page)).includes('mailto:asha.medicals@example.com'), 'No mailto');
    await clearOpened(page);
    await tap(page, 'Open Maps');
    qa.expect(await hasText(page, 'Open in Google Maps', { exact: true }), 'No confirm dialog');
    await tap(page, 'Cancel');
    qa.expect((await openedUrls(page)).length === 0, 'Opened on Cancel');
    await tap(page, 'Open Maps', { nth: 'first' });
    await settle(page, 400);
    await page.getByText('Open Maps', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 400);
    const urls = await openedUrls(page);
    qa.expect(urls.some((u) => u.includes('google.com/maps') && decodeURIComponent(u).includes('Asha Medicals')), `Opened ${JSON.stringify(urls)}`);
  });

  await qa.check('CON-75', 'Edit and delete the pharmacy', 'Edit changes the name; Delete asks, then the empty state is back', async () => {
    await page.getByTestId('pharmacy-edit').filter({ visible: true }).first().click();
    await settle(page, 500);
    await fill(page, 'Pharmacy name *', 'Asha Medical Store');
    await tap(page, 'Save');
    await settle(page, 500);
    qa.expect(await hasText(page, 'Asha Medical Store', { exact: true }), 'Name not changed');
    await page.getByTestId('pharmacy-delete').filter({ visible: true }).first().click();
    await settle(page, 400);
    await page.getByText('Delete', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 500);
    qa.expect(await hasText(page, 'Add your pharmacy', { exact: true }), 'Empty state not back');
    // Add it back for the next checks
    await tap(page, '+ Add Pharmacy');
    await fill(page, 'Pharmacy name *', 'Asha Medicals');
    await fill(page, 'Phone number *', '9876543210');
    await tap(page, 'Save');
    await settle(page, 500);
  });

  await qa.check('CON-76', 'Pharmacy from Meds & Care', 'Breadcrumb "Meds & Care > Your Pharmacy"; Back returns to Meds & Care', async () => {
    await back(page);
    await dismissTour(page);
    await goTab(page, 'Meds & Care');
    await dismissTour(page);
    await tap(page, 'Care');
    await tap(page, 'Your Pharmacy');
    await settle(page, 600);
    const txt = await screenText(page);
    const crumbs = txt.slice(0, txt.indexOf('Asha Medicals'));
    qa.expect(crumbs.includes('Meds & Care'), `Breadcrumb ${crumbs.replace(/\n+/g, ' | ').slice(-100)}`);
    await back(page);
    qa.expect(await hasText(page, 'Doctor Appointments'), 'Back did not return to Meds & Care');
  });

  await qa.check('CON-77', 'Pharmacy breadcrumb from Home', 'Tapping "Home" in the breadcrumb returns Home', async () => {
    await openFromHome(page, 'Your Pharmacy');
    await page.getByText('Home', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 500);
    qa.expect(await hasText(page, 'Care Calendar'), 'Not Home');
  });

  // ---- Add Family ----
  await qa.check('CON-80', 'Add Family on Home is inert', 'Shows "Family sharing is coming soon"; closing it stays on Home; nothing saved', async () => {
    await homeTop(page);
    const card = page.getByText('Add Family', { exact: true }).filter({ visible: true }).first();
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await settle(page, 500);
    const txt = await screenText(page);
    qa.expect(txt.includes('Family sharing is coming soon'), 'No coming-soon message');
    await page.getByText(/^(OK|Close|Got it)$/).filter({ visible: true }).last().click();
    await settle(page, 400);
    qa.expect(await hasText(page, 'Care Calendar') && !(await hasText(page, 'Family sharing is coming soon')), 'Did not stay on Home');
    const db = await userDb(page);
    qa.expect(!(db.familyMembers || []).length, 'Family member stored');
  });

  await qa.check('CON-81', 'Authorized Family Members on Meds & Care is inert', 'Same coming-soon message; stays on Meds & Care', async () => {
    await dismissTour(page);
    await goTab(page, 'Meds & Care');
    await dismissTour(page);
    await back(page);
    await tap(page, 'Medicines');
    await tap(page, 'Authorized Family Members');
    const txt = await screenText(page);
    qa.expect(txt.includes('Family sharing is coming soon'), 'No coming-soon message');
    await page.getByText(/^(OK|Close|Got it)$/).filter({ visible: true }).last().click();
    await settle(page, 400);
    qa.expect(await hasText(page, "Today's Medicines"), 'Left Meds & Care');
  });

  qa.record('CON-82', 'Doctors / Pharmacy opened from Account', 'Breadcrumb names Account', 'Blocked', 'Account has no link to Doctors & Clinics or Your Pharmacy (the Account breadcrumb branch is reachable only through Alphi page links, covered by the alphi area)');
});
