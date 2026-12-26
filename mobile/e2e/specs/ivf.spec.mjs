// IVF and IUI sub-tabs of the Pregnancy page: cycles with and without a start date, every
// field and choice, Log Cycle Event, transfer timeline, test results (Positive starts Pregnancy
// Mode), close, history, impossible dates, and the paused Period predictions. See BRIEF.md.
import { test } from '@playwright/test';
import { register, goTab, tap, fill, screenText, hasText, todayIst, settle, cancelDialog, clickLikeFinger } from '../lib/qa.mjs';
import {
  resetResults,
  createAreaQA,
  addDays,
  fmt,
  expectedProgress,
  inputVal,
  choose,
  dropdownOptions,
  pickDate,
  pickTime,
  trackerState,
  homeState,
  userData,
  openPregTab,
  startForm,
  logPeriod,
  switchToHindi,
  goTabAt,
} from '../lib/preg-helpers.mjs';

const AREA = 'ivf';
resetResults(AREA);
const T = () => todayIst();

const ivfCycles = async (page) => (await userData(page))?.ivfCycles || [];
const iuiCycles = async (page) => (await userData(page))?.iuiCycles || [];
const pregs = async (page) => (await userData(page))?.pregnancies || [];

async function openIvfHistory(page) {
  await openPregTab(page, 'IVF');
  await tap(page, 'IVF History');
}
async function openIuiHistory(page) {
  await openPregTab(page, 'IUI');
  await tap(page, 'IUI History');
}
async function newIvfForm(page) {
  await openIvfHistory(page);
  await tap(page, '+ Add IVF Cycle');
}
async function newIuiForm(page) {
  await openIuiHistory(page);
  await tap(page, '+ Add IUI Cycle');
}
/** The history list text of one cycle card, found by a unique piece of text in it. */
async function cardText(page, marker) {
  const txt = await screenText(page);
  const i = txt.indexOf(marker);
  if (i < 0) return '';
  const rest = txt.slice(i);
  // A card runs from its heading to the next card's "Edit" button (headings sit just before it)
  const edits = [...rest.matchAll(/\n(Edit|एडिट करें)\n/g)];
  const end = edits.length > 1 ? edits[1].index : rest.length;
  return rest.slice(0, Math.min(end, 1500));
}
/** History > Close cycle on the first active card > Completed / Cancelled. */
async function closeFirstActive(page, kind, outcome) {
  if (kind === 'ivf') await openIvfHistory(page);
  else await openIuiHistory(page);
  await tap(page, 'Close cycle', { nth: 'first' });
  await tap(page, outcome);
  await settle(page, 900);
}

// ---------------------------------------------------------------------------------------------

test('ivf: IVF cycles, transfer, Beta-hCG and Pregnancy Mode', async ({ page }) => {
  const qa = createAreaQA(page, AREA);
  await register(page);
  // A logged period, so the Period page has predictions for IVF to pause
  await logPeriod(page, addDays(T(), -20));

  await qa.check('IVF-01', 'IVF sub-tab with no cycles', 'History card (count 0), "IVF & Transfer Medicines", "+ Log Cycle Event" saying "No active cycle: starts a new one"', async () => {
    await openPregTab(page, 'IVF');
    const txt = await screenText(page);
    qa.expect(/IVF History\nStimulation, retrieval & transfer\n0/.test(txt), 'History card or its 0 count missing');
    qa.expect(txt.includes('IVF & Transfer Medicines'), 'Medicines card missing');
    qa.expect(txt.includes('+ Log Cycle Event') && txt.includes('No active cycle: starts a new one'), 'Log Cycle Event card wrong');
    qa.expect(!/\bTransfer\n/.test(txt.split('IUI')[0]), 'A separate Transfer tab is still shown');
  });

  await qa.check('IVF-02', 'IVF History page, empty', 'Breadcrumb Pregnancy › IVF History, "+ Add IVF Cycle", empty state; breadcrumb returns', async () => {
    await openIvfHistory(page);
    const txt = await screenText(page);
    for (const s of ['IVF History', '+ Add IVF Cycle', 'No records added yet.']) qa.expect(txt.includes(s), `"${s}" missing`);
    await tap(page, 'Pregnancy', { nth: 'first' });
    qa.expect(await hasText(page, 'Pregnancy & IVF Tracker'), 'Breadcrumb did not return');
  });

  await qa.check('IVF-03', 'New IVF cycle form defaults', 'Start date empty (not today), Transfer Type Fresh, Embryo Age Day 5, Transfer and Beta-hCG dates empty, result Pending, hint about Positive', async () => {
    await openPregTab(page, 'IVF');
    await tap(page, '+ Log Cycle Event');
    const v = {
      start: await inputVal(page, 'IVF Treatment Start Date'),
      type: await inputVal(page, 'Transfer Type'),
      age: await inputVal(page, 'Embryo Age Selection'),
      tdate: await inputVal(page, 'Transfer Date'),
      result: await inputVal(page, 'Pregnancy Test / Beta-hCG Result'),
    };
    const txt = await screenText(page);
    await cancelDialog(page);
    qa.expect(v.start === '', `Start date pre-filled "${v.start}"`);
    qa.expect(v.type === 'Fresh Transfer' && v.age === 'Day 5 Embryo', `Type "${v.type}", age "${v.age}"`);
    qa.expect(v.tdate === '', `Transfer date "${v.tdate}"`);
    qa.expect(v.result === 'Pending', `Result shows "${v.result}"`);
    qa.expect(txt.includes('Choosing Positive turns on Pregnancy Mode.'), 'Hint missing');
    return JSON.stringify(v);
  });

  await qa.check('IVF-04', 'One-tap choices', 'Transfer Type: Fresh / Frozen; Embryo Age: Day 3 / Day 5; Result: Pending / Positive / Negative', async () => {
    await newIvfForm(page);
    const read = (label) => dropdownOptions(page, label);
    const a = await read('Transfer Type');
    const b = await read('Embryo Age Selection');
    const c = await read('Pregnancy Test / Beta-hCG Result');
    await cancelDialog(page);
    qa.expect(a.includes('Fresh Transfer') && a.includes('Frozen Transfer'), `Transfer type list: ${a}`);
    qa.expect(b.includes('Day 3 Embryo') && b.includes('Day 5 Embryo'), `Embryo age list: ${b}`);
    qa.expect(/Pending/.test(c) && /Positive/.test(c) && /Negative/.test(c), `Result list: ${c}`);
  });

  await qa.check('IVF-05', 'Save an IVF cycle with every field empty', 'Asks for at least one date, nothing saved', async () => {
    await newIvfForm(page);
    await tap(page, 'Save IVF Cycle');
    await settle(page, 900);
    const n = (await ivfCycles(page)).length;
    const txt = await screenText(page);
    const msg = txt.includes('Enter at least a start, egg retrieval or transfer date.');
    // Refused: the dialog stays open with the reason; close it for the next checks
    if (msg) await cancelDialog(page);
    qa.expect(n === 0, `An empty cycle was saved and listed as "${(txt.match(/— • —/) || ['?'])[0]}" (Active)`);
    qa.expect(msg, 'No message saying a date is needed');
  });

  await qa.check('IVF-06', 'Home strip for an IVF cycle with no dates', 'No empty "Transfer Date:" label', async () => {
    if ((await ivfCycles(page)).length === 0) return 'No empty cycle to show (IVF-05 refused it)';
    const h = await homeState(page);
    const line = /IVF Tracker • .*\n.*/.exec(h.text)?.[0] || '';
    qa.expect(!/Transfer Date:\s*(\n|$)/.test(line + '\n'), `Home strip reads "${line.replace(/\n/g, ' / ')}"`);
  });

  await qa.check('IVF-07', 'Close cycle → Cancelled', 'Confirmation, "Cycle marked cancelled.", badge Cancelled, no Close button, Home leaves IVF', async () => {
    if ((await ivfCycles(page)).length === 0) return 'Skipped: no cycle';
    await openIvfHistory(page);
    await tap(page, 'Close cycle', { nth: 'first' });
    qa.expect(await hasText(page, 'Close this cycle?'), 'No confirmation');
    await tap(page, 'Cancelled');
    await settle(page, 900);
    qa.expect(await hasText(page, 'Cycle marked cancelled.'), 'No message');
    await openIvfHistory(page);
    const txt = await screenText(page);
    qa.expect(/Cancelled/.test(txt), 'No Cancelled badge');
    qa.expect(!txt.includes('Close cycle'), 'Close button still shown');
    const h = await homeState(page);
    qa.expect(!/IVF Tracker •/.test(h.text), 'Home still in IVF');
  });

  await qa.check('IVF-08', 'Egg Retrieval / Stimulation dates before the IVF start', 'Days before the start date are disabled', async () => {
    await newIvfForm(page);
    await pickDate(page, 'IVF Treatment Start Date', addDays(T(), -30));
    const egg = await pickDate(page, 'Egg Retrieval Date', addDays(T(), -35));
    await tap(page, 'Advanced Medical & Lab Details');
    const stim = await pickDate(page, 'Ovarian Stimulation Start Date', addDays(T(), -35));
    await cancelDialog(page);
    qa.expect(!egg && !stim, `Accepted: ${[egg && 'egg retrieval', stim && 'stimulation start'].filter(Boolean).join(', ')} 5 days before the start`);
  });

  await qa.check('IVF-09', 'Transfer date before the IVF start date', 'Disabled (a transfer cannot be before the cycle starts)', async () => {
    await newIvfForm(page);
    await pickDate(page, 'IVF Treatment Start Date', addDays(T(), -30));
    const ok = await pickDate(page, 'Transfer Date', addDays(T(), -40));
    await cancelDialog(page);
    qa.expect(!ok, 'A transfer date 10 days before the IVF start was accepted');
  });

  await qa.check('IVF-10', 'Transfer date before the egg retrieval date', 'Disabled for a fresh transfer', async () => {
    await newIvfForm(page);
    await pickDate(page, 'IVF Treatment Start Date', addDays(T(), -30));
    await pickDate(page, 'Egg Retrieval Date', addDays(T(), -16));
    const ok = await pickDate(page, 'Transfer Date', addDays(T(), -20));
    await cancelDialog(page);
    qa.expect(!ok, 'A fresh transfer 4 days before egg retrieval was accepted');
  });

  await qa.check('IVF-11', 'Beta-hCG date before the transfer date', 'Disabled', async () => {
    await newIvfForm(page);
    await pickDate(page, 'Transfer Date', addDays(T(), -10));
    const ok = await pickDate(page, 'Beta-hCG Blood Test Reminder (Date)', addDays(T(), -12));
    await cancelDialog(page);
    qa.expect(!ok, 'Beta-hCG 2 days before the transfer was accepted');
  });

  // The count steppers take digits only, so a part count and one above 100 stand in for "abc" and "-3"
  await qa.check('IVF-12', 'Eggs Retrieved "2.5", Embryos Frozen "150"', 'Refused with an error, nothing saved', async () => {
    const before = (await ivfCycles(page)).length;
    await newIvfForm(page);
    await pickDate(page, 'IVF Treatment Start Date', addDays(T(), -3));
    await fill(page, 'Fertility Clinic Details', 'Bad Numbers Clinic');
    await fill(page, 'Eggs Retrieved Count', '2.5');
    await fill(page, 'Embryos Frozen Count', '150');
    await tap(page, 'Save IVF Cycle');
    await settle(page, 900);
    const after = await ivfCycles(page);
    const refused = await hasText(page, 'Counts must be whole numbers from 0 to 100.');
    if (refused) await cancelDialog(page);
    const c = after.find((x) => x.clinicName === 'Bad Numbers Clinic');
    const card = await cardText(page, 'Bad Numbers Clinic');
    if (c) await closeFirstActive(page, 'ivf', 'Cancelled');
    qa.expect(after.length === before, `Saved: eggsRetrieved=${JSON.stringify(c?.eggsRetrieved)}, embryosFrozen=${c?.embryosFrozen}; card shows "${(/Embryos Frozen Count: [^\n]*/.exec(card) || [''])[0]}"`);
    qa.expect(refused, 'No message saying why it was refused');
  });

  const start = addDays(T(), -30);
  const egg = addDays(T(), -16);
  const transfer = addDays(T(), -11);
  const stim = addDays(T(), -28);
  let savedFeedback = [];
  await qa.check('IVF-13', 'Full IVF cycle with every field (fresh Day 5 transfer, Beta-hCG date left empty)', 'Card: start date • Nova IVF, Active, Dr. Mehta, Embryos Frozen 3, follicle and scan lines; timeline Started / Stimulation / Retrieval / Transfer (Fresh - Day 5) / Beta-hCG = transfer + 11', async () => {
    await newIvfForm(page);
    await pickDate(page, 'IVF Treatment Start Date', start);
    await fill(page, 'Fertility Clinic Details', 'Nova IVF');
    await fill(page, 'Doctor Name', 'Mehta');
    await pickDate(page, 'Egg Retrieval Date', egg);
    await pickDate(page, 'Transfer Date', transfer);
    await fill(page, 'Transfer Details', 'Single blastocyst, grade 4AA');
    await tap(page, 'Advanced Medical & Lab Details');
    await pickDate(page, 'Ovarian Stimulation Start Date', stim);
    await fill(page, 'Stimulation Phase Details', 'Gonal-F 225 IU');
    await fill(page, 'Add Follicle Monitoring Record', '6 follicles 14-18mm');
    await fill(page, 'Add Ultrasound & Blood Test Record', 'E2 1800');
    await fill(page, 'Eggs Retrieved Count', '12');
    await fill(page, 'Fertilization Updates', '8 fertilized');
    await fill(page, 'Add Embryo Development Record', '4 blastocysts');
    await fill(page, 'Embryos Frozen Count', '3');
    await fill(page, 'Embryo Freezing Details', 'Vitrified');
    const badge = /(\d+) filled/.exec(await screenText(page))?.[1];
    await tap(page, 'Save IVF Cycle');
    await settle(page, 1000);
    savedFeedback = (await screenText(page)).match(/IVF cycle saved\.|Nova IVF/g) || [];
    await openIvfHistory(page);
    // Detail lines sit behind "Show details" on each card (summary + timeline stay visible)
    await clickLikeFinger(page.getByText(/^Show details/).filter({ visible: true }).first());
    await settle(page, 300);
    const card = await cardText(page, `${fmt(start)} • Nova IVF`);
    qa.expect(card, 'Card heading "<start> • Nova IVF" missing');
    const want = [
      'Active',
      'Dr. Mehta • Embryos Frozen Count: 3',
      `Follicle monitoring (${fmt(T())}): 6 follicles 14-18mm`,
      `Scan / blood test (${fmt(T())}): E2 1800`,
      `IVF Cycle Started: ${fmt(start)}`,
      `Ovarian Stimulation: ${fmt(stim)}`,
      `Egg Retrieval: ${fmt(egg)}`,
      `Embryo Transfer (Fresh - Day 5): ${fmt(transfer)}`,
      `Beta-hCG Blood Test: ${fmt(addDays(transfer, 11))}`,
    ];
    const missing = want.filter((s) => !card.includes(s));
    qa.expect(missing.length === 0, `Missing on the card: ${missing.join(' | ')}`);
    // The two counts are steppers in the Egg retrieval card; transfer details moved into the section
    qa.expect(badge === '8', `Advanced badge said "${badge} filled" with 8 fields filled`);
  });

  await qa.check('IVF-14', 'Wording of the history card', 'Labels read naturally (not "Add Follicle Monitoring Record (date)" form-button text) and are translated', async () => {
    await openIvfHistory(page);
    // Detail lines sit behind "Show details" on each card (summary + timeline stay visible)
    await clickLikeFinger(page.getByText(/^Show details/).filter({ visible: true }).first());
    await settle(page, 300);
    const card = await cardText(page, `${fmt(start)} • Nova IVF`);
    qa.expect(!/• Add Follicle Monitoring Record \(/.test(card), 'History lines reuse the form labels: "• Add Follicle Monitoring Record (21-12-2026): …", "• Add Ultrasound & Blood Test Record (…)"');
  });

  await qa.check('IVF-51', 'IVF history card shows every logged detail', 'Eggs retrieved 12, fertilization, embryo development, freezing and transfer details and stimulation notes are visible somewhere after saving', async () => {
    await openIvfHistory(page);
    // Detail lines sit behind "Show details" on each card (summary + timeline stay visible)
    await clickLikeFinger(page.getByText(/^Show details/).filter({ visible: true }).first());
    await settle(page, 300);
    const card = await cardText(page, `${fmt(start)} • Nova IVF`);
    const missing = ['12', '8 fertilized', '4 blastocysts', 'Vitrified', 'Single blastocyst, grade 4AA', 'Gonal-F 225 IU'].filter((s) => !card.includes(s));
    await tap(page, 'Edit', { nth: 'first' });
    await tap(page, 'Advanced Medical & Lab Details');
    const form = await screenText(page);
    const devInForm = (await page.locator('input, textarea').evaluateAll((els) => els.map((e) => e.value))).join('|');
    await cancelDialog(page);
    const nowhere = missing.filter((s) => !devInForm.includes(s));
    qa.expect(missing.length === 0, `Not on the history card: ${missing.join(', ')}${nowhere.length ? `; not even in the Edit form: ${nowhere.join(', ')}` : ''}`);
    return form.length ? 'ok' : '';
  });

  await qa.check('IVF-48', 'Confirmation after saving a cycle from the IVF History page', '"IVF cycle saved." shown where the user is', async () => {
    qa.expect(savedFeedback.includes('IVF cycle saved.'), 'No confirmation on the History page: the "IVF cycle saved." message is only drawn on the Pregnancy page, which is not showing');
  });

  await qa.check('IVF-15', 'Home strip during the IVF cycle', 'IVF Tracker • Nova IVF; Start Date and Beta-hCG date', async () => {
    const h = await homeState(page);
    qa.expect(h.text.includes('IVF Tracker • Nova IVF'), 'Strip title wrong');
    qa.expect(h.text.includes(`Start Date: ${fmt(start)} • Beta-hCG Blood Test Reminder: ${fmt(addDays(transfer, 11))}`), `Strip line: ${/IVF Tracker • .*\n.*/.exec(h.text)?.[0]}`);
  });

  await qa.check('IVF-16', 'Period predictions during IVF', '"IVF cycle active: future predictions paused."', async () => {
    await goTab(page, 'Periods');
    qa.expect(await hasText(page, 'IVF cycle active: future predictions paused.'), 'Paused notice missing');
  });

  await qa.check('IVF-17', '+ Log Cycle Event with an active cycle', 'Subtitle "Stimulation, retrieval, transfer & Beta-hCG"; opens "Update IVF Record" with the active cycle filled in', async () => {
    await openPregTab(page, 'IVF');
    qa.expect(await hasText(page, 'Stimulation, retrieval, transfer & Beta-hCG'), 'Subtitle not updated');
    await tap(page, '+ Log Cycle Event');
    const clinic = await inputVal(page, 'Fertility Clinic Details');
    const s = await inputVal(page, 'IVF Treatment Start Date');
    const txt = await screenText(page);
    await cancelDialog(page);
    qa.expect(txt.includes('Update IVF Record'), 'Not the update form');
    qa.expect(clinic === 'Nova IVF' && s === fmt(start), `Clinic "${clinic}", start "${s}"`);
  });

  await qa.check('IVF-18', 'Edit a cycle and Cancel', 'Nothing changes', async () => {
    await openIvfHistory(page);
    await tap(page, 'Edit', { nth: 'first' });
    await fill(page, 'Fertility Clinic Details', 'Changed Clinic');
    await cancelDialog(page);
    const c = (await ivfCycles(page)).find((x) => x.status === 'active');
    qa.expect(c.clinicName === 'Nova IVF', `Clinic now ${c.clinicName}`);
  });

  await qa.check('IVF-19', 'Edit: change clinic, Update IVF Record', 'Card shows the new clinic; earlier follicle record kept once', async () => {
    await openIvfHistory(page);
    await tap(page, 'Edit', { nth: 'first' });
    await fill(page, 'Fertility Clinic Details', 'Nova IVF Pune');
    await tap(page, 'Update IVF Record', { nth: 'last' });
    await settle(page, 900);
    const c = (await ivfCycles(page)).find((x) => x.clinicName === 'Nova IVF Pune');
    qa.expect(c, 'Clinic not updated');
    qa.expect((c.follicleRecords || []).length === 1, `${(c.follicleRecords || []).length} follicle records after a plain edit`);
  });

  await qa.check('IVF-20', 'Delete an IVF cycle', 'A cycle logged by mistake can be deleted (Delete with confirmation)', async () => {
    // A second cycle logged by mistake is deleted; the real one stays
    await newIvfForm(page);
    await pickDate(page, 'IVF Treatment Start Date', addDays(T(), -2));
    await fill(page, 'Fertility Clinic Details', 'Mistake Clinic');
    await tap(page, 'Save IVF Cycle');
    await settle(page, 900);
    qa.expect((await ivfCycles(page)).some((c) => c.clinicName === 'Mistake Clinic'), 'Could not save the cycle to delete');
    await openIvfHistory(page);
    const heading = page.getByText(/• Mistake Clinic/).filter({ visible: true }).first();
    await clickLikeFinger(heading.locator('xpath=..').getByText('Delete', { exact: true }).first());
    await settle(page, 400);
    qa.expect(await hasText(page, 'Delete this cycle and its timeline? This cannot be undone.'), 'Delete did not ask first');
    await tap(page, 'Delete');
    await settle(page, 900);
    const left = await ivfCycles(page);
    qa.expect(!left.some((c) => c.clinicName === 'Mistake Clinic'), 'Cycle still stored after Delete');
    qa.expect(left.some((c) => c.clinicName === 'Nova IVF Pune'), 'The other cycle was lost');
    qa.expect(await hasText(page, 'Cycle deleted.'), 'No "Cycle deleted." message');
    qa.expect(!(await hasText(page, 'Mistake Clinic')), 'Deleted cycle still listed');
    return 'Delete asks first, removes only that cycle, "Cycle deleted." shown';
  });

  await qa.check('IVF-21', 'Beta-hCG result Negative', 'Timeline "Beta-hCG Blood Test: <date> (Negative)"; no pregnancy started', async () => {
    await openIvfHistory(page);
    await tap(page, 'Edit', { nth: 'first' });
    await choose(page, 'Pregnancy Test / Beta-hCG Result', 'Negative');
    await tap(page, 'Update IVF Record', { nth: 'last' });
    await settle(page, 900);
    await openIvfHistory(page);
    const card = await cardText(page, 'Nova IVF Pune');
    qa.expect(card.includes(`Beta-hCG Blood Test: ${fmt(addDays(transfer, 11))} (Negative)`), `Timeline: ${/Beta-hCG Blood Test:[^\n]*/.exec(card)?.[0]}`);
    qa.expect((await pregs(page)).length === 0, 'A pregnancy was started');
  });

  await qa.check('IVF-22', 'Pregnancy sub-tab "From Embryo Transfer" pre-fills from the IVF cycle', 'Transfer date and embryo age taken from the latest IVF transfer', async () => {
    await openPregTab(page);
    await startForm(page, 'transfer');
    const d = await inputVal(page, 'Transfer Date');
    const a = await inputVal(page, 'Embryo Age Selection');
    qa.expect(d === fmt(transfer) && a === 'Day 5 Embryo', `Transfer "${d}", age "${a}"`);
  });

  await qa.check('IVF-23', 'Beta-hCG result Positive (via + Log Cycle Event) starts Pregnancy Mode', '"Test positive: Pregnancy Mode is now on…"; Pregnancy sub-tab opens; Week 5, Day 2 (LMP = transfer − 19); EDD = transfer + 261; cycle Completed; Home strip agrees', async () => {
    await openPregTab(page, 'IVF');
    await tap(page, '+ Log Cycle Event');
    await choose(page, 'Pregnancy Test / Beta-hCG Result', 'Positive');
    await tap(page, 'Update IVF Record', { nth: 'last' });
    await settle(page, 1200);
    const txt = await screenText(page);
    qa.expect(txt.includes('Test positive: Pregnancy Mode is now on. Weeks are counted from your treatment dates.'), 'No "Test positive" message');
    qa.expect(txt.includes('Pregnancy & IVF Tracker') && /Week \d+, Day \d+/.test(txt), 'Pregnancy sub-tab not shown after the positive result');
    const lmp = addDays(transfer, -19);
    const exp = expectedProgress(lmp);
    const tr = await trackerState(page);
    qa.expect(tr.week === exp.week && tr.day === exp.day, `Tracker Week ${tr.week}, Day ${tr.day}; expected Week ${exp.week}, Day ${exp.day}`);
    qa.expect(tr.edd === fmt(addDays(transfer, 261)), `EDD ${tr.edd}; expected ${fmt(addDays(transfer, 261))}`);
    const c = (await ivfCycles(page)).find((x) => x.clinicName === 'Nova IVF Pune');
    qa.expect(c.status === 'completed', `Cycle status ${c.status}`);
    const h = await homeState(page);
    qa.expect(h.week === tr.week && h.day === tr.day && h.edd === tr.edd, `Home strip Week ${h.week}, Day ${h.day}, EDD ${h.edd}`);
    return `Week ${tr.week}, Day ${tr.day}, EDD ${tr.edd}; cycle completed; Home agrees`;
  });

  await qa.check('IVF-24', 'IVF history after the positive result', 'Cycle shows Completed, timeline "(Positive)", no Close button', async () => {
    await openIvfHistory(page);
    const card = await cardText(page, 'Nova IVF Pune');
    qa.expect(/completed/i.test(card), 'Not Completed');
    qa.expect(card.includes('(Positive)'), 'Timeline has no (Positive)');
    qa.expect(!card.includes('Close cycle'), 'Close cycle still offered');
  });

  await qa.check('IVF-25', 'Period tab after the positive result', 'Shows the Pregnancy paused notice (not the IVF one)', async () => {
    await goTab(page, 'Periods');
    qa.expect(await hasText(page, 'Pregnancy Mode active: future predictions paused.'), 'Pregnancy paused notice missing');
  });

  await qa.check('IVF-26', 'A second IVF cycle saved Positive while a pregnancy is active', 'No second pregnancy: still exactly one active', async () => {
    await newIvfForm(page);
    await pickDate(page, 'Transfer Date', addDays(T(), -12));
    await choose(page, 'Pregnancy Test / Beta-hCG Result', 'Positive');
    await tap(page, 'Save IVF Cycle');
    await settle(page, 1000);
    const ps = await pregs(page);
    qa.expect(ps.filter((p) => p.isActive).length === 1 && ps.length === 1, `${ps.length} pregnancies, ${ps.filter((p) => p.isActive).length} active`);
    const msg = (await screenText(page)).match(/IVF cycle saved\.|Test positive[^\n]*/)?.[0];
    return `Message: ${msg}`;
  });
});

// ---------------------------------------------------------------------------------------------

test('ivf: transfer-only cycle (no start date)', async ({ page }) => {
  const qa = createAreaQA(page, AREA);
  await register(page);
  const transfer = addDays(T(), -5);
  let afterPositive = {};

  await qa.check('IVF-27', 'Transfer-only cycle: Frozen, Day 3, transfer 5 days ago, no start date', 'Heading "Transfer Date: <date> • —"; no made-up start; no Stimulation / Retrieval steps; "Embryo Transfer (Frozen - Day 3)"; Beta-hCG = transfer + 13', async () => {
    await newIvfForm(page);
    await choose(page, 'Transfer Type', 'Frozen Transfer');
    await choose(page, 'Embryo Age Selection', 'Day 3 Embryo');
    await pickDate(page, 'Transfer Date', transfer);
    await tap(page, 'Save IVF Cycle');
    await settle(page, 1000);
    const c = (await ivfCycles(page))[0];
    qa.expect(c && !c.startDate, `Saved startDate ${c?.startDate}`);
    await openIvfHistory(page);
    const card = await cardText(page, 'Transfer Date:');
    qa.expect(card.startsWith(`Transfer Date: ${fmt(transfer)} • —`), `Heading: ${card.split('\n')[0]}`);
    qa.expect(!/IVF Cycle Started|Ovarian Stimulation|Egg Retrieval/.test(card), 'Shows steps that were never logged');
    qa.expect(card.includes(`Embryo Transfer (Frozen - Day 3): ${fmt(transfer)}`), 'Transfer step wrong');
    qa.expect(card.includes(`Beta-hCG Blood Test: ${fmt(addDays(transfer, 13))}`), `Beta step: ${/Beta-hCG Blood Test:[^\n]*/.exec(card)?.[0]}`);
  });

  await qa.check('IVF-28', 'Home strip for a transfer-only cycle', '"Transfer Date: <date>" and Beta-hCG date; no Start Date', async () => {
    const h = await homeState(page);
    const line = /IVF Tracker.*\n.*/.exec(h.text)?.[0] || '';
    qa.expect(line.includes(`Transfer Date: ${fmt(transfer)}`) && !line.includes('Start Date'), `Strip: ${line.replace('\n', ' / ')}`);
    qa.expect(line.includes(fmt(addDays(transfer, 13))), 'Beta-hCG date missing');
    // No clinic logged: no stand-in word that reads like the cycle's status
    qa.expect(line.split('\n')[0] === 'IVF Tracker', `Strip title "${line.split('\n')[0]}"`);
    return line.replace('\n', ' / ');
  });

  await qa.check('IVF-29', 'Edit the transfer-only cycle and Update without changes', 'Start date stays empty, Embryo age stays Day 3, type stays Frozen', async () => {
    await openIvfHistory(page);
    await tap(page, 'Edit', { nth: 'first' });
    const s = await inputVal(page, 'IVF Treatment Start Date');
    const ty = await inputVal(page, 'Transfer Type');
    const ag = await inputVal(page, 'Embryo Age Selection');
    await tap(page, 'Update IVF Record', { nth: 'last' });
    await settle(page, 900);
    const c = (await ivfCycles(page))[0];
    qa.expect(s === '' && !c.startDate, `Start date became "${s || c.startDate}"`);
    qa.expect(ty === 'Frozen Transfer' && ag === 'Day 3 Embryo', `Form showed type "${ty}", age "${ag}"`);
  });

  await qa.check('IVF-30', 'Positive on a Day 3 transfer', 'LMP = transfer − 17 → Week 4, Day 1; EDD = transfer + 263; Home agrees', async () => {
    await openIvfHistory(page);
    await tap(page, 'Edit', { nth: 'first' });
    await choose(page, 'Pregnancy Test / Beta-hCG Result', 'Positive');
    await tap(page, 'Update IVF Record', { nth: 'last' });
    await settle(page, 1200);
    const t1 = await screenText(page);
    afterPositive = { msg: t1.includes('Test positive: Pregnancy Mode is now on'), onPreg: /Week \d+, Day \d+/.test(t1), onHistory: t1.includes('IVF History') };
    const exp = expectedProgress(addDays(transfer, -17));
    await openPregTab(page);
    const tr = await trackerState(page);
    qa.expect(tr.week === exp.week && tr.day === exp.day, `Week ${tr.week}, Day ${tr.day}; expected Week ${exp.week}, Day ${exp.day}`);
    qa.expect(tr.edd === fmt(addDays(transfer, 263)), `EDD ${tr.edd}; expected ${fmt(addDays(transfer, 263))}`);
    const h = await homeState(page);
    qa.expect(h.week === tr.week && h.edd === tr.edd, `Home Week ${h.week}, EDD ${h.edd}`);
    return `Week ${tr.week}, Day ${tr.day}, EDD ${tr.edd}`;
  });

  await qa.check('IVF-49', 'Positive result saved from IVF History > Edit', 'User is told "Test positive: Pregnancy Mode is now on…" and taken to the Pregnancy sub-tab (as from + Log Cycle Event)', async () => {
    qa.expect(afterPositive.msg && afterPositive.onPreg, `Stays on the IVF History page with no message (message shown: ${afterPositive.msg}, tracker shown: ${afterPositive.onPreg}); Pregnancy Mode is on but nothing says so`);
  });

  await qa.check('IVF-31', 'Pregnancy started from the test: start date', 'Pregnancy start date = Beta-hCG test date (in the past), not later', async () => {
    const p = (await pregs(page)).find((x) => x.isActive);
    qa.expect(p.pregnancyStartDate === addDays(transfer, 13) || p.pregnancyStartDate === T(), `Start ${p.pregnancyStartDate}`);
    return `pregnancyStartDate ${p.pregnancyStartDate} (Beta-hCG date ${addDays(transfer, 13)} is in the future, so today)`;
  });
});

// ---------------------------------------------------------------------------------------------

test('ivf: IUI cycles', async ({ page }) => {
  const qa = createAreaQA(page, AREA);
  await register(page);
  await logPeriod(page, addDays(T(), -20));

  await qa.check('IVF-32', 'IUI sub-tab with no cycles', 'History card count 0, "Post-IUI Medicine Reminders", "+ Log Cycle Event" (no active cycle)', async () => {
    await openPregTab(page, 'IUI');
    const txt = await screenText(page);
    qa.expect(/IUI History\nTrigger & procedure cycles\n0/.test(txt), 'History card wrong');
    qa.expect(txt.includes('Post-IUI Medicine Reminders'), 'Medicines card missing');
    qa.expect(txt.includes('No active cycle: starts a new one'), 'Log Cycle Event subtitle wrong');
  });

  await qa.check('IVF-33', 'IUI History page, empty', 'Breadcrumb Pregnancy › IUI History, "+ Add IUI Cycle", empty state; breadcrumb returns', async () => {
    await openIuiHistory(page);
    const txt = await screenText(page);
    for (const s of ['IUI History', '+ Add IUI Cycle', 'No records added yet.']) qa.expect(txt.includes(s), `"${s}" missing`);
    await tap(page, 'Pregnancy', { nth: 'first' });
    qa.expect(await hasText(page, 'Pregnancy & IVF Tracker'), 'Breadcrumb did not return');
  });

  await qa.check('IVF-34', 'New IUI form defaults', 'Start date empty (not today), procedure / test dates empty, result Pending, result choices Pending / Positive / Negative', async () => {
    await openPregTab(page, 'IUI');
    await tap(page, '+ Log Cycle Event');
    const v = {
      start: await inputVal(page, 'IUI Treatment Start Date'),
      proc: await inputVal(page, 'IUI Procedure Date'),
      test: await inputVal(page, 'Pregnancy Test Reminder Date'),
      result: await inputVal(page, 'Pregnancy Test Result'),
    };
    const l = await dropdownOptions(page, 'Pregnancy Test Result');
    await cancelDialog(page);
    qa.expect(v.start === '' && v.proc === '' && v.test === '', `Pre-filled: ${JSON.stringify(v)}`);
    qa.expect(v.result === 'Pending', `Result "${v.result}"`);
    qa.expect(/Pending/.test(l) && /Positive/.test(l) && /Negative/.test(l), `Choices: ${l}`);
  });

  await qa.check('IVF-35', 'IUI impossible dates', 'Procedure and trigger dates before the start are disabled; test date before the procedure is disabled', async () => {
    await newIuiForm(page);
    await pickDate(page, 'IUI Treatment Start Date', addDays(T(), -20));
    const proc = await pickDate(page, 'IUI Procedure Date', addDays(T(), -25));
    await pickDate(page, 'IUI Procedure Date', addDays(T(), -6));
    const test = await pickDate(page, 'Pregnancy Test Reminder Date', addDays(T(), -8));
    const trig = await pickDate(page, 'Trigger Injection Date', addDays(T(), -25));
    await cancelDialog(page);
    qa.expect(!proc && !test && !trig, `Accepted: ${[proc && 'procedure before start', test && 'test before procedure', trig && 'trigger before start'].filter(Boolean).join(', ')}`);
  });

  await qa.check('IVF-36', 'Trigger date after the IUI procedure', 'Disabled (the trigger shot comes 24–36 h before the IUI)', async () => {
    await newIuiForm(page);
    await pickDate(page, 'IUI Procedure Date', addDays(T(), -6));
    const ok = await pickDate(page, 'Trigger Injection Date', addDays(T(), -2));
    await cancelDialog(page);
    qa.expect(!ok, 'A trigger 4 days after the procedure was accepted');
  });

  await qa.check('IVF-37', 'Save IUI with an empty form', 'Asks for at least one date, nothing saved', async () => {
    await newIuiForm(page);
    await tap(page, 'Save IUI Cycle');
    await settle(page, 900);
    const n = (await iuiCycles(page)).length;
    const msg = await hasText(page, 'Enter at least a start, trigger injection or IUI date.');
    if (msg) await cancelDialog(page);
    if (n) await closeFirstActive(page, 'iui', 'Cancelled');
    qa.expect(n === 0, 'An empty IUI cycle was saved (heading "— • —", Active)');
    qa.expect(msg, 'No message saying a date is needed');
  });

  const start = addDays(T(), -20);
  const trig = addDays(T(), -7);
  const proc = addDays(T(), -6);
  await qa.check('IVF-38', 'Full IUI cycle (test date left empty)', 'Heading start • clinic; timeline Started / Trigger / Procedure / Test = procedure + 14; advanced badge counts filled fields', async () => {
    await newIuiForm(page);
    await pickDate(page, 'IUI Treatment Start Date', start);
    await fill(page, 'Clinic or Hospital Name', 'Cloudnine');
    await fill(page, 'Doctor Name', 'Rao');
    await pickDate(page, 'IUI Procedure Date', proc);
    await tap(page, 'Monitoring notes');
    await fill(page, 'Add Follicle Monitoring Record', '1 follicle 19mm');
    await fill(page, 'Add Ovulation Monitoring', 'LH surge');
    await pickDate(page, 'Trigger Injection Date', trig);
    await pickTime(page, 'Trigger Injection Time', '21:30');
    const badge = /(\d+) filled/.exec(await screenText(page))?.[1];
    await tap(page, 'Save IUI Cycle');
    await settle(page, 1000);
    await openIuiHistory(page);
    const card = await cardText(page, `${fmt(start)} • Cloudnine`);
    qa.expect(card, 'Card heading missing');
    const want = [`IUI Cycle Started: ${fmt(start)}`, `Trigger Injection: ${fmt(trig)}`, `IUI Procedure: ${fmt(proc)}`, `Pregnancy Test Reminder: ${fmt(addDays(proc, 14))}`];
    const missing = want.filter((s) => !card.includes(s));
    qa.expect(missing.length === 0, `Missing: ${missing.join(' | ')}`);
    // Only the two notes are in the closed section (trigger date and time are in card 2)
    qa.expect(badge === '2', `Badge "${badge} filled" with 2 filled`);
  });

  await qa.check('IVF-39', 'IUI history shows what was logged', 'Doctor, follicle and ovulation notes and trigger time are visible on the card', async () => {
    await openIuiHistory(page);
    const card = await cardText(page, `${fmt(start)} • Cloudnine`);
    const missing = ['Rao', '1 follicle 19mm', 'LH surge', /9:30|21:30/].filter((s) => (typeof s === 'string' ? !card.includes(s) : !s.test(card)));
    qa.expect(missing.length === 0, `Not shown anywhere on the IUI card: ${missing.map(String).join(', ')} (saved but never displayed)`);
  });

  await qa.check('IVF-40', 'Home strip and Period during IUI', 'Home "IUI Tracker • Start Date: …" and procedure date; Period says "IUI cycle active: future predictions paused."', async () => {
    const h = await homeState(page);
    const line = /IUI Tracker • .*\n.*/.exec(h.text)?.[0] || '';
    qa.expect(line.includes(`Start Date: ${fmt(start)}`) && line.includes(`IUI Procedure Date: ${fmt(proc)}`), `Strip: ${line.replace('\n', ' / ')}`);
    await goTab(page, 'Periods');
    qa.expect(await hasText(page, 'IUI cycle active: future predictions paused.'), 'Paused notice missing');
  });

  await qa.check('IVF-41', '+ Log Cycle Event with an active IUI cycle', 'Subtitle "Trigger, procedure date & test result"; opens "Update IUI Cycle" filled in (trigger time 9:30 PM kept)', async () => {
    await openPregTab(page, 'IUI');
    qa.expect(await hasText(page, 'Trigger, procedure date & test result'), 'Subtitle not updated');
    await tap(page, '+ Log Cycle Event');
    const c = await inputVal(page, 'Clinic or Hospital Name');
    const tm = await inputVal(page, 'Trigger Injection Time');
    const txt = await screenText(page);
    await cancelDialog(page);
    qa.expect(txt.includes('Update IUI Cycle') && c === 'Cloudnine', `Form "${c}"`);
    qa.expect(/9:30 PM|21:30/.test(tm || ''), `Trigger time "${tm}"`);
  });

  await qa.check('IVF-42', 'IUI result Negative', 'Timeline "Pregnancy Test Reminder: <date> (Negative)"; no pregnancy', async () => {
    await openIuiHistory(page);
    await tap(page, 'Edit', { nth: 'first' });
    await choose(page, 'Pregnancy Test Result', 'Negative');
    await tap(page, 'Update IUI Cycle', { nth: 'last' });
    await settle(page, 900);
    await openIuiHistory(page);
    const card = await cardText(page, 'Cloudnine');
    qa.expect(card.includes('(Negative)'), `Timeline: ${/Pregnancy Test Reminder:[^\n]*/.exec(card)?.[0]}`);
    qa.expect((await pregs(page)).length === 0, 'Pregnancy started');
  });

  await qa.check('IVF-43', 'Close IUI cycle → Completed', '"Cycle marked completed."; badge Completed; Home leaves IUI; Period notice gone', async () => {
    await closeFirstActive(page, 'iui', 'Completed');
    qa.expect(await hasText(page, 'Cycle marked completed.'), 'No message');
    await openIuiHistory(page);
    qa.expect(/completed/i.test(await screenText(page)), 'No Completed badge');
    const h = await homeState(page);
    qa.expect(!h.text.includes('IUI Tracker •'), 'Home still IUI');
    await goTab(page, 'Periods');
    qa.expect(!(await hasText(page, 'IUI cycle active: future predictions paused.')), 'Paused notice still shown');
  });

  await qa.check('IVF-50', 'Status badge wording on cycle cards', 'Badges use one style: Active / Completed / Cancelled', async () => {
    await openIuiHistory(page);
    const txt = await screenText(page);
    qa.expect(!/\bCOMPLETED\b/.test(txt), 'Completed cycles show "COMPLETED" in capitals while others read "Active" / "Cancelled" (and pregnancies "ACTIVE")');
  });

  const proc2 = addDays(T(), -16);
  await qa.check('IVF-44', 'New IUI cycle (+ Log Cycle Event, no active cycle) saved straight away as Positive, no start date', 'Pregnancy Mode on; LMP = procedure − 14 → Week 5, Day 2; EDD = LMP + 280; IUI cycle Completed; heading "IUI Procedure Date: <date>"', async () => {
    await openPregTab(page, 'IUI');
    await tap(page, '+ Log Cycle Event');
    await pickDate(page, 'IUI Procedure Date', proc2);
    await choose(page, 'Pregnancy Test Result', 'Positive');
    await tap(page, 'Save IUI Cycle');
    await settle(page, 1200);
    qa.expect(await hasText(page, 'Test positive: Pregnancy Mode is now on. Weeks are counted from your treatment dates.'), 'No "Test positive" message');
    const lmp = addDays(proc2, -14);
    const exp = expectedProgress(lmp);
    await openPregTab(page);
    const tr = await trackerState(page);
    qa.expect(tr.week === exp.week && tr.day === exp.day && tr.edd === fmt(exp.edd), `Week ${tr.week}, Day ${tr.day}, EDD ${tr.edd}; expected Week ${exp.week}, Day ${exp.day}, EDD ${fmt(exp.edd)}`);
    const c = (await iuiCycles(page))[0];
    qa.expect(c.status === 'completed', `IUI cycle status ${c.status}`);
    await openIuiHistory(page);
    qa.expect(await hasText(page, `IUI Procedure Date: ${fmt(proc2)} • —`), 'Heading wrong');
    const h = await homeState(page);
    qa.expect(h.week === tr.week && h.edd === tr.edd, `Home Week ${h.week}, EDD ${h.edd}`);
    return `Week ${tr.week}, Day ${tr.day}, EDD ${tr.edd}`;
  });

  await qa.check('IVF-45', 'IUI timeline date format', 'Timeline dates use the date format only (no time), like the IVF timeline', async () => {
    await openIuiHistory(page);
    const txt = await screenText(page);
    qa.expect(!/IUI Procedure: \d{2}-\d{2}-\d{4} \d/.test(txt), 'Dates shown with a time');
  });
});

// ---------------------------------------------------------------------------------------------

test('ivf: Hindi', async ({ page }) => {
  const qa = createAreaQA(page, AREA);
  await register(page);
  await newIvfForm(page);
  await pickDate(page, 'IVF Treatment Start Date', addDays(T(), -20));
  await fill(page, 'Doctor Name', 'Mehta');
  await pickDate(page, 'Transfer Date', addDays(T(), -3));
  await tap(page, 'Save IVF Cycle');
  await settle(page, 900);
  await openPregTab(page, 'IVF');
  await switchToHindi(page);

  await qa.check('IVF-46', 'IVF history card in Hindi', 'Timeline steps, transfer type, "Dr." and result labels are in Hindi', async () => {
    await goTabAt(page, 2);
    await tap(page, 'IVF', { nth: 'first' });
    await tap(page, 'IVF ट्रीटमेंट हिस्ट्री और टाइमलाइन');
    const txt = await screenText(page);
    const english = ['IVF Cycle Started', 'Embryo Transfer (Fresh', 'Beta-hCG Blood Test', 'Dr. ', 'Ovarian Stimulation', 'Egg Retrieval'].filter((s) => txt.includes(s));
    qa.expect(english.length === 0, `English on the Hindi screen: ${english.join(', ')}`);
  });

  await qa.check('IVF-47', 'Save message in Hindi', 'The message after Update (via + Log Cycle Event) is in Hindi', async () => {
    await tap(page, 'प्रेग्नेंसी', { nth: 'first' });
    await tap(page, '+ साइकिल अपडेट डालें');
    await tap(page, 'IVF रिकॉर्ड अपडेट करें', { nth: 'last' });
    await settle(page, 900);
    const txt = await screenText(page);
    qa.expect(!txt.includes('IVF / Embryo Transfer record updated.'), 'Shows "IVF / Embryo Transfer record updated." in English');
    qa.expect(/IVF/.test(txt), 'Not on the IVF page');
  });
});
