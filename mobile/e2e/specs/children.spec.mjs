// Children tab: child profiles, National Immunization Schedule, custom vaccines, growth + WHO chart,
// milestones, visits, switching children, Home "Vaccines Due", demo data.
import { test } from '@playwright/test';
import {
  createQA,
  register,
  goTab,
  tap,
  fill,
  fieldInput,
  pickDate,
  pickDateInOpenCalendar,
  pickTime,
  screenText,
  hasText,
  settle,
  cancelDialog,
  clickLikeFinger,
  loadDemoData,
  todayIst,
} from '../lib/qa.mjs';
import {
  plusDays,
  plusMonths,
  dmy,
  expectedAge,
  expectedSchedule,
  openAddChild,
  openAdvanced,
  toggleJe,
  jeTicked,
  chooseGender,
  chooseBlood,
  pickTypedDate,
  quickDate,
  quickDateValue,
  addChild,
  fillChildForm,
  childChip,
  selectChild,
  selectedHeader,
  crumbChildren,
  openSub,
  cardCount,
  vaccineRows,
  tapFilter,
  vaccineCard,
  tapInCard,
  createChildQA,
  resetChildResults,
  loadDemo,
} from '../lib/children-helpers.mjs';

test.beforeAll(() => resetChildResults());

const TODAY = todayIst();
const GOV = 'National Immunization Schedule';
const CUSTOM = 'Additional / Custom Vaccines';
const TIMELINE = 'Chronological Vaccination Calendar';
const OLD = `${Number(TODAY.slice(0, 4)) - 25}-01-01`;

/** Compares the Govt Vaccines page with the hand-made schedule; returns a list of differences. */
async function compareSchedule(page, dob, je) {
  const want = expectedSchedule(dob, { je });
  const rows = await vaccineRows(page);
  const diffs = [];
  if (rows.length !== want.length) diffs.push(`${rows.length} rows shown, ${want.length} expected`);
  // Pending first, then completed; inside each group the app keeps due-date order
  const pending = want.filter(() => true);
  for (let i = 0; i < Math.min(rows.length, pending.length); i++) {
    const w = pending[i];
    const r = rows[i];
    const meta = `${w.label} • Due: ${dmy(w.due)}`;
    if (r.name !== w.name || r.status !== w.status || !r.meta.startsWith(meta)) {
      diffs.push(`#${i + 1}: shown "${r.name} | ${r.status} | ${r.meta}", expected "${w.name} | ${w.status} | ${meta}"`);
    }
  }
  return diffs;
}

function countBy(list, status) {
  return list.filter((x) => x.status === status).length;
}

// ================================================================================================
test('children: new account, profile form and validation', async ({ page }) => {
  const qa = createChildQA(page);
  await register(page);
  await goTab(page, 'Children');

  await qa.check('CHILD-01', 'Children tab with no child', 'Empty state asks to add a child; no tabs or vaccine cards', async () => {
    const t = await screenText(page);
    qa.expect(/Add a child profile to unlock/.test(t), 'Empty hint missing');
    qa.expect(!t.includes(GOV), 'Vaccine cards shown with no child');
  });

  await qa.check('CHILD-02', 'Save the Add Child form with every required field empty', 'Name and DOB errors shown; nothing saved', async () => {
    await openAddChild(page);
    await tap(page, 'Save');
    const t = await screenText(page);
    qa.expect(t.includes('Child name is required.'), 'No name error');
    qa.expect(t.includes('Please select a valid date of birth.'), 'No DOB error');
    qa.expect(t.includes('Add Child Profile'), 'Form closed');
  });

  await qa.check('CHILD-03', 'Name of spaces only, DOB set', 'Name error, nothing saved', async () => {
    await fill(page, 'Child Name *', '    ');
    await pickTypedDate(page, 'Date of Birth *', plusDays(TODAY, -10));
    await tap(page, 'Save');
    const t = await screenText(page);
    qa.expect(t.includes('Child name is required.'), 'Spaces accepted as a name');
    qa.expect(!t.includes('Please select a valid date of birth.'), 'DOB error still shown after picking a date');
  });

  await qa.check('CHILD-04', 'DOB picker: tomorrow', 'Tomorrow is disabled (future birth dates blocked)', async () => {
    const ok = await pickTypedDate(page, 'Date of Birth *', plusDays(TODAY, 1));
    qa.expect(!ok, 'A future DOB could be picked');
  });

  await qa.check('CHILD-05', 'Gender tiles', 'Offers Female, Male, Other as one-tap tiles', async () => {
    for (const g of ['female', 'male', 'other']) {
      qa.expect((await page.getByTestId(`child-gender-${g}`).filter({ visible: true }).count()) === 1, `No ${g} tile`);
    }
    await chooseGender(page, 'Male');
    const on = await page.getByTestId('child-gender-male').first().getAttribute('aria-selected');
    qa.expect(on === 'true', 'Male not chosen after a tap');
  });

  for (const [id, val] of [['CHILD-06', '0'], ['CHILD-07', '30']]) {
    await qa.check(id, `Birth weight "${val}" kg`, 'Weight error shown, nothing saved', async () => {
      await fill(page, 'Child Name *', 'Weight Test');
      await fill(page, 'Birth Weight (kg)', val);
      await tap(page, 'Save');
      const t = await screenText(page);
      qa.expect(t.includes('Birth weight must be a number from 0.3 to 10 kg.'), `No weight error for ${val}`);
      qa.expect(t.includes('Add Child Profile'), 'Form closed (saved)');
      await fill(page, 'Birth Weight (kg)', '');
    });
  }

  // The − / + box takes only digits and a point: letters and a minus sign never reach the form
  for (const [id, val] of [['CHILD-08', 'abc'], ['CHILD-09', '-2']]) {
    await qa.check(id, `Birth weight typed "${val}"`, 'The box keeps no letters or minus sign', async () => {
      await fill(page, 'Birth Weight (kg)', val);
      const v = await fieldInput(page, 'Birth Weight (kg)').inputValue();
      qa.expect(!/[a-z-]/i.test(v), `Box holds "${v}"`);
      await fill(page, 'Birth Weight (kg)', '');
    });
  }

  for (const [id, val] of [['CHILD-10', '10'], ['CHILD-11', '200']]) {
    await qa.check(id, `Birth height "${val}" cm`, 'Height error shown, nothing saved', async () => {
      await fill(page, 'Birth Height (cm)', val);
      await tap(page, 'Save');
      const t = await screenText(page);
      qa.expect(t.includes('Birth height must be a number from 20 to 80 cm.'), `No height error for ${val}`);
      qa.expect(t.includes('Add Child Profile'), 'Form closed (saved)');
      await fill(page, 'Birth Height (cm)', '');
    });
  }

  await qa.check('CHILD-12', 'Doctor & medical details "filled" badge', 'Counts the filled closed fields (3 after pediatrician, history, JE; weight and blood group are outside)', async () => {
    await fill(page, 'Birth Weight (kg)', '3.1');
    await chooseBlood(page, 'A+');
    await openAdvanced(page);
    await fill(page, 'Pediatrician Name', 'Dr. Badge');
    await fill(page, 'Medical History (Optional)', 'None');
    await toggleJe(page);
    const t = await screenText(page);
    qa.expect(/\n3 filled\n/.test(t), `Badge: ${(t.match(/\n\d+ filled\n/) || ['none'])[0].trim()}`);
    await fill(page, 'Pediatrician Name', '');
    await fill(page, 'Medical History (Optional)', '');
    qa.expect(await jeTicked(page), 'JE box not ticked');
    await toggleJe(page);
    qa.expect(!(await jeTicked(page)), 'JE box did not untick');
  });

  await qa.check('CHILD-13', 'Cancel the Add Child form', 'Form closes and no child is added', async () => {
    await tap(page, 'Cancel');
    const t = await screenText(page);
    qa.expect(!t.includes('Add Child Profile'), 'Form still open');
    qa.expect(/Add a child profile to unlock/.test(t), 'A child was saved on Cancel');
  });

  await qa.check('CHILD-14', 'Reopen Add Child after Cancel', 'Form starts empty (no leftover name)', async () => {
    await openAddChild(page);
    const v = await fieldInput(page, 'Child Name *').inputValue();
    qa.expect(v === '', `Name field holds "${v}"`);
    await tap(page, 'Cancel');
  });

  const LONG = 'Aaradhya ' + 'Venkatalakshmi '.repeat(12) + 'End';
  await qa.check('CHILD-15', 'Very long child name (190 characters)', 'Limited like the server (120 characters) or refused; the age stays visible on the child chip', async () => {
    await addChild(page, { name: LONG, dob: plusDays(TODAY, -40), gender: 'Female' });
    const t = await screenText(page);
    qa.expect(t.includes(LONG.slice(0, 40)), 'Child not saved');
    qa.expect(!t.includes(LONG) && t.includes(LONG.slice(0, 120)), `Name not cut to 120 characters`);
    const age = expectedAge(plusDays(TODAY, -40));
    const layout = await page.evaluate((ageText) => {
      const w = window.innerWidth;
      const leaves = [...document.querySelectorAll('div,span')].filter((el) => el.children.length === 0 && el.innerText);
      // The chip: its age is a separate text right after the cut-short name
      const chipAge = leaves.find((el) => el.innerText.trim() === `(${ageText})`);
      // The header: the name (at most two lines) and the age on its own line
      const names = leaves.filter((el) => el.innerText.startsWith('Aaradhya')).map((el) => el.getBoundingClientRect());
      const headerName = names.filter((r) => r.width > 0).sort((a, b) => b.top - a.top)[0];
      const headerAge = leaves.find((el) => el.innerText.trim() === ageText);
      return {
        chipAgeRight: chipAge ? chipAge.getBoundingClientRect().right : null,
        headerRight: headerName ? headerName.right : null,
        headerHeight: headerName ? headerName.height : null,
        headerAgeVisible: Boolean(headerAge && headerAge.getBoundingClientRect().right <= w),
        w,
      };
    }, age);
    qa.expect(layout.chipAgeRight !== null && layout.chipAgeRight <= layout.w, `Chip age "(${age})" not visible (right edge ${layout.chipAgeRight})`);
    qa.expect(layout.headerRight !== null && layout.headerRight <= layout.w, `Header name runs off screen (right edge ${layout.headerRight})`);
    qa.expect(layout.headerHeight !== null && layout.headerHeight <= 50, `Header name is ${layout.headerHeight}px tall (more than two lines)`);
    qa.expect(layout.headerAgeVisible, 'Header age not visible');
    return `chip age right ${layout.chipAgeRight}, header name ${layout.headerHeight}px tall`;
  });

  await qa.check('CHILD-16', 'Age of a 40-day-old', `Chip and header read "${expectedAge(plusDays(TODAY, -40))}"`, async () => {
    const h = await selectedHeader(page);
    qa.expect(h && h.age === expectedAge(plusDays(TODAY, -40)), `Header age "${h?.age}"`);
    qa.expect(h.meta.includes('Female'), `Gender not shown: "${h.meta}"`);
  });

  await qa.check('CHILD-17', 'Delete a child profile', 'Edit Child Profile has Delete; the confirm names the child and says what is kept; Cancel keeps the child', async () => {
    await tap(page, 'Edit', { nth: 'first' });
    const name = await fieldInput(page, 'Child Name *').inputValue();
    await tap(page, 'Delete child profile');
    await settle(page, 400);
    const t = await screenText(page);
    qa.expect(t.includes('Delete this child?'), 'No confirm dialog');
    qa.expect(t.includes(name.slice(0, 40)), 'Confirm does not name the child');
    qa.expect(t.includes('Medicines and dose history stay'), 'Confirm does not say what is kept');
    await page.getByText('Cancel', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 300);
    await tap(page, 'Cancel');
    await settle(page, 300);
    qa.expect(await hasText(page, name.slice(0, 40), { exact: false }), 'Child gone after Cancel');
  });

  await qa.check('CHILD-17b', 'Delete a child profile, confirm', 'Child removed from the chips; another child selected', async () => {
    await addChild(page, { name: 'Delete Me', dob: plusDays(TODAY, -10), gender: 'Male' });
    qa.expect((await selectedHeader(page))?.name === 'Delete Me', 'New child not selected');
    await tap(page, 'Edit', { nth: 'first' });
    await tap(page, 'Delete child profile');
    await settle(page, 300);
    await page.getByText('Delete', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 900);
    const t = await screenText(page);
    qa.expect(!t.includes('Delete Me'), 'Child still listed');
    const h = await selectedHeader(page);
    qa.expect(h && h.name !== 'Delete Me', `Selected child after delete: ${h?.name}`);
  });

  await qa.check('CHILD-18', 'Child born today (newborn)', 'Saved; age "0 days"; birth doses DUE', async () => {
    await addChild(page, { name: 'Newborn Nia', dob: TODAY, gender: 'Female' });
    const h = await selectedHeader(page);
    qa.expect(h && h.name === 'Newborn Nia', `Selected child: ${h?.name}`);
    qa.expect(h.age === '0 days', `Age shown "${h.age}"`);
    return `Age "${h.age}"`;
  });

  await qa.check('CHILD-19', `Very old DOB (oldest year in the picker, ${OLD})`, 'Blocked or warned: a 25-year-old is not a child for the infant schedule', async () => {
    await openAddChild(page);
    await fill(page, 'Child Name *', 'Old Date');
    const ok = await pickTypedDate(page, 'Date of Birth *', OLD);
    if (!ok) {
      await tap(page, 'Cancel');
      return `${OLD} not selectable`;
    }
    const warned = await hasText(page, 'This date of birth is over 16 years ago', { exact: false });
    // Not saved: the next checks expect two children
    await tap(page, 'Cancel');
    qa.expect(warned, 'No warning shown for a DOB over 16 years ago');
  });

  await qa.check('CHILD-20', 'Child chips list every child with age', 'One chip per saved child, each with "(age)"', async () => {
    const t = await screenText(page);
    // Each chip: the name, then "(age)" as its own text
    const chips = (t.match(/^\(\d+ (days?|months?|years?)[^)]*\)$/gm) || []).length;
    const want = (await hasText(page, 'Old Date', { exact: true })) ? 3 : 2;
    qa.expect(chips === want, `${chips} chips, ${want} children`);
  });
  await qa.check('CHILD-150', 'Birth weight 20 kg and birth height 120 cm', 'Refused: not possible at birth (the server copy allows at most 10 kg / 80 cm)', async () => {
    await openAddChild(page);
    await fill(page, 'Child Name *', 'Big Baby');
    await pickTypedDate(page, 'Date of Birth *', plusDays(TODAY, -2));
    await fill(page, 'Birth Weight (kg)', '20');
    await fill(page, 'Birth Height (cm)', '120');
    await tap(page, 'Save');
    await settle(page, 800);
    const open = await hasText(page, 'Add Child Profile');
    if (!open) {
      qa.deviates('Saved: a newborn of 20 kg / 120 cm (app allows up to 25 kg / 150 cm; server rejects above 10 kg / 80 cm)');
    }
    const t = await screenText(page);
    await tap(page, 'Cancel');
    qa.expect(t.includes('0.3 to 10 kg') && t.includes('20 to 80 cm'), 'No range shown in the errors');
  });
});

// ================================================================================================
for (const [label, dobFn, je] of [
  ['newborn', () => TODAY, false],
  ['6-month-old', () => plusMonths(TODAY, -6), false],
  ['2-year-old (JE district)', () => plusMonths(TODAY, -24), true],
]) {
  test(`children: schedule by hand for a ${label}`, async ({ page }) => {
    const qa = createChildQA(page);
    const dob = dobFn();
    const want = expectedSchedule(dob, { je });
    const p = label.startsWith('newborn') ? 'CHILD-2' : label.startsWith('6') ? 'CHILD-3' : 'CHILD-4';
    await register(page);
    await goTab(page, 'Children');
    await addChild(page, { name: 'Kid', dob, gender: 'Male', je });

    await qa.check(`${p}1`, `${label}: age shown`, `"${expectedAge(dob)}"`, async () => {
      const h = await selectedHeader(page);
      qa.expect(h?.age === expectedAge(dob), `Shown "${h?.age}"`);
      qa.expect(h.dob === dmy(dob), `DOB shown ${h.dob}`);
    });

    await qa.check(`${p}2`, `${label}: card counts`, `Govt ${want.length}, custom 0, timeline ${want.length}`, async () => {
      const g = await cardCount(page, GOV);
      const c = await cardCount(page, CUSTOM);
      const tl = await cardCount(page, TIMELINE);
      qa.expect(g === want.length && c === 0 && tl === want.length, `Govt ${g}, custom ${c}, timeline ${tl}`);
    });

    await qa.check(`${p}3`, `${label}: every vaccine, age label, due date and status`, 'Matches the MoHFW table worked out by hand', async () => {
      await openSub(page, GOV);
      const diffs = await compareSchedule(page, dob, je);
      qa.expect(diffs.length === 0, diffs.slice(0, 4).join('; '));
      return `${want.length} rows match`;
    });

    await qa.check(`${p}4`, `${label}: status filters`, 'Each chip shows only its status; counts match', async () => {
      const out = [];
      for (const [chip, status] of [['DUE', 'DUE'], ['MISSED', 'MISSED'], ['UPCOMING', 'UPCOMING'], ['COMPLETED', 'COMPLETED']]) {
        await tapFilter(page, chip);
        const rows = await vaccineRows(page);
        const n = countBy(want, status);
        if (rows.length !== n || rows.some((r) => r.status !== status)) out.push(`${chip}: ${rows.length} shown, ${n} expected`);
      }
      await tapFilter(page, 'CATCH-UP');
      const cu = (await vaccineRows(page)).length;
      if (cu !== countBy(want, 'MISSED')) out.push(`CATCH-UP: ${cu} shown, ${countBy(want, 'MISSED')} expected (missed ones)`);
      await tapFilter(page, 'ALL');
      const all = (await vaccineRows(page)).length;
      if (all !== want.length) out.push(`ALL: ${all}`);
      qa.expect(out.length === 0, out.join('; '));
      return `due ${countBy(want, 'DUE')}, missed ${countBy(want, 'MISSED')}, upcoming ${countBy(want, 'UPCOMING')}`;
    });

    await qa.check(`${p}5`, `${label}: Timeline page`, 'All vaccines grouped by month, current month first', async () => {
      await crumbChildren(page);
      await openSub(page, TIMELINE);
      const t = await screenText(page);
      // Headings read "December 2026" (English, DD-MM-YYYY): turned back into "2026-12" to compare
      const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      const months = [...t.matchAll(new RegExp(`^(${MONTHS.join('|')}) (\\d{4})$`, 'gm'))].map(
        (m) => `${m[2]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}`
      );
      const wantMonths = [...new Set(want.map((w) => w.due.slice(0, 7)))];
      const ym = TODAY.slice(0, 7);
      const ahead = wantMonths.filter((m) => m >= ym).sort();
      const before = wantMonths.filter((m) => m < ym).sort().reverse();
      const order = [...ahead, ...before];
      qa.expect(JSON.stringify(months) === JSON.stringify(order), `Months ${months.join(',')} vs ${order.join(',')}`);
      const badges = (t.match(/^Gov NIS$/gm) || []).length;
      qa.expect(badges === want.length, `${badges} Gov NIS badges`);
      await crumbChildren(page);
    });
  });
}

// ================================================================================================
test('children: 6-month-old: mark done, custom vaccines, JE switch, DOB edit', async ({ page }) => {
  const qa = createChildQA(page);
  const dob = plusMonths(TODAY, -6);
  await register(page);
  await goTab(page, 'Children');
  await addChild(page, { name: 'Riya', dob, gender: 'Female', ped: 'Dr. Kulkarni', hosp: 'Sahyadri' });

  await qa.check('CHILD-50', 'Mark Completed form', 'Opens with today as the date and the child\'s hospital / doctor filled in', async () => {
    await openSub(page, GOV);
    await tapInCard(page, 'BCG', '✓ Mark Completed');
    const t = await screenText(page);
    qa.expect(t.includes('Mark Completed: BCG'), 'Dialog title missing');
    const d = await quickDateValue(page, 'vax-done-date', 'Actual Vaccination Date');
    qa.expect(d === dmy(TODAY), `Date field "${d}"`);
    const clinic = await fieldInput(page, 'Vaccination Centre / Hospital').inputValue();
    qa.expect(clinic === 'Sahyadri', `Clinic "${clinic}" not prefilled from the profile`);
    qa.expect(/\n1 filled\n/.test(t), 'Doctor not prefilled from the profile');
  });

  await qa.check('CHILD-51', 'Vaccine given date: tomorrow', 'Disabled in the picker', async () => {
    const ok = await quickDate(page, 'vax-done-date', 'Actual Vaccination Date', plusDays(TODAY, 1));
    qa.expect(!ok, 'A future date could be picked');
  });

  await qa.check('CHILD-52', 'Vaccine given date before the child was born', 'Disabled (or refused on save)', async () => {
    const ok = await quickDate(page, 'vax-done-date', 'Actual Vaccination Date', plusDays(dob, -5));
    if (!ok) return 'Disabled';
    await tap(page, 'Save');
    await settle(page, 700);
    const t = await screenText(page);
    const rows = await vaccineRows(page);
    const bcg = rows.find((r) => r.name === 'BCG');
    if (bcg && bcg.status === 'COMPLETED') {
      qa.deviates(`Saved: BCG given ${dmy(plusDays(dob, -5))}, 5 days before birth (${dmy(dob)})`);
    }
    qa.expect(!t.includes('Mark Completed: BCG') || /before|birth/i.test(t), 'No reason shown');
  });

  await qa.check('CHILD-53', 'Mark BCG completed on its due date (birth day)', 'BCG COMPLETED, moved to the end, date shown, no catch-up', async () => {
    // Undo the bad save of the step before, if it happened
    if ((await vaccineRows(page)).find((r) => r.name === 'BCG')?.status === 'COMPLETED') {
      await tapInCard(page, 'BCG', 'Edit');
    } else {
      if (await hasText(page, 'Mark Completed: BCG')) await cancelDialog(page);
      await tapInCard(page, 'BCG', '✓ Mark Completed');
    }
    const ok = await quickDate(page, 'vax-done-date', 'Actual Vaccination Date', dob);
    qa.expect(ok, 'DOB not selectable');
    await tap(page, 'Save');
    await settle(page, 700);
    const rows = await vaccineRows(page);
    const last = rows[rows.length - 1];
    qa.expect(last.name === 'BCG' && last.status === 'COMPLETED', `Last row ${last.name} ${last.status}`);
    qa.expect(last.meta.includes(`Due: ${dmy(dob)} • ${dmy(dob)}`), `Meta "${last.meta}"`);
  });

  await qa.check('CHILD-54', 'Completed and Catch-up filters after one on-time dose', 'COMPLETED shows BCG; CATCH-UP has only the missed ones (BCG was on time)', async () => {
    await tapFilter(page, 'COMPLETED');
    const done = await vaccineRows(page);
    await tapFilter(page, 'CATCH-UP');
    const cu = await vaccineRows(page);
    await tapFilter(page, 'ALL');
    qa.expect(done.length === 1 && done[0].name === 'BCG', `Completed: ${done.map((r) => r.name).join(',')}`);
    qa.expect(!cu.some((r) => r.name === 'BCG'), 'On-time BCG listed as catch-up');
  });

  await qa.check('CHILD-55', 'Edit a completed vaccine: change date and clinic', 'Form titled "Edit vaccination: BCG" with the saved date; new date saved; BCG now catch-up (given >14 days late)', async () => {
    await tapInCard(page, 'BCG', 'Edit');
    const t = await screenText(page);
    qa.expect(t.includes('Edit vaccination: BCG'), 'Title not "Edit vaccination"');
    const d0 = await quickDateValue(page, 'vax-done-date', 'Actual Vaccination Date');
    qa.expect(d0 === dmy(dob), `Edit form date "${d0}" (saved ${dmy(dob)})`);
    await quickDate(page, 'vax-done-date', 'Actual Vaccination Date', plusDays(dob, 30));
    await fill(page, 'Vaccination Centre / Hospital', 'City PHC');
    await tap(page, 'Save');
    await settle(page, 700);
    const bcg = (await vaccineRows(page)).find((r) => r.name === 'BCG');
    qa.expect(bcg.meta.endsWith(dmy(plusDays(dob, 30))), `Meta "${bcg.meta}"`);
    await tapFilter(page, 'CATCH-UP');
    const cu = await vaccineRows(page);
    await tapFilter(page, 'ALL');
    qa.expect(cu.some((r) => r.name === 'BCG'), 'Late BCG not in CATCH-UP');
  });

  await qa.check('CHILD-56', 'Mark not done, then Cancel', 'Confirm dialog explains; Cancel keeps it completed', async () => {
    await tapInCard(page, 'BCG', 'Mark not done');
    const t = await screenText(page);
    qa.expect(t.includes('Mark as not done?'), 'No confirm dialog');
    await tap(page, 'Cancel');
    const bcg = (await vaccineRows(page)).find((r) => r.name === 'BCG');
    qa.expect(bcg.status === 'COMPLETED', `BCG now ${bcg.status}`);
  });

  await qa.check('CHILD-57', 'Mark not done, confirm', 'BCG back to MISSED with Mark Completed; date and clinic cleared', async () => {
    await tapInCard(page, 'BCG', 'Mark not done');
    await tap(page, 'Mark not done');
    await settle(page, 700);
    const rows = await vaccineRows(page);
    qa.expect(rows[0].name === 'BCG' && rows[0].status === 'MISSED', `First row ${rows[0].name} ${rows[0].status}`);
    await tapInCard(page, 'BCG', '✓ Mark Completed');
    const t = await screenText(page);
    await cancelDialog(page);
    qa.expect(t.includes('Mark Completed: BCG'), 'Form title still "Edit"');
  });

  await qa.check('CHILD-59', 'Mark an UPCOMING vaccine (MR-1, due in 3 months) completed today', 'Allowed (given early) and shown COMPLETED', async () => {
    await tapInCard(page, 'MR-1 (Measles-Rubella)', '✓ Mark Completed');
    await tap(page, 'Save');
    await settle(page, 700);
    const r = (await vaccineRows(page)).find((x) => x.name === 'MR-1 (Measles-Rubella)');
    qa.expect(r.status === 'COMPLETED', `MR-1 ${r.status}`);
  });

  await qa.check('CHILD-60', 'Breadcrumb "Children" from Govt Vaccines', 'Back on the Children page with the Vaccines tab', async () => {
    await crumbChildren(page);
    qa.expect(await hasText(page, GOV), 'Not on Children root');
  });

  // ---- Custom vaccines
  await qa.check('CHILD-61', 'Custom vaccines empty state', 'Empty card and "+ Add Custom Vaccine"', async () => {
    await openSub(page, CUSTOM);
    const t = await screenText(page);
    qa.expect(t.includes('No records added yet.') && t.includes('+ Add Custom Vaccine'), 'Empty state wrong');
  });

  await qa.check('CHILD-62', 'Save custom vaccine with empty name', 'Name error, nothing saved', async () => {
    await tap(page, '+ Add Custom Vaccine');
    const t0 = await screenText(page);
    qa.expect(t0.includes('Add Custom Vaccine'), 'Form not open');
    await tap(page, 'Save');
    const t = await screenText(page);
    qa.expect(t.includes('Vaccine name is required.'), 'No error');
  });

  await qa.check('CHILD-63', 'Custom vaccine form defaults', 'Dose "Dose 1", date today, clinic/doctor from profile', async () => {
    // The dose box shows the number; it is saved as "Dose 1"
    const dose = await fieldInput(page, 'Recommended Dose Number *').inputValue();
    const date = await quickDateValue(page, 'cv-date', 'Recommended Vaccination Date *');
    qa.expect(dose === '1', `Dose "${dose}"`);
    qa.expect(date === dmy(TODAY), `Date "${date}"`);
  });

  await qa.check('CHILD-64', 'Custom vaccine reminder date after the vaccine date', 'Refused (a reminder after the dose is useless)', async () => {
    await fill(page, 'Vaccine Name *', 'Typhoid');
    await quickDate(page, 'cv-date', 'Recommended Vaccination Date *', plusDays(TODAY, 10));
    await tap(page, 'Advanced Clinic & Reminder Details');
    const ok = await quickDate(page, 'cv-reminder', 'Reminder Date', plusDays(TODAY, 20));
    if (!ok) {
      // Disabled in the picker (maxDate = the vaccine date): save with the default reminder
      await tap(page, 'Save');
      await settle(page, 600);
      return 'Reminder dates after the vaccine date are disabled';
    }
    await tap(page, 'Save');
    await settle(page, 600);
    const t = await screenText(page);
    if (!(await hasText(page, 'Vaccine Name *', { exact: true }))) {
      qa.deviates(`Saved with reminder ${dmy(plusDays(TODAY, 20))} after the vaccine date ${dmy(plusDays(TODAY, 10))}; no check`);
    }
  });

  await qa.check('CHILD-65', 'Custom vaccine shown after save', 'Card "Typhoid (Dose 1)", UPCOMING, due date shown', async () => {
    if (await hasText(page, 'Vaccine Name *', { exact: true })) await cancelDialog(page);
    const rows = await vaccineRows(page);
    const r = rows.find((x) => x.name === 'Typhoid (Dose 1)');
    qa.expect(r, `Rows: ${rows.map((x) => x.name).join(',')}`);
    qa.expect(r.status === 'UPCOMING', `Status ${r.status}`);
    qa.expect(r.meta.includes(dmy(plusDays(TODAY, 10))), `Meta ${r.meta}`);
    qa.expect(r.meta.includes('As advised by pediatrician'), `Default age label missing: ${r.meta}`);
  });

  await qa.check('CHILD-66', 'Edit custom vaccine: name, dose, age label', 'Form titled Edit with saved values; changes shown', async () => {
    await tapInCard(page, 'Typhoid (Dose 1)', 'Edit');
    const t = await screenText(page);
    qa.expect(t.includes('Edit Custom Vaccine'), 'Not an Edit form');
    const nm = await fieldInput(page, 'Vaccine Name *').inputValue();
    qa.expect(nm === 'Typhoid', `Name "${nm}"`);
    await fill(page, 'Vaccine Name *', 'Typhoid Conjugate');
    await fill(page, 'Recommended Dose Number *', '2');
    await fill(page, "Child's Age at Vaccination *", '7 months');
    await tap(page, 'Save');
    await settle(page, 600);
    const rows = await vaccineRows(page);
    const r = rows.find((x) => x.name === 'Typhoid Conjugate (Dose 2)');
    qa.expect(r && r.meta.includes('7 months'), `Rows: ${rows.map((x) => `${x.name} ${x.meta}`).join(',')}`);
    qa.expect(rows.length === 1, `${rows.length} rows (edit duplicated?)`);
  });

  await qa.check('CHILD-67', 'Edit custom vaccine: clear the name', 'Name error, old values kept', async () => {
    await tapInCard(page, 'Typhoid Conjugate (Dose 2)', 'Edit');
    await fill(page, 'Vaccine Name *', '');
    await tap(page, 'Save');
    const t = await screenText(page);
    qa.expect(t.includes('Vaccine name is required.'), 'No error');
    await tap(page, 'Cancel');
    qa.expect(await hasText(page, 'Typhoid Conjugate (Dose 2)', { exact: true }), 'Old record changed');
  });

  await qa.check('CHILD-68', 'Custom vaccine very long name (150 chars)', 'Saved; wraps on screen', async () => {
    await tap(page, '+ Add Custom Vaccine');
    const longName = 'Pneumococcal Polysaccharide '.repeat(5).trim();
    await fill(page, 'Vaccine Name *', longName);
    await tap(page, 'Save');
    await settle(page, 600);
    const over = await page.evaluate(() =>
      [...document.querySelectorAll('div')].filter((d) => d.children.length === 0 && (d.innerText || '').startsWith('Pneumococcal Polysaccharide') && d.getBoundingClientRect().right > window.innerWidth + 1).length
    );
    qa.expect(await hasText(page, longName, { exact: false }), 'Not saved');
    qa.expect(over === 0, 'Name runs off the screen');
  });

  await qa.check('CHILD-69', 'Mark a custom vaccine completed', 'COMPLETED; actual date line; Mark not done offered', async () => {
    await tapInCard(page, 'Typhoid Conjugate (Dose 2)', '✓ Mark Completed');
    await tap(page, 'Save');
    await settle(page, 700);
    const t = await screenText(page);
    const r = (await vaccineRows(page)).find((x) => x.name === 'Typhoid Conjugate (Dose 2)');
    qa.expect(r.status === 'COMPLETED', `Status ${r.status}`);
    qa.expect(t.includes(`Actual Vaccination Date: ${dmy(TODAY)}`), 'Actual date line missing');
  });

  await qa.check('CHILD-70', 'Completed custom vaccine: Edit date given', 'Opens the completion form with the date given; a change is shown on the card', async () => {
    await tapInCard(page, 'Typhoid Conjugate (Dose 2)', 'Edit date given');
    const t = await screenText(page);
    qa.expect(t.includes('Actual Vaccination Date'), 'No date given field');
    const ok = await quickDate(page, 'vax-done-date', 'Actual Vaccination Date', plusDays(TODAY, -1));
    qa.expect(ok, 'Could not pick yesterday');
    await tap(page, 'Save');
    await settle(page, 700);
    const after = await screenText(page);
    qa.expect(after.includes(`Actual Vaccination Date: ${dmy(plusDays(TODAY, -1))}`), 'Date given not changed');
  });

  await qa.check('CHILD-71', 'Custom vaccine Mark not done', 'Back to pending', async () => {
    await tapInCard(page, 'Typhoid Conjugate (Dose 2)', 'Mark not done');
    await tap(page, 'Mark not done');
    await settle(page, 700);
    const r = (await vaccineRows(page)).find((x) => x.name === 'Typhoid Conjugate (Dose 2)');
    qa.expect(r.status !== 'COMPLETED', 'Still completed');
  });

  await qa.check('CHILD-58', 'Mark not done: the dialog says what happens to the clinic (custom vaccine)', 'The dialog says the clinic is kept, and after undo the clinic field still holds it', async () => {
    await tapInCard(page, 'Typhoid Conjugate (Dose 2)', '✓ Mark Completed');
    await fill(page, 'Vaccination Centre / Hospital', 'Undo Test Clinic');
    await tap(page, 'Save');
    await settle(page, 700);
    await tapInCard(page, 'Typhoid Conjugate (Dose 2)', 'Mark not done');
    const msg = await screenText(page);
    await tap(page, 'Mark not done');
    await settle(page, 700);
    await tapInCard(page, 'Typhoid Conjugate (Dose 2)', 'Edit');
    await tap(page, 'Advanced Clinic & Reminder Details');
    const v = await fieldInput(page, 'Hospital or Clinic (Optional)').inputValue();
    await cancelDialog(page);
    qa.expect(msg.includes('The clinic and doctor stay filled in'), 'Dialog does not say the clinic is kept');
    qa.expect(v === 'Undo Test Clinic', `Clinic "${v}" after Mark not done; the dialog says it stays`);
  });

  await qa.check('CHILD-72', 'Delete custom vaccine, then Cancel', 'Confirm dialog; Cancel keeps it', async () => {
    await tapInCard(page, 'Typhoid Conjugate (Dose 2)', 'Delete');
    const t = await screenText(page);
    qa.expect(t.includes('Delete this custom vaccine?'), 'No confirm');
    await tap(page, 'Cancel');
    qa.expect(await hasText(page, 'Typhoid Conjugate (Dose 2)', { exact: true }), 'Deleted on Cancel');
  });

  await qa.check('CHILD-73', 'Delete custom vaccine, confirm', 'Removed; card count drops', async () => {
    await tapInCard(page, 'Typhoid Conjugate (Dose 2)', 'Delete');
    await tap(page, 'Delete');
    await settle(page, 700);
    qa.expect(!(await hasText(page, 'Typhoid Conjugate (Dose 2)', { exact: true })), 'Still listed');
    await crumbChildren(page);
    const c = await cardCount(page, CUSTOM);
    qa.expect(c === 1, `Custom count ${c} (1 left: the long-name one)`);
  });

  await qa.check('CHILD-74', 'Timeline counts gov + custom', 'Count = 34 + 1', async () => {
    const tl = await cardCount(page, TIMELINE);
    qa.expect(tl === 35, `Timeline count ${tl}`);
    await openSub(page, TIMELINE);
    const t = await screenText(page);
    await crumbChildren(page);
    qa.expect((t.match(/^Custom$/gm) || []).length === 1, 'Custom badge count wrong');
  });

  await qa.check('CHILD-75', 'Timeline month headings', 'Month shown in the app\'s date style (e.g. "Dec 2026"), not a raw "2026-12" key', async () => {
    await openSub(page, TIMELINE);
    const t = await screenText(page);
    await crumbChildren(page);
    const raw = t.match(/^\d{4}-\d{2}$/m);
    qa.expect(!raw, `Month headings are raw keys like "${raw?.[0]}" (same in Hindi / Marathi, ignores date format setting)`);
  });

  // ---- JE switch
  await qa.check('CHILD-76', 'Edit child: tick JE-endemic district', 'JE-1 (due at 9 months) and JE-2 (16 months) added; 34 → 36', async () => {
    await tap(page, 'Edit', { nth: 'first' });
    qa.expect(!(await jeTicked(page)), 'JE already ticked');
    await toggleJe(page);
    await tap(page, 'Save');
    await settle(page, 900);
    const g = await cardCount(page, GOV);
    qa.expect(g === 36, `Govt count ${g}`);
    await openSub(page, GOV);
    const rows = await vaccineRows(page);
    const je1 = rows.find((r) => r.name.startsWith('JE-1'));
    const je2 = rows.find((r) => r.name.startsWith('JE-2'));
    qa.expect(je1 && je1.meta.includes(dmy(plusMonths(dob, 9))), `JE-1: ${je1?.meta}`);
    qa.expect(je2 && je2.meta.includes(dmy(plusMonths(dob, 16))), `JE-2: ${je2?.meta}`);
  });

  await qa.check('CHILD-77', 'JE-1 given, then JE district unticked', 'Given JE-1 kept, JE-2 (not given) dropped: 35', async () => {
    await tapInCard(page, 'JE-1 (Japanese Encephalitis)', '✓ Mark Completed');
    await tap(page, 'Save');
    await settle(page, 600);
    await crumbChildren(page);
    await tap(page, 'Edit', { nth: 'first' });
    await toggleJe(page);
    await tap(page, 'Save');
    await settle(page, 900);
    const g = await cardCount(page, GOV);
    await openSub(page, GOV);
    const rows = await vaccineRows(page);
    await crumbChildren(page);
    qa.expect(g === 35, `Govt count ${g}`);
    qa.expect(rows.some((r) => r.name.startsWith('JE-1') && r.status === 'COMPLETED') && !rows.some((r) => r.name.startsWith('JE-2')), 'JE rows wrong');
  });

  await qa.check('CHILD-78', 'JE ticked again', 'JE-2 back, JE-1 not doubled: 36', async () => {
    await tap(page, 'Edit', { nth: 'first' });
    await toggleJe(page);
    await tap(page, 'Save');
    await settle(page, 900);
    const g = await cardCount(page, GOV);
    qa.expect(g === 36, `Govt count ${g}`);
  });

  await qa.check('CHILD-79', 'Edit child DOB one month earlier', 'Pending due dates move by a month; completed ones keep their date; age updates', async () => {
    const nd = plusMonths(dob, -1);
    await tap(page, 'Edit', { nth: 'first' });
    await pickTypedDate(page, 'Date of Birth *', nd);
    await tap(page, 'Save');
    await settle(page, 900);
    const h = await selectedHeader(page);
    qa.expect(h.age === expectedAge(nd), `Age "${h.age}" expected "${expectedAge(nd)}"`);
    await openSub(page, GOV);
    const rows = await vaccineRows(page);
    await crumbChildren(page);
    const pcv = rows.find((r) => r.name === 'PCV-Booster');
    qa.expect(pcv.meta.includes(dmy(plusMonths(nd, 9))), `PCV-Booster ${pcv.meta}`);
    const mr1 = rows.find((r) => r.name.startsWith('MR-1'));
    qa.expect(mr1.status === 'COMPLETED', 'Completed MR-1 lost');
  });

  await qa.check('CHILD-80', 'Edit child: change name and gender to Other, blood group', 'Header shows the new name, "Other" and blood group', async () => {
    await tap(page, 'Edit', { nth: 'first' });
    await fill(page, 'Child Name *', 'Riya Renamed');
    await chooseGender(page, 'Other');
    await chooseBlood(page, 'O-');
    await tap(page, 'Save');
    await settle(page, 900);
    const h = await selectedHeader(page);
    qa.expect(h.name === 'Riya Renamed', `Name ${h.name}`);
    qa.expect(h.meta.includes('Other') && h.meta.includes('O-'), `Meta "${h.meta}"`);
    qa.expect(await hasText(page, 'Pediatrician Name: Dr. Kulkarni'), 'Pediatrician line missing');
  });

  await qa.check('CHILD-81', 'Edit child: clear the name', 'Name error; old name kept', async () => {
    await tap(page, 'Edit', { nth: 'first' });
    qa.expect(await hasText(page, 'Edit Child Profile'), 'Not the Edit form');
    await fill(page, 'Child Name *', '');
    await tap(page, 'Save');
    qa.expect(await hasText(page, 'Child name is required.'), 'No error');
    await tap(page, 'Cancel');
    const h = await selectedHeader(page);
    qa.expect(h.name === 'Riya Renamed', `Name now ${h.name}`);
  });
});

// ================================================================================================
test('children: growth, WHO chart, milestones, visits', async ({ page }) => {
  const qa = createChildQA(page);
  const dob = plusMonths(TODAY, -6);
  await register(page);
  await goTab(page, 'Children');
  await addChild(page, { name: 'Arjun', dob, gender: 'Male', weight: '3.3', height: '50' });

  await qa.check('CHILD-90', 'Birth weight/height saved as a growth record', 'Growth tab: Growth Measurements count 1, record on the birth date', async () => {
    await tap(page, 'Growth');
    const c = await cardCount(page, 'Growth Measurements');
    qa.expect(c === 1, `Count ${c}`);
    await openSub(page, 'Growth Measurements');
    const t = await screenText(page);
    qa.expect(t.includes(dmy(dob)) && t.includes('Weight (kg): 3.3 kg • Height (cm): 50 cm'), 'Birth record wrong');
    await crumbChildren(page);
  });

  await qa.check('CHILD-91', 'WHO chart axes and labels (boy, 6 months)', 'Y unit kg, x title "Age (months)", ticks "N mo", legend, hint, x range 0-18 months', async () => {
    const t = await screenText(page);
    for (const s of ['Age (months)', 'Touch or slide to see each reading', 'WHO median', 'WHO +2 SD', 'WHO -2 SD', '0 mo', 'Based on WHO growth standards. Not a medical diagnosis.']) {
      qa.expect(t.includes(s), `Missing "${s}"`);
    }
    qa.expect(/\nkg\n/.test(t), 'No kg unit');
    qa.expect(t.includes('15 mo') && !t.includes('20 mo'), 'X range not zoomed to age (6 months + 6, rounded up)');
  });

  await qa.check('CHILD-92', 'Readout at birth reading', 'Boy WHO values at 0 months: +2SD 4.4, median 3.3, -2SD 2.5; child 3.3 kg', async () => {
    const t = await screenText(page);
    for (const s of ['0 months', 'WHO +2 SD: 4.4 kg', 'WHO median: 3.3 kg', 'WHO -2 SD: 2.5 kg', 'Arjun (Weight): 3.3 kg']) qa.expect(t.includes(s), `Missing "${s}"`);
  });

  await qa.check('CHILD-93', 'Growth: Save with no weight and no height', 'Refused with an error; nothing saved', async () => {
    await tap(page, '+ Add');
    qa.expect(await hasText(page, 'Add Height / Weight'), 'Form not open');
    await tap(page, 'Save');
    await settle(page, 600);
    const open = await hasText(page, 'Add Height / Weight');
    const c = await cardCount(page, 'Growth Measurements');
    if (!open || c !== 1) qa.deviates(`Saved an empty record (count ${c}); no error`);
  });

  // The − / + boxes take only digits and a point: a minus sign or letters never reach the save
  for (const [id, label, typed] of [['CHILD-95', 'Weight (kg)', '-5'], ['CHILD-97', 'Height (cm)', '-40'], ['CHILD-98', 'Weight (kg)', 'abc']]) {
    await qa.check(id, `Growth: ${label} typed "${typed}"`, 'The box keeps no letters or minus sign', async () => {
      if (!(await hasText(page, 'Add Height / Weight'))) await tap(page, '+ Add');
      await fill(page, label, typed);
      const v = await fieldInput(page, label).inputValue();
      await fill(page, label, '');
      qa.expect(!/[a-z-]/i.test(v), `Box holds "${v}"`);
    });
  }

  const extremes = [['CHILD-94', '0', ''], ['CHILD-96', '500', '']];
  for (const [id, w, h] of extremes) {
    await qa.check(id, `Growth: weight "${w}" height "${h}"`, 'Refused with an error (as the birth weight field does); nothing saved', async () => {
      if (!(await hasText(page, 'Add Height / Weight'))) await tap(page, '+ Add');
      const before = await cardCount(page, 'Growth Measurements');
      await fill(page, 'Weight (kg)', w);
      await fill(page, 'Height (cm)', h);
      await tap(page, 'Save');
      await settle(page, 700);
      const open = await hasText(page, 'Add Height / Weight');
      const after = await cardCount(page, 'Growth Measurements');
      if (!open && after > before) {
        await openSub(page, 'Growth Measurements');
        const line = (await screenText(page)).split('\n').find((l) => l.startsWith('Weight (kg):'));
        await crumbChildren(page);
        qa.deviates(`Saved without a check; newest record reads "${line}"`);
      }
    });
  }

  await qa.check('CHILD-99', 'Growth records: edit and delete a reading', 'Each record has Edit and Delete; Edit saves the change, Delete asks first and removes it', async () => {
    if (await hasText(page, 'Add Height / Weight')) await cancelDialog(page);
    // One reading to change
    await tap(page, '+ Add');
    await fill(page, 'Weight (kg)', '7.1');
    await tap(page, 'Save');
    await settle(page, 700);
    const before = await cardCount(page, 'Growth Measurements');
    await openSub(page, 'Growth Measurements');
    await page.screenshot({ path: 'screenshots/children/CHILD-99-records.png' }).catch(() => {});
    await clickLikeFinger(page.getByText('Edit', { exact: true }).filter({ visible: true }).first());
    await settle(page, 400);
    qa.expect(await hasText(page, 'Edit Measurement'), 'Edit form not open');
    const w = await fieldInput(page, 'Weight (kg)').inputValue();
    qa.expect(w === '7.1', `Edit form weight "${w}"`);
    await fill(page, 'Weight (kg)', '7.3');
    await tap(page, 'Save');
    await settle(page, 700);
    let t = await screenText(page);
    qa.expect(t.includes('Weight (kg): 7.3 kg') && !t.includes('Weight (kg): 7.1 kg'), 'Edit not saved');
    await clickLikeFinger(page.getByText('Delete', { exact: true }).filter({ visible: true }).first());
    await settle(page, 300);
    qa.expect(await hasText(page, 'Delete this reading?'), 'No confirm');
    await page.getByText('Delete', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 800);
    t = await screenText(page);
    qa.expect(!t.includes('Weight (kg): 7.3 kg'), 'Reading not deleted');
    await crumbChildren(page);
    const after = await cardCount(page, 'Growth Measurements');
    qa.expect(after === before - 1, `Count ${before} -> ${after}`);
  });

  await qa.check('CHILD-100', 'WHO chart after a 500 kg reading', 'Chart keeps a readable scale (or the reading was refused)', async () => {
    const t = await screenText(page);
    const yTicks = await page.evaluate(() => {
      const svg = [...document.querySelectorAll('svg')].sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0];
      return [...svg.querySelectorAll('text[text-anchor="end"]')].map((x) => x.textContent);
    });
    qa.expect(!yTicks.some((v) => Number(v) >= 100), `Y axis now runs to ${yTicks[yTicks.length - 1]} kg; WHO lines squashed flat at the bottom`);
    return `y ticks ${yTicks.join(',')}; ${t.includes('500') ? '500 shown' : ''}`;
  });

  await qa.check('CHILD-101', 'Growth date before the child was born', 'Blocked', async () => {
    await tap(page, '+ Add');
    const ok = await quickDate(page, 'growth-date', 'Date', plusDays(dob, -20));
    if (!ok) {
      await cancelDialog(page);
      return 'Disabled';
    }
    await fill(page, 'Weight (kg)', '3');
    await tap(page, 'Save');
    await settle(page, 700);
    const open = await hasText(page, 'Add Height / Weight');
    if (open) await cancelDialog(page);
    qa.expect(open, `Saved a reading dated ${dmy(plusDays(dob, -20))}, before birth (${dmy(dob)}); chart places it at 0 months`);
  });

  await qa.check('CHILD-102', 'Growth date tomorrow', 'Disabled in the picker', async () => {
    await tap(page, '+ Add');
    const ok = await quickDate(page, 'growth-date', 'Date', plusDays(TODAY, 1));
    await cancelDialog(page);
    qa.expect(!ok, 'Future date pickable');
  });

  // Fresh child for a clean chart
  await addChild(page, { name: 'Meera', dob: plusMonths(TODAY, -4), gender: 'Female' });
  const mdob = plusMonths(TODAY, -4);

  await qa.check('CHILD-103', 'Growth tab for a child with no records', 'Chart empty state or WHO lines only; Growth Measurements 0', async () => {
    await tap(page, 'Growth');
    const c = await cardCount(page, 'Growth Measurements');
    qa.expect(c === 0, `Count ${c}`);
    const t = await screenText(page);
    qa.expect(!t.includes('Arjun (Weight)') && !t.includes('Arjun\nWHO median'), 'Other child\'s readings in the chart');
  });

  await qa.check('CHILD-104', 'Add two valid measurements (1 and 3 months)', 'Both listed newest first; count 2', async () => {
    for (const [d, w, h] of [[plusMonths(mdob, 1), '4.4', '54'], [plusMonths(mdob, 3), '5.9', '60.2']]) {
      await tap(page, '+ Add');
      await quickDate(page, 'growth-date', 'Date', d);
      await fill(page, 'Weight (kg)', w);
      await fill(page, 'Height (cm)', h);
      await tap(page, 'Save');
      await settle(page, 700);
    }
    const c = await cardCount(page, 'Growth Measurements');
    qa.expect(c === 2, `Count ${c}`);
    await openSub(page, 'Growth Measurements');
    const t = await screenText(page);
    await crumbChildren(page);
    const i1 = t.indexOf(dmy(plusMonths(mdob, 3)));
    const i2 = t.indexOf(dmy(plusMonths(mdob, 1)));
    qa.expect(i1 > 0 && i2 > i1, 'Not newest first');
    qa.expect(t.includes('Weight (kg): 5.9 kg • Height (cm): 60.2 cm'), 'Values wrong');
  });

  await qa.check('CHILD-105', 'Growth form after a save', 'Opens with today\'s date again (not the last date used)', async () => {
    await tap(page, '+ Add');
    const d = await quickDateValue(page, 'growth-date', 'Date');
    await cancelDialog(page);
    qa.expect(d === dmy(TODAY), `Date field "${d}"`);
  });

  await qa.check('CHILD-106', 'Girl chart default readout = latest reading', 'Readout at ~3 months; girl WHO median at 3 mo = 5.8 kg', async () => {
    const t = await screenText(page);
    qa.expect(/3(\.0)? months • /.test(t), `Readout x: ${(t.match(/\n[^\n]*months •[^\n]*/) || [''])[0]}`);
    qa.expect(t.includes('Meera (Weight): 5.9 kg'), 'Child value missing');
    qa.expect(t.includes('WHO median: 5.8 kg'), 'Girl median at 3 months not 5.8 (boy table used?)');
  });

  await qa.check('CHILD-107', 'Tap the chart near the first reading (page.mouse)', 'Readout switches to the 1-month reading', async () => {
    const box = await page.evaluate(() => {
      const svg = [...document.querySelectorAll('svg')].sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0];
      const r = svg.getBoundingClientRect();
      const c = [...svg.querySelectorAll('circle[r="2.8"]')].map((x) => Number(x.getAttribute('cx')));
      return { x: r.x, y: r.y, w: r.width, h: r.height, cx: c };
    });
    qa.expect(box.cx.length === 2, `${box.cx.length} child points drawn`);
    await page.mouse.move(box.x + box.cx[0], box.y + box.h / 2);
    await page.mouse.down();
    await page.mouse.up();
    await settle(page, 300);
    const t = await screenText(page);
    qa.expect(t.includes('Meera (Weight): 4.4 kg'), `Readout: ${(t.match(/Meera \(Weight\)[^\n]*/) || ['none'])[0]}`);
  });

  await qa.check('CHILD-108', 'Drag across the chart left to right', 'Readout follows to the 3-month reading', async () => {
    const box = await page.evaluate(() => {
      const svg = [...document.querySelectorAll('svg')].sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0];
      const r = svg.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    });
    await page.mouse.move(box.x + 45, box.y + box.h / 2);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + 45 + ((box.w - 60) * i) / 10, box.y + box.h / 2 + 1, { steps: 2 });
    await page.mouse.up();
    await settle(page, 300);
    const t = await screenText(page);
    qa.expect(t.includes('Meera (Weight): 5.9 kg'), `Readout: ${(t.match(/Meera \(Weight\)[^\n]*/) || ['none'])[0]}`);
  });

  await qa.check('CHILD-109', 'Height chart tab', 'Unit cm; readout "Meera (Height): 60.2 cm"; girl median at 3 mo 59.8', async () => {
    await tap(page, 'Height');
    const t = await screenText(page);
    qa.expect(/\ncm\n/.test(t), 'No cm unit');
    qa.expect(t.includes('Meera (Height): 60.2 cm'), 'Readout wrong');
    qa.expect(t.includes('WHO median: 59.8 cm'), 'Median wrong');
    await tap(page, 'Weight');
  });

  await qa.check('CHILD-110', 'Developmental Milestones page', '7 age bands from 0–3 Months to 2–5 Years; breadcrumb back', async () => {
    const c = await cardCount(page, 'Developmental Milestones');
    qa.expect(c === 7, `Count ${c}`);
    await openSub(page, 'Developmental Milestones');
    const t = await screenText(page);
    for (const s of ['0–3 Months', '4–6 Months', '7–9 Months', '10–12 Months', '13–18 Months', '19–24 Months', '2–5 Years', 'Social smile • Follows faces/objects • Lifts head briefly on tummy']) {
      qa.expect(t.includes(s), `Missing ${s}`);
    }
    qa.expect(t.includes('Milestones'), 'Breadcrumb label missing');
    await crumbChildren(page);
    qa.expect(await hasText(page, 'Growth Measurements'), 'Breadcrumb did not return to the Growth tab');
  });

  await qa.check('CHILD-111', 'Growth Measurements page "+ Add Height / Weight"', 'Opens the form', async () => {
    await openSub(page, 'Growth Measurements');
    await tap(page, '+ Add Height / Weight');
    const ok = await hasText(page, 'Weight (kg)');
    await cancelDialog(page);
    await crumbChildren(page);
    qa.expect(ok, 'Form did not open');
  });

  // ---- Visits
  await qa.check('CHILD-112', 'Visits tab, no visits', 'Doctor Appointments 0 and "+ Schedule Visit"', async () => {
    await tap(page, 'Visits');
    const c = await cardCount(page, 'Doctor Appointments');
    qa.expect(c === 0, `Count ${c}`);
    qa.expect(await hasText(page, '+ Schedule Visit'), 'Button missing');
  });

  await qa.check('CHILD-113', '+ Schedule Visit for Meera', 'Visit form opens; save adds 1 visit for Meera', async () => {
    await tap(page, '+ Schedule Visit');
    const t = await screenText(page);
    qa.expect(t.includes('Doctor Name *') || t.includes('Doctor *'), 'Form not open');
    if (await hasText(page, 'Doctor *', { exact: true })) {
      await tap(page, 'Doctor *');
      await tap(page, 'Other doctor (type name)');
    }
    await fill(page, 'Doctor Name *', 'Dr. Shah');
    await pickDate(page, 'Date *', plusDays(TODAY, 5));
    await pickTime(page, 'Time *', '10:30');
    await tap(page, 'Save');
    await settle(page, 900);
    const c = await cardCount(page, 'Doctor Appointments');
    qa.expect(c === 1, `Count ${c}`);
  });

  await qa.check('CHILD-114', 'Visits of the other child (Arjun)', 'Arjun shows 0 visits; Meera still 1', async () => {
    await selectChild(page, 'Arjun');
    const a = await cardCount(page, 'Doctor Appointments');
    await selectChild(page, 'Meera');
    const m = await cardCount(page, 'Doctor Appointments');
    qa.expect(a === 0 && m === 1, `Arjun ${a}, Meera ${m}`);
  });

  await qa.check('CHILD-115', 'Visits sub-page and breadcrumb', 'Lists Dr. Shah; breadcrumb "Children" returns', async () => {
    await openSub(page, 'Doctor Appointments');
    const t = await screenText(page);
    qa.expect(t.includes('Shah'), 'Visit not listed');
    await crumbChildren(page);
    qa.expect(await hasText(page, '+ Schedule Visit'), 'Not back on the Visits tab');
  });

  await qa.check('CHILD-116', 'Visit on the Care Calendar (Home)', 'Visit day has an Appointment marker; day page lists Dr. Shah', async () => {
    await goTab(page, 'Home');
    const day = plusDays(TODAY, 5);
    const sameMonth = day.slice(0, 7) === TODAY.slice(0, 7);
    if (!sameMonth) return 'Visit falls next month; skipped';
    await tap(page, String(Number(day.slice(8))), { nth: 'first' });
    await settle(page, 600);
    const t = await screenText(page);
    await goTab(page, 'Children');
    qa.expect(t.includes('Shah'), 'Visit not on the calendar day');
  });

  // ---- Switching quickly
  await qa.check('CHILD-117', 'Switch between two children quickly (10 taps)', 'Always ends on the last tapped child with that child\'s data only', async () => {
    await tap(page, 'Vaccines');
    const names = ['Arjun', 'Meera'];
    for (let i = 0; i < 10; i++) await clickLikeFinger(childChip(page, names[i % 2]));
    await settle(page, 900);
    const h = await selectedHeader(page);
    qa.expect(h.name === 'Meera', `Header ${h.name}`);
    await openSub(page, GOV);
    const rows = await vaccineRows(page);
    await crumbChildren(page);
    const bcg = rows.find((r) => r.name === 'BCG');
    qa.expect(bcg && bcg.meta.includes(dmy(mdob)), `BCG due ${bcg?.meta} (Meera born ${dmy(mdob)})`);
    await tap(page, 'Growth');
    const t = await screenText(page);
    qa.expect(!t.includes('Arjun (Weight)'), 'Arjun\'s chart under Meera');
  });

  await qa.check('CHILD-118', 'Each switch shows the right child at once', 'Within 300 ms after a tap the header and Govt count belong to that child', async () => {
    await tap(page, 'Vaccines');
    const bad = [];
    for (const n of ['Arjun', 'Meera', 'Arjun', 'Meera']) {
      await clickLikeFinger(childChip(page, n));
      await page.waitForTimeout(150);
      const h = await selectedHeader(page);
      if (h?.name !== n) bad.push(`${n}: header ${h?.name}`);
    }
    qa.expect(bad.length === 0, bad.join('; '));
  });
});

// ================================================================================================
test('children: Home Vaccines Due and the Care Calendar', async ({ page }) => {
  const qa = createChildQA(page);
  const dobA = plusMonths(TODAY, -6);
  const dobB = plusDays(TODAY, -3);
  await register(page);
  await goTab(page, 'Children');
  await addChild(page, { name: 'Six Mo', dob: dobA, gender: 'Male' });
  await addChild(page, { name: 'Baby New', dob: dobB, gender: 'Female' });

  const wantA = expectedSchedule(dobA);
  const wantB = expectedSchedule(dobB);
  const dueOrMissed = [...wantA, ...wantB].filter((v) => v.status === 'DUE' || v.status === 'MISSED');

  await qa.check('CHILD-120', 'Home "Vaccines Due" count with two children', `${dueOrMissed.length} (all due + overdue across both children)`, async () => {
    await goTab(page, 'Home');
    const t = await screenText(page);
    const m = t.match(/Vaccines Due\n(\d+)/);
    qa.expect(m, 'Card not found');
    qa.expect(Number(m[1]) === dueOrMissed.length, `Home shows ${m[1]}; Children pages have ${dueOrMissed.length} due or overdue (${wantA.filter((v) => v.status === 'MISSED').length} missed for Six Mo, ${wantB.filter((v) => v.status === 'DUE').length} due for Baby New)`);
  });

  await qa.check('CHILD-121', 'Home Vaccines Due list includes the newborn\'s birth doses', 'BCG (Baby New) listed', async () => {
    await tap(page, 'Vaccines Due');
    await settle(page, 600);
    const t = await screenText(page);
    await page.screenshot({ path: 'screenshots/children/CHILD-121-list.png' }).catch(() => {});
    qa.expect(t.includes('BCG (Baby New)'), `Newborn's due doses missing; list: ${(t.match(/^[^\n]+\((Six Mo|Baby New)\)$/gm) || []).join(', ')}`);
  });

  await qa.check('CHILD-122', 'Tap a vaccine in Home list', 'Opens Children with that vaccine\'s child selected', async () => {
    const item = page.getByText(/\((Six Mo|Baby New)\)$/).filter({ visible: true }).first();
    const txt = await item.innerText();
    const child = txt.match(/\((Six Mo|Baby New)\)$/)[1];
    await clickLikeFinger(item);
    await settle(page, 900);
    const h = await selectedHeader(page);
    qa.expect(h?.name === child, `Tapped "${txt}", Children opened on ${h?.name}`);
  });

  await qa.check('CHILD-123', 'Care Calendar: newborn\'s birth-dose day', 'The birth day page lists BCG / bOPV-0 / Hep B for Baby New under Vaccination', async () => {
    await goTab(page, 'Home');
    const t = await screenText(page);
    qa.expect(t.includes('Vaccination'), 'Calendar legend missing');
    const bDay = dobB;
    if (bDay.slice(0, 7) !== TODAY.slice(0, 7)) return 'Birth day in an earlier month; skipped';
    await tap(page, String(Number(bDay.slice(8))), { nth: 'first' });
    await settle(page, 700);
    await tap(page, 'Vaccination');
    await settle(page, 400);
    const d = await screenText(page);
    await page.screenshot({ path: 'screenshots/children/CHILD-123-day.png' }).catch(() => {});
    qa.expect(d.includes('BCG'), 'BCG not on the calendar day of the newborn\'s birth');
  });
});

// ================================================================================================
test('children: demo data (two children)', async ({ page }) => {
  const qa = createChildQA(page);
  await register(page);
  await loadDemo(page);
  await goTab(page, 'Children');
  const babyDob = plusDays(TODAY, -200);
  const sibDob = plusDays(TODAY, -1100);

  await qa.check('CHILD-130', 'Demo: two child chips with ages', `Vihaan (${expectedAge(sibDob)}) and Aarohi (${expectedAge(babyDob)})`, async () => {
    const t = await screenText(page);
    qa.expect(t.includes(`Vihaan\n(${expectedAge(sibDob)})`), 'Vihaan chip wrong');
    qa.expect(t.includes(`Aarohi\n(${expectedAge(babyDob)})`), 'Aarohi chip wrong');
  });

  await qa.check('CHILD-131', 'Demo: Vihaan (JE district) schedule', '36 govt vaccines; all due up to 3 days ago completed', async () => {
    await selectChild(page, 'Vihaan');
    const g = await cardCount(page, GOV);
    qa.expect(g === 36, `Govt ${g}`);
    await openSub(page, GOV);
    const rows = await vaccineRows(page);
    await crumbChildren(page);
    const want = expectedSchedule(sibDob, { je: true });
    const doneWant = want.filter((v) => v.due <= plusDays(TODAY, -3)).length;
    const done = rows.filter((r) => r.status === 'COMPLETED').length;
    qa.expect(done === doneWant, `${done} completed, ${doneWant} expected`);
  });

  await qa.check('CHILD-132', 'Demo: Aarohi custom vaccines', '3 custom: Rotavirus (private) done, Typhoid DUE, Influenza UPCOMING', async () => {
    await selectChild(page, 'Aarohi');
    const c = await cardCount(page, CUSTOM);
    qa.expect(c === 3, `Custom ${c}`);
    await openSub(page, CUSTOM);
    const rows = await vaccineRows(page);
    await crumbChildren(page);
    const s = Object.fromEntries(rows.map((r) => [r.name.split(' (')[0], r.status]));
    qa.expect(s['Rotavirus'] === 'COMPLETED' && s['Typhoid conjugate'] === 'DUE' && s['Influenza'] === 'UPCOMING', JSON.stringify(s));
  });

  await qa.check('CHILD-133', 'Demo: Aarohi growth', '7 records (birth + 6 monthly); chart readout at the latest 7.4 kg', async () => {
    await tap(page, 'Growth');
    const c = await cardCount(page, 'Growth Measurements');
    const t = await screenText(page);
    qa.expect(c === 7, `Count ${c}`);
    qa.expect(t.includes('Aarohi (Weight): 7.4 kg'), 'Readout not the latest');
  });

  await qa.check('CHILD-134', 'Demo: Vihaan growth chart zoom', 'X axis runs to ~42 months (age 36 + 6), not 60', async () => {
    await selectChild(page, 'Vihaan');
    const t = await screenText(page);
    const ticks = (t.match(/^\d+ mo$/gm) || []).map((x) => parseInt(x));
    const max = Math.max(...ticks);
    qa.expect(max >= 36 && max <= 48, `Ticks ${ticks.join(',')}`);
    qa.expect(t.includes('Vihaan (Weight): 13.9 kg'), 'Latest reading wrong');
  });

  await qa.check('CHILD-135', 'Demo: Visits per child', 'Aarohi\'s visits only (3 in demo: 6 week vaccines, 7 month checkup, Influenza); Vihaan 1 (cancelled)', async () => {
    await tap(page, 'Visits');
    const v = await cardCount(page, 'Doctor Appointments');
    await selectChild(page, 'Aarohi');
    const a = await cardCount(page, 'Doctor Appointments');
    qa.expect(a === 3 && v === 1, `Aarohi ${a}, Vihaan ${v}`);
  });

  await qa.check('CHILD-136', 'Demo: Home Vaccines Due vs Children pages', 'Home count = due + overdue on both children (Typhoid for Aarohi)', async () => {
    await tap(page, 'Vaccines');
    let total = 0;
    for (const n of ['Aarohi', 'Vihaan']) {
      await selectChild(page, n);
      for (const page2 of [GOV, CUSTOM]) {
        await openSub(page, page2);
        total += (await vaccineRows(page)).filter((r) => r.status === 'DUE' || r.status === 'MISSED').length;
        await crumbChildren(page);
      }
    }
    await goTab(page, 'Home');
    const m = (await screenText(page)).match(/Vaccines Due\n(\d+)/);
    qa.expect(m && Number(m[1]) === total, `Home ${m?.[1]}, Children pages ${total}`);
    return `Both ${total}`;
  });

  await qa.check('CHILD-137', 'Demo: Home child card', 'Names a child and the next vaccine', async () => {
    const t = await screenText(page);
    const m = t.match(/Next Vaccine: ([^\n]+)/);
    if (!m) return 'Home is in another mode with demo data (no child card)';
    qa.expect(/Typhoid|Influenza|MR-1|PCV|Vitamin|fIPV|JE/.test(m[1]), m[0]);
    return m[0];
  });
});
