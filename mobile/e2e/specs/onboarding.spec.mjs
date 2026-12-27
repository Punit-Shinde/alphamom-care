// Area: onboarding (ONB). The three onboarding steps for each stage / method / child answer, Back
// paths, the saved period and pregnancy on their own screens, Account > My Phase & Modules
// switching back and forth (records kept), the conflict prompt, and a Hindi run for cut-off text.
import { test } from '@playwright/test';
import {
  createQA,
  register,
  goTab,
  tap,
  fill,
  pickDate,
  screenText,
  hasText,
  settle,
  todayIst,
  setPhase,
  ONB,
} from '../lib/qa.mjs';
import { clippedTexts, englishLeftovers } from '../lib/account-helpers.mjs';
import { pickTypedDate } from '../lib/children-helpers.mjs';
// Pregnancy / IVF / IUI date fields are typed or quick date fields (no tap on the label)
import { pickDate as pickPregDate } from '../lib/preg-helpers.mjs';
import { L, registerInLang, navLabels, goTabMatching, stepText, loggedPeriodStarts } from '../lib/onboarding-helpers.mjs';

const finishWith = async (page, hasChildren) => {
  await page.getByText(ONB.childTitle).first().waitFor({ timeout: 10_000 });
  await tap(page, hasChildren ? 'Yes' : 'No');
  await tap(page, 'Finish');
  await page.getByLabel('Notifications', { exact: false }).first().waitFor({ timeout: 30_000 });
  await settle(page, 1200);
  await dismissTourIfAny(page);
};

async function dismissTourIfAny(page) {
  for (let i = 0; i < 4; i++) {
    const next = page.getByText(/^(Next|Done)$/).filter({ visible: true });
    const skip = page.getByText('Skip', { exact: true }).filter({ visible: true });
    if (!(await next.count()) || !(await skip.count())) return;
    await skip.last().click();
    await settle(page, 500);
  }
}

/** "Now: ..." on Account > My Phase & Modules, then back to Account. */
async function phaseNow(page) {
  await goTab(page, 'Account');
  const card = page.getByText(/^Now: /).filter({ visible: true }).first();
  await card.waitFor({ timeout: 8000 });
  return card.innerText();
}

const has = (labels, re) => labels.some((l) => re.test(l || ''));
const PERIOD_TAB = /^Periods?$/;
const PREG_TAB = /^(Pregnancy|IVF \/ IUI|IVF|IUI)$/;
const CHILD_TAB = /^(Child Care|Child|Children)$/;

test('onboarding: track periods with a saved cycle', async ({ page }) => {
  const qa = createQA(page, 'onboarding');
  await register(page, { phase: null });
  const start = todayIst(-12);
  const end = todayIst(-8);

  await qa.check('ONB-01', 'Stage step after Accept & Continue', 'Step 1 of 3, four stages (child one smaller), Continue only, nothing cut off at 412 px', async () => {
    const txt = await screenText(page);
    for (const s of Object.values(ONB.stages)) qa.expect(txt.includes(s), `Missing stage "${s}"`);
    qa.expect((await stepText(page)) === 'Step 1 of 3', 'Step counter missing');
    await page.getByLabel('Back', { exact: true }).first().click();
    await tap(page, 'Cancel');
    qa.expect((await stepText(page)) === 'Step 1 of 3', 'Cancel left onboarding');
    qa.expect(!(await hasText(page, 'Skip', { exact: true })), 'Unexpected Skip');
    qa.expect(await hasText(page, 'Continue', { exact: true }), 'No Continue');
    const clipped = await clippedTexts(page);
    qa.expect(clipped.length === 0, `Cut off: ${JSON.stringify(clipped.slice(0, 3))}`);
  });

  await qa.check('ONB-02', 'Select Track my periods', 'Period setup opens (Step 2 of 3)', async () => {
    await tap(page, ONB.stages.period);
    await tap(page, 'Continue');
    qa.expect((await stepText(page)) === 'Step 2 of 3', `Step: ${await stepText(page)}`);
    qa.expect(await hasText(page, 'Your last period', { exact: true }), 'Period setup not shown');
  });

  await qa.check('ONB-03', 'Continue with no period start date', 'Error asks for the date; stays on step 2', async () => {
    await tap(page, 'Continue');
    qa.expect(await hasText(page, /Pick the date your last period started/), 'No error');
    qa.expect((await stepText(page)) === 'Step 2 of 3', 'Moved on');
  });

  await qa.check('ONB-04', 'Custom cycle length out of range (50)', 'Error 20 to 45 days; nothing saved', async () => {
    qa.expect(await pickDate(page, 'Last period start date', start), 'Start day disabled');
    await tap(page, 'Custom');
    await fill(page, 'Cycle length (days)', '50');
    await tap(page, 'Continue');
    qa.expect(await hasText(page, /between 20 and 45 days/), 'No range error');
    qa.expect((await stepText(page)) === 'Step 2 of 3', 'Moved on');
  });

  await qa.check('ONB-05', 'Save a period: start, end, 32 days', 'Moves to the child question (Step 3 of 3)', async () => {
    qa.expect(await pickDate(page, 'Last period end date', end), 'End day disabled');
    await tap(page, '32 days');
    await tap(page, 'Continue');
    qa.expect((await stepText(page)) === 'Step 3 of 3', `Step: ${await stepText(page)}`);
    qa.expect(await hasText(page, ONB.childTitle), 'Child question missing');
  });

  await qa.check('ONB-06', 'Back to step 2 and Continue again', 'Shows "Period saved.", Continue corrects it (no second period)', async () => {
    await page.getByLabel('Back', { exact: true }).filter({ visible: true }).first().click();
    await settle(page);
    qa.expect(await hasText(page, 'Period saved.', { exact: true }), 'No saved notice');
    await tap(page, 'Continue');
    qa.expect((await stepText(page)) === 'Step 3 of 3', 'Did not move on');
  });

  await qa.check('ONB-07', 'Answer No and Finish', 'App opens: Home, Period tab, Meds & Care; no Child tab', async () => {
    await finishWith(page, false);
    const labels = await navLabels(page);
    qa.expect(has(labels, PERIOD_TAB), `No Period tab: ${labels.join(', ')}`);
    qa.expect(!has(labels, CHILD_TAB), `Child tab shown: ${labels.join(', ')}`);
    return labels.join(', ');
  });

  await qa.check('ONB-08', 'The saved period on the Period screen', 'One logged period with its start date; average cycle 32 days', async () => {
    await goTabMatching(page, PERIOD_TAB);
    const txt = await screenText(page);
    qa.expect(/1 Logged/.test(txt), 'Not 1 logged period');
    qa.expect(/32 Days/.test(txt), 'Avg cycle not 32 days');
    const found = await loggedPeriodStarts(page, [start]);
    qa.expect(found.length === 1, `Start ${start} not in the history`);
  });

  await qa.check('ONB-09', 'Reload after finishing', 'Onboarding is not shown again', async () => {
    await page.reload();
    await page.getByLabel('Notifications', { exact: false }).first().waitFor({ timeout: 60_000 });
    qa.expect(!(await hasText(page, ONB.stageTitle)), 'Onboarding shown again');
  });

  await qa.check('ONB-10', 'My Phase & Modules shows the stage', '"Now: Track my periods", child switch off', async () => {
    const now = await phaseNow(page);
    qa.expect(now === 'Now: Track my periods', now);
    await tap(page, ONB.myPhase);
    const sw = page.getByRole('switch', { name: ONB.childSwitch }).last();
    qa.expect(!(await sw.isChecked()), 'Child switch on');
  });
});

test('onboarding: trying naturally, with a child', async ({ page }) => {
  const qa = createQA(page, 'onboarding');
  await register(page, { phase: null });

  await qa.check('ONB-11', 'Trying to conceive: method choice', 'Step 2 asks "How are you trying?" with Natural / IVF / IUI; Natural shows the period setup', async () => {
    await tap(page, ONB.stages.trying);
    await tap(page, 'Continue');
    qa.expect(await hasText(page, 'How are you trying?', { exact: true }), 'No method question');
    for (const m of ['Natural', 'IVF', 'IUI']) qa.expect(await hasText(page, m, { exact: true }), `No ${m}`);
    qa.expect(await hasText(page, 'Last period start date', { exact: true }), 'No period setup for Natural');
  });

  await qa.check('ONB-12', 'Save the setup, Yes to a child, Finish', 'Tabs: Home, Period, Child, Meds & Care', async () => {
    await pickDate(page, 'Last period start date', todayIst(-12));
    await tap(page, 'Continue');
    await finishWith(page, true);
    const labels = await navLabels(page);
    qa.expect(has(labels, PERIOD_TAB), `No Period tab: ${labels.join(', ')}`);
    qa.expect(has(labels, CHILD_TAB), `No Child tab: ${labels.join(', ')}`);
    return labels.join(', ');
  });

  await qa.check('ONB-13', 'My Phase & Modules after trying naturally', '"Now: Trying to conceive · Natural"; child switch on', async () => {
    const now = await phaseNow(page);
    qa.expect(now === 'Now: Trying to conceive · Natural', now);
    await tap(page, ONB.myPhase);
    qa.expect(await page.getByRole('switch', { name: ONB.childSwitch }).last().isChecked(), 'Child switch off');
  });

  await qa.check('ONB-14', 'Natural setup saved a period', 'Period screen has a logged period', async () => {
    await goTabMatching(page, PERIOD_TAB);
    const txt = await screenText(page);
    qa.expect(/[1-9]\d* Logged/.test(txt), 'No period was saved');
  });
});

test('onboarding: trying with IVF', async ({ page }) => {
  const qa = createQA(page, 'onboarding');
  await register(page, { phase: null });

  await qa.check('ONB-15', 'Trying with IVF', 'No period form; a note says the cycle is logged on the IVF/IUI tab', async () => {
    await tap(page, ONB.stages.trying);
    await tap(page, 'Continue');
    await tap(page, 'IVF');
    qa.expect(!(await hasText(page, 'Last period start date', { exact: true })), 'Period form shown');
    qa.expect(await hasText(page, /Log your IVF cycle on the IVF\/IUI tab/), 'No note');
  });

  await qa.check('ONB-16', 'Continue, No, Finish', 'Middle tab is the IVF / IUI one; no Period tab; "Now: Trying to conceive · IVF"', async () => {
    await tap(page, 'Continue');
    await finishWith(page, false);
    const labels = await navLabels(page);
    qa.expect(!has(labels, PERIOD_TAB), `Period tab shown: ${labels.join(', ')}`);
    qa.expect(has(labels, PREG_TAB), `No IVF tab: ${labels.join(', ')}`);
    const now = await phaseNow(page);
    qa.expect(now === 'Now: Trying to conceive · IVF', now);
    return labels.join(', ');
  });
});

test('onboarding: pregnant after IVF (transfer date)', async ({ page }) => {
  const qa = createQA(page, 'onboarding');
  await register(page, { phase: null });

  await qa.check('ONB-17', 'Pregnant with IVF', '"How did you conceive?"; IVF opens the form on From Embryo Transfer', async () => {
    await tap(page, ONB.stages.pregnancy);
    await tap(page, 'Continue');
    qa.expect(await hasText(page, 'How did you conceive?', { exact: true }), 'No method question');
    await tap(page, 'IVF');
    qa.expect(await hasText(page, 'Transfer Date', { exact: true }), 'Transfer date field not shown');
  });

  await qa.check('ONB-18', 'Continue with no transfer date', 'Error from the pregnancy form; stays on step 2', async () => {
    await tap(page, 'Continue');
    qa.expect((await stepText(page)) === 'Step 2 of 3', 'Moved on');
    const txt = await screenText(page);
    qa.expect(/transfer date/i.test(txt) && /required|pick|enter|select/i.test(txt), 'No error');
  });

  await qa.check('ONB-19', 'Transfer 20 days ago, Continue, Finish', 'Pregnancy saved; Pregnancy tab shows it; "Now: I\'m pregnant · IVF"', async () => {
    qa.expect(await pickPregDate(page, 'Transfer Date', todayIst(-20)), 'Day disabled');
    await tap(page, 'Continue');
    await finishWith(page, false);
    const now = await phaseNow(page);
    qa.expect(now === "Now: I'm pregnant · IVF", now);
    await goTabMatching(page, /^Pregnancy$/);
    const txt = await screenText(page);
    // Day 5 transfer 20 days ago = 2w5d + 20 days = 5w4d
    qa.expect(/Week 5|5 weeks|5w/i.test(txt), `Week not shown: ${txt.slice(0, 200)}`);
  });
});

test('onboarding: pregnant naturally, then the conflict prompt', async ({ page }) => {
  const qa = createQA(page, 'onboarding');
  await register(page, { phase: null });

  await qa.check('ONB-20', 'Pregnant, Natural, LMP 60 days ago', 'Saved; Pregnancy tab shows week 9; "Now: I\'m pregnant · Natural"', async () => {
    await tap(page, ONB.stages.pregnancy);
    await tap(page, 'Continue');
    qa.expect(await hasText(page, 'From Last Period (LMP)', { exact: true }), 'Form not on LMP');
    qa.expect(await pickPregDate(page, 'Last Menstrual Period (LMP)', todayIst(-60)), 'Day disabled');
    await tap(page, 'Continue');
    qa.expect(await hasText(page, ONB.childTitle), 'Did not move on');
    await finishWith(page, false);
    const now = await phaseNow(page);
    qa.expect(now === "Now: I'm pregnant · Natural", now);
    await goTabMatching(page, /^Pregnancy$/);
    const txt = await screenText(page);
    qa.expect(/Week 9|9 weeks|9w/i.test(txt), 'Week 9 not shown');
  });

  await qa.check('ONB-21', 'My Phase: pick Track my periods while pregnant', 'Warning on the page; Save asks Live birth / Ended / Cancel', async () => {
    await goTab(page, 'Account');
    await tap(page, ONB.myPhase);
    await tap(page, ONB.stages.period);
    qa.expect(await hasText(page, /Your active pregnancy decides what the app shows/), 'No warning on page');
    await tap(page, 'Save changes');
    qa.expect(await hasText(page, 'A pregnancy is active', { exact: true }), 'No prompt');
    for (const b of ['Live birth', 'Ended', 'Cancel']) qa.expect(await hasText(page, b, { exact: true }), `No ${b}`);
  });

  await qa.check('ONB-22', 'Cancel the prompt', 'Nothing changes: still pregnant', async () => {
    await tap(page, 'Cancel');
    const now = await phaseNow(page);
    qa.expect(now === "Now: I'm pregnant · Natural", now);
  });

  await qa.check('ONB-23', 'Pick periods again and choose Ended', 'Pregnancy closed (kept in history), "Now: Track my periods", Period tab back', async () => {
    await tap(page, ONB.myPhase);
    await tap(page, ONB.stages.period);
    await tap(page, 'Save changes');
    await tap(page, 'Ended');
    await settle(page, 1200);
    qa.expect(await hasText(page, 'Your phase is updated.', { exact: true }), 'No saved message');
    const now = await phaseNow(page);
    qa.expect(now === 'Now: Track my periods', now);
    const labels = await navLabels(page);
    qa.expect(has(labels, PERIOD_TAB) && !has(labels, /^Pregnancy$/), labels.join(', '));
  });
});

test('onboarding: just my child, and required steps', async ({ page, browser }) => {
  const qa = createQA(page, 'onboarding');
  await register(page, { phase: null });

  await qa.check('ONB-24', 'Just my child / family meds', 'Finish right away; tabs Home, Child, Meds & Care; no Period / Pregnancy', async () => {
    await tap(page, ONB.stages.child_only);
    qa.expect(!(await hasText(page, 'Finish', { exact: true })), 'Unexpected Finish');
    await tap(page, 'Continue');
    await page.getByLabel('Notifications', { exact: false }).first().waitFor({ timeout: 30_000 });
    await settle(page, 1000);
    await dismissTourIfAny(page);
    const labels = await navLabels(page);
    qa.expect(has(labels, CHILD_TAB), `No Child tab: ${labels.join(', ')}`);
    qa.expect(!has(labels, PERIOD_TAB) && !has(labels, PREG_TAB), `Extra tab: ${labels.join(', ')}`);
    return labels.join(', ');
  });

  await qa.check('ONB-25', 'Child switch with Just my child', 'On and locked', async () => {
    await goTab(page, 'Account');
    await tap(page, ONB.myPhase);
    const sw = page.getByRole('switch', { name: ONB.childSwitch }).last();
    qa.expect(await sw.isChecked(), 'Off');
    qa.expect(await sw.isDisabled(), 'Not locked');
  });

  const page2 = await browser.newPage();
  const qa2 = createQA(page2, 'onboarding');
  await register(page2, { phase: null, mobile: '9876500001' });
  await qa2.check('ONB-26', 'Required onboarding steps', 'Back returns one step and keeps the period date', async () => {
    await tap(page2, ONB.stages.period);
    await tap(page2, 'Continue');
    await tap(page2, 'Back');
    qa2.expect((await stepText(page2)) === 'Step 1 of 3', 'Did not return to stage selection');
    await tap(page2, 'Continue');
    await pickDate(page2, 'Last period start date', todayIst(-12));
    await tap(page2, 'Continue');
    qa2.expect((await stepText(page2)) === 'Step 3 of 3', 'Child step missing');
    await tap(page2, 'Back');
    qa2.expect((await stepText(page2)) === 'Step 2 of 3', 'Did not return to setup');
    await tap(page2, 'Continue');
    await finishWith(page2, false);
    const labels = await navLabels(page2);
    qa2.expect(has(labels, PERIOD_TAB) && !has(labels, CHILD_TAB), labels.join(', '));
  });
  await page2.close();
});

test('onboarding: My Phase & Modules switching back and forth', async ({ page }) => {
  const qa = createQA(page, 'onboarding');
  await register(page, { phase: null });
  const starts = [todayIst(-10)];
  await tap(page, 'Continue');
  await pickDate(page, 'Last period start date', starts[0]);
  await tap(page, 'Continue');
  await finishWith(page, false);

  const periodCount = async () => {
    await goTabMatching(page, PERIOD_TAB);
    const logged = Number(((await screenText(page)).match(/(\d+) Logged/) || [])[1] || 0);
    const listed = (await loggedPeriodStarts(page, starts)).length;
    return `${logged} logged, ${listed} listed`;
  };

  let before = '';
  await qa.check('ONB-27', 'Period screen before switching', 'The onboarding period is shown', async () => {
    before = await periodCount();
    qa.expect(before === '1 logged, 1 listed', before);
    return before;
  });

  await qa.check('ONB-28', 'Switch to Trying with IVF', 'Saved; Period tab replaced by the IVF / IUI tab', async () => {
    await setPhase(page, { stage: 'trying', method: 'ivf' });
    qa.expect(await hasText(page, 'Your phase is updated.', { exact: true }), 'No saved message');
    const labels = await navLabels(page);
    qa.expect(!has(labels, PERIOD_TAB) && has(labels, PREG_TAB), labels.join(', '));
  });

  await qa.check('ONB-29', 'Switch back to Track my periods', 'Period tab back with the same periods (nothing deleted)', async () => {
    await setPhase(page, { stage: 'period' });
    const labels = await navLabels(page);
    qa.expect(has(labels, PERIOD_TAB), labels.join(', '));
    const after = await periodCount();
    qa.expect(after === before, `Periods before ${before}, after ${after}`);
  });

  await qa.check('ONB-30', 'Turn the child switch on with no child', 'Saved; asks "Add your child now?" with Add child / Later', async () => {
    await setPhase(page, { hasChildren: true });
    qa.expect(await hasText(page, 'Add your child now?', { exact: true }), 'No add-child offer');
    qa.expect(await hasText(page, 'Add child', { exact: true }), 'No Add child button');
  });

  await qa.check('ONB-31', 'Add child from the offer', 'Child form opens; saving shows the Child tab with the child', async () => {
    await tap(page, 'Add child');
    await fill(page, 'Child Name *', 'Mira');
    const ok = await pickTypedDate(page, 'Date of Birth *', todayIst(-200));
    qa.expect(ok, 'DOB day disabled');
    await tap(page, 'Save');
    await settle(page, 1000);
    const labels = await navLabels(page);
    qa.expect(has(labels, CHILD_TAB), labels.join(', '));
    await goTabMatching(page, CHILD_TAB);
    qa.expect(await hasText(page, 'Mira'), 'Child not listed');
  });

  await qa.check('ONB-32', 'Same choice again', 'Save changes is disabled when nothing changed', async () => {
    const saved = await setPhase(page, { stage: 'period', hasChildren: true });
    qa.expect(saved === false, 'Save was enabled');
  });
});

test('onboarding: Hindi', async ({ page }) => {
  const qa = createQA(page, 'onboarding');
  await registerInLang(page, 'hi');
  const lang = 'hi';
  const checkClean = async (where) => {
    const clipped = await clippedTexts(page);
    qa.expect(clipped.length === 0, `${where}: cut off ${JSON.stringify(clipped.slice(0, 3))}`);
    const eng = englishLeftovers(await screenText(page), ['Asha', 'Test']);
    qa.expect(eng.length === 0, `${where}: English left: ${eng.slice(0, 8).join(', ')}`);
  };

  await qa.check('ONB-33', 'Hindi: stage step', 'All in Hindi, nothing cut off', async () => {
    qa.expect(await hasText(page, L(lang, 'stageTryingTitle'), { exact: true }), 'Stage not in Hindi');
    await checkClean('step 1');
  });

  await qa.check('ONB-34', 'Hindi: trying, period setup', 'All in Hindi, nothing cut off', async () => {
    await tap(page, L(lang, 'stageTryingTitle'));
    await tap(page, L(lang, 'onbContinue'));
    await tap(page, L(lang, 'onbCycleCustom'));
    await checkClean('step 2 trying');
  });

  await qa.check('ONB-35', 'Hindi: pregnant, IVF form', 'All in Hindi, nothing cut off', async () => {
    await page.getByLabel(L(lang, 'back'), { exact: true }).filter({ visible: true }).first().click();
    await settle(page);
    await tap(page, L(lang, 'stagePregnancyTitle'));
    await tap(page, L(lang, 'onbContinue'));
    await tap(page, 'IVF');
    await checkClean('step 2 pregnant');
  });

  await qa.check('ONB-36', 'Hindi: child step and finish', 'All in Hindi, nothing cut off; app opens', async () => {
    await tap(page, L(lang, 'back'));
    await tap(page, L(lang, 'stageTryingTitle'));
    await tap(page, L(lang, 'onbContinue'));
    await tap(page, 'IVF');
    await tap(page, L(lang, 'onbContinue'));
    await checkClean('step 3');
    await tap(page, L(lang, 'yes'));
    await tap(page, L(lang, 'onbFinish'));
    await page.getByRole('button', { name: L(lang, 'tab_settings'), exact: true }).first().waitFor({ timeout: 30_000 });
  });

  await qa.check('ONB-37', 'Hindi: My Phase & Modules', 'All in Hindi, nothing cut off', async () => {
    for (let i = 0; i < 4; i++) {
      const sk = page.getByText(L(lang, 'skip'), { exact: true }).filter({ visible: true });
      if (!(await sk.count())) break;
      await sk.last().click();
      await settle(page, 400);
    }
    await page.getByRole('button', { name: L(lang, 'tab_settings'), exact: true }).first().click();
    await settle(page, 800);
    await tap(page, L(lang, 'myPhaseTitle'));
    await tap(page, L(lang, 'stagePeriodTitle'));
    await checkClean('My Phase');
  });
});
