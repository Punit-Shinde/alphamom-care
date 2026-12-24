// Pregnancy sub-tab of the Pregnancy page: the 4 ways to start Pregnancy Mode, the tracker,
// logs, edit dates, one active pregnancy, end / restart and history. See BRIEF.md.
import { test } from '@playwright/test';
import { register, goTab, tap, fill, screenText, hasText, todayIst, settle, cancelDialog, clickLikeFinger, fieldInput } from '../lib/qa.mjs';
import {
  resetResults,
  createAreaQA,
  addDays,
  fmt,
  expectedProgress,
  inputVal,
  choose,
  pickDate,
  trackerState,
  homeState,
  userData,
  openPregTab,
  startForm,
  pressActivate,
  logPeriod,
  tapCentered,
  switchToHindi,
  goTabAt,
} from '../lib/preg-helpers.mjs';

const AREA = 'pregnancy';
resetResults(AREA);

const T = () => todayIst();
const LMP_LABEL = 'Last Menstrual Period (LMP)';
const START_LABEL = 'Pregnancy Confirmation / Start Date';
const EDD_LABEL = 'Estimated Delivery Date (EDD)';

async function pregnancies(page) {
  const ud = await userData(page);
  return ud ? ud.pregnancies : [];
}
async function activeCount(page) {
  return (await pregnancies(page)).filter((p) => p.isActive).length;
}

/** Pregnancy History > Close this pregnancy > outcome. Leaves the app on the Pregnancy root. */
async function closeActive(page, outcome = 'Pregnancy ended') {
  if ((await activeCount(page)) === 0) return;
  await openPregTab(page);
  await tap(page, 'Pregnancy History');
  await tap(page, 'Close this pregnancy');
  await tap(page, outcome);
  await settle(page, 1000);
  await openPregTab(page);
}

/** Activates from the empty-state card with the given mode and values. */
async function activateWith(page, mode, v = {}) {
  await openPregTab(page);
  await startForm(page, mode);
  if (mode === 'lmp' && v.lmp) await pickDate(page, LMP_LABEL, v.lmp);
  if (mode === 'week') {
    await fill(page, 'Completed Weeks (0–42)', v.week ?? '');
    await fill(page, 'Extra Days (0–6)', v.day ?? '');
  }
  if (mode === 'edd' && v.edd) await pickDate(page, EDD_LABEL, v.edd);
  if (mode === 'transfer') {
    if (v.transfer) await pickDate(page, 'Transfer Date', v.transfer);
    if (v.age) await choose(page, 'Embryo Age Selection', v.age);
  }
  await pressActivate(page);
}

/** Tracker and Home agree with the expected LMP; returns a short "actual" string. */
async function verifyProgress(qa, page, lmp, eddIso = addDays(lmp, 280)) {
  const exp = expectedProgress(lmp);
  await openPregTab(page);
  const tr = await trackerState(page);
  qa.expect(tr.week !== null, 'Tracker card not shown: pregnancy not activated');
  qa.expect(
    tr.week === exp.week && tr.day === exp.day,
    `Tracker shows Week ${tr.week}, Day ${tr.day}; expected Week ${exp.week}, Day ${exp.day} (LMP ${lmp})`
  );
  qa.expect(tr.edd === fmt(eddIso), `Tracker EDD ${tr.edd}; expected ${fmt(eddIso)}`);
  qa.expect(tr.trimester === exp.trimester, `Tracker Trimester ${tr.trimester}; expected ${exp.trimester}`);
  const h = await homeState(page);
  qa.expect(
    h.week === tr.week && h.day === tr.day && h.edd === tr.edd,
    `Home strip shows Week ${h.week}, Day ${h.day}, EDD ${h.edd}; Pregnancy tab shows Week ${tr.week}, Day ${tr.day}, EDD ${tr.edd}`
  );
  qa.expect(h.pillWeek === tr.week, `Home status pill shows Week ${h.pillWeek}; tracker Week ${tr.week}`);
  return `Week ${tr.week}, Day ${tr.day}, Trimester ${tr.trimester}, EDD ${tr.edd}; Home agrees`;
}

// ---------------------------------------------------------------------------------------------

test('pregnancy: activation, 4 ways and their checks', async ({ page }) => {
  const qa = createAreaQA(page, AREA);
  await register(page);

  await qa.check('PREG-01', 'Empty state of the Pregnancy sub-tab', '4 start ways shown, LMP empty (not today), start date today, Mother\'s Health and medicines cards shown, no History card', async () => {
    await openPregTab(page);
    const txt = await screenText(page);
    for (const s of ['From Last Period (LMP)', 'From Current Week', 'From Due Date (EDD)', 'From Embryo Transfer', "Mother's Health Record", 'Pregnancy Medicine Reminders'])
      qa.expect(txt.includes(s), `"${s}" missing`);
    const lmp = await inputVal(page, LMP_LABEL);
    qa.expect(lmp === '', `LMP is pre-filled with "${lmp}"`);
    const start = await inputVal(page, START_LABEL);
    qa.expect(start === fmt(T()), `Start date shows "${start}", expected today ${fmt(T())}`);
    qa.expect(!txt.includes('Pregnancy History'), 'Pregnancy History card shown with no pregnancy');
  });

  await qa.check('PREG-02', 'Activate with LMP empty', '"Pick the date first." shown, nothing saved', async () => {
    await openPregTab(page);
    await startForm(page, 'lmp');
    await pressActivate(page);
    qa.expect(await hasText(page, 'Pick the date first.'), 'No error shown');
    qa.expect((await pregnancies(page)).length === 0, 'A pregnancy was saved');
  });

  await qa.check('PREG-03', 'LMP in the future', 'Tomorrow cannot be picked', async () => {
    await openPregTab(page);
    const ok = await pickDate(page, LMP_LABEL, T() === todayIst(1) ? T() : todayIst(1));
    qa.expect(!ok, 'Tomorrow was accepted as LMP');
  });

  await qa.check('PREG-04', 'Start date before the LMP', 'Days before the LMP are disabled in the start date calendar', async () => {
    await openPregTab(page);
    await pickDate(page, LMP_LABEL, addDays(T(), -60));
    const ok = await pickDate(page, START_LABEL, addDays(T(), -70));
    qa.expect(!ok, 'A start date 10 days before the LMP was accepted');
  });

  await qa.check('PREG-05', 'Start (confirmation) date in the future', 'Future dates cannot be picked (a pregnancy cannot be confirmed in the future)', async () => {
    await openPregTab(page);
    const ok = await pickDate(page, START_LABEL, addDays(T(), 10));
    const shown = await inputVal(page, START_LABEL);
    // put it back to today for the next checks
    if (ok) await pickDate(page, START_LABEL, T());
    qa.expect(!ok, `Start date ${shown} (10 days ahead) was accepted`);
  });

  await qa.check('PREG-06', 'From Current Week with the week left empty', 'Error asking for the week, nothing saved', async () => {
    await activateWith(page, 'week', { week: '', day: '' });
    const n = (await pregnancies(page)).length;
    const tr = await trackerState(page);
    await closeActive(page);
    qa.expect(n === 0, `Pregnancy Mode was activated anyway (Week ${tr.week}, Day ${tr.day})`);
  });

  await qa.check('PREG-07', 'From Current Week = 50 (above the 1–42 range)', 'Error: week must be 1–42, nothing saved', async () => {
    await activateWith(page, 'week', { week: '50', day: '0' });
    const n = await activeCount(page);
    const tr = await trackerState(page);
    await closeActive(page);
    qa.expect(n === 0, `Accepted without a message; silently saved as Week ${tr.week}, Day ${tr.day}`);
  });

  await qa.check('PREG-08', 'Completed Weeks = 0, Extra Days = 3', '0 weeks 3 days; LMP 3 days ago', async () => {
    await activateWith(page, 'week', { week: '0', day: '3' });
    const out = await verifyProgress(qa, page, addDays(T(), -3));
    await closeActive(page);
    return out;
  });

  await qa.check('PREG-09', 'Extra Days = 9 (above the 0–6 range)', 'Error: days must be 0–6, nothing saved', async () => {
    await activateWith(page, 'week', { week: '10', day: '9' });
    const n = await activeCount(page);
    const tr = await trackerState(page);
    await closeActive(page);
    qa.expect(n === 0, `Accepted without a message; silently saved as Week ${tr.week}, Day ${tr.day}`);
  });

  await qa.check('PREG-10', 'Completed Weeks = 12, Extra Days = 3', '12 weeks 3 days; EDD = LMP + 280 with LMP 87 days ago; Trimester 1; Home agrees', async () => {
    await activateWith(page, 'week', { week: '12', day: '3' });
    const out = await verifyProgress(qa, page, addDays(T(), -87));
    await closeActive(page);
    return out;
  });

  await qa.check('PREG-11', 'From Due Date with EDD empty', '"Pick the date first.", nothing saved', async () => {
    const before = (await pregnancies(page)).length;
    await activateWith(page, 'edd', {});
    qa.expect(await hasText(page, 'Pick the date first.'), 'No error shown');
    qa.expect((await pregnancies(page)).length === before, 'A pregnancy was saved');
  });

  await qa.check('PREG-12', 'From Due Date with an EDD in the past (10 days ago)', 'Refused (or at least a warning): a due date in the past is not a running pregnancy', async () => {
    await activateWith(page, 'edd', { edd: addDays(T(), -10) });
    const n = await activeCount(page);
    const tr = await trackerState(page);
    const pastDue = await hasText(page, 'Your due date has passed');
    await closeActive(page);
    qa.expect(n === 0, `Activated without a message: Week ${tr.week}, Day ${tr.day}, EDD ${tr.edd}${pastDue ? ', "Your due date has passed" card shown straight away' : ''}`);
  });

  await qa.check('PREG-13', 'From Due Date with an EDD 300 days ahead (LMP would be in the future)', 'Refused: the EDD cannot be more than 280 days away', async () => {
    const ok = await (async () => {
      await openPregTab(page);
      await startForm(page, 'edd');
      return pickDate(page, EDD_LABEL, addDays(T(), 300));
    })();
    if (!ok) return 'Date beyond 280 days cannot be picked';
    await pressActivate(page);
    const n = await activeCount(page);
    const tr = await trackerState(page);
    const lmp = (await pregnancies(page)).find((p) => p.isActive)?.lmpDate;
    await closeActive(page);
    qa.expect(n === 0, `Activated: LMP saved as ${lmp} (in the future), tracker Week ${tr.week}, Day ${tr.day}, EDD ${tr.edd}`);
  });

  await qa.check('PREG-14', 'From Due Date with EDD 150 days ahead', 'LMP = EDD − 280 (130 days ago): Week 19, Day 4; EDD as picked; Home agrees', async () => {
    const edd = addDays(T(), 150);
    await activateWith(page, 'edd', { edd });
    const out = await verifyProgress(qa, page, addDays(edd, -280), edd);
    await closeActive(page);
    return out;
  });

  await qa.check('PREG-15', 'From Embryo Transfer with no transfer date', '"Pick the embryo transfer date.", nothing saved', async () => {
    const before = (await pregnancies(page)).length;
    await activateWith(page, 'transfer', {});
    qa.expect(await hasText(page, 'Pick the embryo transfer date.'), 'No error shown');
    qa.expect((await pregnancies(page)).length === before, 'A pregnancy was saved');
  });

  await qa.check('PREG-16', 'From Embryo Transfer: transfer date tomorrow', 'Tomorrow cannot be picked', async () => {
    await openPregTab(page);
    await startForm(page, 'transfer');
    const ok = await pickDate(page, 'Transfer Date', todayIst(1));
    qa.expect(!ok, 'A future transfer date was accepted');
  });

  await qa.check('PREG-17', 'From Embryo Transfer: Day 5 embryo, transfer 20 days ago', 'Embryo age defaults to Day 5; LMP = transfer − 19 days → Week 6, Day 4; EDD = transfer + 261; Home agrees', async () => {
    const tdate = addDays(T(), -20);
    await openPregTab(page);
    await startForm(page, 'transfer');
    const age = await inputVal(page, 'Embryo Age Selection');
    qa.expect(age === 'Day 5 Embryo', `Embryo age shows "${age}"`);
    await activateWith(page, 'transfer', { transfer: tdate });
    const out = await verifyProgress(qa, page, addDays(tdate, -19));
    await closeActive(page);
    return out;
  });

  await qa.check('PREG-18', 'From Embryo Transfer: Day 3 embryo, transfer 20 days ago', 'LMP = transfer − 17 days → Week 6, Day 2; EDD = transfer + 263; Home agrees', async () => {
    const tdate = addDays(T(), -20);
    await activateWith(page, 'transfer', { transfer: tdate, age: 'Day 3 Embryo' });
    const out = await verifyProgress(qa, page, addDays(tdate, -17));
    await closeActive(page);
    return out;
  });

  await qa.check('PREG-19', 'From LMP 300 days ago (more than 42 weeks)', 'Refused or warned: a pregnancy cannot be over 42 weeks', async () => {
    await activateWith(page, 'lmp', { lmp: addDays(T(), -300) });
    const n = await activeCount(page);
    const tr = await trackerState(page);
    const pastDue = await hasText(page, 'Your due date has passed');
    await closeActive(page);
    qa.expect(n === 0, `Activated without a message: tracker shows Week ${tr.week}, Day ${tr.day} (outside the app's own 1–42 range), EDD ${tr.edd}${pastDue ? '; past-due card shown' : ''}`);
  });

  await qa.check('PREG-20', 'From LMP 84 days ago (valid)', 'Week 13, Day 0; Trimester 1; EDD = LMP + 280; "Pregnancy Mode activated."; Home strip and status pill agree', async () => {
    await activateWith(page, 'lmp', { lmp: addDays(T(), -84) });
    qa.expect(await hasText(page, 'Pregnancy Mode activated.'), 'No success message');
    return verifyProgress(qa, page, addDays(T(), -84));
  });

  await qa.check('PREG-55', 'Period tab during Pregnancy Mode when no period was ever logged', 'Says predictions are paused for the pregnancy (not the "Track Your Cycle" setup asking for past periods)', async () => {
    await goTab(page, 'Period');
    const txt = await screenText(page);
    qa.expect(txt.includes('Pregnancy Mode active: future predictions paused.'), `No paused notice; the page shows the setup form "${txt.includes('Log Last Period Cycles') ? 'Log Last Period Cycles (Up to 5)' : txt.slice(60, 120)}" during Pregnancy Mode`);
  });

  await qa.check('PREG-21', 'History after the activation checks above', 'Exactly one pregnancy is ACTIVE; closed ones show "Ended" with a closed date', async () => {
    await openPregTab(page);
    await tap(page, 'Pregnancy History');
    const txt = await screenText(page);
    const active = (txt.match(/\bActive\b/g) || []).length;
    qa.expect(active === 1, `${active} ACTIVE badges in history`);
    qa.expect((await activeCount(page)) === 1, 'Stored data has more than one active pregnancy');
    qa.expect(/closed \d{2}-\d{2}-\d{4}/.test(txt), 'Closed pregnancies show no closed date');
    return `1 ACTIVE, ${(await pregnancies(page)).length - 1} closed`;
  });
});

// ---------------------------------------------------------------------------------------------

test('pregnancy: tracker, logs, edit dates, one active, end and restart', async ({ page }) => {
  const qa = createAreaQA(page, AREA);
  await register(page);
  // A logged period first, so the Period page has predictions that Pregnancy Mode must pause
  await logPeriod(page, addDays(T(), -20));
  const lmp = addDays(T(), -84);
  await activateWith(page, 'lmp', { lmp });

  await qa.check('PREG-22', 'Tracker at 84 days after LMP', 'Week 13, Day 0, Trimester 1 (weeks 1-13), EDD = LMP + 280, progress bar; Home agrees', async () => verifyProgress(qa, page, lmp));

  await qa.check('PREG-23', 'Trimester pill and the week\'s milestone text agree', 'The milestone shown for the current week matches the trimester pill (no "End of 1st Trimester" under "Trimester 2")', async () => {
    await openPregTab(page);
    const tr = await trackerState(page);
    const ms = /Milestone: (.*)/.exec(tr.text)?.[1] || '';
    qa.expect(!(tr.trimester !== 1 && /End of 1st Trimester/i.test(ms)), `Pill says "Trimester ${tr.trimester}" while the milestone says "${ms}" (Week ${tr.week})`);
  });

  await qa.check('PREG-25', 'Weekly timeline opens at the current stage', 'The Week 12 card (current stage for week 13) is on screen without scrolling by hand (plan-1 Phase 4.4)', async () => {
    await openPregTab(page);
    const box = await page.getByText('Week 12 • T1', { exact: true }).first().boundingBox();
    const w4 = await page.getByText('Week 4 • T1', { exact: true }).first().boundingBox();
    qa.expect(box && box.x >= 0 && box.x + box.width <= 412, `Timeline opens at Week 4 (x=${Math.round(w4?.x)}); the Week 12 card is off screen at x=${Math.round(box?.x)}`);
    return `Week 12 card at x=${Math.round(box.x)}`;
  });

  await qa.check('PREG-24', 'Tap the baby size row', 'Week info dialog opens titled "Week 13 • T1" with the Lime comparison and Trimester 1 text; Close closes it', async () => {
    await openPregTab(page);
    await tap(page, /Baby size guide: Lime/, { exact: false });
    await settle(page, 600);
    const txt = await screenText(page);
    const dlg = txt.slice(txt.lastIndexOf('Meds & Care'));
    const title = /Week \d+ • T\S*/.exec(dlg)?.[0];
    const tri = /Trimester (\d) (focuses|is a period|prepares)/.exec(dlg)?.[1];
    await tap(page, 'Close');
    // Week 13 is the end of the first trimester (the guide marks "2nd Trimester begins" at week 14)
    qa.expect(title === 'Week 13 • T1', `Dialog title reads "${title}"`);
    qa.expect(tri === '1', `Explanation text is about Trimester ${tri} (week 13 is Trimester 1)`);
  });

  await qa.check('PREG-26', 'Weekly timeline: tap the Week 20 card', 'Dialog "Week 20 • T2", Banana, TIFFA milestone, Trimester 2 text; Close closes it', async () => {
    await openPregTab(page);
    await tapCentered(page, page.getByText('Banana', { exact: true }).first());
    const txt = await screenText(page);
    const dlg = txt.slice(txt.lastIndexOf('Meds & Care'));
    await tap(page, 'Close');
    qa.expect(dlg.includes('Week 20 • T2') && /TIFFA/.test(dlg) && /Trimester 2 is/.test(dlg), `Dialog: ${dlg.slice(0, 200)}`);
    qa.expect(!(await hasText(page, 'Watch Guide Video')), 'Dialog did not close');
  });

  await qa.check('PREG-27', 'Period tab during Pregnancy Mode (a period was logged)', '"Pregnancy Mode active: future predictions paused." and no fertile window', async () => {
    await goTab(page, 'Period');
    const txt = await screenText(page);
    qa.expect(txt.includes('Pregnancy Mode active: future predictions paused.'), 'Paused notice missing');
    qa.expect(!txt.includes('Estimated Fertile Window'), 'Fertile window still shown');
  });

  await qa.check('PREG-28', 'Edit Pregnancy Dates opens with the saved dates', 'Dialog "Edit Pregnancy Dates", LMP and start date pre-filled with the saved values', async () => {
    await openPregTab(page);
    await tap(page, 'Edit Pregnancy Dates', { nth: 'first' });
    const txt = await screenText(page);
    qa.expect(txt.includes('Fix the LMP, due date or start date if it was entered wrong.'), 'Edit dialog not open');
    const l = await inputVal(page, LMP_LABEL);
    qa.expect(l === fmt(lmp), `LMP shows "${l}", expected ${fmt(lmp)}`);
    await cancelDialog(page);
  });

  await qa.check('PREG-29', 'Edit Pregnancy Dates: Cancel', 'Nothing changes', async () => {
    await openPregTab(page);
    await tap(page, 'Edit Pregnancy Dates', { nth: 'first' });
    await pickDate(page, LMP_LABEL, addDays(T(), -50));
    await cancelDialog(page);
    const p = (await pregnancies(page)).find((x) => x.isActive);
    qa.expect(p.lmpDate === lmp, `LMP changed to ${p.lmpDate} after Cancel`);
  });

  const lmp2 = addDays(T(), -100);
  await qa.check('PREG-30', 'Edit Pregnancy Dates: LMP to 100 days ago, Save', '"Pregnancy dates updated."; Week 15, Day 2; EDD moves to new LMP + 280; Home agrees', async () => {
    await openPregTab(page);
    await tap(page, 'Edit Pregnancy Dates', { nth: 'first' });
    await pickDate(page, LMP_LABEL, lmp2);
    await tap(page, 'Save');
    await settle(page, 1000);
    qa.expect(await hasText(page, 'Pregnancy dates updated.'), 'No "Pregnancy dates updated." message');
    return verifyProgress(qa, page, lmp2);
  });

  await qa.check('PREG-31', 'Edit Pregnancy Dates via "From Due Date": EDD 100 days ahead', 'EDD as picked; Week 26, Day 5 (LMP 180 days ago); Home agrees; still one pregnancy', async () => {
    const edd = addDays(T(), 100);
    await openPregTab(page);
    await tap(page, 'Edit Pregnancy Dates', { nth: 'first' });
    await tap(page, 'From Due Date (EDD)', { nth: 'last' });
    const pre = await inputVal(page, EDD_LABEL);
    await pickDate(page, EDD_LABEL, edd);
    await tap(page, 'Save');
    await settle(page, 1000);
    qa.expect((await pregnancies(page)).length === 1, 'Edit created another pregnancy');
    const out = await verifyProgress(qa, page, addDays(edd, -280), edd);
    return `${out}; EDD field was pre-filled with "${pre}"`;
  });

  // put the dates back to LMP 84 days ago for the rest
  await openPregTab(page);
  await tap(page, 'Edit Pregnancy Dates', { nth: 'first' });
  await pickDate(page, LMP_LABEL, lmp);
  await tap(page, 'Save');
  await settle(page, 800);

  // ---- Milestones
  await qa.check('PREG-32', 'Pregnancy Milestones page', 'Opens with breadcrumb Pregnancy › Milestones, "+ Add Milestone" and empty state', async () => {
    await openPregTab(page);
    await tap(page, 'Pregnancy Milestones');
    const txt = await screenText(page);
    qa.expect(txt.includes('Milestones') && txt.includes('+ Add Milestone'), 'Page not shown');
    qa.expect(txt.includes('No records added yet.'), 'Empty state missing');
  });

  await qa.check('PREG-33', 'Add Milestone with the title empty', 'Error shown ("title required"), nothing saved', async () => {
    await tap(page, '+ Add Milestone');
    await tap(page, 'Save');
    await settle(page, 500);
    const txt = await screenText(page);
    const stillOpen = txt.includes('Milestone Title');
    const saved = ((await pregnancies(page)).find((p) => p.isActive)?.milestones || []).length;
    if (stillOpen) await cancelDialog(page);
    qa.expect(saved === 0, 'An empty milestone was saved');
    qa.expect(/required|enter|title/i.test(txt.replace(/Milestone Title/g, '')), `No message: Save does nothing${stillOpen ? ' and the dialog stays open' : ''}`);
  });

  await qa.check('PREG-34', 'Add Milestone with title, notes and a past date', 'Listed as "DD-MM-YYYY — title" with notes; card count 1', async () => {
    await tap(page, '+ Add Milestone');
    await pickDate(page, 'Date', addDays(T(), -3));
    await fill(page, 'Milestone Title', 'First kick felt');
    await fill(page, 'Notes', 'Evening, after dinner');
    await tap(page, 'Save');
    await settle(page, 800);
    const txt = await screenText(page);
    qa.expect(txt.includes(`${fmt(addDays(T(), -3))} — First kick felt`), 'Milestone not listed with its date');
    qa.expect(txt.includes('Evening, after dinner'), 'Notes not shown');
    await openPregTab(page);
    const t2 = await screenText(page);
    qa.expect(/Pregnancy Milestones\nKey dates & symptoms\n1/.test(t2), 'Card count is not 1');
  });

  await qa.check('PREG-35', 'Add Milestone with a 400-character title', 'Saved and shown wrapped, nothing cut off or wider than the screen', async () => {
    await tap(page, 'Pregnancy Milestones');
    await tap(page, '+ Add Milestone');
    const long = 'Very long milestone title '.repeat(16).slice(0, 400);
    await fill(page, 'Milestone Title', long);
    await tap(page, 'Save');
    await settle(page, 800);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    const txt = await screenText(page);
    qa.expect(txt.includes(long.trim()), 'Long title not shown in full');
    qa.expect(sw <= 412, `Page is ${sw}px wide`);
  });

  await qa.check('PREG-36', 'Milestone can be edited or deleted', 'Each milestone has Edit and Delete: Edit opens it filled in and saves the change; Delete asks first and removes it', async () => {
    // A third, mistyped entry: corrected, then deleted (the two above stay for later checks)
    await tap(page, '+ Add Milestone');
    await fill(page, 'Milestone Title', 'Mistyped entry');
    await tap(page, 'Save');
    await settle(page, 800);
    const row = page.getByText(/— Mistyped entry/).filter({ visible: true }).first();
    const card = row.locator('xpath=..');
    await clickLikeFinger(card.getByText('Edit', { exact: true }).first());
    await settle(page, 400);
    const pre = await fieldInput(page, 'Milestone Title').inputValue();
    qa.expect(pre === 'Mistyped entry', `Edit opened with title "${pre}"`);
    await fill(page, 'Milestone Title', 'Corrected entry');
    await tap(page, 'Save');
    await settle(page, 800);
    const ms = () => pregnancies(page).then((ps) => ps.find((p) => p.isActive)?.milestones || []);
    let list = await ms();
    qa.expect(list.some((m) => m.title === 'Corrected entry') && !list.some((m) => m.title === 'Mistyped entry'), `Stored: ${list.map((m) => m.title).join(', ')}`);
    qa.expect(await hasText(page, 'Entry updated.'), 'No "Entry updated." message');
    const row2 = page.getByText(/— Corrected entry/).filter({ visible: true }).first();
    await clickLikeFinger(row2.locator('xpath=..').getByText('Delete', { exact: true }).first());
    await settle(page, 400);
    qa.expect(await hasText(page, 'Delete this entry? This cannot be undone.'), 'Delete did not ask first');
    await tap(page, 'Delete');
    await settle(page, 800);
    list = await ms();
    qa.expect(!list.some((m) => m.title === 'Corrected entry') && list.length === 2, `Stored after delete: ${list.map((m) => m.title).join(', ')}`);
    qa.expect(!(await hasText(page, 'Corrected entry', { exact: false })), 'Deleted milestone still listed');
    return 'Edit pre-filled and saved; Delete confirmed and removed';
  });

  // ---- Scans
  await qa.check('PREG-37', 'Ultrasound & Scan Records: Save with scan type empty', 'Error shown, nothing saved', async () => {
    await openPregTab(page);
    await tap(page, 'Ultrasound & Scan Records');
    const t0 = await screenText(page);
    qa.expect(t0.includes('Scans') && t0.includes('+ Add Scan Record'), 'Scans page not shown');
    await tap(page, '+ Add Scan Record');
    await tap(page, 'Save');
    await settle(page, 500);
    const txt = await screenText(page);
    const open = txt.includes('Findings / Notes');
    if (open) await cancelDialog(page);
    const n = ((await pregnancies(page)).find((p) => p.isActive)?.ultrasoundRecords || []).length;
    qa.expect(n === 0, 'An empty scan was saved');
    qa.expect(/required|enter/i.test(txt), `No message: Save does nothing${open ? ' and the dialog stays open' : ''}`);
  });

  await qa.check('PREG-38', 'Add a scan (NT scan, findings)', 'Listed "DD-MM-YYYY — NT Scan" with findings; card count 1', async () => {
    await openPregTab(page);
    await tap(page, 'Ultrasound & Scan Records');
    await tap(page, '+ Add Scan Record');
    // One-tap chip: saved as "NT Scan"
    await choose(page, 'Scan Type', 'NT scan');
    await fill(page, 'Findings / Notes', 'NT 1.2 mm, normal');
    await tap(page, 'Save');
    await settle(page, 800);
    const txt = await screenText(page);
    qa.expect(txt.includes(`${fmt(T())} — NT Scan`), 'Scan not listed');
    qa.expect(txt.includes('NT 1.2 mm, normal'), 'Findings missing');
    await openPregTab(page);
    qa.expect(/Ultrasound & Scan Records\nScans, reports & measurements\n1/.test(await screenText(page)), 'Card count is not 1');
  });

  // ---- Mother's health
  await qa.check('PREG-39', "Mother's Health Record: Save with every field empty", 'Error "enter at least one value" (as on the Global Health page), nothing saved', async () => {
    await openPregTab(page);
    await tap(page, "Mother's Health Record");
    await tap(page, '+ Add Health Record');
    await tap(page, 'Save');
    await settle(page, 800);
    const ud = await userData(page);
    const n = (ud.motherHealthRecords || []).length;
    const txt = await screenText(page);
    const msgShown = txt.includes('Enter at least one value.');
    // The refused dialog stays open with the reason: close it for the next checks
    if (msgShown) await cancelDialog(page);
    qa.expect(n === 0, `An empty health record was saved (list shows "Weight (kg): — • Blood Pressure …: — • Blood Sugar …: —")`);
    qa.expect(msgShown, 'No "Enter at least one value." message');
    return 'Refused with "Enter at least one value."';
  });

  // The weight stepper takes digits only, so an impossible number stands in for 'abc'
  await qa.check('PREG-40', "Mother's Health Record: weight 500, sugar 9999", 'Impossible values refused with the reason next to the field', async () => {
    await openPregTab(page);
    await tap(page, "Mother's Health Record");
    await tap(page, '+ Add Health Record');
    await fill(page, 'Weight (kg)', '500');
    await fill(page, 'Blood Sugar (mg/dL)', '9999');
    await tap(page, 'Save');
    await settle(page, 800);
    const txt = await screenText(page);
    const refused = /Weight must be a number/.test(txt);
    if (refused) await cancelDialog(page);
    qa.expect(!txt.includes('Weight (kg): 500'), 'Saved and listed as "Weight (kg): 500", Blood Sugar 9999');
    qa.expect(refused, 'No message saying why it was refused');
  });

  await qa.check('PREG-41', "Mother's Health Record: valid entry", 'Listed with weight 62.5, BP 118/76, sugar 95; card count matches the list', async () => {
    await openPregTab(page);
    await tap(page, "Mother's Health Record");
    await tap(page, '+ Add Health Record');
    await fill(page, 'Weight (kg)', '62.5');
    // Two steppers, saved together as "118/76"
    await fill(page, 'Blood pressure: top number', '118');
    await fill(page, 'Blood pressure: bottom number', '76');
    await fill(page, 'Blood Sugar (mg/dL)', '95');
    await tap(page, 'Save');
    await settle(page, 800);
    const txt = await screenText(page);
    qa.expect(/Weight \(kg\): 62\.5 • Blood Pressure \(e\.g\., 118\/76\): 118\/76 • Blood Sugar \(mg\/dL\): 95/.test(txt), 'Record not listed as entered');
    const items = (txt.match(/Weight \(kg\):/g) || []).length;
    await openPregTab(page);
    const c = /Mother's Health Record\nWeight, BP, sugar & personal notes\n(\d+)/.exec(await screenText(page))?.[1];
    qa.expect(Number(c) === items, `Card count ${c}, list has ${items}`);
    return `${items} records, card count ${c}`;
  });

  await qa.check('PREG-42', "Mother's Health Record: breadcrumb and Back", 'Breadcrumb "Pregnancy" and the back arrow both return to the Pregnancy page', async () => {
    await openPregTab(page);
    await tap(page, "Mother's Health Record");
    await tap(page, 'Pregnancy', { nth: 'first' });
    qa.expect(await hasText(page, 'Pregnancy & IVF Tracker'), 'Breadcrumb did not return');
    await tap(page, "Mother's Health Record");
    await page.getByLabel('Back', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 500);
    qa.expect(await hasText(page, 'Pregnancy & IVF Tracker'), 'Back did not return');
  });

  await qa.check('PREG-43', 'Pregnancy Medicine Reminders link', 'Opens the Medicines sub-page (breadcrumb Pregnancy › Medicines) and returns', async () => {
    await openPregTab(page);
    await tap(page, 'Pregnancy Medicine Reminders');
    const txt = await screenText(page);
    qa.expect(txt.includes('Medicines'), 'Medicines page not shown');
    await tap(page, 'Pregnancy', { nth: 'first' });
    qa.expect(await hasText(page, 'Pregnancy & IVF Tracker'), 'Breadcrumb did not return');
  });

  // ---- History, one active, end and restart
  await qa.check('PREG-44', 'Pregnancy History with one active pregnancy', 'One item: LMP and EDD, ACTIVE, Week/Day same as tracker, Edit and Close buttons, "+ Start New Pregnancy"', async () => {
    await openPregTab(page);
    const tr = await trackerState(page);
    await tap(page, 'Pregnancy History');
    const txt = await screenText(page);
    qa.expect(txt.includes(`Last Menstrual Period (LMP): ${fmt(lmp)} • Estimated Delivery Date (EDD): ${fmt(addDays(lmp, 280))}`), 'LMP/EDD line wrong');
    qa.expect(/\bActive\b/.test(txt), 'No Active badge');
    qa.expect(txt.includes(`Week ${tr.week}, Day ${tr.day}`), 'Week/Day differs from tracker');
    for (const s of ['Edit', 'Close this pregnancy', '+ Start New Pregnancy']) qa.expect(txt.includes(s), `"${s}" missing`);
  });

  await qa.check('PREG-45', 'Start New Pregnancy while one is active, then Cancel the question', 'Asks "A pregnancy is still running" (Baby is born / Pregnancy ended / Cancel); Cancel keeps the current one unchanged', async () => {
    await tap(page, '+ Start New Pregnancy');
    const lmpField = await inputVal(page, LMP_LABEL);
    await pickDate(page, LMP_LABEL, addDays(T(), -30));
    await pressActivate(page);
    const txt = await screenText(page);
    qa.expect(txt.includes('A pregnancy is still running'), 'No question shown');
    for (const s of ['Baby is born', 'Pregnancy ended']) qa.expect(txt.includes(s), `"${s}" missing`);
    await tap(page, 'Cancel');
    const ps = await pregnancies(page);
    qa.expect(ps.length === 1 && ps[0].lmpDate === lmp, `After Cancel there are ${ps.length} pregnancies`);
    return `New form LMP was "${lmpField}"`;
  });

  await qa.check('PREG-46', 'Start New Pregnancy: answer "Baby is born"', 'Old one shows "Baby born" with closed date, new one ACTIVE (LMP 30 days ago); only one ACTIVE; Home shows the new one', async () => {
    await openPregTab(page);
    await tap(page, 'Pregnancy History');
    await tap(page, '+ Start New Pregnancy');
    await pickDate(page, LMP_LABEL, addDays(T(), -30));
    await pressActivate(page);
    await tap(page, 'Baby is born');
    await settle(page, 1000);
    const ps = await pregnancies(page);
    qa.expect(ps.filter((p) => p.isActive).length === 1, `${ps.filter((p) => p.isActive).length} active pregnancies`);
    const old = ps.find((p) => p.lmpDate === lmp);
    qa.expect(old && old.status === 'delivered', `Old one has status ${old?.status}`);
    await openPregTab(page);
    await tap(page, 'Pregnancy History');
    const txt = await screenText(page);
    qa.expect((txt.match(/\bActive\b/g) || []).length === 1, 'History does not show exactly one ACTIVE');
    qa.expect(/Baby born/.test(txt), 'Old pregnancy not labelled "Baby born"');
    return verifyProgress(qa, page, addDays(T(), -30));
  });

  await qa.check('PREG-47', 'Close this pregnancy → Pregnancy ended', '"Pregnancy closed. It is kept in your history."; Pregnancy tab back to the start form; Home strip no longer shows a pregnancy; history shows Ended with today as closed date', async () => {
    await openPregTab(page);
    await tap(page, 'Pregnancy History');
    await tap(page, 'Close this pregnancy');
    qa.expect(await hasText(page, 'Close this pregnancy?'), 'No confirmation');
    await tap(page, 'Pregnancy ended');
    await settle(page, 1000);
    qa.expect(await hasText(page, 'Pregnancy closed. It is kept in your history.'), 'No message');
    qa.expect(await hasText(page, 'From Last Period (LMP)'), 'Start form not shown');
    const lmpField = await inputVal(page, LMP_LABEL);
    qa.expect(lmpField === '', `Start form LMP pre-filled with "${lmpField}"`);
    await tap(page, 'Pregnancy History');
    const txt = await screenText(page);
    qa.expect(txt.includes(`closed ${fmt(T())}`), 'No closed date');
    qa.expect(!/\bActive\b/.test(txt), 'Still an ACTIVE badge');
    const h = await homeState(page);
    qa.expect(h.week === null && h.pillWeek === null, 'Home still shows the pregnancy');
  });

  await qa.check('PREG-48', 'Period tab after closing', 'Paused notice gone', async () => {
    await goTab(page, 'Period');
    qa.expect(!(await hasText(page, 'Pregnancy Mode active: future predictions paused.')), 'Still shows "Pregnancy Mode active: future predictions paused."');
  });

  await qa.check('PREG-49', 'Restart the ended pregnancy (none active)', 'Asks "Restart this pregnancy?"; after Restart it is ACTIVE again with its dates; Home shows it', async () => {
    await openPregTab(page);
    await tap(page, 'Pregnancy History');
    const restartBtns = page.getByText('Restart', { exact: true }).filter({ visible: true });
    // newest first: the first Restart belongs to the pregnancy started 30 days ago
    await restartBtns.first().click();
    await settle(page, 400);
    qa.expect(await hasText(page, 'Restart this pregnancy?'), 'No confirmation');
    qa.expect(await hasText(page, 'It becomes your active pregnancy again with its saved dates and records.'), 'Wrong message');
    await tap(page, 'Restart');
    await settle(page, 1000);
    const msgShown = await hasText(page, 'Pregnancy restarted.');
    const badge = /\bActive\b/.test(await screenText(page));
    qa.expect((await activeCount(page)) === 1, 'Not exactly one active');
    const out = await verifyProgress(qa, page, addDays(T(), -30));
    qa.expect(msgShown, `Restarted (${out}) but the History page shows no "Pregnancy restarted." message${badge ? ' (only the badge changes to ACTIVE)' : ''}`);
    return out;
  });

  await qa.check('PREG-50', 'Restart the delivered pregnancy while another is active', 'Warns the running one will be closed; after Restart only the restarted one is ACTIVE', async () => {
    await openPregTab(page);
    await tap(page, 'Pregnancy History');
    await tap(page, 'Restart', { nth: 'first' });
    qa.expect(await hasText(page, 'It becomes your active pregnancy again. The one running now will be closed and kept in your history.'), 'No warning about the running one');
    await tap(page, 'Restart');
    await settle(page, 1000);
    const ps = await pregnancies(page);
    const act = ps.filter((p) => p.isActive);
    qa.expect(act.length === 1 && act[0].lmpDate === lmp, `Active: ${act.map((p) => p.lmpDate).join(', ')}`);
    await openPregTab(page);
    await tap(page, 'Pregnancy History');
    qa.expect(((await screenText(page)).match(/\bActive\b/g) || []).length === 1, 'History does not show exactly one ACTIVE');
  });

  await qa.check('PREG-51', 'Breadcrumb on Pregnancy History', '"Pregnancy" breadcrumb returns to the Pregnancy page', async () => {
    await tap(page, 'Pregnancy', { nth: 'first' });
    qa.expect(await hasText(page, 'Pregnancy & IVF Tracker'), 'Did not return');
  });

  await qa.check('PREG-52', 'Restarted pregnancy keeps its records', 'Milestones, scans and health records logged earlier are still there', async () => {
    await openPregTab(page);
    const txt = await screenText(page);
    qa.expect(/Pregnancy Milestones\nKey dates & symptoms\n2/.test(txt), 'Milestone count is not 2');
    qa.expect(/Ultrasound & Scan Records\nScans, reports & measurements\n1/.test(txt), 'Scan count is not 1');
  });
});

// ---------------------------------------------------------------------------------------------

test('pregnancy: past the due date', async ({ page }) => {
  const qa = createAreaQA(page, AREA);
  await register(page);
  const lmp = addDays(T(), -285);
  await activateWith(page, 'lmp', { lmp });

  await qa.check('PREG-53', 'Due date has passed (LMP 285 days ago)', '"Your due date has passed" card with "Close this pregnancy"; Week 41, Day 5', async () => {
    await openPregTab(page);
    qa.expect(await hasText(page, 'Your due date has passed'), 'No past-due card');
    return verifyProgress(qa, page, lmp);
  });

  await qa.check('PREG-54', 'Past-due card: Close this pregnancy → Baby is born', 'Congratulations message; Home moves to child care (add your baby)', async () => {
    await openPregTab(page);
    await tap(page, 'Close this pregnancy', { nth: 'first' });
    await tap(page, 'Baby is born');
    await settle(page, 1000);
    qa.expect(await hasText(page, /Congratulations! Pregnancy closed/), 'No congratulations message');
    const h = await homeState(page);
    qa.expect(h.week === null, 'Home still shows the pregnancy');
    qa.expect(/Child|child|baby/.test(h.text.split('Care Calendar')[0]), 'Home does not move to child care');
  });
});

// ---------------------------------------------------------------------------------------------

test('pregnancy: Hindi', async ({ page }) => {
  const qa = createAreaQA(page, AREA);
  await register(page);
  await activateWith(page, 'lmp', { lmp: addDays(T(), -84) });
  await switchToHindi(page);

  await qa.check('PREG-56', 'Pregnancy tracker in Hindi', 'Baby size, weekly summary and milestone text are in Hindi', async () => {
    await goTabAt(page, 2);
    const txt = await screenText(page);
    const english = ['Lime', 'Reflexes begin', 'End of 1st Trimester', 'Poppy seed', 'Positive pregnancy confirmation window'].filter((s) => txt.includes(s));
    qa.expect(english.length === 0, `English on the Hindi tracker: ${english.join(', ')}`);
  });

  await qa.check('PREG-57', 'Week info dialog in Hindi', 'Dialog texts ("At Week …", trimester explanation, "Why Compared Like This?") are in Hindi', async () => {
    await goTabAt(page, 2);
    await tap(page, /बेबी साइज़ गाइड/, { exact: false });
    await settle(page, 600);
    const txt = await screenText(page);
    await tap(page, 'बंद करें');
    const english = ['Why Compared Like This?', 'Obstetric guides compare', 'Trimester 3 prepares', 'Trimester 2 is', 'Watch Guide Video'].filter((s) => txt.includes(s));
    qa.expect(english.length === 0, `English in the Hindi dialog: ${english.join(', ')}`);
  });
});
