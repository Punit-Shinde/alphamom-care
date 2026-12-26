// Doctor appointments: every type, required fields, past date/time, edit (reschedule), delete,
// saved-doctor picker, and that each appointment shows on the Care Calendar, Home bell,
// Next 30 Days (Insights) and, for a child, the child's Visits tab.
import { test } from '@playwright/test';
import {
  createQA,
  register,
  goTab,
  tap,
  fill,
  settle,
  screenText,
  hasText,
  todayIst,
  pickTimeInOpenClock,
  dismissTour,
  closeDialogs,
} from '../lib/qa.mjs';
import { loadDemo, userDb, fmtDate, addDaysIso, calendarDots, accordionHeaders } from '../lib/home-helpers.mjs';
import { createMergedQA } from '../lib/home-helpers.mjs';

const TODAY = todayIst();
const TYPES = [
  'Gynecologist',
  'IVF Specialist',
  'IUI Treatment',
  'Embryo Transfer',
  'Pregnancy Checkups',
  'Ultrasound and Scans',
  'Blood Tests',
  'Pediatrician',
  'Vaccination Appointments',
  'Other Doctor Appointments',
];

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

/** Meds & Care > Care > Doctor Appointments sub page. */
async function openApptList(page) {
  await dismissTour(page);
  await goTab(page, 'Meds & Care');
  await back(page);
  await dismissTour(page);
  await tap(page, 'Care');
  await tap(page, 'Doctor Appointments', { nth: 'first' });
  await settle(page, 500);
}

async function openDay(page, iso) {
  await homeTop(page);
  // move the calendar to the month of `iso`
  const want = iso.slice(0, 7);
  for (let i = 0; i < 14; i++) {
    const cell = page.getByLabel(fmtDate(iso), { exact: true }).filter({ visible: true });
    if (await cell.count()) break;
    const cur = TODAY.slice(0, 7);
    await page.getByLabel(want > cur ? 'Next month' : 'Previous month').filter({ visible: true }).first().click();
    await settle(page, 200);
  }
  const cell = page.getByLabel(fmtDate(iso), { exact: true }).filter({ visible: true }).first();
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  await settle(page, 700);
}

async function expandAdvanced(page) {
  await tap(page, 'More details');
  await settle(page, 300);
}

/** Taps the one-tap chip with this testID (testIDs render as data-testid on web). */
async function tapId(page, id) {
  await page.getByTestId(id).filter({ visible: true }).last().click();
  await settle(page, 250);
}

/** testIDs of the chosen chips whose testID starts with `prefix` (e.g. "appt-type-"). */
async function chosen(page, prefix) {
  return page
    .locator(`[data-testid^="${prefix}"][aria-selected="true"]`)
    .evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => e.getAttribute('data-testid')));
}

/** Text of the chosen chips whose testID starts with `prefix`. */
async function chosenText(page, prefix) {
  return page
    .locator(`[data-testid^="${prefix}"][aria-selected="true"]`)
    .evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => e.innerText.trim()));
}

/** Date: Today / Tomorrow chip, else "Pick date" and type it in the date box. */
async function setApptDate(page, iso) {
  if (iso === TODAY) return tapId(page, 'appt-date-today').then(() => true);
  if (iso === addDaysIso(TODAY, 1)) return tapId(page, 'appt-date-tomorrow').then(() => true);
  await tapId(page, 'appt-date-pick');
  await fill(page, 'Date *', fmtDate(iso));
  return true;
}

/** Time: one of the one-tap times, else "Other time" and the clock. */
async function setApptTime(page, hhmm) {
  const chip = page.getByTestId(`appt-time-${hhmm}`).filter({ visible: true });
  if (await chip.count()) return tapId(page, `appt-time-${hhmm}`);
  await tapId(page, 'appt-time-other');
  await pickTimeInOpenClock(page, hhmm);
}

/** Fills the open appointment form. */
async function fillAppt(page, a) {
  if (a.type) await tapId(page, `appt-type-${a.type}`);
  if (a.doctor != null) await fill(page, 'Doctor Name *', a.doctor);
  if (a.date) await setApptDate(page, a.date);
  if (a.time) await setApptTime(page, a.time);
  if (a.clinic || a.purpose || a.notes) {
    await expandAdvanced(page);
    if (a.clinic) await fill(page, 'Clinic or Hospital Name', a.clinic);
    if (a.purpose) await fill(page, 'Purpose', a.purpose);
    if (a.notes) await fill(page, 'Notes', a.notes);
  }
}

async function apptByDoctor(page, name) {
  const db = await userDb(page);
  return (db.appointments || []).filter((a) => a.doctorName === name);
}

// --------------------------------------------------------------------------------------------
test('appointments: new account', async ({ page }) => {
  test.setTimeout(25 * 60_000);
  const qa = createMergedQA(page, 'appointments', { reset: true });
  await register(page, { name: 'Appt Mom' });

  await qa.check('APPT-01', 'Add Appointment from Home + Log', 'Form "Add Appointment", type Gynecologist (planning), date = selected day, time 10:30 AM, doctor name field', async () => {
    await homeTop(page);
    await tap(page, '+ Log');
    await tap(page, 'Add Appointment');
    await settle(page, 600);
    const txt = await screenText(page);
    qa.expect(txt.includes('Add Appointment'), 'Form not open');
    const vals = [...(await chosen(page, 'appt-type-')), ...(await chosen(page, 'appt-date-')), ...(await chosen(page, 'appt-time-'))];
    qa.expect(vals.includes('appt-type-Gynecologist'), `Type not Gynecologist: ${vals.join(' | ')}`);
    qa.expect(vals.includes('appt-date-today'), `Date not today: ${vals.join(' | ')}`);
    qa.expect(vals.includes('appt-time-10:30'), `Time not 10:30: ${vals.join(' | ')}`);
    return vals.join(' | ');
  });

  await qa.check('APPT-02', 'Save with an empty doctor name', '"Doctor name is required." shown; nothing saved', async () => {
    await tap(page, 'Save');
    const txt = await screenText(page);
    const db = await userDb(page);
    qa.expect(txt.includes('Doctor name is required.'), 'No error shown');
    qa.expect((db.appointments || []).length === 0, 'Saved anyway');
  });

  await qa.check('APPT-03', 'Doctor name of only spaces', 'Treated as empty: error, nothing saved', async () => {
    await fill(page, 'Doctor Name *', '    ');
    await tap(page, 'Save');
    const txt = await screenText(page);
    const db = await userDb(page);
    qa.expect(txt.includes('Doctor name is required.') && (db.appointments || []).length === 0, 'Spaces accepted');
  });

  await qa.check('APPT-04', 'Type chips list every type', 'All 10 types offered as one-tap chips', async () => {
    const missing = [];
    for (const tp of TYPES) if ((await page.getByTestId(`appt-type-${tp}`).filter({ visible: true }).count()) === 0) missing.push(tp);
    qa.expect(missing.length === 0, `Missing: ${missing.join(', ')}`);
  });

  await qa.check('APPT-05', 'Reminder Timing options', 'Four choices, all ticked by default: 5, 4, 3 days before, Appointment day', async () => {
    const rem = await chosen(page, 'appt-rem-');
    qa.expect(JSON.stringify(rem) === JSON.stringify(['appt-rem-5', 'appt-rem-4', 'appt-rem-3', 'appt-rem-0']), `Reminder chips on: ${rem.join(', ')}`);
  });

  await qa.check('APPT-06', 'Cancel the form', 'Nothing saved', async () => {
    await fill(page, 'Doctor Name *', 'Cancelled Doc');
    await tap(page, 'Cancel');
    const db = await userDb(page);
    qa.expect(!(db.appointments || []).some((a) => a.doctorName === 'Cancelled Doc'), 'Saved after Cancel');
  });

  await qa.check('APPT-07', 'Save with every field', 'Saved with type, doctor, date, time, clinic, purpose, notes; shown on the day page', async () => {
    await homeTop(page);
    await tap(page, '+ Log');
    await tap(page, 'Add Appointment');
    const d = addDaysIso(TODAY, 2);
    await fillAppt(page, { type: 'Ultrasound and Scans', doctor: 'Meera Joshi', date: d, time: '16:45', clinic: 'City Scan Centre', purpose: 'NT scan', notes: 'Full bladder' });
    await tap(page, 'Save');
    await settle(page, 800);
    const [a] = await apptByDoctor(page, 'Meera Joshi');
    qa.expect(a, 'Not saved');
    qa.expect(a.appointmentDate === d && a.appointmentTime === '16:45' && a.appointmentType === 'Ultrasound and Scans', `Stored ${JSON.stringify(a)}`);
    qa.expect(a.clinicOrHospital === 'City Scan Centre' && a.purpose === 'NT scan' && a.notes === 'Full bladder', `Stored ${JSON.stringify(a)}`);
    await openDay(page, d);
    await tap(page, 'Appointment');
    const txt = await screenText(page);
    for (const s of ['Dr. Meera Joshi', 'Ultrasound and Scans', 'City Scan Centre', 'Purpose: NT scan', '04:45 PM']) qa.expect(txt.includes(s), `Day page missing "${s}"`);
  });

  await qa.check('APPT-08', 'Calendar dot for the appointment', 'Appointment dot on its date, none the day before', async () => {
    await homeTop(page);
    const d = addDaysIso(TODAY, 2);
    const dots = await calendarDots(page);
    if (d.slice(0, 7) !== TODAY.slice(0, 7)) return 'Date in next month; skipped';
    qa.expect((dots[fmtDate(d)] || []).includes('appointment'), `Dots ${JSON.stringify(dots[fmtDate(d)])}`);
    qa.expect(!(dots[fmtDate(addDaysIso(d, -1))] || []).includes('appointment'), 'Dot on the wrong day too');
  });

  for (const [i, type] of TYPES.entries()) {
    await qa.check(`APPT-${String(10 + i).padStart(2, '0')}`, `Add a "${type}" appointment from Meds & Care`, 'Saved with that type; list shows the type badge, date and time', async () => {
      await openApptList(page);
      await tap(page, '+ Add Appointment');
      const d = addDaysIso(TODAY, 3 + i);
      await fillAppt(page, { type, doctor: `Type ${i}`, date: d, time: '09:15' });
      await tap(page, 'Save');
      await settle(page, 700);
      const [a] = await apptByDoctor(page, `Type ${i}`);
      qa.expect(a && a.appointmentType === type, `Stored ${JSON.stringify(a)}`);
      const txt = await screenText(page);
      qa.expect(txt.includes(`${fmtDate(d)} • 09:15 AM`), `List row "${fmtDate(d)} • 09:15 AM" missing`);
      qa.expect(txt.includes('Dr. Type ' + i), 'Doctor missing in list');
    });
  }

  await qa.check('APPT-20', 'Default type when adding from Meds & Care', 'Type field shows a real type (one of the 10); saving keeps a known type', async () => {
    await openApptList(page);
    await tap(page, '+ Add Appointment');
    const vals = await chosen(page, 'appt-type-');
    await fill(page, 'Doctor Name *', 'Default Type Doc');
    await tap(page, 'Save');
    await settle(page, 700);
    const [a] = await apptByDoctor(page, 'Default Type Doc');
    qa.expect(a && TYPES.includes(a.appointmentType), `Type field "${vals[0]}", stored type "${a?.appointmentType}"`);
  });

  await qa.check('APPT-21', 'Meds & Care appointments count and breadcrumb', 'Card count = rows; sub page breadcrumb "Meds & Care > Doctor Appointments"; Back returns', async () => {
    const txt = await screenText(page);
    const rows = (txt.match(/\nDr\. /g) || []).length;
    qa.expect(txt.includes('Meds & Care') && txt.includes('Doctor Appointments'), 'Breadcrumb missing');
    await back(page);
    const root = await screenText(page);
    const m = root.match(/Doctor Appointments\n[^\n]*\n+(\d+)/);
    const db = await userDb(page);
    qa.expect(rows === db.appointments.length, `List rows ${rows} vs stored ${db.appointments.length}`);
    return `Rows ${rows}, card text count ${m?.[1] ?? '?'}`;
  });

  await qa.check('APPT-22', 'List order', 'Upcoming appointments listed soonest first', async () => {
    await openApptList(page);
    const txt = await screenText(page);
    const dates = [...txt.matchAll(/(\d{2}-\d{2}-\d{4}) • (\d{2}:\d{2} [AP]M)/g)].map((m) => m[1].split('-').reverse().join('-'));
    const sorted = [...dates].sort();
    qa.expect(JSON.stringify(dates) === JSON.stringify(sorted), `Order ${dates.join(', ')}`);
  });

  await qa.check('APPT-23', 'Reschedule (Edit) from the list', 'Form opens titled Edit with saved values; new date/time saved; calendar moves', async () => {
    await openApptList(page);
    const row = page.getByText('Dr. Type 0', { exact: true }).filter({ visible: true }).first();
    await row.locator('xpath=..').getByText('Edit', { exact: true }).click();
    await settle(page, 600);
    const vals = await page.locator('input').evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => e.value));
    const type = await chosen(page, 'appt-type-');
    qa.expect(vals.includes('Type 0') && type.includes('appt-type-Gynecologist'), `Prefill ${vals.join(' | ')} | ${type.join(', ')}`);
    const nd = addDaysIso(TODAY, 20);
    await fillAppt(page, { date: nd, time: '18:05' });
    await tap(page, 'Save');
    await settle(page, 700);
    const [a] = await apptByDoctor(page, 'Type 0');
    qa.expect(a.appointmentDate === nd && a.appointmentTime === '18:05', `Stored ${a.appointmentDate} ${a.appointmentTime}`);
    const all = await apptByDoctor(page, 'Type 0');
    qa.expect(all.length === 1, `${all.length} copies after edit`);
  });

  await qa.check('APPT-24', 'Edit from the calendar day page', 'Form titled "Edit" prefilled; change purpose; saved', async () => {
    const d = addDaysIso(TODAY, 2);
    await openDay(page, d);
    await tap(page, 'Appointment');
    await page.getByText('Edit', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 600);
    const vals = await page.locator('input, textarea').evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => e.value));
    qa.expect(vals.includes('Meera Joshi'), `Prefill ${vals.join(' | ')}`);
    await expandAdvanced(page);
    await fill(page, 'Purpose', 'Anomaly scan');
    await tap(page, 'Save');
    await settle(page, 700);
    const [a] = await apptByDoctor(page, 'Meera Joshi');
    qa.expect(a.purpose === 'Anomaly scan', `Stored purpose ${a.purpose}`);
    const txt = await screenText(page);
    qa.expect(txt.includes('Purpose: Anomaly scan'), 'Day page not refreshed');
  });

  await qa.check('APPT-25', 'Delete from the day page: Cancel', 'Confirm "Delete this doctor appointment?"; Cancel keeps it', async () => {
    await page.getByText('Delete', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 400);
    qa.expect(await hasText(page, 'Delete this doctor appointment?'), 'No confirm');
    await tap(page, 'Cancel');
    qa.expect((await apptByDoctor(page, 'Meera Joshi')).length === 1, 'Deleted on Cancel');
  });

  await qa.check('APPT-26', 'Delete from the day page', 'Removed from storage, day page and calendar', async () => {
    await page.getByText('Delete', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 400);
    await page.getByText('Delete', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 800);
    qa.expect((await apptByDoctor(page, 'Meera Joshi')).length === 0, 'Still stored');
    const txt = await screenText(page);
    qa.expect(!txt.includes('Dr. Meera Joshi'), 'Still on the day page');
  });

  await qa.check('APPT-27', 'Delete from the Meds & Care list', 'Row and stored record gone; count drops by 1', async () => {
    await openApptList(page);
    const before = (await userDb(page)).appointments.length;
    const row = page.getByText('Dr. Type 9', { exact: true }).filter({ visible: true }).first();
    await row.locator('xpath=..').getByText('Delete', { exact: true }).click();
    await settle(page, 400);
    await page.getByText('Delete', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 700);
    const after = (await userDb(page)).appointments.length;
    qa.expect(after === before - 1 && !(await hasText(page, 'Dr. Type 9', { exact: true })), `${before} → ${after}`);
  });

  await qa.check('APPT-28', 'Past date', 'A past date either is refused with a message or is saved as a past visit without an upcoming reminder', async () => {
    await openApptList(page);
    await tap(page, '+ Add Appointment');
    const d = addDaysIso(TODAY, -3);
    const picked = await setApptDate(page, d);
    if (!picked) return 'Past dates are disabled in the picker';
    await fill(page, 'Doctor Name *', 'Past Doc');
    await tap(page, 'Save');
    await settle(page, 700);
    const [a] = await apptByDoctor(page, 'Past Doc');
    await page.reload();
    await page.getByLabel('Notifications', { exact: false }).first().waitFor({ timeout: 60_000 });
    await settle(page, 1200);
    await homeTop(page);
    await page.getByLabel('Notifications', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 700);
    const bell = await screenText(page);
    await tap(page, 'Close');
    qa.expect(!a || !bell.includes('Dr. Past Doc'), `Saved for ${a?.appointmentDate} with no warning, and the bell shows a reminder for it`);
    return a ? `Saved silently for ${fmtDate(d)} (no warning that the date is past)` : 'Refused';
  });

  await qa.check('APPT-29', 'Past time today', 'An appointment earlier today is refused, warned, or at least not reminded as upcoming', async () => {
    await openApptList(page);
    await tap(page, '+ Add Appointment');
    await setApptTime(page, '00:05');
    await fill(page, 'Doctor Name *', 'Early Doc');
    const warned = (await screenText(page)).includes('already passed');
    await tap(page, 'Save');
    await settle(page, 700);
    const [a] = await apptByDoctor(page, 'Early Doc');
    const err = await screenText(page);
    await page.reload();
    await page.getByLabel('Notifications', { exact: false }).first().waitFor({ timeout: 60_000 });
    await settle(page, 1200);
    await homeTop(page);
    await page.getByLabel('Notifications', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 700);
    const bell = await screenText(page);
    await tap(page, 'Close');
    const line = bell.split('\n').find((l) => l.includes('Early Doc')) || '';
    qa.expect(!(a && /Today/.test(line)), `Saved for ${a?.appointmentDate} ${a?.appointmentTime}; bell says "${line}"`);
    qa.expect(!a || warned, 'Saved without a warning that the time has passed');
    return a ? `Warned and saved; bell: "${line || 'no reminder'}"` : `Refused: ${err.slice(0, 100)}`;
  });

  await qa.check('APPT-30', 'Very long doctor name and purpose', 'Saved; list row wraps without spilling past the card', async () => {
    await openApptList(page);
    await tap(page, '+ Add Appointment');
    const long = 'Venkataraghavan Subramaniam Iyer '.repeat(6).trim();
    await fillAppt(page, { doctor: long, purpose: 'P'.repeat(300), date: addDaysIso(TODAY, 25) });
    await tap(page, 'Save');
    await settle(page, 700);
    const [a] = await apptByDoctor(page, long);
    qa.expect(a, 'Not saved');
    const over = await page.evaluate(() =>
      [...document.querySelectorAll('div')]
        .filter((el) => el.offsetParent && el.children.length === 0 && el.innerText.startsWith('Purpose: PPPP'))
        .map((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, right: el.getBoundingClientRect().right }))
    );
    qa.expect(over.every((o) => o.right <= 412 && o.sw <= o.cw + 1), `Purpose text overflows: ${JSON.stringify(over)}`);
  });

  await qa.check('APPT-31', 'Reminder Timing: untick all but "Appointment day"', 'Saved with [0]; list shows "Reminder Timing: Appointment day"', async () => {
    await openApptList(page);
    await tap(page, '+ Add Appointment');
    await fill(page, 'Doctor Name *', 'Rem Doc');
    for (const o of [5, 4, 3]) await tapId(page, `appt-rem-${o}`);
    await tap(page, 'Save');
    await settle(page, 700);
    const [a] = await apptByDoctor(page, 'Rem Doc');
    qa.expect(a && JSON.stringify(a.reminderOffsets) === '[0]', `Stored ${JSON.stringify(a?.reminderOffsets)}`);
    qa.expect(await hasText(page, 'Reminder Timing: Appointment day'), 'List text missing');
  });

  await qa.check('APPT-32', 'Reminder Timing: untick everything', 'Either refused, or saved with no reminders and shown as such (not a blank "Reminder Timing:")', async () => {
    await tap(page, '+ Add Appointment');
    await fill(page, 'Doctor Name *', 'NoRem Doc');
    for (const o of [5, 4, 3, 0]) await tapId(page, `appt-rem-${o}`);
    await tap(page, 'Save');
    await settle(page, 700);
    const [a] = await apptByDoctor(page, 'NoRem Doc');
    const lines = (await screenText(page)).split('\n').map((l) => l.trim()).filter(Boolean);
    const i = lines.indexOf('Dr. NoRem Doc');
    const rem = lines.slice(i + 1, i + 4).find((l) => l.startsWith('Reminder Timing:')) || '';
    qa.expect(!a || rem.replace('Reminder Timing:', '').trim() !== '', `Saved with ${JSON.stringify(a?.reminderOffsets)}; the row reads "${rem}"`);
    return a ? `Saved with ${JSON.stringify(a.reminderOffsets)}` : 'Refused';
  });

  await qa.check('APPT-33', 'Upcoming appointment in the bell', 'Appointment within 5 days creates a "Doctor Appointment (In N days)" notification after refresh', async () => {
    await openApptList(page);
    await tap(page, '+ Add Appointment');
    await fillAppt(page, { doctor: 'Bell Doc', date: addDaysIso(TODAY, 4), time: '11:00' });
    await tap(page, 'Save');
    await settle(page, 600);
    await page.reload();
    await page.getByLabel('Notifications', { exact: false }).first().waitFor({ timeout: 60_000 });
    await settle(page, 1500);
    await homeTop(page);
    await page.getByLabel('Notifications', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 700);
    const bell = await screenText(page);
    await tap(page, 'Close');
    qa.expect(/Doctor Appointment \(In 4 days\): Dr\. Bell Doc/.test(bell), `Bell: ${bell.slice(bell.indexOf('Notifications ('), bell.indexOf('Notifications (') + 300).replace(/\n+/g, ' | ')}`);
  });

  await qa.check('APPT-34', 'Deleting removes its bell notification', 'After delete, Bell Doc no longer in the bell', async () => {
    await openApptList(page);
    const row = page.getByText('Dr. Bell Doc', { exact: true }).filter({ visible: true }).first();
    await row.locator('xpath=..').getByText('Delete', { exact: true }).click();
    await settle(page, 400);
    await page.getByText('Delete', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 700);
    await homeTop(page);
    await page.getByLabel('Notifications', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 700);
    const bell = await screenText(page);
    await tap(page, 'Close');
    qa.expect(!bell.includes('Bell Doc'), 'Notification still listed');
  });

  await qa.check('APPT-35', 'Next 30 Days on Insights', 'Appointments within 30 days listed; one 40 days out is not', async () => {
    await openApptList(page);
    await tap(page, '+ Add Appointment');
    await fillAppt(page, { doctor: 'Far Doc', date: addDaysIso(TODAY, 40) });
    await tap(page, 'Save');
    await settle(page, 600);
    await homeTop(page);
    await page.getByTestId('nav-insights').filter({ visible: true }).first().click();
    await settle(page, 1500);
    const ins = await screenText(page);
    await back(page);
    const part = ins.slice(ins.indexOf('Next 30 Days'));
    qa.expect(ins.includes('Next 30 Days'), 'No Next 30 Days section');
    qa.expect(part.includes('Type 1') || part.includes('IVF Specialist'), 'Appointment 4 days out missing');
    qa.expect(!part.includes('Far Doc'), 'Appointment 40 days out listed');
  });

  await qa.check('APPT-36', 'Saved doctor picker', 'With a saved doctor, the form offers "Dr. <name> (<clinic>)" and "Other doctor (type name)"; picking fills the clinic', async () => {
    await homeTop(page);
    await tap(page, 'Doctors & Clinics');
    await settle(page, 500);
    await tap(page, '+ Add Doctor');
    await fill(page, 'Doctor Name *', 'Saved Sharma');
    await fill(page, 'Clinic or Hospital Name', 'Sharma Clinic');
    await tap(page, 'Save');
    await settle(page, 600);
    await openApptList(page);
    await tap(page, '+ Add Appointment');
    await settle(page, 600);
    qa.expect(await hasText(page, 'Doctor *', { exact: true }), 'No doctor picker');
    qa.expect(!(await hasText(page, 'Doctor Name *', { exact: true })), 'Typed name field shown before choosing Other');
    await tap(page, 'Save');
    const err = await screenText(page);
    qa.expect(err.includes('Doctor name is required.'), 'No error when no doctor picked');
    await tap(page, 'Dr. Saved Sharma (Sharma Clinic)');
    await tap(page, 'Save');
    await settle(page, 700);
    const [a] = await apptByDoctor(page, 'Saved Sharma');
    qa.expect(a && a.clinicOrHospital === 'Sharma Clinic', `Stored ${JSON.stringify(a)}`);
  });

  await qa.check('APPT-37', 'Saved doctor picker: Other doctor', 'Choosing "Other doctor (type name)" shows the Doctor Name field and saves the typed name', async () => {
    await tap(page, '+ Add Appointment');
    await tapId(page, 'appt-doc-other');
    qa.expect(await hasText(page, 'Doctor Name *', { exact: true }), 'Name field not shown');
    await fill(page, 'Doctor Name *', 'Typed Other');
    await tap(page, 'Save');
    await settle(page, 700);
    qa.expect((await apptByDoctor(page, 'Typed Other')).length === 1, 'Not saved');
  });

  await qa.check('APPT-38', 'Edit an appointment of a saved doctor', 'Edit form preselects the saved doctor in the picker', async () => {
    const row = page.getByText('Dr. Saved Sharma', { exact: true }).filter({ visible: true }).first();
    await row.locator('xpath=..').getByText('Edit', { exact: true }).click();
    await settle(page, 800);
    const vals = await chosenText(page, 'appt-doc-');
    await tap(page, 'Cancel');
    qa.expect(vals.some((v) => v.startsWith('Dr. Saved Sharma')), `Chosen doctor chip: ${vals.join(' | ')}`);
  });
});

// --------------------------------------------------------------------------------------------
test('appointments: children (demo data)', async ({ page }) => {
  test.setTimeout(20 * 60_000);
  const qa = createMergedQA(page, 'appointments');
  await register(page, { name: 'Appt Demo' });
  await loadDemo(page);
  await page.reload();
  await page.getByLabel('Notifications', { exact: false }).first().waitFor({ timeout: 60_000 });
  await settle(page, 1500);

  const kids = async () => {
    const db = await userDb(page);
    return Object.fromEntries((db.children || []).map((c) => [c.name, c.id]));
  };

  async function openVisits(name) {
    await dismissTour(page);
    await goTab(page, 'Children');
    await back(page);
    await dismissTour(page);
    // The child chip shows the name and the age on two lines ("Vihaan" / "(3 years)")
    await page.getByText(new RegExp(`^${name}( \\(|$)`)).filter({ visible: true }).first().click();
    await settle(page, 600);
    await tap(page, 'Visits');
    await settle(page, 500);
  }

  await qa.check('APPT-40', 'Child Visits count', 'Each child\'s Doctor Appointments count = that child\'s stored appointments', async () => {
    const ids = await kids();
    const db = await userDb(page);
    const out = [];
    for (const name of Object.keys(ids)) {
      await openVisits(name);
      const txt = await screenText(page);
      const m = txt.match(/Doctor Appointments\n[^\n]*\n+(\d+)/);
      const stored = db.appointments.filter((a) => a.childId === ids[name]).length;
      out.push(`${name}: shown ${m?.[1]}, stored ${stored}`);
      qa.expect(Number(m?.[1]) === stored, out.join('; '));
    }
    return out.join('; ');
  });

  await qa.check('APPT-41', 'Schedule Visit for a child', 'Form defaults to Pediatrician; saved with the child\'s id; listed in that child\'s Visits only', async () => {
    const ids = await kids();
    const [first, second] = Object.keys(ids);
    await openVisits(first);
    await tap(page, '+ Schedule Visit');
    const vals = await chosen(page, 'appt-type-');
    qa.expect(vals.includes('appt-type-Pediatrician'), `Type ${vals.join(' | ')}`);
    const other = page.getByTestId('appt-doc-other').filter({ visible: true });
    if (await other.count()) await tapId(page, 'appt-doc-other');
    await fillAppt(page, { doctor: 'Kid Visit', date: addDaysIso(TODAY, 6), time: '10:00' });
    await tap(page, 'Save');
    await settle(page, 700);
    const [a] = await apptByDoctor(page, 'Kid Visit');
    qa.expect(a && a.childId === ids[first], `Stored childId ${a?.childId}, expected ${ids[first]}`);
    await tap(page, 'Doctor Appointments', { nth: 'first' });
    qa.expect(await hasText(page, 'Dr. Kid Visit', { exact: true }), `Not in ${first}'s list`);
    await back(page);
    await openVisits(second);
    await tap(page, 'Doctor Appointments', { nth: 'first' });
    qa.expect(!(await hasText(page, 'Dr. Kid Visit', { exact: true })), `Shown in ${second}'s list`);
    await back(page);
  });

  await qa.check('APPT-42', 'Child sub page breadcrumb', '"Children > Doctor Appointments"; Back returns to the child', async () => {
    const ids = await kids();
    await openVisits(Object.keys(ids)[0]);
    await tap(page, 'Doctor Appointments', { nth: 'first' });
    const txt = await screenText(page);
    qa.expect(txt.includes('Children') && txt.includes('Doctor Appointments'), 'Breadcrumb missing');
    await back(page);
    qa.expect(await hasText(page, '+ Schedule Visit', { exact: true }), 'Back did not return to Visits');
  });

  await qa.check('APPT-43', 'Child visit on the Home calendar names the child', 'Day page shows the visit and says which child it is for', async () => {
    const ids = await kids();
    const name = Object.keys(ids)[0];
    await openDay(page, addDaysIso(TODAY, 6));
    await tap(page, 'Appointment');
    const txt = await screenText(page);
    qa.expect(txt.includes('Dr. Kid Visit'), 'Visit not on the day page');
    const i = txt.indexOf('Dr. Kid Visit');
    qa.expect(txt.slice(i - 120, i + 120).includes(name), `Child "${name}" not named near the visit`);
  });

  await qa.check('APPT-44', 'Child visit in Meds & Care list names the child', 'Row says which child the visit is for', async () => {
    const ids = await kids();
    const name = Object.keys(ids)[0];
    await openApptList(page);
    const txt = await screenText(page);
    const i = txt.indexOf('Dr. Kid Visit');
    qa.expect(i >= 0, 'Visit not in Meds & Care list');
    qa.expect(txt.slice(i - 120, i + 160).includes(name), `Child "${name}" not named in the row`);
  });

  await qa.check('APPT-45', 'Edit a child visit from Home keeps the child', 'After rescheduling from the calendar, childId unchanged and still in the child\'s Visits', async () => {
    const ids = await kids();
    const name = Object.keys(ids)[0];
    await openDay(page, addDaysIso(TODAY, 6));
    await tap(page, 'Appointment');
    const row = page.getByText('Dr. Kid Visit', { exact: true }).filter({ visible: true }).first();
    await row.locator('xpath=..').getByText('Edit', { exact: true }).click();
    await settle(page, 600);
    await setApptTime(page, '12:30');
    await tap(page, 'Save');
    await settle(page, 700);
    const [a] = await apptByDoctor(page, 'Kid Visit');
    qa.expect(a.childId === ids[name] && a.appointmentTime === '12:30', `Stored ${a.childId} ${a.appointmentTime}`);
  });

  await qa.check('APPT-46', 'Edit a child visit from Meds & Care keeps the child', 'childId unchanged', async () => {
    const ids = await kids();
    const name = Object.keys(ids)[0];
    await openApptList(page);
    const row = page.getByText('Dr. Kid Visit', { exact: true }).filter({ visible: true }).first();
    await row.locator('xpath=..').getByText('Edit', { exact: true }).click();
    await settle(page, 600);
    await expandAdvanced(page);
    await fill(page, 'Purpose', 'Fever follow-up');
    await tap(page, 'Save');
    await settle(page, 700);
    const [a] = await apptByDoctor(page, 'Kid Visit');
    qa.expect(a.childId === ids[name] && a.purpose === 'Fever follow-up', `Stored ${a.childId} ${a.purpose}`);
  });

  await qa.check('APPT-47', 'Demo appointments all on the calendar', 'Every stored appointment this month has a dot on its day', async () => {
    await homeTop(page);
    const dots = await calendarDots(page);
    const db = await userDb(page);
    const month = TODAY.slice(0, 7);
    const miss = db.appointments.filter((a) => a.appointmentDate.startsWith(month) && !(dots[fmtDate(a.appointmentDate)] || []).includes('appointment'));
    qa.expect(miss.length === 0, `No dot for ${miss.map((a) => `${a.doctorName} ${a.appointmentDate}`).join(', ')}`);
    return `${db.appointments.filter((a) => a.appointmentDate.startsWith(month)).length} appointments this month`;
  });
});
