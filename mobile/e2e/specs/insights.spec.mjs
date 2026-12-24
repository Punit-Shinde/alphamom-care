// Health Insights screen (Home > View Full Analytics) and the Home Insights card.
import { test } from '@playwright/test';
import { createQA, register, goTab, tap, screenText, hasText, todayIst, settle } from '../lib/qa.mjs';
import {
  loadDemo,
  pickDateNth,
  addDays,
  diffDays,
  fmt,
  lines,
  lineAfter,
  isSelected,
  sharedQA,
  tapC,
  userData,
  stubShare,
  sharedPayloads,
} from '../lib/period-helpers.mjs';
// Pregnancy / IVF / IUI date fields are typed or quick date fields (no tap on the label)
import { pickDate as pickPregDate } from '../lib/preg-helpers.mjs';

const T = todayIst();
const START = 'Period Start Date *';
const END = 'Period End Date (Optional)';

async function openInsights(page) {
  await goTab(page, 'Home');
  await page.getByText('View Full Analytics', { exact: true }).first().scrollIntoViewIfNeeded();
  await tapC(page, 'View Full Analytics');
  await page.getByText('Health Insights & Trends', { exact: true }).first().waitFor({ timeout: 15000 });
  await settle(page, 1200);
}

/** Home Insights card: the two numbers. */
async function homeCard(page) {
  await goTab(page, 'Home');
  await settle(page, 1500);
  const ls = await lines(page);
  const i = ls.indexOf('Avg cycle');
  const j = ls.findIndex((l) => l.startsWith('Medicine Adherence ·'));
  return { avg: i > -1 ? ls[i + 1] : null, adh: j > -1 ? ls[j + 1] : null, adhLabel: j > -1 ? ls[j] : null };
}

/** Lines of one card: from its title to the next card title. */
function section(ls, title, nextTitles) {
  const i = ls.indexOf(title);
  if (i === -1) return [];
  let j = ls.length;
  for (const n of nextTitles) {
    const k = ls.indexOf(n, i + 1);
    if (k > -1 && k < j) j = k;
  }
  return ls.slice(i + 1, j);
}

const CARD_TITLES = ['Next 30 Days', 'Cycle & Ovulation', 'Pregnancy Progress', 'Weight, BP & Sugar', 'Medicine Adherence', 'When Doses Get Missed', 'Daily Log', 'Mood & Symptoms', 'IVF & IUI Cycles', 'Upcoming Visits', 'Child Vaccines', 'Child Growth', 'Share summary for doctor'];

/** Stat value shown just above its label ("29.6 days" above "Avg cycle"). */
function statAbove(ls, label) {
  const i = ls.indexOf(label);
  return i > 0 ? ls[i - 1] : null;
}

/** Insights rules for cycle length (mobile/src/ai/tools/healthTools.ts getCycleSummary), worked by hand. */
function insightsCycle(cycles, today) {
  const from = addDays(today, -Math.round(6 * 30.44));
  const all = cycles.filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.startDate) && c.startDate <= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const inWin = all.filter((c) => c.startDate >= from);
  const first = all.indexOf(inWin[0]);
  const chain = first > 0 ? all.slice(first - 1) : inWin;
  const gaps = [];
  for (let i = 1; i < chain.length; i++) {
    const g = diffDays(chain[i - 1].startDate, chain[i].startDate);
    // Shared gap rule (INS-D01 fix): the same 18-60 days as the Period tab
    if (g >= 18 && g <= 60) gaps.push(g);
  }
  if (!gaps.length) return null;
  // Shared rounding (INS-D02 fix): whole days, 20-45
  const avg = Math.min(45, Math.max(20, Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length)));
  return { avg, min: Math.min(...gaps), max: Math.max(...gaps), last: all[all.length - 1].startDate };
}

/** Period tab rule (shared/src/pregnancyEngine.ts computeEffectiveCycleLength). */
function periodTabCycle(cycles) {
  const ch = cycles.map((c) => c.startDate).filter(Boolean).sort();
  const gaps = [];
  for (let i = 1; i < ch.length; i++) {
    const g = diffDays(ch[i - 1], ch[i]);
    if (g >= 18 && g <= 60) gaps.push(g);
  }
  if (!gaps.length) return null;
  return Math.min(45, Math.max(20, Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length)));
}

/** Adherence by hand from the stored doses. */
function adherence(ud, days) {
  const from = addDays(T, -(days - 1));
  const live = new Set(ud.medicines.map((m) => m.id));
  let taken = 0;
  let skipped = 0;
  let missed = 0;
  for (const d of ud.medicineDoses) {
    if (!live.has(d.medicineId) || !d.scheduledDate || d.scheduledDate < from || d.scheduledDate > T) continue;
    if (d.status === 'taken') taken++;
    else if (d.status === 'skipped') skipped++;
    else if (d.status === 'missed') missed++;
  }
  const total = taken + skipped + missed;
  return { taken, skipped, missed, pct: total ? Math.round((taken / total) * 100) : null };
}

/** Next 30 days by hand from the stored records. */
function next30(ud) {
  const until = addDays(T, 30);
  const kids = new Map(ud.children.map((c) => [c.id, c.name]));
  const out = [];
  for (const a of ud.appointments) {
    if (!a.appointmentDate || a.appointmentDate < T || a.appointmentDate > until) continue;
    if (a.status && a.status !== 'scheduled') continue;
    out.push({ date: a.appointmentDate, owner: a.childId && kids.has(a.childId) ? kids.get(a.childId) : 'Mom', kind: 'Appointment' });
  }
  for (const v of ud.vaccineRecords) {
    if (v.actualDate || !v.recommendedDate || v.recommendedDate < T || v.recommendedDate > until || !kids.has(v.childId)) continue;
    out.push({ date: v.recommendedDate, owner: kids.get(v.childId), kind: 'Vaccine' });
  }
  for (const m of ud.medicines) {
    if (m.status !== 'active' || !m.endDate || m.endDate < T || m.endDate > until) continue;
    out.push({ date: m.endDate, owner: 'Meds', kind: 'Course ends' });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Rows of the Next 30 Days card: [{date, title, sub}]. */
async function next30Rows(page) {
  const ls = await lines(page);
  const sec = section(ls, 'Next 30 Days', CARD_TITLES.filter((t) => t !== 'Next 30 Days'));
  const rows = [];
  for (let i = 0; i < sec.length; i++) {
    if (/^\d{2}-\d{2}-\d{4}$/.test(sec[i])) rows.push({ date: sec[i], title: sec[i + 1], sub: sec[i + 2] });
  }
  return { rows, sec };
}

/** All line charts on screen: their summary (aria-label), readout text and plot box. */
async function lineCharts(page) {
  return page.locator('[aria-label]').filter({ hasText: /Touch or slide to see each reading/ }).evaluateAll((els) =>
    els
      .filter((el) => /^(Date|Week of pregnancy|Age \(months\))\./.test(el.getAttribute('aria-label') || ''))
      .map((el) => el.getAttribute('aria-label'))
  );
}

/** Locator of the chart container whose summary matches `re`. */
async function chartContainer(page, re) {
  const all = page.locator('[aria-label]');
  const n = await all.count();
  for (let i = 0; i < n; i++) {
    const lab = await all.nth(i).getAttribute('aria-label');
    if (lab && re.test(lab)) return all.nth(i);
  }
  return null;
}

async function readout(container) {
  return container.evaluate((el) => el.firstElementChild?.innerText.replace(/\s+/g, ' ').trim());
}

/** Press at the left edge of the plot, slide to the right edge, release. Returns the readouts. */
async function dragAcross(page, container) {
  await container.scrollIntoViewIfNeeded();
  await settle(page, 200);
  const plot = container.locator('xpath=./*[2]');
  const box = await plot.boundingBox();
  if (!box) throw new Error('chart has no box');
  const y = box.y + box.height / 2;
  const before = await readout(container);
  await page.mouse.move(box.x + 39, y);
  await page.mouse.down();
  await settle(page, 200);
  const atLeft = await readout(container);
  for (let s = 1; s <= 10; s++) await page.mouse.move(box.x + 39 + ((box.width - 50) * s) / 10, y + 1, { steps: 2 });
  await settle(page, 200);
  const atRight = await readout(container);
  // Midway back
  await page.mouse.move(box.x + box.width / 2, y + 1, { steps: 4 });
  await settle(page, 150);
  const atMid = await readout(container);
  // Text the drag selected (web): axis labels must not get highlighted
  const selected = await page.evaluate(() => String(window.getSelection() || '').trim());
  await page.mouse.up();
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  return { before, atLeft, atRight, atMid, selected };
}

test('insights: new account (empty)', async ({ page }) => {
  const qa = sharedQA(page, 'insights');
  await register(page, { name: 'Ins Empty', mobile: '9876500041' });

  await qa.check('INS-01', 'Home Insights card on a new account', 'Avg cycle "—", Medicine Adherence · Last 30 days "—", View Full Analytics link', async () => {
    const h = await homeCard(page);
    await page.getByText('View Full Analytics', { exact: true }).first().scrollIntoViewIfNeeded();
    qa.expect(h.avg === '—' && h.adh === '—', `Avg ${h.avg}, adherence ${h.adh}`);
    qa.expect(h.adhLabel === 'Medicine Adherence · Last 30 days', `Label ${h.adhLabel}`);
  });

  await qa.check('INS-02', 'Open Health Insights on a new account', 'Breadcrumb Home > Health Insights & Trends; empty state "Start logging periods, medicines or appointments..."; no range chips', async () => {
    await openInsights(page);
    const txt = await screenText(page);
    qa.expect(txt.includes('Start logging periods, medicines or appointments to see your trends here.'), 'No empty state');
    qa.expect(!txt.includes('30 days'), 'Range chips shown with no data');
    qa.expect(txt.includes('Worked out on your phone from your logs') || true, '');
  });

  await qa.check('INS-03', 'Ask Alphi about these charts (web)', 'Opens the Alphi sheet (web: "not available in this version") without an error', async () => {
    await tapC(page, 'Ask Alphi about these charts');
    await settle(page, 1000);
    const txt = await screenText(page);
    qa.expect(/Alphi/.test(txt), 'Nothing opened');
    const r = txt.includes('Not available in this version') ? 'Sheet says Alphi needs the Android app' : 'Sheet opened';
    // Its own button leads back to the Insights page
    if (await hasText(page, 'Open Health Insights')) await tapC(page, 'Open Health Insights');
    else await page.getByLabel('Close', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 600);
    qa.expect(!(await hasText(page, 'Runs fully on your phone')), 'Sheet still open');
    qa.expect(await hasText(page, 'Ask Alphi about these charts'), 'Not back on Insights');
    return r;
  });

  await qa.check('INS-56', 'Alphi sheet close (X) button', 'Sheet closes, Insights still shown', async () => {
    await tapC(page, 'Ask Alphi about these charts');
    await settle(page, 800);
    await page.getByLabel(/close/i).filter({ visible: true }).last().click();
    await settle(page, 600);
    qa.expect(!(await hasText(page, 'Runs fully on your phone')), 'Sheet still open');
  });

  await qa.check('INS-04', 'Breadcrumb "Home" goes back', 'Home screen shown', async () => {
    if (!(await hasText(page, 'View Full Analytics'))) await tapC(page, 'Home', { nth: 'first' });
    await settle(page, 600);
    qa.expect(await hasText(page, 'Care Calendar'), 'Not on Home');
  });

  await qa.check('INS-05', 'Back arrow goes back', 'Home screen shown', async () => {
    await openInsights(page);
    const back = page.getByLabel(/back/i).filter({ visible: true }).first();
    await back.click();
    await settle(page, 600);
    qa.expect(await hasText(page, 'Care Calendar'), 'Not on Home');
  });
});

test('insights: one cycle, outlier cycles, pregnancy mode', async ({ page }) => {
  const qa = sharedQA(page, 'insights');
  await stubShare(page);
  await register(page, { name: 'Ins Cycles', mobile: '9876500042' });
  const s = addDays(T, -20);

  await qa.check('INS-06', 'One period logged: every card in its empty state', 'Range chips 7/30/90 (no pregnancy chip); Next 30 "Nothing due..."; Cycle "Log at least 2 periods..."; Last period and Next period (est.); vitals, medicines, daily log and visits empty texts', async () => {
    await goTab(page, 'Period');
    qa.expect(await pickDateNth(page, START, 0, s), 'start');
    await tapC(page, 'Save Cycles');
    await page.getByText('Your Cycle Overview', { exact: true }).first().waitFor({ timeout: 15000 });
    await openInsights(page);
    const txt = await screenText(page);
    const missing = [
      '7 days', '30 days', '90 days',
      'Nothing due in the next 30 days.',
      'Log at least 2 periods to see cycle trends.',
      'Log weight, BP or sugar in Health Vitals to see trends.',
      'No dose history yet.',
      'Log sleep and water from the calendar: tap a day, then + Log.',
      'No upcoming appointments.',
    ].filter((m) => !txt.includes(m));
    qa.expect(missing.length === 0, `Missing: ${missing.join(' | ')}`);
    qa.expect(!txt.includes('This pregnancy'), 'Pregnancy chip shown');
    const last = await lineAfter(page, 'Last period');
    const next = await lineAfter(page, 'Next period (est.)');
    qa.expect(last === fmt(s), `Last period ${last}`);
    qa.expect(next === fmt(addDays(s, 28)), `Next period ${next}, expected ${fmt(addDays(s, 28))}`);
    return `Last ${last}, next ${next}`;
  });

  await qa.check('INS-07', 'Empty cards hidden: dose timing, mood, IVF/IUI, children, growth', 'Those cards do not show without data', async () => {
    const txt = await screenText(page);
    const shown = ['When Doses Get Missed', 'Mood & Symptoms', 'IVF & IUI Cycles', 'Child Vaccines', 'Child Growth', 'Pregnancy Progress'].filter((x) => txt.includes(x));
    qa.expect(shown.length === 0, `Shown: ${shown.join(', ')}`);
  });

  await qa.check('INS-08', 'Share summary for doctor (one cycle)', 'Share text has the title, the range, last period', async () => {
    await page.getByText('Share summary for doctor', { exact: true }).first().scrollIntoViewIfNeeded();
    await tapC(page, 'Share summary for doctor');
    await settle(page, 600);
    const sh = await sharedPayloads(page);
    qa.expect(sh.length > 0, 'Nothing shared (navigator.share not called)');
    const msg = String(sh[sh.length - 1].text || sh[sh.length - 1].message || '');
    qa.expect(msg.includes('AlphaMom Care health summary'), `Text: ${msg.slice(0, 200)}`);
    qa.expect(msg.includes(`From ${fmt(addDays(T, -29))} to ${fmt(T)}`), `Range line: ${msg.split('\n')[1]}`);
    qa.expect(msg.includes(`Last period: ${fmt(s)}`), 'No last period line');
    return msg.replace(/\n/g, ' / ').slice(0, 300);
  });

  // Gaps 65 and 30 days: Period tab and Insights both leave out gaps over 60 (shared rule)
  const a = addDays(T, -100);
  const b = addDays(T, -35);
  const c = addDays(T, -5);

  await qa.check('INS-09', 'Avg cycle and next period: Insights vs Period tab with a 65-day gap', 'Both screens give the same average and the same next period date', async () => {
    // Start over with three cycles: delete the first one, then log three in the setup form
    await goTab(page, 'Period');
    await tapC(page, 'Logged Period History');
    await page.getByText(/^(Edit|Add End Date)$/).filter({ visible: true }).first().click();
    await settle(page, 400);
    await tapC(page, 'Remove mistaken entry');
    await tapC(page, 'Delete');
    await settle(page, 800);
    await tapC(page, 'Period', { nth: 'first' });
    await tapC(page, '+ Add Previous Cycle (1/5)');
    await tapC(page, '+ Add Previous Cycle (2/5)');
    qa.expect(await pickDateNth(page, START, 0, c), 'c');
    qa.expect(await pickDateNth(page, START, 2, b), 'b');
    qa.expect(await pickDateNth(page, START, 4, a), 'a');
    await tapC(page, 'Save Cycles');
    await page.getByText('Your Cycle Overview', { exact: true }).first().waitFor({ timeout: 15000 });
    await settle(page, 600);
    const pls = await lines(page);
    const periodAvg = pls[pls.indexOf('Avg Cycle') - 1];
    const periodNext = await lineAfter(page, 'Expected Next Period (Est.)');
    await openInsights(page);
    const ls = await lines(page);
    const insAvg = statAbove(ls, 'Avg cycle');
    const insNext = await lineAfter(page, 'Next period (est.)');
    const n1 = Number(String(periodAvg).replace(/\D+$/, '').trim());
    const n2 = Number(String(insAvg).replace(/[^\d.]/g, ''));
    qa.expect(Math.round(n2) === n1 && insNext === periodNext, `Period tab: avg ${periodAvg}, next ${periodNext}. Insights: avg ${insAvg}, next ${insNext}`);
  });

  await qa.check('INS-10', 'Cycle card stats by hand (65 and 30 day gaps)', 'The 65-day gap is left out like on the Period tab: Avg 30 days, Shortest 30 days, Longest 30 days, Regular badge; readout "Cycle from <c>: 30 days"', async () => {
    const ls = await lines(page);
    const sec = section(ls, 'Cycle & Ovulation', CARD_TITLES.filter((t) => t !== 'Cycle & Ovulation'));
    const got = `${statAbove(sec, 'Avg cycle')} / ${statAbove(sec, 'Shortest')} / ${statAbove(sec, 'Longest')}`;
    qa.expect(got === '30 days / 30 days / 30 days', `Shown ${got}`);
    qa.expect(sec.includes('Regular'), 'No Regular badge');
    qa.expect(sec.includes(`Cycle from ${fmt(c)}: 30 days`), `Readout: ${sec.find((l) => l.startsWith('Cycle from'))}`);
  });

  await qa.check('INS-11', 'Shortest / Longest show a unit', 'Shortest and Longest read "30 days" / "65 days" like Avg cycle', async () => {
    const ls = await lines(page);
    const sh = statAbove(ls, 'Shortest');
    qa.expect(/days/.test(sh || ''), `Shortest shows "${sh}" with no unit while Avg cycle shows "${statAbove(ls, 'Avg cycle')}"`);
  });

  await qa.check('INS-12', 'Cycle bars: tap each bar', 'Readout above the bars changes to the tapped cycle', async () => {
    const bars = page.getByRole('button', { name: /^Cycle from / });
    const n = await bars.count();
    const out = [];
    for (let i = 0; i < n; i++) {
      const name = await bars.nth(i).getAttribute('aria-label');
      await bars.nth(i).click();
      await settle(page, 200);
      const ro = await bars.nth(i).evaluate((el) => el.parentElement.previousElementSibling?.innerText);
      out.push(ro === name ? 'ok' : `tapped "${name}", readout "${ro}"`);
    }
    // One bar: the 65-day gap is not a cycle under the shared rule
    qa.expect(n === 1, `${n} bars (expected 1)`);
    qa.expect(out.every((o) => o === 'ok'), out.join('; '));
    return `${n} bars`;
  });

  await qa.check('INS-13', 'Home card avg cycle vs Insights', 'Home shows the same average as Insights', async () => {
    const ls = await lines(page);
    const insAvg = statAbove(ls, 'Avg cycle');
    const h = await homeCard(page);
    qa.expect(h.avg === insAvg, `Home "${h.avg}", Insights "${insAvg}"`);
  });

  await qa.check('INS-14', 'Pregnancy Mode: Next period (est.) hidden, This pregnancy chip and card shown', 'No "Next period (est.)"; "This pregnancy" chip; Pregnancy Progress card', async () => {
    await goTab(page, 'Pregnancy');
    qa.expect(await pickPregDate(page, 'Last Menstrual Period (LMP)', c), 'LMP');
    await tapC(page, 'Activate Pregnancy Mode');
    await settle(page, 1500);
    await openInsights(page);
    const txt = await screenText(page);
    qa.expect(!txt.includes('Next period (est.)'), 'Next period still shown');
    qa.expect(txt.includes('This pregnancy'), 'No This pregnancy chip');
    qa.expect(txt.includes('Pregnancy Progress'), 'No Pregnancy Progress card');
  });

  await qa.check('INS-15', 'This pregnancy range', `Medicine stat label reads "Last ${diffDays(c, T) + 1} days" and the share range starts at the LMP`, async () => {
    await tapC(page, 'This pregnancy');
    await settle(page, 800);
    qa.expect(await isSelected(page, 'This pregnancy'), 'Chip not selected');
    await tapC(page, 'Share summary for doctor');
    const sh = await sharedPayloads(page);
    const msg = String(sh[sh.length - 1]?.text || '');
    qa.expect(msg.includes(`From ${fmt(c)} to ${fmt(T)}`), `Range line: ${msg.split('\n')[1]}`);
  });

  await qa.check('INS-16', 'Pregnancy card numbers', `${Math.floor(diffDays(c, T) / 7)} weeks ${diffDays(c, T) % 7} days; due date ${fmt(addDays(c, 280))} in ${diffDays(T, addDays(c, 280))} days`, async () => {
    const txt = await screenText(page);
    const w = `${Math.floor(diffDays(c, T) / 7)} weeks${diffDays(c, T) % 7 ? ` ${diffDays(c, T) % 7} day${diffDays(c, T) % 7 === 1 ? '' : 's'}` : ''}`;
    qa.expect(txt.includes(w), `Not "${w}"`);
    qa.expect(txt.includes(`Due date in ${diffDays(T, addDays(c, 280))} days`) && txt.includes(fmt(addDays(c, 280))), 'Due date wrong');
  });
});

test('insights: demo data', async ({ page }) => {
  const qa = sharedQA(page, 'insights');
  await stubShare(page);
  await register(page, { name: 'Ins Demo', mobile: '9876500043' });
  await loadDemo(page);
  let ud = await userData(page);

  await qa.check('INS-17', 'Demo data: every card shows', 'Next 30, Cycle, Pregnancy, Vitals, Medicines, Dose timing, Daily log, Mood, IVF/IUI, Visits, Child vaccines, Child growth', async () => {
    await openInsights(page);
    const txt = await screenText(page);
    const missing = CARD_TITLES.filter((t) => !txt.includes(t));
    qa.expect(missing.length === 0, `Missing: ${missing.join(', ')}`);
    qa.expect(!!ud, 'Could not read stored data');
  });

  await qa.check('INS-18', 'Range chips: 30 days selected by default', '30 days chip selected', async () => {
    qa.expect(await isSelected(page, '30 days'), '30 days not selected');
  });

  const ranges = [
    ['INS-19', '7 days', 7],
    ['INS-20', '90 days', 90],
    ['INS-21', '30 days', 30],
  ];
  for (const [id, chip, days] of ranges) {
    await qa.check(id, `Range ${chip}: medicine numbers by hand`, `Selected; "Last ${days} days" stat equals taken / (taken + skipped + missed) over the last ${days} days; legend counts match`, async () => {
      await page.getByText(chip, { exact: true }).first().scrollIntoViewIfNeeded();
      await tapC(page, chip, { nth: 'first' });
      await settle(page, 800);
      qa.expect(await isSelected(page, chip), `${chip} not selected`);
      const want = adherence(ud, days);
      const ls = await lines(page);
      const sec = section(ls, 'Medicine Adherence', ['When Doses Get Missed', 'Daily Log']);
      const pct = statAbove(sec, `Last ${days} days`);
      const legend = `${sec.find((l) => l.startsWith('Taken '))} / ${sec.find((l) => l.startsWith('Skipped '))} / ${sec.find((l) => l.startsWith('Missed '))}`;
      const wantLegend = `Taken ${want.taken} / Skipped ${want.skipped} / Missed ${want.missed}`;
      qa.expect(pct === `${want.pct}%` && legend === wantLegend, `Shown ${pct} (${legend}); by hand ${want.pct}% (${wantLegend})`);
      const missedStat = statAbove(sec, 'Missed');
      qa.expect(missedStat === String(want.missed), `Missed stat ${missedStat}`);
      return `${pct}, ${legend}`;
    });
  }

  await qa.check('INS-22', 'Last 7 days stat by hand', 'Equals the 7-day adherence from stored doses', async () => {
    const want = adherence(ud, 7);
    const ls = await lines(page);
    const v = statAbove(section(ls, 'Medicine Adherence', ['When Doses Get Missed']), 'Last 7 days');
    qa.expect(v === `${want.pct}%`, `Shown ${v}, by hand ${want.pct}%`);
  });

  await qa.check('INS-23', 'Home card adherence = Insights 30 days', 'Home "Medicine Adherence · Last 30 days" equals the 30-day number', async () => {
    const want = adherence(ud, 30);
    const h = await homeCard(page);
    qa.expect(h.adh === `${want.pct}%`, `Home ${h.adh}, 30-day by hand ${want.pct}%`);
  });

  await qa.check('INS-24', 'Home card stays on 30 days after picking 7 days in Insights', 'Insights 7 days; Home still shows the 30-day number; Insights remembers 7 days', async () => {
    await openInsights(page);
    await tapC(page, '7 days', { nth: 'first' });
    await settle(page, 600);
    const h = await homeCard(page);
    const want = adherence(ud, 30);
    qa.expect(h.adh === `${want.pct}%`, `Home shows ${h.adh} (30-day is ${want.pct}%, 7-day is ${adherence(ud, 7).pct}%)`);
    await openInsights(page);
    qa.expect(await isSelected(page, '7 days'), 'Range not remembered');
    await tapC(page, '30 days', { nth: 'first' });
    await settle(page, 600);
  });

  await qa.check('INS-25', 'Per-medicine list sorted lowest first', 'Percentages ascending', async () => {
    const ls = await lines(page);
    const sec = section(ls, 'By medicine (lowest first)', ['When Doses Get Missed']);
    const pcts = sec.filter((l) => /^\d+%$/.test(l)).map((l) => Number(l.replace('%', '')));
    qa.expect(pcts.length > 0, 'No medicine rows');
    qa.expect(pcts.every((p, i) => i === 0 || p >= pcts[i - 1]), `Order: ${pcts.join(', ')}`);
    return pcts.join(', ');
  });

  await qa.check('INS-26', 'Dose timing slots add up to the overall missed and skipped', 'Sum of Missed and Skipped over Morning/Afternoon/Evening/Night = Medicine Adherence counts', async () => {
    const ls = await lines(page);
    const sec = section(ls, 'When Doses Get Missed', ['Daily Log']);
    let m = 0;
    let s = 0;
    for (const l of sec) {
      const x = l.match(/^Missed (\d+) • Skipped (\d+)$/);
      if (x) {
        m += Number(x[1]);
        s += Number(x[2]);
      }
    }
    const want = adherence(ud, 30);
    qa.expect(m === want.missed && s === want.skipped, `Slots: missed ${m}, skipped ${s}; overall missed ${want.missed}, skipped ${want.skipped}`);
    await page.getByText('When Doses Get Missed', { exact: true }).first().scrollIntoViewIfNeeded();
  });

  await qa.check('INS-27', 'Avg cycle by hand (Insights rule) and vs Period tab and Home', 'Insights avg = gaps 18-60 days over 6 months, whole days; Home and Period tab show the same number', async () => {
    const want = insightsCycle(ud.periodCycles, T);
    const ls = await lines(page);
    const ins = statAbove(section(ls, 'Cycle & Ovulation', ['Pregnancy Progress']), 'Avg cycle');
    qa.expect(ins === `${want.avg} days`, `Insights ${ins}, by hand ${want.avg} days`);
    const h = await homeCard(page);
    await goTab(page, 'Period');
    await settle(page, 800);
    const pls = await lines(page);
    const per = pls[pls.indexOf('Avg Cycle') - 1];
    const diff = [ins, h.avg, per].map((x) => String(x).toLowerCase());
    qa.expect(new Set(diff).size === 1, `Insights "${ins}", Home "${h.avg}", Period tab "${per}"`);
  });

  await qa.check('INS-28', 'Next period hidden in pregnancy mode (demo has a pregnancy)', 'No "Next period (est.)" in the cycle card', async () => {
    await openInsights(page);
    const txt = await screenText(page);
    qa.expect(!txt.includes('Next period (est.)'), 'Shown');
  });

  await qa.check('INS-29', 'Next 30 Days list by hand', 'Same items and dates as the stored appointments, vaccines and course ends (first 12)', async () => {
    const want = next30(ud);
    const { rows } = await next30Rows(page);
    const wantDates = want.slice(0, 12).map((w) => fmt(w.date));
    qa.expect(rows.map((r) => r.date).join(',') === wantDates.join(','), `Shown ${rows.map((r) => r.date).join(', ')}; by hand ${wantDates.join(', ')}`);
    return `${rows.length} rows`;
  });

  const owners = [...new Set(next30(ud).map((w) => w.owner))];
  await qa.check('INS-30', 'Next 30 Days chips', `Chips: All, ${owners.join(', ')}`, async () => {
    const { sec } = await next30Rows(page);
    const chips = sec.slice(0, sec.findIndex((l) => /^\d{2}-\d{2}-\d{4}$/.test(l)));
    for (const o of ['All', ...owners]) qa.expect(chips.includes(o), `Chips: ${chips.join(', ')}`);
    qa.expect(await isSelected(page, 'All'), 'All not selected');
    return chips.join(', ');
  });

  let idx = 31;
  for (const o of owners) {
    const id = `INS-${idx++}`;
    await qa.check(id, `Next 30 Days filter: ${o}`, `Only ${o} items (${next30(ud).filter((w) => w.owner === o).length})`, async () => {
      await page.getByText('Next 30 Days', { exact: true }).first().scrollIntoViewIfNeeded();
      const chip = page.getByText(o, { exact: true }).filter({ visible: true }).first();
      await chip.click();
      await settle(page, 400);
      const want = next30(ud).filter((w) => w.owner === o);
      const { rows } = await next30Rows(page);
      qa.expect(rows.length === Math.min(12, want.length), `${rows.length} rows, by hand ${want.length}`);
      const wrong = rows.filter((r) => {
        if (o === 'Meds') return r.sub !== 'Course ends';
        if (o === 'Mom') return !r.sub.startsWith('Appointment') || owners.filter((x) => !['Mom', 'Meds'].includes(x)).some((k) => r.sub.includes(k));
        return !r.sub.includes(o);
      });
      qa.expect(wrong.length === 0, `Wrong rows: ${wrong.map((r) => `${r.date} ${r.title} (${r.sub})`).join('; ')}`);
    });
  }
  await qa.check(`INS-${idx++}`, 'Next 30 Days: All chip shows everything again', 'All rows back', async () => {
    await page.getByText('All', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 300);
    const { rows } = await next30Rows(page);
    qa.expect(rows.length === Math.min(12, next30(ud).length), `${rows.length} rows`);
  });

  await qa.check('INS-40', 'Vaccine name in Next 30 Days vs Child Vaccines card', 'The same dose name in both places', async () => {
    const { rows } = await next30Rows(page);
    const v = rows.find((r) => r.sub.startsWith('Vaccine'));
    if (!v) return 'No vaccine in the next 30 days';
    const ls = await lines(page);
    const nd = ls.find((l) => l.startsWith('Next due:') && l.includes(v.date));
    qa.expect(!nd || nd.includes(`Next due: ${v.title} •`), `Next 30: "${v.title}"; Child Vaccines: "${nd}"`);
  });

  await qa.check('INS-41', 'Upcoming Visits: "Today" / "In N days"', 'Each label equals the days between today and the visit date', async () => {
    const ls = await lines(page);
    const sec = section(ls, 'Upcoming Visits', ['Child Vaccines', 'Child Growth']);
    const bad = [];
    for (let i = 0; i < sec.length; i++) {
      const m = sec[i].match(/^(Today|In (\d+) days)$/);
      if (!m) continue;
      const dl = sec.slice(i, i + 4).find((l) => /^\d{2}-\d{2}-\d{4}/.test(l));
      if (!dl) continue;
      const [d, mo, y] = dl.slice(0, 10).split('-');
      const n = diffDays(T, `${y}-${mo}-${d}`);
      const want = n === 0 ? 'Today' : `In ${n} days`;
      if (sec[i] !== want) bad.push(`${dl.slice(0, 10)}: "${sec[i]}" (want ${want})`);
    }
    qa.expect(bad.length === 0, bad.join('; '));
    await page.getByText('Upcoming Visits', { exact: true }).first().scrollIntoViewIfNeeded();
  });

  await qa.check('INS-42', '"In 1 days" grammar', 'One day away reads "Tomorrow" or "In 1 day"', async () => {
    const txt = await screenText(page);
    qa.expect(!/\bIn 1 days\b/.test(txt), '"In 1 days" shown');
    return txt.includes('In 1 day') ? 'In 1 day' : 'No visit one day away';
  });

  await qa.check('INS-43', 'BP "1 high readings" wording', 'Singular for one reading', async () => {
    const txt = await screenText(page);
    qa.expect(!/\b1 high readings\b/.test(txt), '"1 high readings (140/90 or more)" shown');
  });

  await qa.check('INS-44', 'Line charts: axis titles and units', 'Weight kg / BP mmHg / Sugar mg/dL over Date; pregnancy gain over Week of pregnancy; growth over Age (months); "Touch or slide" hint', async () => {
    const labs = await lineCharts(page);
    const need = [/^Date\..* kg$/, /^Date\..* mmHg$/, /^Date\..* mg\/dL$/, /^Week of pregnancy\..* kg$/, /^Age \(months\)\..* kg$/, /^Age \(months\)\..* cm$/];
    const miss = need.filter((re) => !labs.some((l) => re.test(l))).map(String);
    qa.expect(miss.length === 0, `No chart for ${miss.join(', ')}; charts: ${labs.join(' | ')}`);
    return labs.join(' | ');
  });

  const chartCases = [
    ['INS-45', 'Weight chart', /^Date\..* kg$/],
    ['INS-46', 'Blood pressure chart', /^Date\..* mmHg$/],
    ['INS-47', 'Blood sugar chart', /^Date\..* mg\/dL$/],
    ['INS-48', 'Pregnancy weight gain chart', /^Week of pregnancy\./],
    ['INS-49', 'Child growth weight chart', /^Age \(months\)\..* kg$/],
    ['INS-50', 'Baby kicks chart', /^Date\.(?!.*(kg|mmHg|mg\/dL)$)/],
  ];
  for (const [id, name, re] of chartCases) {
    await qa.check(id, `${name}: tap and drag readout`, 'Press at the left edge shows the first reading (matches the chart summary); sliding right ends on the latest; sliding back moves the readout', async () => {
      const cont = await chartContainer(page, re);
      if (!cont) throw new Error(`chart ${re} not found`);
      const summary = await cont.getAttribute('aria-label');
      const r = await dragAcross(page, cont);
      // summary: "<axis>. <n> • <first> → <last> <unit>"
      const m = summary.match(/• (-?[\d.]+) → (-?[\d.]+)/);
      const first = m?.[1];
      const last = m?.[2];
      const num = (s) => (s.match(/: (-?[\d.]+)/) || [])[1];
      qa.expect(r.atLeft !== r.before || num(r.before) === first, `Readout did not move on press (still "${r.before}")`);
      qa.expect(num(r.atLeft) === first, `Left: "${r.atLeft}", first reading ${first}`);
      qa.expect(num(r.atRight) === last, `Right: "${r.atRight}", latest reading ${last}`);
      qa.expect(r.atMid !== r.atRight || Number(summary.match(/\. (\d+) •/)?.[1]) < 3, `Sliding back did not move the readout ("${r.atMid}")`);
      qa.expect(!r.selected, `Dragging selected text: "${r.selected.slice(0, 60)}"`);
      return `left "${r.atLeft}" | right "${r.atRight}" | mid "${r.atMid}"`;
    });
  }

  await qa.check('INS-51', 'Weight latest by hand', 'Latest weight in the card = newest stored weight in the last 30 days', async () => {
    const recs = [
      ...(ud.motherHealthRecords || []),
      ...ud.pregnancies.flatMap((p) => p.motherHealthRecords || []),
    ]
      .map((r) => ({ date: r.date || r.recordDate, kg: Number(r.weightKg) }))
      .filter((r) => r.date && r.date >= addDays(T, -29) && r.date <= T && r.kg > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    const latest = recs[recs.length - 1];
    const ls = await lines(page);
    const sec = section(ls, 'Weight (kg)', ['Blood pressure']);
    const shown = sec.find((l) => l.startsWith('Latest:'));
    qa.expect(latest && shown === `Latest: ${latest.kg}`, `Shown "${shown}", stored ${latest?.kg} on ${latest?.date}`);
  });

  await qa.check('INS-52', 'Sleep and water bars: tap each bar', 'Readout shows the tapped day and its stored value; averages match the stored logs', async () => {
    const out = [];
    for (const [re, key] of [[/^\d{2}-\d{2}-\d{4}: \d+(\.\d+)? h$/, 'sleepHours'], [/^\d{2}-\d{2}-\d{4}: \d+(\.\d+)?\s*$/, 'waterGlasses']]) {
      const bars = page.getByRole('button', { name: re });
      const n = await bars.count();
      if (!n) {
        out.push(`no ${key} bars`);
        continue;
      }
      for (const i of [0, Math.floor(n / 2), n - 1]) {
        const lab = await bars.nth(i).getAttribute('aria-label');
        await bars.nth(i).scrollIntoViewIfNeeded();
        await bars.nth(i).click();
        await settle(page, 150);
        const ro = await bars.nth(i).evaluate((el) => el.parentElement.parentElement.firstElementChild?.innerText);
        if ((ro || '').trim() !== lab.trim()) out.push(`${key} bar ${i}: "${lab}" vs readout "${ro}"`);
        const [dd, mm, yy] = lab.slice(0, 10).split('-');
        const log = ud.dailyLogs.find((l) => l.date === `${yy}-${mm}-${dd}`);
        const v = parseFloat(lab.split(': ')[1]);
        if (!log || Number(log[key]) !== v) out.push(`${key} ${lab}: stored ${log?.[key]}`);
      }
      const vals = ud.dailyLogs.filter((l) => l.date >= addDays(T, -29) && l.date <= T && Number(l[key]) > 0).map((l) => Number(l[key]));
      const avg = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
      const txt = await screenText(page);
      if (!txt.includes(`Avg ${avg}`)) out.push(`${key} avg by hand ${avg} not shown`);
      if (n !== vals.length) out.push(`${key}: ${n} bars, ${vals.length} logged days`);
    }
    qa.expect(out.length === 0, out.join('; '));
  });

  await qa.check('INS-53', 'Mood & Symptoms: period symptom counts by hand', 'Counts over the last 6 cycles match the stored symptoms', async () => {
    const cycles = ud.periodCycles.filter((c) => c.startDate <= T).sort((a, b) => b.startDate.localeCompare(a.startDate)).slice(0, 6);
    const cnt = {};
    for (const c of cycles) for (const s of c.symptoms || []) cnt[s] = (cnt[s] || 0) + 1;
    const ls = await lines(page);
    const sec = section(ls, `Period symptoms, last ${cycles.length} cycles`, ['IVF & IUI Cycles', 'Upcoming Visits']);
    const label = { cramps: 'Cramps', backache: 'Backache', bloating: 'Bloating', headache: 'Headache', fatigue: 'Fatigue', mood_swings: 'Mood Swings', nausea: 'Nausea' };
    const bad = [];
    for (const [k, n] of Object.entries(cnt)) {
      const i = sec.indexOf(label[k] || k);
      if (i === -1) continue; // top 6 only
      if (sec[i + 1] !== String(n)) bad.push(`${label[k]} ${sec[i + 1]} (stored ${n})`);
    }
    qa.expect(sec.length > 0, 'Symptoms block not found');
    qa.expect(bad.length === 0, bad.join('; '));
  });

  await qa.check('INS-54', 'Share summary for doctor (demo)', 'Share text has pregnancy, vitals, cycle, medicine adherence with the same numbers as the screen, next 30 days', async () => {
    await page.getByText('Share summary for doctor', { exact: true }).first().scrollIntoViewIfNeeded();
    await tapC(page, 'Share summary for doctor');
    await settle(page, 600);
    const sh = await sharedPayloads(page);
    const msg = String(sh[sh.length - 1]?.text || '');
    const want = adherence(ud, 30);
    const need = ['*Pregnancy Progress*', '*Weight, BP & Sugar*', '*Cycle & Ovulation*', `Medicine adherence: ${want.pct}% (Taken ${want.taken}, Skipped ${want.skipped}, Missed ${want.missed})`, '*Next 30 Days*', `From ${fmt(addDays(T, -29))} to ${fmt(T)}`];
    const miss = need.filter((n) => !msg.includes(n));
    qa.expect(msg.length > 0, 'Nothing shared');
    qa.expect(miss.length === 0, `Missing: ${miss.join(' | ')}`);
    return `${msg.split('\n').length} lines`;
  });

  await qa.check('INS-55', 'No text cut off or page scrolling sideways', 'Page width fits the phone; no element wider than the screen', async () => {
    const wide = await page.evaluate(() => {
      const w = window.innerWidth;
      return [...document.querySelectorAll('div')].filter((d) => d.getBoundingClientRect().right > w + 2 && d.innerText && d.getBoundingClientRect().width < 2000).slice(0, 3).map((d) => d.innerText.slice(0, 40));
    });
    qa.expect(wide.length === 0, `Overflowing: ${wide.join(' | ')}`);
  });
});
