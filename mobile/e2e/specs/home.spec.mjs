// Home dashboard: hero and journey strip in every mode, Needs Attention, dose actions from Home,
// Care Calendar (month nav, legend filters, day page, + Log, daily log), Today's log card,
// notification bell, header buttons.
import { test } from '@playwright/test';
import {
  createQA,
  register,
  goTab,
  tap,
  settle,
  screenText,
  hasText,
  todayIst,
  pickDate,
  fill,
  closeDialogs,
  dismissTour,
  setPhase,
} from '../lib/qa.mjs';
import {
  loadDemo,
  userDb,
  fmtDate,
  addDaysIso,
  calendarDots,
  accordionHeaders,
  calendarCells,
  attentionSlides,
  openAttention,
  attentionCount,
  takenButtons,
  takenBadges,
} from '../lib/home-helpers.mjs';
import { createMergedQA } from '../lib/home-helpers.mjs';
import { pickTypedDate } from '../lib/children-helpers.mjs';
// Pregnancy / IVF / IUI date fields are typed or quick date fields (no tap on the label)
import { pickDate as pickPregDate } from '../lib/preg-helpers.mjs';

const TODAY = todayIst();
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthTitle = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const LEGEND = ['Period / Next Est.', 'Fertile Window (Est.)', 'Ovulation (Est.)', 'Appointment', 'Vaccination', 'Medicine', 'Milestone', 'Daily log'];
const LEGEND_KEY = {
  'Appointment': 'appointment',
  'Vaccination': 'vaccination',
  'Medicine': 'medicine',
  'Milestone': 'milestone',
  'Daily log': 'dailyLog',
};

async function homeTop(page) {
  await dismissTour(page);
  await goTab(page, 'Home');
  // Leave any Home sub page open from an earlier check
  for (let i = 0; i < 3; i++) {
    const back = page.getByLabel('Back', { exact: true }).filter({ visible: true });
    if ((await back.count()) === 0) break;
    await back.last().click();
    await settle(page, 400);
  }
  await page.mouse.wheel(0, -5000);
  await settle(page, 300);
}

async function openFilters(page) {
  await page.getByLabel('Filter', { exact: true }).filter({ visible: true }).first().click();
  await page.getByText('Close', { exact: true }).last().waitFor();
}

function legendChip(page, label) {
  return page.getByRole('button', { name: label, exact: true }).last();
}

async function selectFilter(page, label) {
  await openFilters(page);
  await legendChip(page, label).click();
  await tap(page, 'Close');
}

async function openDay(page, iso) {
  for (let i = 0; i < 3; i++) {
    const back = page.getByLabel('Back', { exact: true }).filter({ visible: true });
    if ((await back.count()) === 0) break;
    await back.last().click();
    await settle(page, 400);
  }
  const cell = page.getByLabel(fmtDate(iso), { exact: true }).filter({ visible: true }).first();
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  await settle(page, 700);
}

async function backToHome(page) {
  const back = page.getByLabel('Back', { exact: true }).filter({ visible: true });
  if (await back.count()) {
    await back.last().click();
    await settle(page, 500);
  }
}

/** Stepper value shown between the - and + buttons of the daily log row `label`. */
async function stepperValue(page, label) {
  const minus = page.getByLabel(`${label} -`, { exact: true }).filter({ visible: true }).last();
  return minus.evaluate((el) => {
    const v = el.nextElementSibling;
    return v ? Number(v.innerText.trim()) : NaN;
  });
}

async function stepperTap(page, label, sign, times = 1) {
  const b = page.getByLabel(`${label} ${sign}`, { exact: true }).filter({ visible: true }).last();
  for (let i = 0; i < times; i++) await b.click({ delay: 5 });
  await settle(page, 200);
}

async function openDailyLog(page, iso) {
  await openDay(page, iso);
  await backToHome(page);
  await selectFilter(page, 'All');
  await selectFilter(page, 'Daily log');
  await tap(page, '+ Log');
  await settle(page, 600);
}

/**
 * The journey picker became Account > My Phase & Modules (stage, method, child switch).
 * A conflict dialog (open cycle / active pregnancy) is not expected here; if one shows, the
 * check fails on the next step.
 */
async function setJourney(page, phase) {
  await setPhase(page, phase);
  await settle(page, 600);
}

/** Missed doses Home's carousel counts: today's missed cards plus the "N doses missed on earlier days" card. */
function homeMissed(slides) {
  let n = 0;
  for (const s of slides) {
    if (s[0] !== 'Missed Doses') continue;
    const m = s.join(' ').match(/(\d+) doses? missed on (?:an )?earlier days?/);
    n += m ? Number(m[1]) : 1;
  }
  return n;
}

const attentionCountOf = (hdr, title) => hdr.find((h) => h.title === title)?.count ?? null;

const SLOTS = ['morning', 'afternoon', 'evening', 'night'];
/** Same split as the app's getTimeOfDaySlot (utils/listOrder.ts). */
function slotOf(hhmm) {
  const h = Number(String(hhmm || '08:00').split(':')[0]);
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
}
function nowIstHHMM() {
  const d = new Date(Date.now() + 5.5 * 3600_000);
  return d.toISOString().slice(11, 16);
}

// --------------------------------------------------------------------------------------------
test('home: new account', async ({ page }) => {
  const qa = createMergedQA(page, 'home', { reset: true });
  await register(page, { name: 'Asha Home' });

  await qa.check('HOME-01', 'Hero card on a new account', 'Greeting with the name, journey pill "Period & Fertility Tracking", today\'s date pill', async () => {
    const txt = await screenText(page);
    qa.expect(txt.includes('Hello, Asha Home'), `Greeting missing: ${txt.slice(0, 200)}`);
    qa.expect(txt.includes('Period & Fertility Tracking'), 'Journey pill missing');
    qa.expect(txt.includes(fmtDate(TODAY)), `Date pill is not ${fmtDate(TODAY)}`);
  });

  await qa.check('HOME-02', 'Journey strip with no period logged', 'Strip says "Period & Fertility / Log period dates for cycle estimates" and opens the Period tab', async () => {
    qa.expect(await hasText(page, 'Log period dates for cycle estimates'), 'Strip hint missing');
    await tap(page, 'Log period dates for cycle estimates');
    await settle(page, 600);
    await dismissTour(page);
    const txt = await screenText(page);
    qa.expect(/Track Your Cycle|Log Last Period/.test(txt), 'Did not open the Period tab');
    await homeTop(page);
  });

  // Home has no count tiles any more: a carousel of cards (one per thing to do) and "See all"
  // opening the Needs Attention page, whose section headers carry the counts.
  await qa.check('HOME-03', 'Needs Attention on a new account', 'No cards on Home (no Missed card), "No medicines yet" card with "+ Add Medicine" (no medicine at all); Needs Attention page counts Pending 0, Missed 0, Vaccines 0', async () => {
    const txt = await screenText(page);
    const slides = await attentionSlides(page);
    qa.expect(slides.length === 0, `Cards on Home: ${JSON.stringify(slides)}`);
    qa.expect(!txt.includes('Missed Doses'), 'Missed card shown with no missed doses');
    qa.expect(txt.includes('No medicines yet') && txt.includes('+ Add Medicine'), 'No "No medicines yet" card');
    const hdr = await openAttention(page);
    const c = Object.fromEntries(hdr.map((h) => [h.title, h.count]));
    await homeTop(page);
    qa.expect(c['Pending Doses'] === 0 && c['Missed Doses'] === 0 && c['Vaccines Due'] === 0, `Counts ${JSON.stringify(c)}`);
  });

  await qa.check('HOME-04', '"No medicines yet" card opens Needs Attention page', 'Breadcrumb "Home > Needs Attention Today", Pending section open with the "No medicines yet" empty state; Back returns Home', async () => {
    // The empty card is the way in when there is nothing to do
    await openAttention(page);
    const txt = await screenText(page);
    qa.expect(txt.includes('Needs Attention Today'), 'Breadcrumb missing');
    const hdr = await accordionHeaders(page);
    const pend = hdr.find((h) => h.title === 'Pending Doses');
    qa.expect(pend && pend.expanded && pend.count === 0, `Pending header ${JSON.stringify(hdr)}`);
    qa.expect(txt.includes('No medicines yet'), 'No empty state');
    await tap(page, 'Home', { nth: 'first' });
    await settle(page, 500);
    qa.expect(await hasText(page, 'Care Calendar'), 'Breadcrumb Home did not return to Home');
  });

  await qa.check('HOME-05', 'Vaccines Due on a new account', 'Needs Attention page: Vaccines section opens with "No records added yet"', async () => {
    const hdr = await openAttention(page, 'Vaccines Due');
    const v = hdr.find((h) => h.title === 'Vaccines Due');
    qa.expect(v && v.expanded, `Vaccines section not open: ${JSON.stringify(hdr)}`);
    const txt = await screenText(page);
    qa.expect(/No records added yet|No items yet/i.test(txt), 'No empty state for vaccines');
  });

  await qa.check('HOME-06', 'Needs Attention: accordion headers toggle', 'Tapping Pending then Vaccines switches which section is open', async () => {
    await tap(page, 'Pending Doses');
    let hdr = await accordionHeaders(page);
    qa.expect(hdr.find((h) => h.title === 'Pending Doses')?.expanded, 'Pending did not open');
    qa.expect(!hdr.find((h) => h.title === 'Vaccines Due')?.expanded, 'Vaccines stayed open');
    await tap(page, 'Pending Doses');
    hdr = await accordionHeaders(page);
    qa.expect(!hdr.some((h) => h.expanded), 'Second tap did not close the section');
  });

  await qa.check('HOME-07', 'Needs Attention: "Open Meds & Care tab" button', 'Opens Meds & Care', async () => {
    await tap(page, 'Open Meds & Care tab ›');
    await settle(page, 700);
    await dismissTour(page);
    const txt = await screenText(page);
    qa.expect(/Meds & Care/.test(txt) && /Today/.test(txt) && txt.includes('+ Add Medicine'), 'Meds & Care Today not shown');
  });

  await qa.check('HOME-08', 'Needs Attention: "Open Children tab" button', 'Opens Children', async () => {
    await homeTop(page);
    await openAttention(page);
    await tap(page, 'Open Children tab ›');
    await settle(page, 700);
    await dismissTour(page);
    const txt = await screenText(page);
    qa.expect(/Child Profiles|Add a child|child/i.test(txt) && !txt.includes('Needs Attention Today'), 'Children tab not shown');
  });

  await qa.check('HOME-09', 'Care Calendar opens on the current month', `Header "${monthTitle(TODAY)}", no Today chip, header pill "Today"`, async () => {
    await homeTop(page);
    qa.expect(await hasText(page, monthTitle(TODAY), { exact: true }), 'Month header wrong');
    const todays = await page.getByText('Today', { exact: true }).filter({ visible: true }).count();
    qa.expect(todays === 1, `Expected only the header pill "Today", found ${todays}`);
  });

  await qa.check('HOME-10', 'Calendar month arrows and Today chip', 'Next goes forward a month (year rolls over), Prev goes back, Today chip returns to the current month', async () => {
    const next = addDaysIso(`${TODAY.slice(0, 8)}01`, 32);
    await page.getByLabel('Next month').filter({ visible: true }).first().click();
    await settle(page, 300);
    qa.expect(await hasText(page, monthTitle(next), { exact: true }), `Next month header not "${monthTitle(next)}"`);
    const chips = await page.getByText('Today', { exact: true }).filter({ visible: true }).count();
    qa.expect(chips >= 2, 'Today chip did not appear away from the current month');
    await page.getByLabel('Previous month').filter({ visible: true }).first().click();
    await page.getByLabel('Previous month').filter({ visible: true }).first().click();
    await settle(page, 300);
    const prev = addDaysIso(`${TODAY.slice(0, 8)}01`, -1);
    qa.expect(await hasText(page, monthTitle(prev), { exact: true }), `Prev month header not "${monthTitle(prev)}"`);
    // the chip next to the month title (not the header pill, which is first)
    await page.getByText('Today', { exact: true }).filter({ visible: true }).nth(1).click();
    await settle(page, 300);
    qa.expect(await hasText(page, monthTitle(TODAY), { exact: true }), 'Today chip did not return to the current month');
  });

  await qa.check('HOME-11', 'Calendar 12 months forward', 'Header reaches the same month next year', async () => {
    for (let i = 0; i < 12; i++) await page.getByLabel('Next month').filter({ visible: true }).first().click();
    await settle(page, 300);
    const y = Number(TODAY.slice(0, 4)) + 1;
    const want = `${MONTHS[Number(TODAY.slice(5, 7)) - 1]} ${y}`;
    const ok = await hasText(page, want, { exact: true });
    await page.getByText('Today', { exact: true }).filter({ visible: true }).nth(1).click();
    await settle(page, 300);
    qa.expect(ok, `Header not "${want}"`);
  });

  await qa.check('HOME-12', 'Legend filter options: each one selects alone', 'Each of the 8 options becomes selected and "All" is unselected; tapping it again clears', async () => {
    await openFilters(page);
    const bad = [];
    for (const lbl of LEGEND) {
      const chip = legendChip(page, lbl);
      await chip.click();
      await settle(page, 150);
      const sel = await chip.getAttribute('aria-selected');
      const all = await legendChip(page, 'All').getAttribute('aria-selected');
      if (sel !== 'true' || all !== 'false') bad.push(`${lbl}: selected=${sel}, All=${all}`);
      await chip.click();
      await settle(page, 150);
      const all2 = await legendChip(page, 'All').getAttribute('aria-selected');
      if (all2 !== 'true') bad.push(`${lbl}: All not reselected after untap`);
    }
    qa.expect(bad.length === 0, bad.join('; '));
    await tap(page, 'Close');
  });

  await qa.check('HOME-13', 'Legend filter options: picking all 8 resets to All', 'After the 8th chip, every chip is unselected and All is selected', async () => {
    await openFilters(page);
    for (const lbl of LEGEND) await legendChip(page, lbl).click();
    await settle(page, 200);
    const all = await legendChip(page, 'All').getAttribute('aria-selected');
    const anySel = [];
    for (const lbl of LEGEND) if ((await legendChip(page, lbl).getAttribute('aria-selected')) === 'true') anySel.push(lbl);
    qa.expect(all === 'true' && anySel.length === 0, `All=${all}, still selected: ${anySel.join(', ')}`);
    await tap(page, 'Close');
  });

  await qa.check('HOME-14', 'Legend "All" clears filters', 'With two options picked, All clears both', async () => {
    await openFilters(page);
    await legendChip(page, 'Appointment').click();
    await legendChip(page, 'Medicine').click();
    await legendChip(page, 'All').click();
    await settle(page, 200);
    qa.expect((await legendChip(page, 'All').getAttribute('aria-selected')) === 'true', 'All not selected');
    qa.expect((await legendChip(page, 'Appointment').getAttribute('aria-selected')) === 'false', 'Appointment still selected');
    await tap(page, 'Close');
  });

  await qa.check('HOME-15', 'Tap today on the calendar opens the day page', 'Breadcrumb Home > Care Calendar > date, "Today • <weekday>", empty state with + Log', async () => {
    await openDay(page, TODAY);
    const txt = await screenText(page);
    const wd = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'Asia/Kolkata' }).format(new Date(`${TODAY}T12:00:00+05:30`));
    qa.expect(txt.includes('Care Calendar') && txt.includes(fmtDate(TODAY)), 'Breadcrumb missing');
    qa.expect(txt.includes(`Today • ${wd}`), `Day bar not "Today • ${wd}"`);
    qa.expect(txt.includes('No events logged on this date yet.'), 'Empty state missing');
    qa.expect(await hasText(page, '+ Log', { exact: true }), '+ Log missing');
  });

  await qa.check('HOME-16', 'Day page: next / previous day arrows and Today', 'Next shows tomorrow\'s date with a Today button; Today returns', async () => {
    await page.getByLabel('Next day').filter({ visible: true }).last().click();
    await settle(page, 400);
    let txt = await screenText(page);
    qa.expect(txt.includes(fmtDate(addDaysIso(TODAY, 1))), 'Breadcrumb did not move to tomorrow');
    await page.getByLabel('Previous day').filter({ visible: true }).last().click();
    await page.getByLabel('Previous day').filter({ visible: true }).last().click();
    await settle(page, 400);
    txt = await screenText(page);
    qa.expect(txt.includes(fmtDate(addDaysIso(TODAY, -1))), 'Breadcrumb did not move to yesterday');
    await tap(page, 'Today');
    txt = await screenText(page);
    qa.expect(txt.includes(fmtDate(TODAY)) && /Today • /.test(txt), 'Today did not return to today');
  });

  await qa.check('HOME-17', 'Day page filter dropdown', 'Lists All and the 8 legend options with counts 0; picking one shows it in the button', async () => {
    await page.getByLabel('Filter', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 400);
    const txt = await screenText(page);
    await tap(page, 'Close');
    const filter = page.getByLabel('Filter', { exact: true }).filter({ visible: true }).last();
    qa.expect((await filter.getAttribute('aria-expanded')) === 'false', 'Filter stayed open');
    await filter.click();
    const missing = LEGEND.filter((l) => !txt.includes(l));
    qa.expect(missing.length === 0, `Missing options: ${missing.join(', ')}`);
    await page.getByText('Medicine', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 400);
    const btn = await page.getByLabel('Filter', { exact: true }).filter({ visible: true }).last().innerText();
    qa.expect(btn.includes('Medicine'), `Filter button reads "${btn}"`);
    // reset
    await page.getByLabel('Filter', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 300);
    await page.getByText('All', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 300);
  });

  await qa.check('HOME-18', 'Day page breadcrumb "Care Calendar" returns to Home', 'Home with the calendar visible', async () => {
    await page.getByText('Care Calendar', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 500);
    qa.expect(await hasText(page, 'Needs Attention Today'), 'Not back on Home');
  });

  await qa.check('HOME-19', '+ Log chooser for today', 'Title "Log on this date", today\'s date, Log Period, Add Appointment, Cancel', async () => {
    await tap(page, '+ Log');
    const txt = await screenText(page);
    for (const s of ['Log on this date', 'Add Appointment', 'Cancel']) qa.expect(txt.includes(s), `"${s}" missing`);
    qa.expect(!txt.includes('Daily log (sleep, water)'), 'Unexpected daily log action');
    qa.expect(/Log Period/i.test(txt), 'Log Period missing');
    await tap(page, 'Cancel');
    qa.expect(!(await hasText(page, 'Log on this date')), 'Cancel did not close');
  });

  await qa.check('HOME-20', '+ Log chooser for a future day', 'Daily log is not offered for a future date', async () => {
    await openDay(page, addDaysIso(TODAY, 3));
    await tap(page, '+ Log');
    const txt = await screenText(page);
    qa.expect(txt.includes(fmtDate(addDaysIso(TODAY, 3))), 'Chooser does not show the picked date');
    qa.expect(!txt.includes('Daily log (sleep, water)'), 'Daily log offered for a future date');
    await tap(page, 'Cancel');
    await backToHome(page);
  });

  await qa.check('HOME-21', 'Daily log opens with zeros for a new day', 'Sleep 0, Water 0, no Baby kicks row (not pregnant), Save enabled', async () => {
    await openDailyLog(page, TODAY);
    const txt = await screenText(page);
    qa.expect(txt.includes('Daily Log'), 'Dialog not open');
    qa.expect((await stepperValue(page, 'Sleep (hours)')) === 0, 'Sleep not 0');
    qa.expect((await stepperValue(page, 'Water (glasses)')) === 0, 'Water not 0');
    qa.expect(!txt.includes('Baby kicks'), 'Baby kicks shown outside pregnancy');
  });

  await qa.check('HOME-22', 'Daily log: minus at zero', 'Stays at 0, never negative', async () => {
    await stepperTap(page, 'Sleep (hours)', '-', 2);
    await stepperTap(page, 'Water (glasses)', '-', 2);
    qa.expect((await stepperValue(page, 'Sleep (hours)')) === 0, 'Sleep below 0');
    qa.expect((await stepperValue(page, 'Water (glasses)')) === 0, 'Water below 0');
  });

  await qa.check('HOME-23', 'Daily log: sleep steps by 0.5 and stops at 24; water stops at 40', 'Sleep 3 taps = 1.5; 60 taps = 24; Water 45 taps = 40', async () => {
    await stepperTap(page, 'Sleep (hours)', '+', 3);
    const s1 = await stepperValue(page, 'Sleep (hours)');
    await stepperTap(page, 'Sleep (hours)', '+', 50);
    const s2 = await stepperValue(page, 'Sleep (hours)');
    await stepperTap(page, 'Water (glasses)', '+', 45);
    const w = await stepperValue(page, 'Water (glasses)');
    qa.expect(s1 === 1.5 && s2 === 24 && w === 40, `Sleep 1.5? ${s1}, Sleep max ${s2}, Water max ${w}`);
  });

  await qa.check('HOME-24', 'Daily log: Cancel discards', 'Reopening shows zeros', async () => {
    await tap(page, 'Cancel');
    await openDailyLog(page, TODAY);
    const s = await stepperValue(page, 'Sleep (hours)');
    const w = await stepperValue(page, 'Water (glasses)');
    qa.expect(s === 0 && w === 0, `After Cancel: sleep ${s}, water ${w}`);
  });

  await qa.check('HOME-25', 'Daily log: save values', 'Sleep 7.5, Water 6 saved; day page shows them; calendar shows a Daily log dot', async () => {
    await stepperTap(page, 'Sleep (hours)', '+', 15);
    await stepperTap(page, 'Water (glasses)', '+', 6);
    await tap(page, 'Save');
    await selectFilter(page, 'All');
    await settle(page, 600);
    await homeTop(page);
    const dots = await calendarDots(page);
    qa.expect((dots[fmtDate(TODAY)] || []).includes('dailyLog'), `No daily log dot today: ${JSON.stringify(dots[fmtDate(TODAY)])}`);
    await openDay(page, TODAY);
    const txt = await screenText(page);
    const hdr = await accordionHeaders(page);
    qa.expect(hdr.some((h) => h.title === 'Daily log' && h.count === 1), `Headers ${JSON.stringify(hdr)}`);
    await tap(page, 'Daily log');
    const t2 = await screenText(page);
    qa.expect(t2.includes('Sleep (hours): 7.5') && t2.includes('Water (glasses): 6'), `Day page: ${t2.slice(t2.indexOf('Daily log'), t2.indexOf('Daily log') + 120)}`);
    return `Saved and shown (${txt.includes('Daily log') ? 'section present' : ''})`;
  });

  await qa.check('HOME-26', 'Daily log: Edit from the day page reopens saved values', 'Dialog opens with 7.5 and 6', async () => {
    await page.getByText('Edit', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 600);
    const s = await stepperValue(page, 'Sleep (hours)');
    const w = await stepperValue(page, 'Water (glasses)');
    qa.expect(s === 7.5 && w === 6, `Reopened with sleep ${s}, water ${w}`);
  });

  await qa.check('HOME-27', 'Daily log: save zeros over a saved day', 'Zeros are saved; the day shows no daily log (no dot, no count, no empty page)', async () => {
    await stepperTap(page, 'Sleep (hours)', '-', 20);
    await stepperTap(page, 'Water (glasses)', '-', 10);
    await tap(page, 'Save');
    await settle(page, 700);
    await dismissTour(page);
    const txt = await screenText(page);
    const hdr = await accordionHeaders(page);
    const db = await userDb(page);
    const row = (db.dailyLogs || []).find((l) => l.date === TODAY);
    await backToHome(page);
    const dots = await calendarDots(page);
    const pill = await page.locator('text=Today').first().evaluate((el) => el.parentElement?.innerText || '');
    const issues = [];
    if (row && (row.sleepHours || row.waterGlasses)) issues.push(`stored ${JSON.stringify(row)}`);
    if ((dots[fmtDate(TODAY)] || []).includes('dailyLog')) issues.push('daily log dot still on today');
    if (/\d/.test(pill)) issues.push(`header pill still counts an item: "${pill.replace(/\n/g, ' ')}"`);
    if (!txt.includes('No events logged on this date yet.') && hdr.length === 0) issues.push('day page is blank: no sections and no empty state');
    qa.expect(issues.length === 0, issues.join('; '));
  });

  await qa.check('HOME-28', 'Daily log for yesterday from the day page', 'Saved for yesterday, not today', async () => {
    const y = addDaysIso(TODAY, -1);
    await openDailyLog(page, y);
    const sub = await screenText(page);
    qa.expect(sub.includes(fmtDate(y)), 'Dialog subtitle is not yesterday');
    await stepperTap(page, 'Water (glasses)', '+', 3);
    await tap(page, 'Save');
    await selectFilter(page, 'All');
    await settle(page, 600);
    const db = await userDb(page);
    const row = (db.dailyLogs || []).find((l) => l.date === y);
    qa.expect(row && row.waterGlasses === 3, `Stored ${JSON.stringify(db.dailyLogs)}`);
    await backToHome(page);
  });

  await qa.check('HOME-29', 'Log Period from + Log', 'Saved; today shows a logged period on the day page; journey strip shows fertile window', async () => {
    await homeTop(page);
    await tap(page, '+ Log');
    await page.getByText('Log Period Start / End', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 600);
    const ok = await pickDate(page, 'Period Start Date *', addDaysIso(TODAY, -2));
    if (!ok) throw new Error('Could not pick the start date');
    await tap(page, 'Save');
    await settle(page, 800);
    await homeTop(page);
    const txt = await screenText(page);
    qa.expect(/Estimated Fertile Window|Fertile/i.test(txt.slice(0, 800)), `Strip did not change: ${txt.slice(0, 500)}`);
    await openDay(page, addDaysIso(TODAY, -2));
    const hdr = await accordionHeaders(page);
    qa.expect(hdr.some((h) => /Period/.test(h.title)), `Day page sections ${JSON.stringify(hdr)}`);
    await backToHome(page);
  });

  await qa.check('HOME-30', 'Fertility journey strip opens the Period tab', 'Strip tap opens Period', async () => {
    await homeTop(page);
    await page.getByText(/Estimated Fertile Window/).filter({ visible: true }).first().click();
    await settle(page, 600);
    await dismissTour(page);
    const txt = await screenText(page);
    qa.expect(/Track Your Cycle|Cycle/.test(txt) && !txt.includes('Needs Attention Today'), 'Period tab not opened');
  });

  await qa.check('HOME-31', 'Home has no Insights card, only Today\'s log', 'No "View Full Analytics" or "Avg cycle" on Home; "Today\'s log" card with Water and Sleep', async () => {
    await homeTop(page);
    const txt = await screenText(page);
    qa.expect(!txt.includes('View Full Analytics') && !txt.includes('Medicine Adherence'), 'Insights card still on Home');
    qa.expect(txt.includes("Today's log"), "No Today's log card");
  });

  await qa.check('HOME-32', 'Insights in the bottom bar opens Insights; Back returns Home', 'Insights screen then Home', async () => {
    await page.getByTestId('nav-insights').filter({ visible: true }).first().click();
    await settle(page, 1000);
    const txt = await screenText(page);
    qa.expect(/Health Insights/.test(txt), 'Insights not shown');
    await backToHome(page);
    qa.expect(await hasText(page, 'Care Calendar'), 'Back did not return Home');
  });

  await qa.check('HOME-33', 'Ask Alphi opens the chat', 'Chat sheet opens and closes', async () => {
    await page.getByLabel('Alphi, your care assistant', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 800);
    const txt = await screenText(page);
    qa.expect(/Alphi/.test(txt), 'Chat not shown');
    await closeDialogs(page);
    const close = page.getByLabel(/close/i).filter({ visible: true });
    if (await close.count()) await close.last().click().catch(() => {});
    await settle(page, 400);
  });

  await qa.check('HOME-34', 'Notification bell on a sparse account', 'Drawer title count = cards listed; with none, "No notifications yet." and no "Mark all read"; Close works', async () => {
    await homeTop(page);
    await page.getByLabel('Notifications', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 700);
    const txt = await screenText(page);
    const n = Number((txt.match(/Notifications \((\d+)\)/) || [])[1]);
    const cards = (txt.match(/\nSent \d{2}-\d{2}-\d{4}/g) || []).length;
    qa.expect(n === cards, `Title ${n}, cards ${cards}`);
    if (n === 0) {
      qa.expect(txt.includes('No notifications yet.'), 'Empty text missing');
      qa.expect(!(await hasText(page, 'Mark all read')), 'Mark all read offered with nothing unread');
    }
    await tap(page, 'Close');
    await settle(page, 500);
    qa.expect(!(await hasText(page, 'Sent ')) && !(await hasText(page, 'No notifications yet.')), 'Drawer did not close');
    return `${n} notifications: ${txt.slice(txt.indexOf('Notifications ('), txt.indexOf('Notifications (') + 160).replace(/\n+/g, ' | ')}`;
  });

  await qa.check('HOME-35', 'Header account button', 'Opens Account; Home tab returns', async () => {
    await page.getByLabel('Account', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 600);
    qa.expect(await hasText(page, 'Privacy & Backup'), 'Account not shown');
    await dismissTour(page);
    await goTab(page, 'Home');
    qa.expect(await hasText(page, 'Care Calendar'), 'Home not shown');
  });

  await qa.check('HOME-36', 'DPDP footer link', 'Opens Account', async () => {
    await page.getByText(/DPDP compliant/).filter({ visible: true }).first().click();
    await settle(page, 600);
    qa.expect(await hasText(page, 'Privacy & Backup'), 'Account not shown');
  });

  await qa.check('HOME-37', 'Reload keeps Home data (stand-in for pull to refresh)', 'After reload the daily log of yesterday and the period are still shown', async () => {
    await page.reload();
    await page.getByLabel('Notifications', { exact: false }).first().waitFor({ timeout: 60_000 });
    await settle(page, 1200);
    await homeTop(page);
    const dots = await calendarDots(page);
    qa.expect((dots[fmtDate(addDaysIso(TODAY, -1))] || []).includes('dailyLog') || TODAY.slice(8) === '01', `Yesterday's dot gone: ${JSON.stringify(dots[fmtDate(addDaysIso(TODAY, -1))])}`);
  });
  // Period, fertile and ovulation chips show only in the Periods phase (getVisibleCalendarLegend),
  // so these three run here, with a logged period, and not on the pregnant demo account.
  for (const [i, lbl] of ['Period / Next Est.', 'Fertile Window (Est.)', 'Ovulation (Est.)'].entries()) {
    await qa.check(`HOME-${66 + i}`, `Legend filter "${lbl}" alone`, 'Only that kind is marked on the calendar (other dots hidden)', async () => {
      await homeTop(page);
      const before = await calendarDots(page);
      await selectFilter(page, lbl);
      await settle(page, 300);
      const dots = await calendarDots(page);
      await selectFilter(page, 'All');
      const wrong = Object.entries(dots).filter(([, k]) => k.length > 0);
      qa.expect(wrong.length === 0, `Other dots shown: ${wrong.slice(0, 5).map(([d, k]) => `${d} [${k}]`).join('; ')}`);
      return `${Object.values(before).filter((k) => k.length).length} days had dots before the filter`;
    });
  }

  qa.record('HOME-38', 'Pull to refresh on Home', 'Pulling down reloads the dashboard', 'Blocked', 'RefreshControl has no pull gesture in a desktop browser; covered on the phone checklist');
});

// --------------------------------------------------------------------------------------------
test('home: journey modes', async ({ page }) => {
  const qa = createMergedQA(page, 'home');
  await register(page, { name: 'Mode Test' });

  // The journey list became phases (My Phase & Modules). "Embryo Transfer" is no longer a choice
  // (IVF covers it), so HOME-42 was removed.
  const modes = [
    { id: 'HOME-40', phase: { stage: 'trying', method: 'ivf' }, label: 'IVF Treatment', title: 'IVF Tracker', sub: 'Log your IVF cycle & milestones', tab: /IVF \/ IUI/ },
    { id: 'HOME-41', phase: { stage: 'trying', method: 'iui' }, label: 'IUI Treatment', title: 'IUI Tracker', sub: 'Log your IUI cycle & milestones', tab: /IVF \/ IUI/ },
    { id: 'HOME-43', phase: { stage: 'pregnancy' }, label: 'Pregnancy Mode', title: 'Pregnancy Mode', sub: 'Activate Pregnancy Mode to track weeks', tab: /Pregnancy Tracker/ },
    { id: 'HOME-44', phase: { stage: 'child_only' }, label: 'Child Care & Vaccination', title: 'Child Care & Vaccination', sub: 'Add a child profile to track vaccines', tab: /Child Profiles/ },
  ];
  for (const m of modes) {
    await qa.check(m.id, `Journey strip for "${m.label}" with no records`, `Pill "${m.label}", strip "${m.title} / ${m.sub}", tap opens the right tab`, async () => {
      await setJourney(page, m.phase);
      await homeTop(page);
      const txt = await screenText(page);
      const top = txt.slice(0, txt.indexOf('Needs Attention Today'));
      qa.expect(top.includes(m.label), `Pill not "${m.label}": ${top.replace(/\n+/g, ' | ')}`);
      qa.expect(top.includes(m.title) && top.includes(m.sub), `Strip: ${top.replace(/\n+/g, ' | ')}`);
      await tap(page, m.sub);
      await settle(page, 700);
      await dismissTour(page);
      qa.expect(m.tab.test(await screenText(page)), 'Strip opened the wrong tab');
    });
  }

  await qa.check('HOME-45', 'IVF journey strip with an active IVF cycle', 'Strip "IVF Tracker • <clinic>" and "Start Date: <date>"; tap opens Pregnancy tab', async () => {
    await setJourney(page, { stage: 'trying', method: 'ivf' });
    // In treatment the middle tab is named after the method ("IVF" / "IUI"); the IVF / IUI switch is the first match
    await goTab(page, 'IVF');
    await page.getByText('IVF', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 400);
    await tap(page, '+ Log Cycle Event');
    const start = addDaysIso(TODAY, -10);
    if (!(await pickPregDate(page, 'IVF Treatment Start Date', start))) throw new Error('start date not pickable');
    await page.getByText('Fertility Clinic Details', { exact: true }).filter({ visible: true }).last().click({ force: true });
    await page.keyboard.type('Sunrise IVF');
    await tap(page, 'Save IVF Cycle');
    await settle(page, 800);
    await homeTop(page);
    const txt = await screenText(page);
    const top = txt.slice(0, txt.indexOf('Needs Attention Today'));
    qa.expect(top.includes('IVF Tracker • Sunrise IVF'), `Strip: ${top.replace(/\n+/g, ' | ')}`);
    qa.expect(top.includes(`Start Date: ${fmtDate(start)}`) || top.includes(fmtDate(start)), `Start date not shown: ${top.replace(/\n+/g, ' | ')}`);
  });

  await qa.check('HOME-46', 'Child care strip with a child', 'Strip shows the child\'s name and next vaccine', async () => {
    // Leaving treatment with an open IVF cycle asks to close it first (My Phase & Modules);
    // record what Home says after the cycle is closed as Cancelled
    await setJourney(page, { stage: 'child_only' });
    if (await hasText(page, 'Close this cycle?')) {
      await tap(page, 'Cancelled');
      await settle(page, 800);
    }
    await homeTop(page);
    const txt = await screenText(page);
    const top = txt.slice(0, txt.indexOf('Needs Attention Today'));
    return `Home top after closing the IVF cycle, phase Child Care: ${top.replace(/\n+/g, ' | ').slice(0, 220)}`;
  });
});

// --------------------------------------------------------------------------------------------
test('home: demo data', async ({ page }) => {
  test.setTimeout(25 * 60_000);
  const qa = createMergedQA(page, 'home');
  await register(page, { name: 'Demo Mom' });
  await loadDemo(page);
  await homeTop(page);
  // Dashboard data is cached for the session; reload so Home reads the sample data
  await page.reload();
  await page.getByLabel('Notifications', { exact: false }).first().waitFor({ timeout: 60_000 });
  await settle(page, 1500);
  await homeTop(page);

  await qa.check('HOME-50', 'Pregnancy journey strip with demo data', 'Pill "Pregnancy Mode • Week N", strip "Week N, Day D • EDD", same week on the Pregnancy tab', async () => {
    const txt = await screenText(page);
    // Strip reads "10 weeks 3 days • Estimated Delivery Date (EDD): <d>"; the pill "Pregnancy Mode • 10 weeks"
    const m = txt.match(/(\d+) weeks?(?: (\d+) days?)? • Estimated Delivery Date \(EDD\): (\d{2}-\d{2}-\d{4})/);
    qa.expect(m, 'Strip text not found');
    qa.expect(new RegExp(`Pregnancy Mode • ${m[1]} weeks?\\b`).test(txt), 'Pill week differs from strip');
    await page.getByText(/\d+ weeks?.* • Estimated Delivery Date/).filter({ visible: true }).first().click();
    await settle(page, 800);
    await dismissTour(page);
    const p = await screenText(page);
    qa.expect(p.includes(`Week ${m[1]}`) || p.includes(`${m[1]} weeks`), `Pregnancy tab does not show week ${m[1]}`);
    qa.expect(p.includes(m[3]), `Pregnancy tab EDD differs from ${m[3]}`);
    return `${m[1]} weeks ${m[2] || 0} days, EDD ${m[3]} on both`;
  });

  let db = await userDb(page);
  const activeMedIds = new Set((db.medicines || []).filter((x) => x.isActive !== false && x.status !== 'paused').map((x) => x.id));

  // Home shows today's doses due by now (this time of day or earlier) as cards, or the next one
  // ("Next today") when none is due yet; the full count is on the Needs Attention page header.
  await qa.check('HOME-51', 'Pending Doses count vs today\'s pending doses', 'Needs Attention header = doses listed there = pending/snoozed doses today in the stored data; Home\'s dose cards = those due by now (or the next one)', async () => {
    await homeTop(page);
    const now = nowIstHHMM();
    const slides = await attentionSlides(page);
    const homeCards = slides.filter((s) => s[0] === 'Due now' || s[0] === 'Next today').length;
    await openAttention(page, 'Pending Doses');
    const sub = await attentionCount(page, 'Pending Doses');
    const cards = await takenButtons(page).count();
    db = await userDb(page);
    const pending = (db.medicineDoses || []).filter((d) => d.scheduledDate === TODAY && (d.status === 'pending' || d.status === 'snoozed') && activeMedIds.has(d.medicineId));
    const dueNow = pending.filter((d) => String(d.scheduledTime || '') <= now || SLOTS.indexOf(slotOf(d.scheduledTime)) <= SLOTS.indexOf(slotOf(now))).length;
    const wantHome = dueNow || (pending.length ? 1 : 0);
    await backToHome(page);
    qa.expect(sub === cards && cards === pending.length, `Sub page header ${sub}, cards ${cards}, stored pending today ${pending.length}`);
    qa.expect(homeCards === wantHome, `Home dose cards ${homeCards}, stored due by ${now}: ${dueNow} (of ${pending.length})`);
    return `Sub page ${sub}, cards ${cards}, stored ${pending.length}; Home cards ${homeCards} at ${now}`;
  });

  await qa.check('HOME-52', 'Missed Doses count vs stored missed doses', 'Home Missed count = every missed dose of active medicines', async () => {
    // Home: today's missed cards + "N doses missed on earlier days"; page: the section header
    await homeTop(page);
    const home = homeMissed(await attentionSlides(page));
    await openAttention(page);
    const sub = await attentionCount(page, 'Missed Doses');
    await backToHome(page);
    db = await userDb(page);
    const meds = new Map((db.medicines || []).map((x) => [x.id, x]));
    const stored = (db.medicineDoses || []).filter((d) => d.status === 'missed' && meds.get(d.medicineId)?.status === 'active').length;
    qa.expect(home === stored && sub === stored, `Home says ${home}, Needs Attention header ${sub}, stored missed doses of active medicines: ${stored}`);
  });

  await qa.check('HOME-53', 'Missed list order', 'Missed Doses list shows one heading per day, the most recent day first', async () => {
    await homeTop(page);
    await openAttention(page, 'Missed Doses');
    const txt = await screenText(page);
    // Day headings: "Today", "Yesterday" or the date on a line of its own
    const dates = txt
      .split('\n')
      .map((l) => l.trim())
      .map((l) => (l === 'Today' ? TODAY : l === 'Yesterday' ? todayIst(-1) : /^\d{2}-\d{2}-\d{4}$/.test(l) ? l.split('-').reverse().join('-') : null))
      .filter(Boolean);
    await backToHome(page);
    const sorted = [...dates].sort().reverse();
    qa.expect(dates.length > 0, 'No missed dates listed');
    qa.expect(JSON.stringify(dates) === JSON.stringify(sorted), `Order: ${dates.slice(0, 10).join(', ')}`);
    return `Dates: ${dates.slice(0, 10).join(', ')}`;
  });

  await qa.check('HOME-54', 'Vaccines Due count: Home cards vs Needs Attention vs records', 'Vaccine cards on Home = sub page header = vaccines not given with status due or missed', async () => {
    await homeTop(page);
    const card = (await attentionSlides(page)).filter((s) => s[0] === 'Vaccines Due').length;
    const sub = attentionCountOf(await openAttention(page), 'Vaccines Due');
    await backToHome(page);
    db = await userDb(page);
    const day = (iso) => Date.parse(`${iso}T00:00:00Z`) / 86400000;
    const t = day(TODAY);
    const dueOrMissed = (db.vaccineRecords || []).filter((v) => !v.actualDate && day(v.recommendedDate) - t <= 7).length;
    qa.expect(card === sub && card === dueOrMissed, `Card ${card}, sub page header ${sub}, due/overdue vaccines not given ${dueOrMissed}`);
  });

  await qa.check('HOME-55', 'Vaccine row opens Children', 'Tapping a vaccine on Needs Attention opens the Children tab', async () => {
    await homeTop(page);
    await openAttention(page, 'Vaccines Due');
    const rows = page.getByRole('button').filter({ hasText: /Due: \d{2}-\d{2}-\d{4}/ }).filter({ visible: true });
    if ((await rows.count()) === 0) throw new Error('No vaccine rows listed');
    await rows.first().click();
    await settle(page, 700);
    await dismissTour(page);
    qa.expect(await hasText(page, 'Child Profiles'), 'Children tab not shown');
  });

  await qa.check('HOME-56', 'Attention card titles fit', 'Card titles "Pending Doses", "Missed Doses" are readable at 412 px', async () => {
    await homeTop(page);
    const cut = await page.evaluate(() =>
      [...document.querySelectorAll('div')]
        .filter((el) => ['Pending Doses', 'Missed Doses', 'Vaccines Due'].includes(el.innerText) && el.children.length === 0 && el.offsetParent)
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.innerText)
    );
    qa.expect(cut.length === 0, `Cut off with "…": ${cut.join(', ')}`);
  });

  // The counts are the Needs Attention section headers (Home has no count tiles): read before,
  // act on the page, go back Home and reopen to read after.
  const pendingNow = async () => {
    await homeTop(page);
    await openAttention(page, 'Pending Doses');
    return attentionCount(page, 'Pending Doses');
  };
  const storedToday = async (status) => {
    db = await userDb(page);
    return (db.medicineDoses || []).filter((d) => d.scheduledDate === TODAY && d.status === status);
  };

  await qa.check('HOME-57', 'Taken from Needs Attention', 'Pending count drops by 1; the dose is Taken in the stored data and on today\'s day page', async () => {
    const before = await pendingNow();
    const takenBefore = (await storedToday('taken')).length;
    const first = takenButtons(page).first();
    const name = (await first.locator('xpath=../..').innerText()).split('\n').find((l) => l.includes(' • ') && !/\d{2}:\d{2}/.test(l)) || '';
    await first.click();
    await settle(page, 900);
    const taken = await storedToday('taken');
    const after = await pendingNow();
    await backToHome(page);
    await openDay(page, TODAY);
    const hdr = await accordionHeaders(page);
    let dayTaken = 0;
    if (hdr.some((h) => h.title === 'Medicine')) {
      if (!hdr.find((h) => h.title === 'Medicine').expanded) await tap(page, 'Medicine');
      dayTaken = await takenBadges(page);
    }
    await backToHome(page);
    qa.expect(after === before - 1, `Pending ${before} → ${after}`);
    qa.expect(taken.length === takenBefore + 1, `Stored taken today ${takenBefore} → ${taken.length}`);
    qa.expect(dayTaken === taken.length, `Day page shows ${dayTaken} Taken, stored ${taken.length}`);
    return `Pending ${before} → ${after} (${name.trim()})`;
  });

  await qa.check('HOME-58', 'Snooze from Needs Attention', 'Snooze sheet with minute choices; after confirm the dose shows "Snoozed" and its Snooze button is gone; count unchanged', async () => {
    const before = await pendingNow();
    const snoozeBtns = page.getByRole('button').filter({ hasText: /^[^A-Za-z]*Snooze\s*$/ }).filter({ visible: true });
    const nBefore = await snoozeBtns.count();
    await snoozeBtns.first().click();
    await settle(page, 500);
    const sheet = await screenText(page);
    qa.expect(sheet.includes('Snooze Reminder'), 'Snooze sheet missing');
    const mins = [...sheet.matchAll(/(\d+) min/g)].map((m) => m[1]);
    await page.getByText(/^Snooze \(\d+ min\)$/).filter({ visible: true }).last().click();
    await settle(page, 900);
    const txt = await screenText(page);
    const nAfter = await snoozeBtns.count();
    qa.expect(/Snoozed/i.test(txt), 'No Snoozed badge');
    qa.expect(nAfter === nBefore - 1, `Snooze buttons ${nBefore} → ${nAfter}`);
    const after = await pendingNow();
    await backToHome(page);
    qa.expect(after === before, `Pending ${before} → ${after}`);
    return `Choices: ${[...new Set(mins)].join(', ')} min`;
  });

  await qa.check('HOME-59', 'Skip from Needs Attention (reason + "This dose only")', 'Skip sheet with reasons and scope; confirm drops the pending count by 1 and stores the reason', async () => {
    const before = await pendingNow();
    await page.getByRole('button').filter({ hasText: /^[^A-Za-z]*Skip\s*$/ }).filter({ visible: true }).last().click();
    await settle(page, 500);
    const sheet = await screenText(page);
    for (const s of ['Side effects / Nausea', 'Doctor advised', 'Out of medicine', 'Forgot / Busy', 'Other reason', 'This dose only', 'Until tomorrow', 'Custom time']) qa.expect(sheet.includes(s), `"${s}" missing on skip sheet`);
    await tap(page, 'Doctor advised');
    await tap(page, 'This dose only');
    await tap(page, 'Confirm Skip');
    await settle(page, 900);
    const skipped = await storedToday('skipped');
    const after = await pendingNow();
    await backToHome(page);
    qa.expect(after === before - 1, `Pending ${before} → ${after}`);
    qa.expect(skipped.some((d) => /Doctor advised/.test(d.notes || '')), `Reason not stored: ${JSON.stringify(skipped.map((d) => d.notes))}`);
  });

  await qa.check('HOME-60', 'Skip sheet Cancel', 'Nothing changes', async () => {
    const before = await pendingNow();
    await page.getByRole('button').filter({ hasText: /^[^A-Za-z]*Skip\s*$/ }).filter({ visible: true }).last().click();
    await settle(page, 400);
    await tap(page, 'Cancel');
    const after = await pendingNow();
    await backToHome(page);
    qa.expect(after === before, `Pending ${before} → ${after}`);
  });

  await qa.check('HOME-61', 'Taken on a missed dose', 'Asks "Consult Your Doctor First"; Confirm Taken drops the missed count by 1', async () => {
    await homeTop(page);
    await openAttention(page, 'Missed Doses');
    const before = await attentionCount(page, 'Missed Doses');
    await takenButtons(page).first().click();
    await settle(page, 500);
    qa.expect(await hasText(page, 'Consult Your Doctor First'), 'No late-taken warning');
    await tap(page, 'Confirm Taken');
    await settle(page, 900);
    await backToHome(page);
    await homeTop(page);
    await openAttention(page);
    const after = await attentionCount(page, 'Missed Doses');
    await backToHome(page);
    db = await userDb(page);
    const meds = new Map((db.medicines || []).map((x) => [x.id, x]));
    const stored = (db.medicineDoses || []).filter((d) => d.status === 'missed' && meds.get(d.medicineId)?.status === 'active').length;
    qa.expect(after === before - 1 && after === stored, `Missed ${before} → ${after} (stored ${stored})`);
    return `Missed ${before} → ${after}; stored missed ${stored}`;
  });

  await qa.check('HOME-62', 'Calendar header pill count = day page total', 'The number on the "Today" pill equals the "All" count in the day page filter', async () => {
    await homeTop(page);
    const pill = await page.getByText('Today', { exact: true }).filter({ visible: true }).first().evaluate((el) => el.parentElement?.innerText || '');
    const n = Number((pill.match(/\d+/) || [0])[0]);
    await openDay(page, TODAY);
    await page.getByLabel('Filter', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 400);
    const opts = await page.evaluate(() => document.body.innerText);
    const allLine = opts.split('\n').map((s) => s.trim());
    const i = allLine.lastIndexOf('All');
    const total = Number(allLine.slice(i + 1).find((l) => /^\d+$/.test(l)));
    // the "All" row in the open filter list closes it with no filter
    await page.getByText('All', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 400);
    const hdr = await accordionHeaders(page);
    const sum = hdr.reduce((a, h) => a + (h.count || 0), 0);
    await backToHome(page);
    qa.expect(n === total && total === sum, `Pill ${n}, filter All ${total}, sum of sections ${sum} (${hdr.map((h) => `${h.title} ${h.count}`).join(', ')})`);
  });

  // A day with more than three kinds shows the first two symbols (in legend order) and "+N"
  await qa.check('HOME-63', 'Calendar dots match the day page for every day this month', 'Each day: symbols (appointment, vaccination, medicine, milestone, daily log; past three: the first two and "+N") = sections on its day page', async () => {
    await homeTop(page);
    const cells = await calendarCells(page);
    const [y, m] = TODAY.split('-');
    const days = Object.keys(cells).filter((k) => k.endsWith(`-${m}-${y}`)).sort();
    const bad = [];
    const map = { Appointment: 'appointment', Vaccination: 'vaccination', Medicine: 'medicine', Milestone: 'milestone', 'Daily log': 'dailyLog' };
    const order = ['appointment', 'vaccination', 'medicine', 'milestone', 'dailyLog'];
    for (const d of days) {
      const iso = d.split('-').reverse().join('-');
      await openDay(page, iso);
      const hdr = await accordionHeaders(page);
      const secs = [...new Set(hdr.map((h) => map[h.title]).filter(Boolean))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
      const wantShown = secs.length > 3 ? secs.slice(0, 2) : secs;
      const wantMore = secs.length - wantShown.length;
      const { kinds, more } = cells[d];
      if (JSON.stringify(kinds) !== JSON.stringify(wantShown) || more !== wantMore) {
        bad.push(`${d}: cell [${kinds}]${more ? ` +${more}` : ''} vs page [${secs}]`);
      }
      await backToHome(page);
    }
    qa.expect(bad.length === 0, `${bad.length} of ${days.length} days differ: ${bad.slice(0, 8).join('; ')}`);
    return `${days.length} days agree`;
  });

  await qa.check('HOME-64', 'Legend filter "Appointment" hides other dots', 'Only appointment dots remain; days without appointments show no dots', async () => {
    await selectFilter(page, 'Appointment');
    await settle(page, 300);
    const dots = await calendarDots(page);
    const others = Object.entries(dots).filter(([, k]) => k.some((x) => x !== 'appointment'));
    const appts = Object.entries(dots).filter(([, k]) => k.includes('appointment')).length;
    qa.expect(others.length === 0, `Other dots still shown on ${others.map(([d]) => d).join(', ')}`);
    return `${appts} days with appointment dots`;
  });

  await qa.check('HOME-65', 'Calendar filter carries to the day page', 'Day page filter button reads "Appointment" and only the Appointment section shows', async () => {
    const dots = await calendarDots(page);
    const day = Object.entries(dots).find(([, k]) => k.includes('appointment'));
    if (!day) throw new Error('No appointment this month');
    await openDay(page, day[0].split('-').reverse().join('-'));
    const btn = await page.getByLabel('Filter', { exact: true }).filter({ visible: true }).last().innerText();
    const hdr = await accordionHeaders(page);
    await backToHome(page);
    await selectFilter(page, 'All');
    qa.expect(btn.includes('Appointment'), `Filter button "${btn}"`);
    qa.expect(hdr.length === 1 && hdr[0].title === 'Appointment', `Sections ${JSON.stringify(hdr)}`);
  });

  for (const [i, lbl] of ['Vaccination', 'Medicine', 'Milestone', 'Daily log'].entries()) {
    await qa.check(`HOME-${69 + i}`, `Legend filter "${lbl}" alone`, 'Only that kind is marked on the calendar (other dots hidden)', async () => {
      await homeTop(page);
      await selectFilter(page, lbl);
      await settle(page, 300);
      const dots = await calendarDots(page);
      await selectFilter(page, 'All');
      const key = LEGEND_KEY[lbl];
      const wrong = Object.entries(dots).filter(([, k]) => k.some((x) => x !== key));
      qa.expect(wrong.length === 0, `Other dots shown: ${wrong.slice(0, 5).map(([d, k]) => `${d} [${k}]`).join('; ')}`);
      return `${Object.values(dots).filter((k) => k.length).length} days with dots`;
    });
  }

  await qa.check('HOME-73', 'Day page: dose actions on today', 'Today\'s Medicine section lists doses with Taken / Snooze / Skip; Taken updates the badge to Taken', async () => {
    await homeTop(page);
    await openDay(page, TODAY);
    if (!(await accordionHeaders(page)).find((h) => h.title === 'Medicine')?.expanded) {
      await page.getByText('Medicine', { exact: true }).filter({ visible: true }).first().click();
      await settle(page, 500);
    }
    const taken = takenButtons(page);
    const n = await taken.count();
    if (!n) throw new Error('No actionable dose on the day page');
    const takenBefore = await takenBadges(page);
    await taken.first().click();
    await settle(page, 900);
    const takenAfter = await takenBadges(page);
    const n2 = await takenButtons(page).count();
    await backToHome(page);
    qa.expect(n2 === n - 1, `Taken buttons ${n} → ${n2}`);
    qa.expect(takenAfter === takenBefore + 1, `"Taken" badges ${takenBefore} → ${takenAfter}`);
  });

  await qa.check('HOME-74', 'Day page: future day medicines are not actionable', 'Tomorrow shows scheduled medicines without Taken buttons', async () => {
    await openDay(page, addDaysIso(TODAY, 1));
    const hdr = await accordionHeaders(page);
    if (!hdr.some((h) => h.title === 'Medicine')) return 'No medicines tomorrow';
    if (!hdr.find((h) => h.title === 'Medicine').expanded) {
      await page.getByText('Medicine', { exact: true }).filter({ visible: true }).first().click();
      await settle(page, 400);
    }
    const n = await takenButtons(page).count();
    await backToHome(page);
    qa.expect(n === 0, `${n} Taken buttons on a future day`);
  });

  await qa.check('HOME-75', 'Daily log shows Baby kicks in Pregnancy Mode', 'Daily log dialog has Sleep, Water and Baby kicks (max 200)', async () => {
    await openDailyLog(page, TODAY);
    const txt = await screenText(page);
    qa.expect(txt.includes('Baby kicks'), 'No Baby kicks row');
    await stepperTap(page, 'Baby kicks', '+', 3);
    const k = await stepperValue(page, 'Baby kicks');
    await tap(page, 'Cancel');
    await selectFilter(page, 'All');
    qa.expect(k >= 3, `Kicks value ${k}`);
  });

  await qa.check('HOME-77', 'Next 30 Days on Insights lists the upcoming appointments', 'Every appointment dated today..+30 appears on the Next 30 Days Details page', async () => {
    db = await userDb(page);
    const end = addDaysIso(TODAY, 30);
    const appts = (db.appointments || []).filter((a) => a.appointmentDate >= TODAY && a.appointmentDate <= end);
    await page.getByTestId('nav-insights').filter({ visible: true }).first().click();
    await settle(page, 1500);
    // The list is on the card's Details page (the card itself is a chart)
    const details = page.getByTestId('ins-upcoming-details').filter({ visible: true }).first();
    await details.scrollIntoViewIfNeeded();
    await details.click();
    await settle(page, 800);
    const ins = await screenText(page);
    // Back from Details to the charts, then from Insights to Home
    await backToHome(page);
    await backToHome(page);
    const part = ins.slice(ins.lastIndexOf('Next 30 Days'));
    const missing = appts.filter((a) => !part.includes(a.doctorName));
    qa.expect(missing.length === 0, `Missing from Next 30 Days: ${missing.map((a) => `${a.doctorName} ${a.appointmentDate}`).join(', ')}`);
    return `${appts.length} appointments in range`;
  });

  let bellText = '';
  await qa.check('HOME-78', 'Notification bell list and unread count', 'Title "Notifications (N)" = cards listed; subtitle "<k> unread" = header badge', async () => {
    await homeTop(page);
    const bell = page.getByLabel('Notifications', { exact: true }).filter({ visible: true }).first();
    const badge = (await bell.innerText()).trim();
    await bell.click();
    await settle(page, 800);
    const txt = await screenText(page);
    const m = txt.match(/Notifications \((\d+)\)/);
    const u = txt.match(/(\d+) unread/);
    const cards = (txt.match(/\nSent \d{2}-\d{2}-\d{4}/g) || []).length;
    bellText = txt;
    qa.expect(m && Number(m[1]) === cards, `Title ${m?.[1]} vs ${cards} cards`);
    return `Title ${m?.[1]}, ${u?.[1] ?? 0} unread, bell badge "${badge}"`;
  });

  await qa.check('HOME-79', 'Open a notification', 'Detail dialog opens; the notification becomes read (unread count drops by 1)', async () => {
    const txt = await screenText(page);
    const before = Number((txt.match(/(\d+) unread/) || [0, 0])[1]);
    const first = page.getByText(/^Sent \d{2}-\d{2}-\d{4}/).filter({ visible: true }).first();
    await first.click();
    await settle(page, 700);
    const dlg = await screenText(page);
    qa.expect(/Close/.test(dlg), 'No detail dialog');
    await page.getByText('Close', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 500);
    const after = Number(((await screenText(page)).match(/(\d+) unread/) || [0, 0])[1]);
    qa.expect(after === before - 1, `Unread ${before} → ${after}`);
  });

  await qa.check('HOME-80', 'Mark all read', 'Confirm dialog, then "All caught up" and no unread', async () => {
    if (!(await hasText(page, 'Mark all read', { exact: true }))) throw new Error('Mark all read not shown (nothing unread)');
    await page.getByText('Mark all read', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 500);
    qa.expect(await hasText(page, 'Mark all as read?'), 'No confirm dialog');
    await page.getByText('Mark all read', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 900);
    const txt = await screenText(page);
    qa.expect(!/\d+ unread/.test(txt), 'Still shows unread');
    await tap(page, 'Close');
  });

  await qa.check('HOME-81', 'Notification detail "Open" button goes to the right page', 'Appointment notification opens Meds & Care > Doctor Appointments', async () => {
    await page.getByLabel('Notifications', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 700);
    const appt = page.getByText(/^Doctor Appointment \(/).filter({ visible: true }).first();
    if (!(await appt.count())) throw new Error('No appointment notification');
    await appt.click();
    await settle(page, 600);
    await tap(page, 'Open Doctor Appointments ›');
    await settle(page, 900);
    await dismissTour(page);
    const txt = await screenText(page);
    qa.expect(txt.includes('Doctor Appointments') && /\+ Add Appointment/.test(txt), 'Did not open Doctor Appointments');
  });

  await qa.check('HOME-82', 'Notification wording for appointment time', 'Body reads naturally, e.g. "24-12-2026 at 05:00 PM"', async () => {
    const txt = bellText || (await screenText(page));
    const line = (txt.match(/\d{2}-\d{2}-\d{4} on \d{2}:\d{2} [AP]M/) || [])[0];
    qa.expect(!line, `Bell and alert banner say "${line}"`);
  });

  await qa.check('HOME-83', 'Notification "Sent" time is India time', 'The newest "Sent" time is within an hour of now (IST); the cards were made during this run', async () => {
    const txt = bellText;
    const m = [...txt.matchAll(/Sent (\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2}) ([AP]M)/g)];
    if (!m.length) throw new Error('No Sent line in the bell');
    const nowIst = new Date(Date.now() + 5.5 * 3600_000);
    const diffs = m.map(([, d, mo, y, h, mi, ap]) => {
      let hh = Number(h) % 12;
      if (ap === 'PM') hh += 12;
      const t = Date.UTC(Number(y), Number(mo) - 1, Number(d), hh, Number(mi));
      return Math.round((nowIst.getTime() - t) / 60000);
    });
    const best = Math.min(...diffs.map((x) => Math.abs(x)));
    qa.expect(best <= 60, `Newest "Sent" time is ${Math.round(best / 60 * 10) / 10} h away from now in India (${m[0][0]}, now ${nowIst.toISOString().slice(11, 16)} IST): shown in UTC`);
  });
});

// --------------------------------------------------------------------------------------------
test('home: IUI strip', async ({ page }) => {
  const qa = createMergedQA(page, 'home');
  await register(page, { name: 'Iui Mom' });

  await qa.check('HOME-47', 'IUI journey strip with an active IUI cycle', 'Pill "IUI Treatment"; strip "IUI Tracker • Start Date: <d>" and "IUI Procedure Date: <d>"; tap opens Pregnancy tab', async () => {
    await dismissTour(page);
    // A new account is in the Periods phase; IUI is picked first so the Pregnancy tab shows
    await setJourney(page, { stage: 'trying', method: 'iui' });
    await goTab(page, 'IUI');
    await page.getByText('IUI', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 400);
    await tap(page, '+ Log Cycle Event');
    const start = addDaysIso(TODAY, -6);
    const proc = addDaysIso(TODAY, -1);
    if (!(await pickPregDate(page, 'IUI Treatment Start Date', start))) throw new Error('start date not pickable');
    if (!(await pickPregDate(page, 'IUI Procedure Date', proc))) throw new Error('procedure date not pickable');
    await tap(page, 'Save IUI Cycle');
    await settle(page, 800);
    await homeTop(page);
    const txt = await screenText(page);
    const top = txt.slice(0, txt.indexOf('Needs Attention Today'));
    qa.expect(top.includes('IUI Treatment'), `Pill: ${top.replace(/\n+/g, ' | ')}`);
    qa.expect(top.includes(`IUI Tracker • Start Date: ${fmtDate(start)}`), `Strip: ${top.replace(/\n+/g, ' | ')}`);
    qa.expect(top.includes(`IUI Procedure Date: ${fmtDate(proc)}`), `Strip: ${top.replace(/\n+/g, ' | ')}`);
    await page.getByText(/^IUI Tracker •/).filter({ visible: true }).first().click();
    await settle(page, 700);
    await dismissTour(page);
    qa.expect(/IVF \/ IUI/.test(await screenText(page)), 'Strip did not open the IVF / IUI tab');
  });
});

test('home: child care strip', async ({ page }) => {
  const qa = createMergedQA(page, 'home');
  await register(page, { name: 'Child Mom' });

  await qa.check('HOME-48', 'Child care journey strip with a child', 'Strip shows the child\'s name and "Next Vaccine: <name> (<date>)"; tap opens Children', async () => {
    await setJourney(page, { stage: 'child_only' });
    await dismissTour(page);
    await goTab(page, 'Children');
    await dismissTour(page);
    await tap(page, '+ Add');
    await fill(page, 'Child Name *', 'Mira');
    if (!(await pickTypedDate(page, 'Date of Birth *', addDaysIso(TODAY, -40)))) throw new Error('DOB not pickable');
    await tap(page, 'Save');
    await settle(page, 1200);
    await homeTop(page);
    const txt = await screenText(page);
    const top = txt.slice(0, txt.indexOf('Needs Attention Today'));
    qa.expect(top.includes('Mira'), `Strip: ${top.replace(/\n+/g, ' | ')}`);
    qa.expect(/Next Vaccine: .+ \(\d{2}-\d{2}-\d{4}\)/.test(top), `Strip: ${top.replace(/\n+/g, ' | ')}`);
    await page.getByText('Mira', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 700);
    await dismissTour(page);
    qa.expect(await hasText(page, 'Child Profiles'), 'Strip did not open Children');
    return top.replace(/\n+/g, ' | ').slice(-140);
  });

  await qa.check('HOME-49', 'Vaccines Due count for a 40-day-old', 'Card count = vaccines not given that are due or overdue; the strip\'s next vaccine is one of them', async () => {
    await homeTop(page);
    // Home: one "Vaccines Due" card per vaccine due or overdue
    const card = (await attentionSlides(page)).filter((s) => s[0] === 'Vaccines Due').length;
    const db = await userDb(page);
    const day = (iso) => Date.parse(`${iso}T00:00:00Z`) / 86400000;
    const t = day(TODAY);
    const due = (db.vaccineRecords || []).filter((v) => !v.actualDate && day(v.recommendedDate) - t <= 7);
    qa.expect(card === due.length, `Card ${card}, due/overdue stored ${due.length}`);
    return `Card ${card}`;
  });
});
