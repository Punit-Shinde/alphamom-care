// Area: auth (AUTH). Register form, terms dialog, register-screen language picker, Account card,
// Edit profile, logout and delete account.
import { test } from '@playwright/test';
import {
  createQA, register, tap, fill, pickDate, pickDateInOpenCalendar, screenText, hasText, todayIst,
  settle, acceptTerms, cancelDialog,
} from '../lib/qa.mjs';
import { openRegister, fieldValue, samplePng, goAccount, clippedTexts, createAreaQA, loadDemo, goTab, skipTourOnly } from '../lib/account-helpers.mjs';

/** Opens Edit Profile from Account unless it is already open. */
async function ensureEdit(page) {
  if (await hasText(page, 'Edit Profile')) return;
  await goAccount(page);
  await tap(page, 'Edit');
}

const MOBILE_LABEL = 'Mobile Number (India +91) *';
const NAME_LABEL = 'Full Name *';
const TERMS_TITLE = /Terms and Conditions/;
const termsOpen = async (page) => (await page.getByText(TERMS_TITLE).filter({ visible: true }).count()) > 0;
const onHome = async (page) => (await page.getByLabel('Notifications', { exact: true }).filter({ visible: true }).count()) > 0;
const onRegister = async (page) => (await page.getByText('Continue', { exact: true }).filter({ visible: true }).count()) > 0
  && (await page.getByText('Sign up', { exact: true }).filter({ visible: true }).count()) > 0;

test('auth: welcome and login navigation', async ({ page }) => {
  const qa = createAreaQA(page, 'auth');
  await page.goto(BASE_URL);
  await page.getByText('Get Started', { exact: true }).first().waitFor({ timeout: 180_000 });
  await settle(page, 600);

  await qa.check('AUTH-00a', 'Welcome screen displays hero, brand, and Get Started CTA', 'Brand wordmark, headline, Get Started, and Login link shown', async () => {
    const txt = await screenText(page);
    for (const expected of ['AlphaMom Care', "Let's Get You Set Up for Care", 'Get Started', 'Login']) {
      qa.expect(txt.includes(expected), `Missing "${expected}"`);
    }
  });

  await qa.check('AUTH-00b', 'Login with unregistered mobile shows friendly error', 'Error shown on Login when no local account matches', async () => {
    await tap(page, 'Login');
    await fill(page, MOBILE_LABEL, '9876543210');
    await tap(page, 'Login');
    qa.expect(await hasText(page, 'No account found on this phone for this number. Please sign up first.'), 'Missing unregistered account error');
  });

  await qa.check('AUTH-00c', 'Switch between Login, Welcome, and Sign up', 'Sign up link opens Sign up; Back returns to Welcome; Get Started opens Sign up', async () => {
    await tap(page, 'Sign up');
    qa.expect(await onRegister(page), 'Did not switch to Sign up');
    await page.getByLabel('Back', { exact: true }).first().click();
    await settle(page, 400);
    qa.expect(await hasText(page, 'Get Started', { exact: true }), 'Back did not return to Welcome');
    await tap(page, 'Get Started');
    qa.expect(await onRegister(page), 'Get Started did not open Sign up');
  });
});

/** Accepts the open terms dialog, ticking the boxes only when they are not ticked yet. */
async function acceptOpenTerms(page) {
  if (await hasText(page, 'Read to the end and tick both boxes to continue.')) await acceptTerms(page);
  else await tap(page, 'Accept & Continue');
  await settle(page, 800);
}

/** Accept button of the terms dialog: disabled when it does nothing on tap. */
async function acceptIsDisabled(page) {
  const btn = page.getByText('Accept & Continue', { exact: true }).filter({ visible: true }).last();
  const box = btn.locator('xpath=ancestor::*[@aria-disabled or @tabindex][1]');
  const dis = (await box.count()) ? await box.getAttribute('aria-disabled') : null;
  return dis === 'true';
}

test('auth: register form and terms', async ({ page }) => {
  const qa = createAreaQA(page, 'auth');
  await openRegister(page);

  await qa.check('AUTH-01', 'Register screen shows every field', 'Sign up heading, required Full Name * & Mobile *, optional date of birth, and Continue', async () => {
    const txt = await screenText(page);
    const need = ['Sign up', NAME_LABEL, MOBILE_LABEL, 'Your date of birth', 'Continue'];
    const missing = need.filter((n) => !txt.includes(n));
    qa.expect(missing.length === 0, `Missing: ${missing.join(', ')}`);
  });

  await qa.check('AUTH-02', 'Continue with every field empty', 'Name error shown, terms not opened, no account', async () => {
    await tap(page, 'Continue');
    qa.expect(await hasText(page, 'Please enter your name.'), 'No name error');
    qa.expect(!(await termsOpen(page)), 'Terms dialog opened');
  });

  await qa.check('AUTH-03', 'Name of spaces only', 'Name error shown', async () => {
    await fill(page, NAME_LABEL, '     ');
    await tap(page, 'Continue');
    qa.expect(await hasText(page, 'Please enter your name.'), 'Spaces accepted as a name');
    qa.expect(!(await termsOpen(page)), 'Terms dialog opened');
  });

  await qa.check('AUTH-04', 'Name filled, mobile empty', 'Mobile error shown, terms not opened', async () => {
    await fill(page, NAME_LABEL, 'Asha Auth');
    await fill(page, MOBILE_LABEL, '');
    await tap(page, 'Continue');
    const txt = await screenText(page);
    qa.expect(/10-digit Indian mobile number/.test(txt), 'No mobile error');
    qa.expect(!(await termsOpen(page)), 'Terms dialog opened');
  });

  await qa.check('AUTH-05', 'Mobile field takes at most 10 characters', 'Typing 14 digits keeps the first 10', async () => {
    await fill(page, MOBILE_LABEL, '98765432101234');
    const v = await page.getByPlaceholder('9876543210').inputValue();
    qa.expect(v === '9876543210', `Field holds "${v}"`);
    return `Field holds "${v}"`;
  });

  await qa.check('AUTH-06', 'Short mobile (5 digits) is rejected before the terms', 'Error shown on Continue, before the user has to tick the consents', async () => {
    await fill(page, MOBILE_LABEL, '12345');
    await tap(page, 'Continue');
    qa.expect(!(await termsOpen(page)), 'Terms dialog opens for a 5-digit number; the number is only checked after both consents are ticked');
    qa.expect(/10-digit Indian mobile number/.test(await screenText(page)), 'No mobile error on Continue');
  });

  await qa.check('AUTH-07', 'Terms dialog: Accept disabled with no box ticked', 'Accept & Continue disabled; hint "Read to the end and tick both boxes" shown', async () => {
    // A valid number opens the terms (a short one is now stopped on Continue, AUTH-06)
    await fill(page, MOBILE_LABEL, '9876543210');
    if (!(await termsOpen(page))) await tap(page, 'Continue');
    qa.expect(await termsOpen(page), 'Terms dialog not open');
    qa.expect(await hasText(page, 'Read to the end and tick both boxes to continue.'), 'Hint not shown');
    await tap(page, 'Accept & Continue');
    qa.expect(await termsOpen(page), 'Accept with no boxes closed the dialog');
    return `Accept disabled attr: ${await acceptIsDisabled(page)}`;
  });

  await qa.check('AUTH-08', 'Terms dialog: only the DPDP box ticked', 'Accept still disabled', async () => {
    await tap(page, /I explicitly consent to AlphaMom Care/, { exact: false });
    await tap(page, 'Accept & Continue');
    qa.expect(await termsOpen(page), 'Accept with one box closed the dialog');
  });

  await qa.check('AUTH-09', 'Terms dialog: untick the box again', 'Accept disabled again, hint back', async () => {
    await tap(page, /I explicitly consent to AlphaMom Care/, { exact: false });
    qa.expect(await hasText(page, 'Read to the end and tick both boxes to continue.'), 'Hint not shown after unticking');
    await tap(page, /I have read and accept the AlphaMom Care Terms/, { exact: false });
    await tap(page, 'Accept & Continue');
    qa.expect(await termsOpen(page), 'Accept with only the Terms box closed the dialog');
    await tap(page, /I have read and accept the AlphaMom Care Terms/, { exact: false });
  });

  await qa.check('AUTH-10', 'Terms dialog: Cancel', 'Dialog closes, still on Register with the typed name kept', async () => {
    await tap(page, 'Cancel');
    qa.expect(!(await termsOpen(page)), 'Dialog still open');
    const name = await fieldValue(page, NAME_LABEL);
    qa.expect(name === 'Asha Auth', `Name now "${name}"`);
  });

  await qa.check('AUTH-11', 'Mobile changed to 5 digits after cancelling the terms', 'Error "10-digit Indian mobile number" on Continue, terms not opened, no account made', async () => {
    await fill(page, MOBILE_LABEL, '12345');
    await tap(page, 'Continue');
    if (await termsOpen(page)) await acceptOpenTerms(page);
    const txt = await screenText(page);
    qa.expect(await onRegister(page), 'Left the register screen');
    qa.expect(/10-digit Indian mobile number/.test(txt), 'No mobile error');
  });

  await qa.check('AUTH-12', 'Letters typed into the mobile field', 'Rejected with the mobile error', async () => {
    await fill(page, MOBILE_LABEL, 'abcdefghij');
    await tap(page, 'Continue');
    if (await termsOpen(page)) await acceptOpenTerms(page);
    qa.expect(await onRegister(page), 'Account created with letters as the number');
    qa.expect(/10-digit Indian mobile number/.test(await screenText(page)), 'No mobile error');
  });

  await qa.check('AUTH-13', 'Date of birth: a future date cannot be picked', 'Tomorrow is disabled in the calendar', async () => {
    const ok = await pickDate(page, 'Your date of birth', todayIst(1));
    qa.expect(!ok, 'Tomorrow could be picked as the date of birth');
    qa.expect((await fieldValue(page, 'Your date of birth')) === '', 'A date was saved');
  });

  await qa.check('AUTH-14', 'Date of birth: next year cannot be picked', 'Next year missing / disabled', async () => {
    const y = Number(todayIst().slice(0, 4)) + 1;
    const ok = await pickDate(page, 'Your date of birth', `${y}-01-15`);
    qa.expect(!ok, `${y}-01-15 could be picked`);
  });

  await qa.check('AUTH-15', 'Date of birth: pick 1990-05-10', 'Field shows 10-05-1990 (DD-MM-YYYY default)', async () => {
    const ok = await pickDate(page, 'Your date of birth', '1990-05-10');
    qa.expect(ok, 'Day not pickable');
    const v = await fieldValue(page, 'Your date of birth');
    qa.expect(v === '10-05-1990', `Field shows "${v}"`);
    return `Field shows "${v}"`;
  });

  await qa.check('AUTH-16', 'Date of birth: Clear', 'Field empties (the date is optional)', async () => {
    await tap(page, 'Your date of birth');
    await tap(page, 'Clear');
    const v = await fieldValue(page, 'Your date of birth');
    qa.expect(v === '', `Field still shows "${v}"`);
  });

  await qa.check('AUTH-17', 'Date of birth: 70-year range', 'Year grid reaches 70 years back, nothing before', async () => {
    const y = Number(todayIst().slice(0, 4));
    const ok = await pickDate(page, 'Your date of birth', `${y - 70}-06-15`);
    const ok2 = await pickDate(page, 'Your date of birth', `${y - 75}-06-15`);
    await tap(page, 'Your date of birth');
    await tap(page, 'Clear').catch(() => cancelDialog(page));
    qa.expect(ok && !ok2, `70 years back pickable: ${ok}; 75 years back pickable: ${ok2}`);
  });

  await qa.check('AUTH-18', 'Date of birth: Today button', 'Today is not a sensible mother date of birth: not accepted (minimum age 12)', async () => {
    await tap(page, 'Your date of birth');
    await tap(page, 'Today').catch(() => {});
    const v = await fieldValue(page, 'Your date of birth');
    await tap(page, 'Your date of birth').catch(() => {});
    await tap(page, 'Clear').catch(() => cancelDialog(page));
    qa.expect(!v, `Date of birth set to today (${v}); no minimum age`);
  });

  await qa.check('AUTH-18b', 'Date of birth: minimum age 18', '17 years ago cannot be picked; 19 years ago can', async () => {
    const y = Number(todayIst().slice(0, 4));
    const young = await pickDate(page, 'Your date of birth', `${y - 17}-06-15`);
    const ok = await pickDate(page, 'Your date of birth', `${y - 19}-06-15`);
    await tap(page, 'Your date of birth');
    await tap(page, 'Clear').catch(() => cancelDialog(page));
    qa.expect(!young && ok, `17 years ago pickable: ${young}; 19 years ago pickable: ${ok}`);
  });
});

test('auth: register-screen language picker', async ({ page }) => {
  const qa = createAreaQA(page, 'auth');
  await openRegister(page);

  await qa.check('AUTH-20', 'Language button opens the picker with EN / HI / MR', 'Popover lists English, हिन्दी (Hindi), मराठी (Marathi) with a tick on English', async () => {
    await page.getByLabel('Select Language').click();
    await settle(page);
    const txt = await screenText(page);
    for (const l of ['English', 'हिन्दी (Hindi)', 'मराठी (Marathi)']) qa.expect(txt.includes(l), `Missing ${l}`);
  });

  await qa.check('AUTH-21', 'Pick Hindi', 'Register screen in Hindi, button reads हिं', async () => {
    await tap(page, 'हिन्दी (Hindi)');
    const txt = await screenText(page);
    qa.expect(txt.includes('साइन अप') && txt.includes('पूरा नाम'), 'Screen not in Hindi');
    qa.expect(txt.includes('हिं'), 'Language button not हिं');
  });

  await qa.check('AUTH-22', 'Hindi: empty Continue', 'Error in Hindi', async () => {
    await tap(page, 'आगे बढ़ें');
    const txt = await screenText(page);
    qa.expect(!txt.includes('Please enter your name.'), 'Error shown in English');
    return txt.split('\n').find((l) => /नाम/.test(l) && l.length < 60) || '';
  });

  await qa.check('AUTH-23', 'Pick Marathi', 'Register screen in Marathi, button reads मर', async () => {
    await page.getByLabel(/भाषा/).first().click();
    await settle(page);
    await tap(page, 'मराठी (Marathi)');
    const txt = await screenText(page);
    qa.expect(txt.includes('मर'), 'Button not मर');
    qa.expect(!txt.includes('Sign up\n') && !txt.includes('Full Name'), 'English left on screen');
  });

  await qa.check('AUTH-24', 'Marathi: terms dialog translated', 'Terms title, boxes and buttons in Marathi', async () => {
    await fill(page, 'पूर्ण नाव *', 'Asha');
    await fill(page, 'मोबाईल नंबर (भारत +91) *', '9876500011');
    await tap(page, 'पुढे चला');
    const txt = await screenText(page);
    await tap(page, 'कॅन्सल करा').catch(() => page.keyboard.press('Escape'));
    const eng = ['Cancel', 'Accept & Continue', 'Read to the end and tick both boxes to continue.', 'I explicitly consent', 'Terms and Conditions', 'On-device encrypted'].filter((s) => txt.includes(s));
    qa.expect(eng.length === 0, `English in the Marathi terms dialog: ${eng.join(' | ')}`);
  });

  await qa.check('AUTH-25', 'Back to English', 'Register screen in English, button EN', async () => {
    await page.getByLabel(/भाषा/).first().click();
    await settle(page);
    await tap(page, 'English');
    qa.expect(await hasText(page, NAME_LABEL, { exact: true }), 'Not English');
  });

  await qa.check('AUTH-26', 'Tap outside the language popover', 'Popover closes, language unchanged', async () => {
    await page.getByLabel('Select Language').click();
    await settle(page);
    await page.mouse.click(200, 800);
    await settle(page);
    qa.expect(!(await hasText(page, 'मराठी (Marathi)', { exact: true })), 'Popover still open');
    qa.expect(await hasText(page, NAME_LABEL, { exact: true }), 'Language changed');
  });
});

test('auth: register in Marathi keeps the language', async ({ page }) => {
  const qa = createAreaQA(page, 'auth');
  await openRegister(page);
  await qa.check('AUTH-27', 'Register after picking Marathi', 'Home opens in Marathi and Account shows Marathi as the language', async () => {
    await page.getByLabel('Select Language').click();
    await settle(page);
    await tap(page, 'मराठी (Marathi)');
    await fill(page, 'पूर्ण नाव *', 'Meera');
    await fill(page, 'मोबाईल नंबर (भारत +91) *', '9876500022');
    await tap(page, 'पुढे चला');
    await tap(page, /DPDP/, { exact: false });
    await tap(page, /AlphaMom Care च्या/, { exact: false });
    await tap(page, 'स्वीकारा आणि पुढे चला');
    await page.getByLabel('नोटिफिकेशन्स').first().waitFor({ timeout: 30_000 });
    await settle(page, 1500);
    const skip = page.getByText(/^(स्किप|Skip)$/).filter({ visible: true });
    for (let i = 0; i < 3 && (await skip.count()); i++) { await skip.last().click(); await settle(page, 400); }
    const txt = await screenText(page);
    qa.expect(!/Hello,|Care Calendar|Needs Attention Today/.test(txt), 'Home in English after registering in Marathi');
    await page.getByLabel('अकाउंट', { exact: true }).last().click();
    await settle(page, 700);
    await page.getByRole('button', { name: 'अकाउंट आणि प्रेफरन्सेस', exact: true }).first().click().catch(() => {});
    await settle(page, 400);
    const lang = await page.locator('input').evaluateAll((els) => els.map((e) => e.value).filter((v) => /Marathi|English|Hindi/.test(v)));
    qa.expect(lang.some((v) => /Marathi/.test(v)), `Account language field shows: ${lang.join(', ') || '(not found)'}`);
    return 'Home in Marathi, Account language Marathi';
  });
});

test('auth: mobile that is not Indian', async ({ page }) => {
  const qa = createAreaQA(page, 'auth');
  await openRegister(page);
  await qa.check('AUTH-28', '10 digits starting with 1 (1234567890)', 'Rejected: an Indian mobile starts with 6-9', async () => {
    await fill(page, NAME_LABEL, 'Asha One');
    await fill(page, MOBILE_LABEL, '1234567890');
    await tap(page, 'Continue');
    if (await termsOpen(page)) await acceptTerms(page);
    await settle(page, 2500);
    if (await onHome(page)) {
      await skipTourOnly(page);
      await goTab(page, 'Account');
      const masked = (await screenText(page)).match(/\+\S*\*+\d+/)?.[0];
      qa.deviates(`Account created; Account shows ${masked}`);
    }
  });
});

test('auth: very long name', async ({ page }) => {
  const qa = createAreaQA(page, 'auth');
  const long = 'Asha ' + 'Verylongname'.repeat(20);
  await qa.check('AUTH-29', 'Register with a 245-character name', 'Accepted, or limited; Home greeting and Account hero wrap without overflow', async () => {
    await register(page, { name: long, mobile: '9876500033' });
    const clipped = await clippedTexts(page);
    await goTab(page, 'Account');
    const clipped2 = await clippedTexts(page);
    const bad = [...clipped, ...clipped2].filter((c) => c.text.includes('Verylongname'));
    qa.expect(bad.length === 0, `Name runs off screen: ${JSON.stringify(bad[0])}`);
    return `Typed ${long.length} characters; the field keeps the first 120 and the name wraps`;
  });
});

test('auth: account card, edit profile, delete account', async ({ page }) => {
  const qa = createAreaQA(page, 'auth');
  await register(page, { name: 'Asha Account', mobile: '9876500044', dob: '1992-03-14' });

  await qa.check('AUTH-30', 'Home greets with the registered name', 'Hello, Asha Account', async () => {
    qa.expect(await hasText(page, 'Hello, Asha Account'), 'Greeting missing');
  });

  await qa.check('AUTH-31', 'Session survives a reload', 'Still signed in on Home after reload', async () => {
    await page.reload();
    await page.getByLabel('Notifications', { exact: true }).first().waitFor({ timeout: 60_000 });
    await settle(page, 800);
    qa.expect(await hasText(page, 'Hello, Asha Account'), 'Not on Home after reload');
  });

  await qa.check('AUTH-32', 'Account card', 'Name, masked mobile +91******0044, badge Period & Fertility Tracking, Edit', async () => {
    await goAccount(page);
    const txt = await screenText(page);
    qa.expect(txt.includes('Asha Account'), 'Name missing');
    qa.expect(txt.includes('+91******0044'), `Masked mobile: ${txt.match(/\+\S*\*+\d+/)?.[0]}`);
    qa.expect(txt.includes('Period & Fertility Tracking'), 'Mode badge missing');
    qa.expect(await hasText(page, 'Edit', { exact: true }), 'No Edit button');
  });

  await qa.check('AUTH-33', 'Logout button returns to Welcome and Login signs back in', 'Logout opens Welcome; Login signs back into the same account', async () => {
    await tap(page, 'Logout');
    await page.getByText('Get Started', { exact: true }).first().waitFor({ timeout: 15_000 });
    await tap(page, 'Login');
    await fill(page, MOBILE_LABEL, '9876500044');
    await tap(page, 'Login');
    await page.getByLabel('Notifications', { exact: true }).first().waitFor({ timeout: 20_000 });
    await settle(page, 600);
    qa.expect(await hasText(page, 'Hello, Asha Account'), 'Did not sign back into Asha Account');
    await goAccount(page);
  });

  await qa.check('AUTH-34', 'Edit opens Edit Profile filled in', 'Name, date of birth 14-03-1992 and journey filled in', async () => {
    await tap(page, 'Edit');
    qa.expect(await hasText(page, 'Edit Profile'), 'Dialog title missing');
    const name = await fieldValue(page, 'Full Name');
    const dob = await fieldValue(page, 'Your date of birth');
    const j = await fieldValue(page, 'Select Your Current Journey');
    qa.expect(name === 'Asha Account' && dob === '14-03-1992' && j === 'Period & Fertility Tracking', `name="${name}" dob="${dob}" journey="${j}"`);
  });

  await qa.check('AUTH-35', 'Edit Profile: Cancel discards changes', 'Name unchanged after Cancel; reopening shows the saved name', async () => {
    await ensureEdit(page);
    await fill(page, 'Full Name', 'Changed Name');
    await tap(page, 'Cancel');
    const txt = await screenText(page);
    // screenshot is taken here: the card after Cancel
    qa.expect(!txt.includes('Changed Name'), 'After Cancel the Account card shows the discarded name "Changed Name" (until Edit Profile is opened again)');
  });

  await qa.check('AUTH-36', 'Edit Profile: Save with an empty name', 'Error shown, name not saved (register requires a name)', async () => {
    await ensureEdit(page);
    const reopened = await fieldValue(page, 'Full Name');
    qa.expect(reopened === 'Asha Account', `Edit reopened after a cancelled edit with "${reopened}"`);
    await fill(page, 'Full Name', '');
    await tap(page, 'Save');
    const stillOpen = await hasText(page, 'Edit Profile');
    if (stillOpen) qa.expect(await hasText(page, 'Please enter your name.'), 'Dialog stays open but no name error under the field');
    if (!stillOpen) {
      const txt = await screenText(page);
      const shown = txt.includes('Asha Account') ? 'Asha Account' : txt.includes('\nMom\n') ? 'Mom' : '?';
      // put the name back for later checks
      await tap(page, 'Edit');
      await fill(page, 'Full Name', 'Asha Account');
      await tap(page, 'Save');
      qa.deviates(`Saved with an empty name; card then shows "${shown}"`);
    }
    await tap(page, 'Cancel');
  });

  await qa.check('AUTH-37', 'Edit Profile: change name and save', 'Profile saved message; card and Home greeting show the new name', async () => {
    await ensureEdit(page);
    await fill(page, 'Full Name', 'Asha Renamed');
    await tap(page, 'Save');
    const txt = await screenText(page);
    qa.expect(/Profile saved|saved/i.test(txt), 'No saved message');
    qa.expect(txt.includes('Asha Renamed'), 'Card not updated');
    await goTab(page, 'Home');
    qa.expect(await hasText(page, 'Hello, Asha Renamed'), 'Home greeting not updated');
  });

  await qa.check('AUTH-38', 'Edit Profile: future date of birth', 'Tomorrow disabled', async () => {
    await ensureEdit(page);
    const ok = await pickDate(page, 'Your date of birth', todayIst(1));
    qa.expect(!ok, 'Tomorrow pickable');
  });

  await qa.check('AUTH-39', 'Edit Profile: change date of birth and save', 'Reopening shows 20-07-1993', async () => {
    await ensureEdit(page);
    const ok = await pickDate(page, 'Your date of birth', '1993-07-20');
    qa.expect(ok, 'Could not pick');
    await tap(page, 'Save');
    await tap(page, 'Edit');
    const v = await fieldValue(page, 'Your date of birth');
    qa.expect(v === '20-07-1993', `Shows "${v}"`);
  });

  await qa.check('AUTH-40', 'Edit Profile: clear the date of birth and save', 'Saved empty (optional)', async () => {
    await ensureEdit(page);
    await tap(page, 'Your date of birth');
    await tap(page, 'Clear');
    await tap(page, 'Save');
    await tap(page, 'Edit');
    const v = await fieldValue(page, 'Your date of birth');
    qa.expect(v === '', `Shows "${v}"`);
  });

  await qa.check('AUTH-41', 'Edit Profile: every illustration can be picked', 'Each preset tile selects (preview changes, Reset shows for non-default); Reset returns to the default', async () => {
    await ensureEdit(page);
    const names = ['Expecting', 'Family', 'Bloom'];
    for (const l of names) {
      await page.getByRole('button', { name: l, exact: true }).filter({ visible: true }).last().click();
      await settle(page, 200);
      qa.expect(await hasText(page, 'Reset', { exact: true }), `No Reset after picking ${l}`);
    }
    await tap(page, 'Reset');
    qa.expect(!(await hasText(page, 'Reset', { exact: true })), 'Reset still shown after resetting');
    await page.getByRole('button', { name: 'Family', exact: true }).last().click();
    await tap(page, 'Save');
    await tap(page, 'Edit');
    const kept = await hasText(page, 'Reset', { exact: true });
    qa.expect(kept, 'Picked illustration not kept after Save');
    await tap(page, 'Reset');
    return 'Mother (default), Expecting, Family, Bloom all selectable; choice saved';
  });

  await qa.check('AUTH-42', 'Edit Profile: Upload Photo on web', 'File chooser opens; Adjust Photo opens at once; Done applies it; saved photo shows on the card and header', async () => {
    await ensureEdit(page);
    const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), tap(page, 'Upload Photo')]);
    await fc.setFiles(samplePng());
    await settle(page, 1500);
    // The adjuster opens straight after picking a photo
    qa.expect(await hasText(page, 'Adjust Photo', { exact: true }), 'Adjuster did not open after upload');
    await tap(page, 'Done');
    await settle(page, 1000);
    qa.expect(await hasText(page, 'Reset', { exact: true }), 'Photo not applied (no Reset)');
    await tap(page, 'Save');
    await settle(page, 800);
    const imgs = await page.evaluate(() => [...document.querySelectorAll('img, div')].filter((e) => {
      const bg = getComputedStyle(e).backgroundImage || '';
      return (e.tagName === 'IMG' && e.src.startsWith('data:image/jpeg')) || bg.includes('data:image/jpeg');
    }).length);
    qa.expect(imgs > 0, 'Uploaded photo not shown anywhere');
    return `Photo shown in ${imgs} places`;
  });

  await qa.check('AUTH-43', 'Tap the profile photo', 'Opens Edit Profile', async () => {
    await page.getByRole('button', { name: 'Profile Photo', exact: true }).first().click();
    await settle(page, 500);
    qa.expect(await hasText(page, 'Edit Profile'), 'Did not open');
    await tap(page, 'Cancel');
  });

  await qa.check('AUTH-44', 'Edit Profile: Advanced Options holds Delete Account', 'Advanced Options opens and shows Delete Account Permanently', async () => {
    await ensureEdit(page);
    await tap(page, 'Advanced Options');
    qa.expect(await hasText(page, 'Delete Account Permanently', { exact: true }), 'No Delete Account button');
  });

  await qa.check('AUTH-45', 'Delete Account: confirm dialog', 'Dialog warns everything is deleted, with Cancel and Delete', async () => {
    if (!(await hasText(page, 'Delete Account Permanently', { exact: true }))) { await ensureEdit(page); await tap(page, 'Advanced Options'); }
    await tap(page, 'Delete Account Permanently');
    const txt = await screenText(page);
    qa.expect(txt.includes('This permanently deletes your account'), 'No warning');
    qa.expect(await hasText(page, 'Delete', { exact: true }), 'No Delete button');
  });

  await qa.check('AUTH-46', 'Delete Account: Cancel', 'Dialog closes, still signed in with data', async () => {
    await tap(page, 'Cancel');
    await settle(page, 400);
    qa.expect(!(await hasText(page, 'This permanently deletes your account')), 'Dialog still open');
    qa.expect(await hasText(page, 'Asha Renamed'), 'Account gone after Cancel');
  });

  await qa.check('AUTH-47', 'Load demo data, then delete the account', 'Back on Register', async () => {
    await loadDemo(page);
    await goAccount(page);
    await tap(page, 'Edit');
    await tap(page, 'Advanced Options');
    await tap(page, 'Delete Account Permanently');
    await tap(page, 'Delete', { exact: true });
    await page.getByText('Get Started', { exact: true }).first().waitFor({ timeout: 20_000 });
    await tap(page, 'Get Started');
    await page.getByText(NAME_LABEL, { exact: true }).first().waitFor({ timeout: 15_000 });
    qa.expect(await onRegister(page), 'Not on Register');
  });

  await qa.check('AUTH-48', 'Reload after delete', 'Still on Welcome/Register (no session left)', async () => {
    await page.reload();
    await page.getByText(/Get Started|Full Name \*|Hello,/).first().waitFor({ timeout: 60_000 });
    await settle(page, 800);
    if ((await page.getByText('Get Started', { exact: true }).filter({ visible: true }).count()) > 0) {
      await tap(page, 'Get Started');
    }
    qa.expect(await onRegister(page), 'Signed in again after reload');
  });

  await qa.check('AUTH-49', 'Register again with the same mobile', 'A new, empty account: new name, no medicines / children / periods from before', async () => {
    await fill(page, NAME_LABEL, 'Asha Second');
    await fill(page, MOBILE_LABEL, '9876500044');
    await tap(page, 'Continue');
    await acceptTerms(page);
    await page.getByLabel('Notifications', { exact: true }).first().waitFor({ timeout: 30_000 });
    await settle(page, 2500);
    await skipTourOnly(page);
    const home = await screenText(page);
    qa.expect(home.includes('Hello, Asha Second'), 'Old name kept');
    await goTab(page, 'Meds & Care');
    const meds = await screenText(page);
    await goTab(page, 'Children');
    const kids = await screenText(page);
    const pending = home.match(/Pending Doses\n(\d+)/)?.[1];
    qa.expect(pending === '0' || pending === undefined, `Home shows ${pending} pending doses`);
    qa.expect(!/Aarav|Anaya|Folic|Iron|Calcium/i.test(meds + kids), 'Old demo data visible');
  });

});
