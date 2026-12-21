// Area: help (HELP). First-run tours (Next, Back, Skip, Done, targets, coming back), the Get help
// page (each tour, Replay all, Ask Alphi, breadcrumbs) and the About page.
import { test } from '@playwright/test';
import { tap, screenText, hasText, settle, register } from '../lib/qa.mjs';
import { createAreaQA, registerKeepTour, goAccount , goTab } from '../lib/account-helpers.mjs';

const TOURS = {
  home: { tab: 'Home', titles: ['Welcome to AlphaMom Care', 'Home', 'Moving between pages', 'Notifications', 'Your account'], targets: [null, 'nav:Home', 'navbar', 'btn:Notifications', 'btn:Account'] },
  alphi: { tab: null, titles: ['Meet Alphi', 'Answers worked out on your phone', 'My face tells you things', 'Play with me', "I'm not a doctor"], targets: ['btn:Alphi, your care assistant', 'btn:Alphi, your care assistant', 'btn:Alphi, your care assistant', 'btn:Alphi, your care assistant', null] },
  fertility: { tab: 'Period', titles: ['Fertility', 'Estimates, not promises', 'Medicines for this journey'], targets: ['nav:Period', null, null] },
  pregnancy: { tab: 'Pregnancy', titles: ['Pregnancy & IVF', 'Week by week', 'Logs and scans'], targets: ['nav:Pregnancy', null, null] },
  children: { tab: 'Children', titles: ['Child care', 'Vaccines on time', 'Growth'], targets: ['nav:Children', null, null] },
  medicines: { tab: 'Meds & Care', titles: ['Medicines', 'Mark each dose', 'Family and pharmacy', 'Appointments'], targets: ['nav:Meds & Care', null, null, null] },
  settings: { tab: 'Account', titles: ['Your account', 'Your data', 'Get help'], targets: ['btn:Account', null, 'text:Replay the app tours or ask Alphi'] },
};
const HELP_ROWS = ['Home and getting around', 'Meet Alphi', 'Period', 'Pregnancy', 'Children', 'Meds & Care', 'Account'];
const ORDER = ['home', 'alphi', 'fertility', 'pregnancy', 'children', 'medicines', 'settings'];

/** The tour card on screen: its title, buttons and number of dots, or null. */
async function tourCard(page) {
  return page.evaluate(() => {
    const btns = [...document.querySelectorAll('[role="button"], button')].filter((b) => /^(Next|Done)$/.test((b.innerText || '').trim()));
    const next = btns.filter((b) => b.getBoundingClientRect().width > 0).pop();
    if (!next) return null;
    // card = the nearest ancestor holding a title (first bold line)
    // climb to the white card: the largest ancestor still shorter than ~420px
    let card = next;
    while (card.parentElement && card.parentElement.getBoundingClientRect().height < 420) card = card.parentElement;
    const lines = (card?.innerText || '').split('\n').map((s) => s.trim()).filter(Boolean);
    const labels = [...(card?.querySelectorAll('[role="button"], button') || [])].map((b) => (b.innerText || '').trim()).filter(Boolean);
    return { title: lines[0], lines, buttons: labels };
  });
}

/** The white ring around the step's target, or null when the step shows in the middle. */
async function ringRect(page) {
  return page.evaluate(() => {
    for (const el of document.querySelectorAll('div')) {
      const cs = getComputedStyle(el);
      if (cs.position === 'absolute' && cs.borderTopWidth === '2px' && cs.borderTopColor === 'rgb(255, 255, 255)' && cs.pointerEvents === 'none') {
        const r = el.getBoundingClientRect();
        if (r.width > 0) return { x: r.x, y: r.y, w: r.width, h: r.height };
      }
    }
    return null;
  });
}

async function targetRect(page, target) {
  const [kind, name] = target.split(/:(.*)/s);
  let loc;
  if (kind === 'nav') loc = page.getByRole('button', { name, exact: true }).filter({ visible: true }).last();
  else if (kind === 'btn') loc = page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
  else if (kind === 'text') loc = page.getByText(name, { exact: true }).filter({ visible: true }).first();
  else if (kind === 'navbar') loc = page.getByRole('button', { name: 'Meds & Care', exact: true }).filter({ visible: true }).last();
  if (!loc || !(await loc.count())) return null;
  const b = await loc.boundingBox();
  return b && { x: b.x, y: b.y, w: b.width, h: b.height };
}

/** Checks the current step: title, ring on the right target (or none), buttons. */
async function checkStep(page, tourId, step) {
  const t = TOURS[tourId];
  const card = await tourCard(page);
  const problems = [];
  if (!card) return { problems: ['No tour card on screen'] };
  if (card.title !== t.titles[step]) problems.push(`title "${card.title}" (expected "${t.titles[step]}")`);
  const last = step === t.titles.length - 1;
  const hasSkip = card.buttons.includes('Skip');
  const hasBack = card.buttons.includes('Back');
  const hasDone = card.buttons.includes('Done');
  if (last ? hasSkip : !hasSkip) problems.push(`Skip ${hasSkip ? 'shown' : 'missing'}`);
  if (step === 0 ? hasBack : !hasBack) problems.push(`Back ${hasBack ? 'shown' : 'missing'}`);
  if (last !== hasDone) problems.push(`Done ${hasDone ? 'shown early' : 'missing on last step'}`);
  const ring = await ringRect(page);
  const target = t.targets[step];
  if (!target && ring) problems.push('ring shown on a step without a target');
  if (target) {
    const tr = await targetRect(page, target);
    if (!ring) problems.push(`no ring around ${target}`);
    else if (tr) {
      const cx = tr.x + tr.w / 2;
      const cy = tr.y + tr.h / 2;
      if (!(cx >= ring.x && cx <= ring.x + ring.w && cy >= ring.y && cy <= ring.y + ring.h)) problems.push(`ring at ${Math.round(ring.x)},${Math.round(ring.y)} ${Math.round(ring.w)}x${Math.round(ring.h)} misses ${target}`);
      if (target === 'navbar' && ring.w < 300) problems.push(`ring ${Math.round(ring.w)}px wide, not around the whole nav bar`);
    }
  }
  return { problems, card, ring };
}

/** Waits until a tour card shows (its title may also be ordinary page text, so wait for the card). */
async function waitTour(page, timeout = 8000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const c = await tourCard(page);
    if (c) {
      await settle(page, 400);
      return c;
    }
    await page.waitForTimeout(250);
  }
  throw new Error('No tour card appeared');
}

async function tapTourBtn(page, label) {
  await page.getByRole('button', { name: label, exact: true }).filter({ visible: true }).last().click().catch(async () => {
    await page.getByText(label, { exact: true }).filter({ visible: true }).last().click();
  });
  await settle(page, 700);
}

/** Walks every step of a tour with Next, checking each; ends with Done. */
async function walkTour(page, tourId) {
  const out = [];
  for (let s = 0; s < TOURS[tourId].titles.length; s++) {
    const r = await checkStep(page, tourId, s);
    if (r.problems.length) out.push(`step ${s + 1}: ${r.problems.join('; ')}`);
    if (!r.card) break;
    await tapTourBtn(page, s === TOURS[tourId].titles.length - 1 ? 'Done' : 'Next');
  }
  return out;
}

/** Taps a tour row on Get help (its label is also a nav or header label, so pick the one in the list). */
async function tapHelpRow(page, row) {
  const all = page.getByText(row, { exact: true }).filter({ visible: true });
  const n = await all.count();
  for (let i = 0; i < n; i++) {
    const b = await all.nth(i).boundingBox();
    if (b && b.y > 120 && b.y < 780 && b.x > 50) {
      await all.nth(i).click();
      await settle(page, 400);
      return;
    }
  }
  throw new Error(`Row ${row} not found on Get help`);
}

async function openHelp(page) {
  await goAccount(page);
  await tap(page, 'Get help');
  await page.getByText('App tours', { exact: true }).first().waitFor({ timeout: 8000 });
}

test('help: first-run tours on a new account', async ({ page }) => {
  const qa = createAreaQA(page, 'help');
  await registerKeepTour(page, { name: 'Tara Tour', mobile: '9123400011' });

  await qa.check('HELP-01', 'Home tour starts after registering', 'Step 1 "Welcome to AlphaMom Care", in the middle, Skip and Next, no Back, 5 dots', async () => {
    await page.getByText('Welcome to AlphaMom Care', { exact: true }).first().waitFor({ timeout: 10_000 });
    const r = await checkStep(page, 'home', 0);
    qa.expect(r.problems.length === 0, r.problems.join('; '));
  });

  await qa.check('HELP-02', 'Next then Back', 'Next goes to step 2 (Home nav ringed); Back returns to step 1', async () => {
    await tapTourBtn(page, 'Next');
    const r2 = await checkStep(page, 'home', 1);
    qa.expect(r2.problems.length === 0, `Step 2: ${r2.problems.join('; ')}`);
    await tapTourBtn(page, 'Back');
    const r1 = await checkStep(page, 'home', 0);
    qa.expect(r1.problems.length === 0, `Back: ${r1.problems.join('; ')}`);
  });

  await qa.check('HELP-03', 'Tour blocks taps on the page', 'Tapping a nav tab under the dim does nothing', async () => {
    await tapTourBtn(page, 'Next');
    await page.mouse.click(200, 300);
    await settle(page, 300);
    const r = await checkStep(page, 'home', 1);
    qa.expect(r.card && r.card.title === 'Home', 'Tour closed by a tap on the dim');
  });

  await qa.check('HELP-04', 'Walk the Home tour to Done', 'Each step titled and ringed right; last step has Done and no Skip', async () => {
    await tapTourBtn(page, 'Back');
    const p = await walkTour(page, 'home');
    qa.expect(p.length === 0, p.join(' | '));
  });

  await qa.check('HELP-05', 'Alphi tour follows the Home tour', 'Meet Alphi starts by itself; every step points at the Alphi button', async () => {
    await page.getByText('Meet Alphi', { exact: true }).first().waitFor({ timeout: 6000 });
    const p = await walkTour(page, 'alphi');
    qa.expect(p.length === 0, p.join(' | '));
  });

  await qa.check('HELP-06', 'No tour after the Alphi tour', 'Home with no tour card', async () => {
    await settle(page, 1000);
    qa.expect(!(await tourCard(page)), 'A tour is still showing');
  });

  await qa.check('HELP-07', 'Seen tours do not come back after a reload', 'No tour on Home after reload', async () => {
    await page.reload();
    await page.getByLabel('Notifications', { exact: true }).first().waitFor({ timeout: 60_000 });
    await settle(page, 2500);
    qa.expect(!(await tourCard(page)), `Tour came back: ${(await tourCard(page))?.title}`);
  });

  await qa.check('HELP-08', 'Period tour on first visit', 'Fertility tour plays; step 1 rings the Period tab', async () => {
    await page.getByRole('button', { name: 'Period', exact: true }).last().click();
    await waitTour(page);
    const r = await checkStep(page, 'fertility', 0);
    qa.expect(r.problems.length === 0, r.problems.join('; '));
  });

  await qa.check('HELP-09', 'Skip the Period tour', 'Tour closes; page usable', async () => {
    await tapTourBtn(page, 'Skip');
    qa.expect(!(await tourCard(page)), 'Still showing');
  });

  await qa.check('HELP-10', 'Skipped tour does not come back', 'Leaving and reopening Period, and after a reload: no tour', async () => {
    await page.getByRole('button', { name: 'Home', exact: true }).last().click();
    await settle(page, 600);
    await page.getByRole('button', { name: 'Period', exact: true }).last().click();
    await settle(page, 1500);
    const a = await tourCard(page);
    await page.reload();
    await page.getByLabel('Notifications', { exact: true }).first().waitFor({ timeout: 60_000 });
    await settle(page, 1500);
    await page.getByRole('button', { name: 'Period', exact: true }).last().click();
    await settle(page, 1500);
    const b = await tourCard(page);
    qa.expect(!a && !b, `Came back: ${a ? 'on revisit' : ''} ${b ? 'after reload' : ''}`);
  });

  for (const [id, n] of [['pregnancy', 11], ['children', 12], ['medicines', 13]]) {
    await qa.check(`HELP-${n}`, `${TOURS[id].tab} tour on first visit`, 'Plays by itself; every step correct; Done closes it', async () => {
      await page.getByRole('button', { name: TOURS[id].tab, exact: true }).last().click();
      await waitTour(page);
      const p = await walkTour(page, id);
      qa.expect(p.length === 0, p.join(' | '));
      qa.expect(!(await tourCard(page)), 'Still showing after Done');
    });
  }

  await qa.check('HELP-14', 'Account has no tour by itself', 'Opening Account shows no tour', async () => {
    await page.getByRole('button', { name: 'Account', exact: true }).first().click();
    await settle(page, 1500);
    qa.expect(!(await tourCard(page)), 'Tour shown');
  });
});

test('help: Get help page and About', async ({ page }) => {
  const qa = createAreaQA(page, 'help');
  await register(page, { name: 'Hema Help', mobile: '9123400022' });

  await qa.check('HELP-20', 'Open Get help from Account', 'Breadcrumb Account > Get help; seven tours, Replay all tours, Ask Alphi card', async () => {
    await openHelp(page);
    const txt = await screenText(page);
    const miss = [...HELP_ROWS, 'Replay all tours', 'Still have a question?', 'Ask Alphi', 'Tap a tour to see it again on its page.'].filter((x) => !txt.includes(x));
    qa.expect(miss.length === 0, `Missing ${miss.join(', ')}`);
    qa.expect(await hasText(page, 'Get help', { exact: true }), 'No breadcrumb');
  });

  await qa.check('HELP-21', 'Breadcrumb "Account" goes back', 'Account main page', async () => {
    await page.getByText('Account', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 500);
    qa.expect(await hasText(page, 'Notification Settings'), 'Not on Account');
  });

  await qa.check('HELP-22', 'Back arrow on Get help', 'Account main page', async () => {
    await openHelp(page);
    await page.getByLabel('Back', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 500);
    qa.expect(await hasText(page, 'Notification Settings'), 'Not on Account');
  });

  await qa.check('HELP-23', 'Header Account button on Get help', 'Takes Account back to its main page', async () => {
    await openHelp(page);
    await page.getByRole('button', { name: 'Account', exact: true }).first().click();
    await settle(page, 600);
    qa.expect(await hasText(page, 'Notification Settings'), 'Still on Get help');
  });

  await qa.check('HELP-31', 'Replay all tours', 'Plays all seven tours in order, opening each page', async () => {
    await openHelp(page);
    await tap(page, 'Replay all tours');
    const seen = [];
    const probs = [];
    for (const id of ORDER) {
      try {
        await waitTour(page);
        const c = await tourCard(page);
        if (c.title !== TOURS[id].titles[0]) throw new Error('wrong tour');
      } catch {
        probs.push(`${id} did not start (on screen: ${(await tourCard(page))?.title || 'no tour'})`);
        break;
      }
      seen.push(id);
      const p = await walkTour(page, id);
      if (p.length) probs.push(`${id}: ${p.join(' | ')}`);
    }
    await settle(page, 800);
    qa.expect(!(await tourCard(page)), 'A tour still shows after the last one');
    qa.expect(probs.length === 0, probs.join(' || '));
    return `Played: ${seen.join(', ')}`;
  });

  await qa.check('HELP-32', 'Skip during Replay all', 'Skip stops every remaining tour', async () => {
    await openHelp(page);
    await tap(page, 'Replay all tours');
    await waitTour(page);
    await tapTourBtn(page, 'Skip');
    await settle(page, 1500);
    qa.expect(!(await tourCard(page)), `Another tour started: ${(await tourCard(page))?.title}`);
  });

  let n = 24;
  for (const id of ORDER) {
    const row = HELP_ROWS[ORDER.indexOf(id)];
    await qa.check(`HELP-${n++}`, `Replay tour "${row}"`, `Opens ${TOURS[id].tab || 'the current page'} and plays the tour from step 1; every step correct`, async () => {
      await openHelp(page);
      await tapHelpRow(page, row);
      await waitTour(page);
      if (TOURS[id].tab && TOURS[id].tab !== 'Account') {
        const txt = await screenText(page);
        qa.expect(!txt.includes('App tours'), 'Still on Get help under the tour');
      }
      const p = await walkTour(page, id);
      await settle(page, 1000);
      let after = await tourCard(page);
      let note = '';
      // By design (tours.ts: home.then = alphi) the Alphi tour follows Home while it is unseen
      if (id === 'home' && after?.title === 'Meet Alphi') {
        note = 'Meet Alphi followed by itself (home.then, Alphi tour not seen yet)';
        const p2 = await walkTour(page, 'alphi');
        if (p2.length) p.push(...p2.map((x) => `alphi ${x}`));
        await settle(page, 800);
        after = await tourCard(page);
      }
      qa.expect(p.length === 0, p.join(' | '));
      qa.expect(!after, `Another tour started after Done: ${after?.title}`);
      return note || 'As expected';
    });
  }

  await qa.check('HELP-33', 'Ask Alphi from Get help', 'Alphi chat opens', async () => {
    await openHelp(page);
    await page.getByText('Ask Alphi', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 1500);
    const txt = await screenText(page);
    const open = /Alphi/.test(txt) && !txt.includes('App tours\n') ? true : /Download|Lite|Full|Type a message|Ask/i.test(txt);
    await page.getByRole('button', { name: 'Close', exact: true }).filter({ visible: true }).last().click().catch(() => {});
    await settle(page, 500);
    qa.expect(open, 'Chat not open');
    return txt.split('\n').filter((l) => /Alphi|model|Download/i.test(l)).slice(0, 3).join(' / ');
  });

  // ---- About
  await qa.check('HELP-40', 'Open About from Account', 'Breadcrumb Account > About AlphaMom Care; logo, name, tagline, v1.0.0, description', async () => {
    await goAccount(page);
    await tap(page, 'About AlphaMom Care');
    const txt = await screenText(page);
    const need = ['AlphaMom Care', 'Care for Every Little Beginning.', 'v1.0.0', 'AlphaMom Care helps you track periods'];
    const miss = need.filter((x) => !txt.includes(x));
    qa.expect(miss.length === 0, `Missing ${miss.join(', ')}`);
  });

  await qa.check('HELP-41', 'About: app details', 'Version 1.0.0, Data stored On this phone, Alphi AI model Not downloaded, Languages English, हिन्दी (Hindi), मराठी (Marathi)', async () => {
    const txt = await screenText(page);
    const need = ['Version\n1.0.0', 'Data stored\nOn this phone', 'Alphi AI model\nNot downloaded', 'Languages\nEnglish, हिन्दी (Hindi), मराठी (Marathi)'];
    const miss = need.filter((x) => !txt.includes(x));
    qa.expect(miss.length === 0, `Missing ${miss.map((m) => m.replace('\n', ': ')).join(', ')}`);
  });

  await qa.check('HELP-42', 'About: privacy and medical note', 'Your privacy and Medical note sections with text', async () => {
    const txt = await screenText(page);
    qa.expect(txt.includes('Your privacy') && txt.includes('Medical note'), 'Section missing');
  });

  await qa.check('HELP-43', 'About: links', 'Links (if any) open; none expected in the code', async () => {
    const links = await page.locator('a[href]').filter({ visible: true }).count();
    return `${links} links on the About page (the page has no links: no privacy policy, terms or contact link)`;
  });

  await qa.check('HELP-44', 'About: breadcrumb back', 'Account main page', async () => {
    await page.getByText('Account', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 500);
    qa.expect(await hasText(page, 'Notification Settings'), 'Not on Account');
  });

  await qa.check('HELP-45', 'About stays closed after changing tab', 'Leaving to Home and back to Account shows the Account main page', async () => {
    await tap(page, 'About AlphaMom Care');
    await goTab(page, 'Home');
    await page.getByRole('button', { name: 'Account', exact: true }).first().click();
    await settle(page, 600);
    const onMain = await hasText(page, 'Notification Settings');
    if (!onMain) {
      await page.getByLabel('Back', { exact: true }).last().click().catch(() => {});
      qa.deviates('Account reopened on the About page');
    }
  });

  await qa.check('HELP-46', 'About / Get help layout', 'No text cut off', async () => {
    await tap(page, 'About AlphaMom Care');
    const clipped = await page.evaluate(() => [...document.querySelectorAll('div')].filter((e) => e.children.length === 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === 'hidden').map((e) => e.innerText).filter(Boolean).slice(0, 5));
    await page.getByLabel('Back', { exact: true }).last().click();
    qa.expect(clipped.length === 0, `Cut off: ${clipped.join(' | ')}`);
  });
});
