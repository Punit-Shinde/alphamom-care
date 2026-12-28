// Alphi chat on web. The web build has no on-device model: the first block checks what the chat
// says about that. The rest runs with the dev-only mock engine (?mockai=1) so the chat itself can be
// driven; typed save commands, questions, clarify and redirect cards come from the app's parser and
// never touch the model, so they are the same as on the phone.
import { test } from '@playwright/test';
import { clickLikeFinger, createQA, register, goTab, tap, screenText, settle, todayIst, loadDemoData, pickDateInOpenCalendar, pickTimeInOpenClock, dismissTour } from '../lib/qa.mjs';
import {
  BOT_LABEL,
  PLACEHOLDER,
  answerOther,
  bubbleWidths,
  cardInput,
  cardTextarea,
  cardLayout,
  chatBox,
  chatText,
  closeChat,
  isChatOpen,
  openChat,
  reloadWithMock,
  replyTo,
  send,
  sheet,
} from '../lib/alphi-helpers.mjs';

const AREA = 'alphi';

const newQA = (page) => createQA(page, AREA);

/** DD-MM-YYYY, the app's default date format. */
const dmy = (iso) => iso.split('-').reverse().join('-');
const TODAY = todayIst();

async function saveCard(page) {
  await tap(page, 'Confirm & Add');
  await settle(page, 900);
}

/** Opens a day of the Home Care Calendar and expands one section; returns the page text. */
async function calendarDay(page, iso, section) {
  await goTab(page, 'Home');
  const day = String(Number(iso.slice(8)));
  await page.getByText(day, { exact: true }).filter({ visible: true }).first().click();
  await settle(page, 1200);
  const head = page.getByText(section, { exact: true }).filter({ visible: true });
  if (await head.count()) {
    await head.first().click();
    await settle(page, 600);
  }
  const txt = await screenText(page);
  await goTab(page, 'Home');
  return txt;
}

/**
 * loadDemoData from lib/qa.mjs. Loading blocks the page for a while, so its click on "Load" can
 * time out although the tap went through: then wait for the "loaded" message instead.
 */
async function loadDemo(page) {
  try {
    await loadDemoData(page);
  } catch {
    await page.getByText(/Sample data loaded/).first().waitFor({ timeout: 180_000 });
    await settle(page, 800);
  }
}

async function goHome(page) {
  if (await isChatOpen(page)) await closeChat(page);
  await goTab(page, 'Home');
}

// -------------------------------------------------------------------------------------------------
test('alphi: web build, no model', async ({ page }) => {
  const qa = newQA(page);
  await register(page, { name: 'Alphi Web' });

  await qa.check('ALPHI-01', 'Header robot opens Alphi; web has no model', 'Chat opens in quick mode: banner, subtitle, chips and the input box', async () => {
    await page.getByLabel(BOT_LABEL, { exact: true }).first().click();
    await settle(page, 1000);
    const all = await screenText(page);
    qa.expect(/Quick mode on this phone/.test(all), 'Header subtitle is not "Quick mode on this phone"');
    // A one-line chip; its full explanation opens on a tap
    qa.expect((await page.getByTestId('alphi-quick-mode').filter({ visible: true }).count()) === 1 && /Quick mode/.test(all), 'No quick-mode chip');
    await page.getByTestId('alphi-quick-mode').filter({ visible: true }).last().click();
    await settle(page, 400);
    qa.expect(/Quick mode: I can add, log and change things/.test(await screenText(page)), 'Quick-mode chip does not open its explanation');
    qa.expect((await page.getByPlaceholder(PLACEHOLDER).filter({ visible: true }).count()) === 1, 'No input box');
    qa.expect(/When is my next dose\?|Today's medicines/.test(all), 'No instant suggestion chip');
    qa.expect(!/Prepare notes for my next visit/.test(all), 'A chip that needs the AI model is shown without one');
    return (await screenText(page)).match(/Quick mode:[^\n]*/)?.[0];
  });

  await qa.check('ALPHI-02', 'Quick mode: a common question is answered at once', 'Next appointment answered from her records, with "From: appointments"', async () => {
    await send(page, 'when is my next appointment?');
    const r = await replyTo(page, 'when is my next appointment?');
    qa.expect(/No upcoming appointments/.test(r), `Reply: ${r.slice(0, 200)}`);
    qa.expect(/From: appointments/.test(r), 'No "From:" line');
    return r.replace(/\s+/g, ' ').trim().slice(0, 160);
  });

  await qa.check('ALPHI-03', 'Quick mode: a save command still makes a card', '"add folic acid 5 mg at 9 am" shows the medicine card', async () => {
    await send(page, 'add folic acid 5 mg at 9 am');
    const r = await replyTo(page, 'add folic acid 5 mg at 9 am');
    qa.expect(/folic acid/i.test(r), `No medicine card: ${r.slice(0, 200)}`);
  });

  await qa.check('ALPHI-04', 'Quick mode: an open question says it needs the AI model', 'Reply lists what Alphi can still do', async () => {
    await send(page, 'why do I need folic acid?');
    const r = await replyTo(page, 'why do I need folic acid?');
    qa.expect(/I need the AI model for that question/.test(r), `Reply: ${r.slice(0, 200)}`);
    qa.expect(/can't run the AI model|doesn't have enough memory/.test(r), 'No reason given');
    await closeChat(page);
  });

  await qa.check('ALPHI-05', 'Insights "Ask Alphi" opens the chat', 'Same Alphi sheet opens', async () => {
    // Insights is its own page (bottom bar) since it left Home
    await goTab(page, 'Insights');
    await settle(page, 400);
    await tap(page, 'Ask Alphi', { nth: 'first' });
    await settle(page, 800);
    qa.expect(await isChatOpen(page), 'Chat did not open');
    await closeChat(page);
    qa.expect(!(await isChatOpen(page)), 'Close (X) did not close the chat');
  });

  await qa.check('ALPHI-06', 'Get help > Ask Alphi opens the chat', 'Same Alphi sheet opens', async () => {
    await goTab(page, 'Account');
    await tap(page, 'Get help');
    await settle(page, 600);
    await tap(page, 'Ask Alphi');
    await settle(page, 800);
    qa.expect(await isChatOpen(page), 'Chat did not open from Get help');
    await closeChat(page);
  });

  await qa.check('ALPHI-07', 'Header robot hides while the chat is open and returns after Close', 'Robot shown again after Close', async () => {
    await goTab(page, 'Home');
    await page.getByLabel(BOT_LABEL, { exact: true }).first().click();
    await settle(page, 600);
    const hidden = (await page.getByLabel(BOT_LABEL, { exact: true }).filter({ visible: true }).count()) === 0;
    await closeChat(page);
    const back = (await page.getByLabel(BOT_LABEL, { exact: true }).filter({ visible: true }).count()) > 0;
    qa.expect(hidden && back, `Hidden while open: ${hidden}, back after close: ${back}`);
  });
});

// -------------------------------------------------------------------------------------------------
test('alphi: chat basics (mock engine)', async ({ page }) => {
  const qa = newQA(page);
  await register(page, { name: 'Alphi Chat' });
  await reloadWithMock(page);

  await qa.check('ALPHI-10', 'Empty chat: greeting, quick prompts, disclaimer, Send disabled', '"How can I help today?"; instant chips (next dose or today, next period, next appointment) then Analyse my last 6 cycles / Prepare notes for my next visit; disclaimer', async () => {
    await openChat(page);
    const txt = await chatText(page);
    for (const s of ['How can I help today?', 'When is my next period?', 'When is my next appointment?', 'Analyse my last 6 cycles', 'Prepare notes for my next visit', 'Alphi is not a doctor']) {
      qa.expect(txt.includes(s), `Missing: ${s}`);
    }
    qa.expect(/When is my next dose\?|Today's medicines/.test(txt), 'Missing the next dose / today chip');
    const sendBtn = page.getByLabel('Send', { exact: true }).last();
    const disabled = await sendBtn.evaluate((el) => el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('disabled'));
    qa.expect(disabled, 'Send is enabled with an empty box');
    qa.expect(await page.getByLabel('New chat', { exact: true }).evaluate((el) => el.getAttribute('aria-disabled') === 'true'), 'New chat enabled on an empty chat');
  });

  await qa.check('ALPHI-24', '"+" button: photo choice shows above the chat', 'Take Photo / Choose from Gallery / PDF file shown on top of the chat and tappable', async () => {
    await sheet(page).getByLabel('Add a photo or file', { exact: true }).click();
    await settle(page, 700);
    const opt = page.getByText(/^Take Photo$/i).last();
    const inDom = await opt.count();
    const onTop = inDom
      ? await opt.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return Boolean(hit && (el.contains(hit) || hit.contains(el) || el.closest('[role="button"]')?.contains(hit)));
        })
      : false;
    // Close the chat so a hidden alert can be dismissed
    if (inDom && !onTop) {
      await closeChat(page);
      const c = page.getByText('Cancel', { exact: true }).filter({ visible: true });
      if (await c.count()) await clickLikeFinger(c.last());
      await settle(page, 400);
      await openChat(page);
    }
    qa.expect(inDom && onTop, inDom ? 'The scan choice (Take Photo / Choose from Gallery) opens behind the chat sheet: nothing visible happens and it cannot be tapped' : 'Nothing happens');
    await clickLikeFinger(opt);
    await settle(page, 800);
    const txt = await screenText(page);
    return /native development build/.test(txt) ? 'Choice shown; Take Photo explains scanning needs the installed app' : 'Choice shown';
  });

  await qa.check('ALPHI-25', 'Mic button on web', 'Starts listening, or a message about voice input shows above the chat; no crash', async () => {
    // Start clean: the message left by the scan check ("Take Photo" on web) is dismissed first
    const ok0 = page.getByText('OK', { exact: true }).filter({ visible: true });
    if (await ok0.count()) await clickLikeFinger(ok0.last());
    await settle(page, 300);
    await closeChat(page);
    const c0 = page.getByText('Cancel', { exact: true }).filter({ visible: true });
    if (await c0.count()) await clickLikeFinger(c0.last());
    await openChat(page);
    const before = await page.evaluate(() => document.body.innerText);
    await clickLikeFinger(sheet(page).getByLabel('Speak', { exact: true }));
    await settle(page, 1500);
    const after = await page.evaluate(() => document.body.innerText);
    const listening = await page.getByLabel('Listening... Tap to stop', { exact: true }).count();
    if (listening) {
      await clickLikeFinger(page.getByLabel('Listening... Tap to stop', { exact: true }).last());
      await settle(page, 500);
      return 'Mic turned red (listening); a second tap stopped it';
    }
    const added = after.split('\n').filter((l) => l.trim() && !before.includes(l)).join(' | ');
    // A message is fine when it is shown on top of the chat and its OK can be tapped
    const ok = page.getByText(/^(OK|Ok)$/).filter({ visible: true });
    const okOnTop = (await ok.count())
      ? await ok.last().evaluate((el) => {
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return Boolean(hit && (el.contains(hit) || hit.contains(el) || el.closest('[role="button"]')?.contains(hit)));
        })
      : false;
    if (added && okOnTop) {
      await clickLikeFinger(ok.last());
      await settle(page, 400);
      return `Mic did not start; message shown above the chat: ${added.slice(0, 120)}`;
    }
    await closeChat(page);
    if (await ok.count()) await clickLikeFinger(ok.last());
    await openChat(page);
    qa.expect(!added, `Mic did not start; a message was added behind the chat where it cannot be seen: ${added.slice(0, 200)}`);
    return 'Mic did not start and nothing was shown';
  });

  await qa.check('ALPHI-11', 'Empty and spaces-only message', 'Nothing is sent', async () => {
    const box = chatBox(page);
    await box.fill('     ');
    await page.getByLabel('Send', { exact: true }).last().click({ force: true });
    await settle(page, 600);
    const txt = await chatText(page);
    qa.expect(txt.includes('Analyse my last 6 cycles'), 'Spaces were sent as a message');
    await box.fill('');
  });

  await qa.check('ALPHI-12', 'Keyboard Enter sends the message', 'Enter sends (send key on the keyboard)', async () => {
    const box = chatBox(page);
    await box.fill('what did I write in my notes');
    await box.press('Enter');
    await settle(page, 1200);
    const value = await box.inputValue().catch(() => '');
    const txt = await chatText(page);
    const sent = !txt.includes('Analyse my last 6 cycles');
    if (!sent) {
      await box.fill('');
      qa.deviates(`Enter did not send; box now holds ${JSON.stringify(value)}`);
    }
  });

  await qa.check('ALPHI-13', 'Quick prompt chip sends its question and Alphi answers', 'Question shown as a user bubble, then a reply', async () => {
    if (await page.getByText('Check my medicine streak', { exact: true }).filter({ visible: true }).count()) {
      await tap(page, 'Check my medicine streak');
    } else {
      await send(page, 'Check my medicine streak');
    }
    await settle(page, 2500);
    const r = await replyTo(page, 'Check my medicine streak');
    qa.expect(r.trim().length > 0 && !/Something went wrong|couldn't/i.test(r), `Reply: ${r.slice(0, 200)}`);
    return `Reply: ${r.replace(/\s+/g, ' ').trim().slice(0, 120)}`;
  });

  await qa.check('ALPHI-14', 'A question is not turned into a save card', 'No "Review Before Adding" card for "what is my medicine schedule today"', async () => {
    await send(page, 'what is my medicine schedule today', { wait: 2500 });
    const r = await replyTo(page, 'what is my medicine schedule today');
    qa.expect(!/Review Before Adding|quick questions before I add/.test(r), `Card shown: ${r.slice(0, 200)}`);
  });

  const LONG = 'I have been feeling very tired in the evenings and my back hurts after walking, '.repeat(9);
  await qa.check('ALPHI-15', 'Very long message (over 500 characters)', 'Box stops at 500 characters; the bubble wraps inside the screen', async () => {
    const box = chatBox(page);
    await box.click();
    await box.fill('');
    await page.keyboard.insertText(LONG);
    const len = (await box.inputValue()).length;
    await page.getByLabel('Send', { exact: true }).last().click();
    await settle(page, 2500);
    const w = await bubbleWidths(page);
    qa.expect(len <= 500, `Box took ${len} characters`);
    qa.expect(w && w.userRatio <= 0.9 && !w.userOverflow, `User bubble ${JSON.stringify(w)}`);
    return `Box kept ${len} characters; user bubble ${w.user}px of ${w.listInner}px`;
  });

  await qa.check('ALPHI-16', 'Reply bubbles up to 96% wide, user bubbles up to 88%', 'Bot bubble ≤ 96%, user ≤ 88% of the list', async () => {
    const w = await bubbleWidths(page);
    qa.expect(w && w.botRatio <= 0.965 && w.userRatio <= 0.885, `Widths ${JSON.stringify(w)}`);
    return `user ${(w.userRatio * 100).toFixed(0)}%, bot ${(w.botRatio * 100).toFixed(0)}%`;
  });

  await qa.check('ALPHI-17', 'Close and reopen keeps the conversation', 'Same messages after reopening', async () => {
    await closeChat(page);
    await openChat(page);
    const txt = await chatText(page);
    qa.expect(txt.includes('what is my medicine schedule today'), 'Earlier messages gone after reopening');
  });

  await qa.check('ALPHI-18', 'Reload the app: chat continues', 'Most recent chat shown after a reload', async () => {
    await reloadWithMock(page);
    await openChat(page);
    await settle(page, 800);
    const txt = await chatText(page);
    qa.expect(txt.includes('what is my medicine schedule today'), `After reload the chat shows: ${txt.slice(0, 120)}`);
  });

  await qa.check('ALPHI-19', 'History list shows the chat with its title and count', 'Previous chats: title = first question, "N messages · Open now"', async () => {
    await page.getByLabel('Previous chats', { exact: true }).last().click();
    await settle(page, 700);
    const txt = await chatText(page);
    qa.expect(/Previous chats/.test(txt), 'History heading missing');
    qa.expect(/messages · Open now/.test(txt), `Row: ${txt.slice(0, 200)}`);
    return txt.replace(/\s+/g, ' ').trim().slice(0, 160);
  });

  await qa.check('ALPHI-20', 'New chat starts empty; old chat stays in history and reopens', 'Empty chat, then history lists both, tapping the old one restores it', async () => {
    await page.getByLabel('New chat', { exact: true }).last().click();
    await settle(page, 700);
    let txt = await chatText(page);
    qa.expect(txt.includes('Analyse my last 6 cycles'), 'New chat not empty');
    await send(page, 'what did I write in my notes', { wait: 2000 });
    await page.getByLabel('Previous chats', { exact: true }).last().click();
    await settle(page, 700);
    txt = await chatText(page);
    const rows = (txt.match(/\d+ messages/g) || []).length;
    qa.expect(rows >= 2, `History shows ${rows} chats`);
    // The older chat is the one not "Open now"
    const old = page.getByText(/^(Check my medicine streak|what did I write in my notes)/).filter({ visible: true });
    await old.last().click();
    await settle(page, 800);
    txt = await chatText(page);
    qa.expect(txt.includes('what is my medicine schedule today'), 'Old chat did not reopen');
  });

  await qa.check('ALPHI-21', 'Rename a chat in history', 'New name shown in the list', async () => {
    await page.getByLabel('Previous chats', { exact: true }).last().click();
    await settle(page, 600);
    await page.getByLabel('Rename chat', { exact: true }).first().click();
    await settle(page, 300);
    const input = page.getByPlaceholder('Chat name').last();
    await input.fill('Tiredness questions');
    await tap(page, 'Save');
    const txt = await chatText(page);
    qa.expect(txt.includes('Tiredness questions'), 'Name not shown');
  });

  await qa.check('ALPHI-22', 'Rename with an empty name', 'Save refused or old name kept; never an empty title', async () => {
    await page.getByLabel('Rename chat', { exact: true }).first().click();
    await settle(page, 300);
    await page.getByPlaceholder('Chat name').last().fill('   ');
    await tap(page, 'Save');
    const txt = await chatText(page);
    const cancel = page.getByText('Cancel', { exact: true }).filter({ visible: true });
    if (await cancel.count()) await cancel.last().click();
    qa.expect(/Tiredness questions|what did I write in my notes|Check my medicine streak/.test(txt), `List after empty rename: ${txt.slice(0, 160)}`);
  });

  await qa.check('ALPHI-23', 'Delete a chat (with confirm)', 'Asks "Delete this chat?", then the row is gone', async () => {
    const before = ((await chatText(page)).match(/\d+ messages/g) || []).length;
    await page.getByLabel('Delete chat', { exact: true }).last().click();
    await settle(page, 300);
    qa.expect(await page.getByText('Delete this chat?', { exact: true }).count(), 'No confirm shown');
    await tap(page, 'Delete');
    await settle(page, 600);
    const after = ((await chatText(page)).match(/\d+ messages/g) || []).length;
    qa.expect(after === before - 1, `Rows before ${before}, after ${after}`);
  });
});

// -------------------------------------------------------------------------------------------------
test('alphi: medicine save cards', async ({ page }) => {
  const qa = newQA(page);
  await register(page, { name: 'Alphi Meds' });
  await reloadWithMock(page);
  await openChat(page);

  const M1 = 'add folic acid 5 mg twice daily after food at 9 am and 9 pm';
  await qa.check('ALPHI-30', 'Medicine command with name, strength, times and food: only the course length is asked', 'One question "For how many days is folic acid?" with 5/7/15/30/90 days, Other, Skip, Cancel', async () => {
    await send(page, M1);
    const r = await replyTo(page, M1);
    qa.expect(/A few quick questions before I add this/.test(r), `Reply: ${r.slice(0, 160)}`);
    qa.expect(/For how many days is folic acid\?/.test(r), `Question: ${r.slice(0, 200)}`);
    for (const o of ['5 days', '7 days', '15 days', '30 days', '90 days', 'Other…', 'Skip', 'Cancel']) qa.expect(r.includes(o), `Missing choice ${o}`);
  });

  await qa.check('ALPHI-31', 'Question card layout', 'Card fills the reply width (not squashed); buttons on one line; nothing sticks out', async () => {
    const l = await cardLayout(page);
    qa.expect(l && l.cardWidth > 300, `Card ${JSON.stringify(l)}`);
    qa.expect(!l.overflow.length && !l.wrapped.length, `Overflow ${l.overflow.join(', ')} wrapped ${l.wrapped.join(', ')}`);
    return `card ${l.cardWidth}px, bubble ${(l.ratio * 100).toFixed(0)}% of list`;
  });

  await qa.check('ALPHI-32', 'Pick "7 days": save card shows every field', 'folic acid (5 mg), 1 Tablet • Tablet • By mouth, Twice daily • After food • today → today+6, 9:00 AM and 9:00 PM chips', async () => {
    await tap(page, '7 days');
    const r = await replyTo(page, M1);
    qa.expect(/Medicines?[^\n]*\n\s*Review Before Adding/.test(r), `Card: ${r.slice(0, 200)}`);
    qa.expect(r.includes('folic acid (5 mg)'), 'Name/strength line wrong');
    qa.expect(/Twice daily/i.test(r) && /After food/i.test(r), 'Frequency or food wrong');
    qa.expect(r.includes(`${dmy(TODAY)} → ${dmy(todayIst(6))}`), `Dates wrong: ${r.match(/\d{2}-\d{2}-\d{4} → \d{2}-\d{2}-\d{4}/)?.[0]}`);
    qa.expect(/9:00 AM/.test(r) && /9:00 PM/.test(r), 'Reminder chips wrong');
    return r.replace(/\s+/g, ' ').trim().slice(0, 220);
  });

  await qa.check('ALPHI-33', 'Medicine card layout', 'Card fills the reply width; Edit / Cancel / Confirm & Add each on one line; chips wrap inside the card', async () => {
    const l = await cardLayout(page);
    qa.expect(l && l.cardWidth > 300, `Card ${JSON.stringify(l)}`);
    qa.expect(!l.overflow.length, `Sticks out: ${l.overflow.join(', ')}`);
    qa.expect(!l.wrapped.length, `Labels on two lines: ${l.wrapped.join(', ')}`);
    return `card ${l.cardWidth}px`;
  });

  await qa.check('ALPHI-34', 'Every medicine field editable on the card', 'Name, strength, frequency, food, form, route, Other way text, amount, days, doctor, notes all change', async () => {
    await tap(page, 'Edit');
    await cardInput(page, 'Medicine Name').fill('Folvite');
    await cardInput(page, '5 mg').fill('10 mg');
    await tap(page, 'Before Food');
    await tap(page, 'Capsule');
    await tap(page, 'Other way');
    const other = page.getByLabel('How do you take it?', { exact: true }).filter({ visible: true }).last();
    qa.expect(await other.count(), '"Other way" shows no text box');
    await other.fill('Dissolve under the tongue');
    const l = await cardLayout(page);
    qa.expect(!l.overflow.length, `Sticks out in edit mode: ${l.overflow.join(', ')}`);
    return 'Edited name, strength, food, form, route (Other way + text)';
  });

  await qa.check('ALPHI-35', 'Course days and amount per dose', 'Typing 10 days moves the end date to today+9; amount accepts 2', async () => {
    const inputs = page.locator('input[inputmode="numeric"], input[inputmode="decimal"]').filter({ visible: true });
    const n = await inputs.count();
    qa.expect(n >= 2, `Found ${n} number boxes`);
    await inputs.nth(n - 2).fill('2');
    await inputs.nth(n - 1).fill('10');
    await settle(page, 300);
    const r = await replyTo(page, M1);
    qa.expect(r.includes(`→ ${dmy(todayIst(9))}`), `End date: ${r.match(/→ \d{2}-\d{2}-\d{4}/)?.[0]}`);
  });

  await qa.check('ALPHI-36', 'Frequency chips: Once daily drops to one time, Three times fills three', 'Once: 1 chip; Three times: 3 chips', async () => {
    await tap(page, 'Once Daily');
    let r = await replyTo(page, M1);
    const once = (r.match(/(AM|PM)[^\n]*✕/g) || []).length;
    await tap(page, 'Three Times Daily');
    r = await replyTo(page, M1);
    const three = (r.match(/(AM|PM)[^\n]*✕/g) || []).length;
    qa.expect(once === 1 && three === 3, `Once → ${once} chips, three times → ${three} chips`);
    await tap(page, 'Twice Daily');
  });

  await qa.check('ALPHI-37', 'Remove all times: Save blocked with a hint', '"Please pick manual reminder time(s) before saving."; nothing saved', async () => {
    for (let i = 0; i < 4; i++) {
      const chip = page.getByText(/(AM|PM).*✕$/).filter({ visible: true });
      if (!(await chip.count())) break;
      await chip.last().click();
      await settle(page, 200);
    }
    await saveCard(page);
    const r = await replyTo(page, M1);
    qa.expect(/Please pick manual reminder time\(s\) before saving/.test(r), 'No hint');
    qa.expect(!/✓ Added/.test(r), 'Saved without times');
  });

  await qa.check('ALPHI-38', '+ Add time with the clock', 'New time chip appears', async () => {
    await tap(page, '+ Add Time');
    await pickTimeInOpenClock(page, '08:15');
    await tap(page, '+ Add Time');
    await pickTimeInOpenClock(page, '20:30');
    const r = await replyTo(page, M1);
    qa.expect(/8:15 AM/.test(r) && /8:30 PM/.test(r), `Chips: ${(r.match(/\d+:\d+ (AM|PM)[^\n]*/g) || []).join(' | ')}`);
  });

  await qa.check('ALPHI-39', 'Empty medicine name', '"Medicine name is required."; nothing saved', async () => {
    await cardInput(page, 'Medicine Name').fill('');
    await saveCard(page);
    const r = await replyTo(page, M1);
    qa.expect(/Medicine name is required/.test(r), 'No error');
    qa.expect(!/✓ Added/.test(r), 'Saved with no name');
    await cardInput(page, 'Medicine Name').fill('Folvite');
  });

  await qa.check('ALPHI-40', 'Confirm & Add saves the medicine', 'Card shows ✓ Added and locks (no buttons)', async () => {
    await saveCard(page);
    const r = await replyTo(page, M1);
    qa.expect(/✓ Added/.test(r), `Card: ${r.slice(-200)}`);
    qa.expect(!/Confirm & Add/.test(r), 'Buttons still shown after saving');
  });

  await qa.check('ALPHI-41', 'Saved medicine on Meds & Care with the card values', 'Folvite 10 mg, Capsule, before food, 8:15 AM and 8:30 PM, route = typed text', async () => {
    await closeChat(page);
    await goTab(page, 'Meds & Care');
    await tap(page, 'All Medicines');
    await settle(page, 800);
    let txt = await screenText(page);
    qa.expect(/Folvite/.test(txt), 'Folvite not on All Medicines');
    await page.getByText(/^Folvite/).filter({ visible: true }).first().click();
    await settle(page, 1000);
    txt = await screenText(page);
    const miss = ['10 mg', 'Dissolve under the tongue', '8:15 AM', '8:30 PM'].filter((s) => !txt.includes(s));
    qa.expect(!miss.length, `Not shown on the medicine: ${miss.join(', ')}`);
    qa.expect(/Before food/i.test(txt), 'Food instruction not Before food');
  });

  await qa.check('ALPHI-42', 'Saved medicine on Home', 'Home Care Calendar / doses include Folvite', async () => {
    await page.keyboard.press('Escape');
    await goTab(page, 'Home');
    const txt = await screenText(page);
    qa.expect(/Folvite/.test(txt) || /Pending Doses\s*\n?\s*[1-9]/.test(txt), `Home: ${txt.match(/Pending Doses[\s\S]{0,40}/)?.[0]}`);
    return txt.match(/Pending Doses[\s\S]{0,30}/)?.[0]?.replace(/\s+/g, ' ');
  });

  const M2 = 'add calcium daily';
  await qa.check('ALPHI-43', 'Medicine with nothing but a name: asks strength, then time, food, days', 'Questions one at a time, each with Other and Skip', async () => {
    await openChat(page);
    await send(page, M2);
    const seen = [];
    let r = await replyTo(page, M2);
    seen.push(r.match(/\n([^\n]*\?)\n/)?.[1]);
    qa.expect(/What strength is calcium\?/.test(r), `First question: ${r.slice(0, 200)}`);
    return `First: ${seen[0]}`;
  });

  await qa.check('ALPHI-44', 'Skip every question: card warns about the missing time and Save is blocked', 'Warning shown; nothing saved', async () => {
    for (let i = 0; i < 5; i++) {
      const r = await replyTo(page, M2);
      if (!/quick questions/.test(r) || /Review Before Adding/.test(r)) break;
      await tap(page, 'Skip');
    }
    await saveCard(page);
    const r = await replyTo(page, M2);
    qa.expect(/Please pick manual reminder time/.test(r), `Card: ${r.slice(0, 300)}`);
    qa.expect(!/✓ Added/.test(r), 'Saved with no time');
  });

  await qa.check('ALPHI-45', 'Cancel a medicine card writes nothing', 'Card shows Cancelled; Calcium not on Meds & Care', async () => {
    await tap(page, 'Cancel');
    const r = await replyTo(page, M2);
    qa.expect(/Cancelled/.test(r), 'No Cancelled badge');
    await closeChat(page);
    await goTab(page, 'Meds & Care');
    const txt = await screenText(page);
    qa.expect(!/calcium/i.test(txt), 'Calcium saved after Cancel');
  });

  const M3 = 'add iron 100 mg at 9 pm for 10 days';
  await qa.check('ALPHI-46', 'Food question answered with "Other…" in own words', '"khane ke baad" → After food', async () => {
    await openChat(page);
    await send(page, M3);
    await answerOther(page, 'khane ke baad');
    const r = await replyTo(page, M3);
    qa.expect(/After food/i.test(r), `Card: ${r.slice(0, 260)}`);
  });

  await qa.check('ALPHI-47', 'Medicine start date chip', 'Picking tomorrow keeps the 10-day course (end moves too)', async () => {
    await tap(page, `Date: ${dmy(TODAY)} ✎`);
    const ok = await pickDateInOpenCalendar(page, todayIst(1));
    qa.expect(ok, 'Tomorrow disabled');
    const r = await replyTo(page, M3);
    qa.expect(r.includes(`${dmy(todayIst(1))} → ${dmy(todayIst(10))}`), `Dates: ${r.match(/\d{2}-\d{2}-\d{4} → \d{2}-\d{2}-\d{4}/)?.[0]}`);
    await tap(page, 'Cancel');
  });

  const M4 = 'add folic acid 5 mg';
  await qa.check('ALPHI-48', 'Typed "Other" for days and own time from the clock', 'Days "12" → end = today+11; clock time 7:45 AM used', async () => {
    await send(page, M4);
    // times: Other → clock
    await tap(page, 'Other…');
    await pickTimeInOpenClock(page, '07:45');
    await settle(page, 400);
    await tap(page, 'Skip'); // food
    await answerOther(page, '12');
    const r = await replyTo(page, M4);
    qa.expect(/7:45 AM/.test(r), `Time: ${(r.match(/\d+:\d+ (AM|PM)/g) || []).join(',')}`);
    qa.expect(r.includes(`→ ${dmy(todayIst(11))}`), `End: ${r.match(/→ \d{2}-\d{2}-\d{4}/)?.[0]}`);
    await tap(page, 'Cancel');
  });
});

// -------------------------------------------------------------------------------------------------
test('alphi: period, appointment, note, vitals, daily log, doctor cards', async ({ page }) => {
  const qa = newQA(page);
  await register(page, { name: 'Alphi Cards' });
  await reloadWithMock(page);
  await openChat(page);

  // ---- Period
  const P1 = 'log my period, started yesterday, heavy flow with cramps';
  await qa.check('ALPHI-50', 'Period command: card fields', 'Start yesterday, Heavy • Cramps, no questions', async () => {
    await send(page, P1);
    const r = await replyTo(page, P1);
    qa.expect(/Period[^\n]*\n\s*Review Before Adding/.test(r), `Card: ${r.slice(0, 200)}`);
    qa.expect(r.includes(`Period Start Date: ${dmy(todayIst(-1))}`), `Start: ${r.match(/Period Start Date: [\d-]+/)?.[0]}`);
    qa.expect(/Heavy/.test(r) && /Cramps/.test(r), 'Flow or symptom missing');
    const l = await cardLayout(page);
    qa.expect(l && !l.overflow.length && !l.wrapped.length, `Layout ${JSON.stringify(l)}`);
  });

  await qa.check('ALPHI-51', 'Period card: end date, flow and symptoms editable', 'End today, flow Medium, + Bloating shown on the card', async () => {
    await tap(page, 'Edit');
    await page.getByText(/^Period End Date \(Optional\): .* ✎$/).filter({ visible: true }).last().click();
    await settle(page, 300);
    const ok = await pickDateInOpenCalendar(page, TODAY);
    qa.expect(ok, 'Today not selectable as end date');
    await tap(page, 'Medium');
    await tap(page, 'Bloating');
    await tap(page, 'Done');
    const r = await replyTo(page, P1);
    qa.expect(r.includes(`Period End Date: ${dmy(TODAY)}`) || r.includes(`: ${dmy(TODAY)}`), `End: ${r.slice(0, 200)}`);
    qa.expect(/Medium/.test(r) && /Bloating/.test(r) && /Cramps/.test(r), `Markings: ${r.slice(0, 260)}`);
  });

  await qa.check('ALPHI-52', 'Period card start date cannot be in the future', 'Future days disabled, as in the Period form', async () => {
    await tap(page, `Date: ${dmy(todayIst(-1))} ✎`);
    const ok = await pickDateInOpenCalendar(page, todayIst(3));
    const r = await replyTo(page, P1);
    if (ok) {
      // put it back
      await tap(page, `Date: ${dmy(todayIst(3))} ✎`);
      await pickDateInOpenCalendar(page, todayIst(-1));
      qa.deviates(`A start date 3 days ahead (${dmy(todayIst(3))}) could be picked on the card; the Period form blocks future starts`);
    }
    return r.slice(0, 10);
  });

  await qa.check('ALPHI-53', 'Save period: shown on the Period page', 'Cycle starting yesterday with Medium flow on Period', async () => {
    await saveCard(page);
    let r = await replyTo(page, P1);
    qa.expect(/✓ Added/.test(r), `Card: ${r.slice(-200)}`);
    await closeChat(page);
    await goTab(page, 'Periods');
    await tap(page, 'Logged Period History');
    await settle(page, 800);
    const txt = await screenText(page);
    qa.expect(txt.includes(dmy(todayIst(-1))), `Period history has no ${dmy(todayIst(-1))}`);
    qa.expect(txt.includes(dmy(TODAY)), `End date ${dmy(TODAY)} not in history`);
    await goTab(page, 'Home');
  });

  await qa.check('ALPHI-54', 'Period with no flow said: asks flow; typed "with clots" goes to notes', 'Question "How heavy is the flow?"; Other text kept in notes', async () => {
    await openChat(page);
    const P2 = 'log my period today';
    await send(page, P2);
    let r = await replyTo(page, P2);
    qa.expect(/How heavy is the flow\?/.test(r), `Question: ${r.slice(0, 200)}`);
    await answerOther(page, 'with clots');
    r = await replyTo(page, P2);
    qa.expect(/Period[^\n]*\n\s*Review Before Adding/.test(r), `Card: ${r.slice(0, 200)}`);
    await tap(page, 'Edit');
    const notes = page.getByPlaceholder('Notes', { exact: true }).filter({ visible: true }).last();
    const v = await notes.inputValue();
    qa.expect(/with clots/.test(v), `Notes box: ${JSON.stringify(v)}`);
    await tap(page, 'Cancel');
  });

  // ---- Appointment
  const A1 = 'add appointment with dr mehta tomorrow at 11 am';
  await qa.check('ALPHI-55', 'Appointment command: card fields', 'Dr. mehta, tomorrow 11:00 AM, type Gynecologist', async () => {
    await send(page, A1);
    const r = await replyTo(page, A1);
    qa.expect(/Doctor\sAppointments[^\n]*\n\s*Review Before Adding/.test(r), `Card: ${r.slice(0, 200)}`);
    qa.expect(/Dr\. mehta/i.test(r), 'Doctor missing');
    qa.expect(r.includes(dmy(todayIst(1))) && /11:00 AM/.test(r), `Date/time: ${r.slice(0, 200)}`);
    const l = await cardLayout(page);
    qa.expect(l && !l.overflow.length && !l.wrapped.length, `Layout ${JSON.stringify(l)}`);
  });

  await qa.check('ALPHI-56', 'Appointment card: type, clinic, purpose, time, notes editable', 'Ultrasound / Scan, Cloud Nine, NT scan, 4:30 PM shown on the card', async () => {
    await tap(page, 'Edit');
    const types = await page.getByText('Appointment Type', { exact: true }).filter({ visible: true }).count();
    qa.expect(types, 'No type chips');
    // Pick the second type chip whatever its name
    await cardInput(page, 'Doctor Name').fill('Mehta');
    await cardInput(page, 'Clinic or Hospital Name').fill('Cloud Nine');
    await cardInput(page, 'Purpose').fill('NT scan');
    await cardInput(page, 'Notes').fill('Bring old reports');
    await tap(page, 'IVF Specialist');
    await tap(page, 'Done');
    await tap(page, /^Time: .* ✎$/, { exact: false });
    await pickTimeInOpenClock(page, '16:30');
    const r = await replyTo(page, A1);
    qa.expect(/IVF Specialist/.test(r) && /Cloud Nine/.test(r) && /NT scan/.test(r), `Card: ${r.slice(0, 260)}`);
    qa.expect(/4:30 PM/.test(r), 'Time not changed');
  });

  await qa.check('ALPHI-57', 'Save appointment: on Doctor Appointments and the Home calendar', 'Dr. Mehta tomorrow 4:30 PM on the appointments page and on tomorrow in the Care Calendar', async () => {
    await saveCard(page);
    const r = await replyTo(page, A1);
    qa.expect(/✓ Added/.test(r), `Card: ${r.slice(-200)}`);
    await closeChat(page);
    const cal = await calendarDay(page, todayIst(1), 'Appointment');
    await goTab(page, 'Meds & Care');
    await tap(page, 'Care');
    await page.getByText('Doctor Appointments', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 1000);
    const txt = await screenText(page);
    qa.expect(/Mehta/i.test(txt) && /04:30 PM|4:30 PM/.test(txt), `Appointments page: ${txt.slice(0, 300)}`);
    if (!/Mehta/i.test(cal)) {
      // Stale or missing? Reload and look again
      await reloadWithMock(page);
      const again = await calendarDay(page, todayIst(1), 'Appointment');
      qa.deviates(/Mehta/i.test(again)
        ? 'Care Calendar for tomorrow showed "No events logged" after saving from Alphi; the appointment only appears after reloading the app'
        : `Appointment not on the Care Calendar for tomorrow even after a reload: ${again.replace(/\s+/g, ' ').slice(0, 160)}`);
    }
  });

  const A2 = 'book an appointment';
  await qa.check('ALPHI-58', 'Appointment with nothing said: doctor, day and time asked', 'Asks doctor (typed), day (Today/Tomorrow/Day after), time (10 AM / 12 PM / 5 PM)', async () => {
    await openChat(page);
    await send(page, A2);
    let r = await replyTo(page, A2);
    qa.expect(/Which doctor is it with\?/.test(r), `Q1: ${r.slice(0, 200)}`);
    await answerOther(page, 'Dr Shah');
    r = await replyTo(page, A2);
    qa.expect(/Which day is the appointment\?/.test(r), `Q2: ${r.slice(0, 200)}`);
    await tap(page, 'Tomorrow');
    r = await replyTo(page, A2);
    qa.expect(/What time is the appointment\?/.test(r), `Q3: ${r.slice(0, 200)}`);
    await tap(page, 'Skip');
    r = await replyTo(page, A2);
    qa.expect(/Shah/.test(r) && r.includes(dmy(todayIst(1))), `Card: ${r.slice(0, 200)}`);
  });

  await qa.check('ALPHI-59', 'Appointment with no time: Save blocked', '"Pick the appointment time before saving."; nothing saved', async () => {
    await saveCard(page);
    const r = await replyTo(page, A2);
    qa.expect(/Pick the appointment time before saving/.test(r), `Card: ${r.slice(-200)}`);
    qa.expect(!/✓ Added/.test(r), 'Saved');
  });

  await qa.check('ALPHI-60', 'Appointment with no doctor: Save blocked', '"Add the doctor\'s name before saving."', async () => {
    await tap(page, 'Edit');
    await cardInput(page, 'Doctor Name').fill('');
    await saveCard(page);
    const r = await replyTo(page, A2);
    qa.expect(/Add the doctor's name before saving/.test(r), `Card: ${r.slice(-200)}`);
    await tap(page, 'Cancel');
    const r2 = await replyTo(page, A2);
    qa.expect(/Cancelled/.test(r2), 'No Cancelled badge');
  });

  await qa.check('ALPHI-61', 'Appointment card date in the past', 'Same as the appointment form (past dates allowed there too)', async () => {
    const A3 = 'add appointment with dr joshi tomorrow at 10 am';
    await send(page, A3);
    await tap(page, `Date: ${dmy(todayIst(1))} ✎`);
    const ok = await pickDateInOpenCalendar(page, todayIst(-5));
    const r = await replyTo(page, A3);
    await tap(page, 'Cancel');
    return ok ? `Past date ${dmy(todayIst(-5))} accepted, as in the appointment form` : 'Past date blocked';
  });

  // ---- Note
  const N1 = 'add a note: ask doctor about cramps';
  await qa.check('ALPHI-62', 'Note command: card fields', 'Today • For Dr Next Visit, "ask doctor about cramps"', async () => {
    await send(page, N1);
    const r = await replyTo(page, N1);
    qa.expect(/My\sNotes[^\n]*\n\s*Review Before Adding/.test(r), `Card: ${r.slice(0, 200)}`);
    qa.expect(r.includes(`${dmy(TODAY)} • For Dr Next Visit`), `Meta: ${r.slice(0, 200)}`);
    qa.expect(/\nask doctor about cramps\n/.test(r), 'Content missing');
  });

  await qa.check('ALPHI-63', 'Note card: title, category, mood and text editable', 'Moods + Tired chosen, title and text changed', async () => {
    await tap(page, 'Edit');
    await cardInput(page, 'Title (Optional)').fill('Cramps');
    await tap(page, 'Moods');
    await tap(page, 'Tired');
    const box = cardTextarea(page);
    await box.fill('Ask doctor about cramps and tiredness');
    await tap(page, 'Done');
    const r = await replyTo(page, N1);
    qa.expect(/Moods • Tired/.test(r), `Meta: ${r.slice(0, 200)}`);
    qa.expect(/cramps and tiredness/.test(r), 'Text not changed');
    qa.expect(/\nCramps\n/.test(r), `Title "Cramps" not shown on the card after Done: ${r.replace(/\s+/g, ' ').slice(0, 200)}`);
  });

  await qa.check('ALPHI-64', 'Note with empty text', '"Note details are required."; nothing saved', async () => {
    await tap(page, 'Edit');
    await cardTextarea(page).fill('');
    await saveCard(page);
    const r = await replyTo(page, N1);
    qa.expect(/Note details are required/.test(r), `Card: ${r.slice(-200)}`);
    await cardTextarea(page).fill('Ask doctor about cramps and tiredness');
  });

  await qa.check('ALPHI-65', 'Save note: shown in My Notes', 'Note with title Cramps and Moods category in My Notes', async () => {
    await saveCard(page);
    const r = await replyTo(page, N1);
    qa.expect(/✓ Added/.test(r), `Card: ${r.slice(-200)}`);
    await closeChat(page);
    await goTab(page, 'Home');
    await tap(page, 'My Notes', { nth: 'first' });
    await settle(page, 1000);
    const txt = await screenText(page);
    qa.expect(/cramps and tiredness/.test(txt), 'Note not in My Notes');
    qa.expect(/Cramps/.test(txt), 'Title missing');
  });

  // ---- Vitals
  const V1 = 'log bp 120/80 and weight 62 kg';
  await qa.check('ALPHI-66', 'Vitals command asks the day, then shows BP and weight', 'Question "Which day is this for?", Today → card 62 / 120/80', async () => {
    await goTab(page, 'Home');
    await openChat(page);
    await send(page, V1);
    let r = await replyTo(page, V1);
    qa.expect(/Which day is this for\?/.test(r), `Q: ${r.slice(0, 200)}`);
    await tap(page, 'Today');
    r = await replyTo(page, V1);
    qa.expect(/Health\sVitals[^\n]*\n\s*Review Before Adding/.test(r), `Card: ${r.slice(0, 200)}`);
    qa.expect(/: 62 /.test(r) && /: 120\/80 /.test(r), `Values: ${r.slice(0, 300)}`);
  });

  await qa.check('ALPHI-67', 'Vitals card edit boxes: labels readable', 'Each box labelled once (Weight, BP, Sugar) and readable at phone width', async () => {
    await tap(page, 'Edit');
    // Each box: its label (shown above it and as its accessible name) and the hint inside it
    const ph = await page.locator('input').filter({ visible: true }).evaluateAll((els) => els.map((e) => [`${e.getAttribute('aria-label') || ''} | ${e.placeholder}`, Math.round(e.getBoundingClientRect().width)]).filter(([p]) => /Weight|Blood/.test(p)));
    const dup = ph.filter(([p]) => /\(e\.g\.,.*\)\s*\(/.test(p) || /Weight|Blood/.test(p.split(' | ')[1]));
    const narrow = ph.filter(([, w]) => w < 110);
    const l = await cardLayout(page);
    qa.expect(!dup.length && !narrow.length && !l.overflow.length, `Boxes: ${ph.map(([p, w]) => `"${p}" ${w}px`).join('; ')}; sticking out of the card: ${l.overflow.join(', ') || 'none'}`);
  });

  await qa.check('ALPHI-68', 'Vitals with every value cleared', '"Enter weight, blood pressure or sugar before saving."', async () => {
    const boxes = page.locator('input').filter({ visible: true });
    for (const p of ['Weight', 'Blood Pressure', 'Blood Sugar']) {
      const b = page.locator(`input[aria-label^="${p}"]`).filter({ visible: true }).last();
      if (await b.count()) await b.fill('');
    }
    await saveCard(page);
    const r = await replyTo(page, V1);
    qa.expect(/Enter weight, blood pressure or sugar before saving/.test(r), `Card: ${r.slice(-200)}`);
    void boxes;
  });

  await qa.check('ALPHI-69', 'Vitals with impossible values (weight 999, BP "abc")', 'Error shown, nothing saved (as on the Health Vitals form)', async () => {
    await page.locator('input[aria-label^="Weight"]').filter({ visible: true }).last().fill('999');
    await page.locator('input[aria-label^="Blood Pressure"]').filter({ visible: true }).last().fill('abc');
    await saveCard(page);
    const r = await replyTo(page, V1);
    if (/✓ Added/.test(r)) qa.deviates('Weight 999 kg and BP "abc" saved from the card without any error');
    return r.match(/\n([^\n]*(must|valid|between|invalid)[^\n]*)\n/i)?.[1] || 'Not saved';
  });

  await qa.check('ALPHI-70', 'Vitals card date in the future', 'Future days disabled, as in the Health Vitals form', async () => {
    const r0 = await replyTo(page, V1);
    if (/✓ Added/.test(r0)) {
      // Card already saved by ALPHI-69: try on a fresh card
      await send(page, 'log weight 63 kg today');
    }
    await page.getByText(/^Date: .* ✎$/).filter({ visible: true }).last().click();
    await settle(page, 300);
    const ok = await pickDateInOpenCalendar(page, todayIst(2));
    if (ok) qa.deviates(`A date 2 days ahead (${dmy(todayIst(2))}) could be picked; the Health Vitals form blocks future dates`);
  });

  await qa.check('ALPHI-71', 'Save valid vitals: shown on Health Vitals', '120/80 and 62 kg on Health Vitals for today', async () => {
    const V2 = 'log bp 118/76 and weight 61.5 kg today';
    await send(page, V2);
    let r = await replyTo(page, V2);
    if (/Which day is this for\?/.test(r)) await tap(page, 'Today');
    await saveCard(page);
    r = await replyTo(page, V2);
    qa.expect(/✓ Added/.test(r), `Card: ${r.slice(-200)}`);
    await closeChat(page);
    await goTab(page, 'Home');
    await tap(page, 'Health Vitals', { nth: 'first' });
    await settle(page, 1000);
    const txt = await screenText(page);
    qa.expect(/118\/76/.test(txt) && /61\.5/.test(txt), `Health Vitals: ${txt.slice(0, 300)}`);
  });

  // ---- Daily log
  const D1 = 'log 8 glasses of water';
  await qa.check('ALPHI-72', 'Daily log: water asks the day, card shows Water 8', 'Today → "Water (glasses): 8"', async () => {
    await goTab(page, 'Home');
    await openChat(page);
    await send(page, D1);
    await tap(page, 'Today');
    const r = await replyTo(page, D1);
    qa.expect(/Daily\sLog[^\n]*\n\s*Review Before Adding/.test(r) && /Water \(glasses\): 8/.test(r), `Card: ${r.slice(0, 200)}`);
  });

  await qa.check('ALPHI-73', 'Daily log with zero values', '"Enter sleep, water or kicks before saving."', async () => {
    await tap(page, 'Edit');
    await page.getByPlaceholder('Water (glasses)', { exact: true }).filter({ visible: true }).last().fill('0');
    await saveCard(page);
    const r = await replyTo(page, D1);
    qa.expect(/Enter sleep, water or kicks before saving/.test(r), `Card: ${r.slice(-200)}`);
  });

  await qa.check('ALPHI-74', 'Daily log extreme value (water 9999)', 'Box limits the value or an error is shown', async () => {
    const w = page.getByPlaceholder('Water (glasses)', { exact: true }).filter({ visible: true }).last();
    await w.fill('99999');
    const v = await w.inputValue();
    await page.getByPlaceholder('Sleep (hours)', { exact: true }).filter({ visible: true }).last().fill('30');
    await saveCard(page);
    const r = await replyTo(page, D1);
    if (/✓ Added/.test(r)) qa.deviates(`Saved water ${v} glasses and 30 hours of sleep in one day with no error`);
    return `Box kept ${v}; ${r.slice(-120).replace(/\s+/g, ' ')}`;
  });

  await qa.check('ALPHI-75', 'Daily log: sleep "last night" is yesterday; save shows on the day', 'Sleep 7.5 on yesterday; Home calendar shows the daily log', async () => {
    const D2 = 'log sleep 7.5 hours last night';
    await send(page, D2);
    let r = await replyTo(page, D2);
    qa.expect(/Sleep \(hours\): 7\.5/.test(r) && r.includes(`Date: ${dmy(todayIst(-1))}`), `Card: ${r.slice(0, 200)}`);
    await saveCard(page);
    r = await replyTo(page, D2);
    qa.expect(/✓ Added/.test(r), `Card: ${r.slice(-200)}`);
  });

  await qa.check('ALPHI-81', 'Refused daily log values are not saved (not even capped)', 'Care Calendar day shows no Sleep 30 / Water 9999, nor capped Sleep 24 / Water 40', async () => {
    await closeChat(page);
    const txt = await calendarDay(page, TODAY, 'Daily log');
    const shown = (txt.match(/[^\n]*(Water|Sleep|glass|hour)[^\n]*/gi) || []).join(' | ');
    qa.expect(!/\b(9999|40)\b[^\n]*glass|\b(30|24)\b[^\n]*(hour|h\b)/i.test(shown), `Card refused Sleep 30 / Water 9999; the day shows: ${shown || txt.slice(0, 200)}`);
    return shown || 'Nothing saved for today';
  });

  // ---- Doctor
  const DR = 'add doctor Dr Mehta gynecologist 9876543210';
  await qa.check('ALPHI-76', 'Doctor command: card fields and edit', 'Dr. Mehta, Gynecologist, 9876543210; clinic editable', async () => {
    if (!(await isChatOpen(page))) await openChat(page);
    await send(page, DR);
    let r = await replyTo(page, DR);
    qa.expect(/Doctor[^\n]*\n\s*Review Before Adding/.test(r) && /Dr\. Mehta/.test(r) && /Gynecologist/.test(r) && /9876543210/.test(r), `Card: ${r.slice(0, 200)}`);
    await tap(page, 'Edit');
    await cardInput(page, 'Clinic or Hospital Name').fill('Motherhood Clinic');
    await tap(page, 'Done');
    r = await replyTo(page, DR);
    qa.expect(/Motherhood Clinic/.test(r), 'Clinic not shown');
  });

  await qa.check('ALPHI-77', 'Doctor phone with letters / too short', 'Error shown, nothing saved (as on the Doctors form)', async () => {
    await tap(page, 'Edit');
    await cardInput(page, 'Phone').fill('12ab');
    await saveCard(page);
    const r = await replyTo(page, DR);
    if (/✓ Added/.test(r)) qa.deviates('Doctor saved with phone "12ab"');
    await cardInput(page, 'Phone').fill('9876543210');
  });

  await qa.check('ALPHI-78', 'Save doctor: on Doctors & Clinics', 'Dr. Mehta, Gynecologist, Motherhood Clinic listed', async () => {
    const r0 = await replyTo(page, DR);
    if (!/✓ Added/.test(r0)) await saveCard(page);
    const r = await replyTo(page, DR);
    qa.expect(/✓ Added/.test(r), `Card: ${r.slice(-200)}`);
    await closeChat(page);
    await goTab(page, 'Home');
    // The Home shortcut card is labelled "Doctors"
    await page.getByText(/^(Doctors & Clinics|Doctors)$/).filter({ visible: true }).first().click();
    await settle(page, 1000);
    const txt = await screenText(page);
    qa.expect(/Mehta/.test(txt) && /Motherhood Clinic/.test(txt), `Doctors page: ${txt.slice(0, 300)}`);
  });

  await qa.check('ALPHI-79', 'Doctor with only a name: asks specialty and phone', '"What kind of doctor is Dr. Rao?" then phone', async () => {
    await goTab(page, 'Home');
    await openChat(page);
    const DR2 = 'add doctor Dr Rao';
    await send(page, DR2);
    let r = await replyTo(page, DR2);
    qa.expect(/What kind of doctor is Dr\. Rao\?/.test(r), `Q1: ${r.slice(0, 200)}`);
    await tap(page, 'Pediatrician');
    r = await replyTo(page, DR2);
    qa.expect(/phone number\?/.test(r), `Q2: ${r.slice(0, 200)}`);
    await answerOther(page, '9123456780');
    r = await replyTo(page, DR2);
    qa.expect(/Pediatrician/.test(r) && /9123456780/.test(r), `Card: ${r.slice(0, 200)}`);
    await tap(page, 'Cancel');
  });

  await qa.check('ALPHI-82', 'Typed-answer row on a question card: Done button readable', 'Done button wide enough for its label next to the answer box', async () => {
    const q = 'add doctor Dr Kulkarni';
    await send(page, q);
    await tap(page, 'Pediatrician');
    // Phone question: no choices, the answer box is open
    const done = page.getByText('Done', { exact: true }).filter({ visible: true }).last();
    const m = await done.evaluate((el) => {
      const btn = el.closest('[role="button"]') || el.parentElement;
      return { btn: Math.round(btn.getBoundingClientRect().width), text: el.scrollWidth, shown: Math.round(el.getBoundingClientRect().width) };
    });
    await tap(page, 'Cancel');
    qa.expect(m.btn >= m.text + 10, `Done button ${m.btn}px wide, its label needs ${m.text}px (cut to ${m.shown}px)`);
  });

  await qa.check('ALPHI-80', 'Appointment doctor question offers saved doctors', 'Dr. Mehta • Gynecologist offered as a choice', async () => {
    const A4 = 'book an appointment';
    await send(page, A4);
    const r = await replyTo(page, A4);
    qa.expect(/Dr\. Mehta • Gynecologist/.test(r), `Q: ${r.slice(0, 200)}`);
    await tap(page, 'Cancel');
  });
});

// -------------------------------------------------------------------------------------------------
test('alphi: demo data (doses, vaccines, edits, clarify)', async ({ page }) => {
  const qa = newQA(page);
  await register(page, { name: 'Alphi Demo' });
  await loadDemo(page);
  await reloadWithMock(page);
  await openChat(page);

  const Q1 = 'Analyse my last 6 cycles';
  await qa.check('ALPHI-90', 'Quick prompts answer with demo data', 'Each prompt gets a reply, no error bubble', async () => {
    const bad = [];
    for (const q of [Q1, 'Check my medicine streak', 'Prepare notes for my next visit', 'Are vaccines up to date?']) {
      await send(page, q, { wait: 2500 });
      const r = await replyTo(page, q);
      if (!r.trim() || /went wrong|try again/i.test(r)) bad.push(`${q}: ${r.slice(0, 80)}`);
      // A clarify card is fine: pick "Ask as it is"
      if (/Ask as it is/.test(r)) {
        await tap(page, 'Ask as it is');
        await settle(page, 2000);
      }
    }
    qa.expect(!bad.length, bad.join(' | '));
  });

  const DOSE = 'I took my iron tablet';
  await qa.check('ALPHI-91', 'Dose: "I took my iron tablet" with two iron medicines', 'Asks which dose; choices show times in the app format (e.g. 09:00 AM)', async () => {
    await send(page, DOSE);
    const r = await replyTo(page, DOSE);
    qa.expect(/Which dose|Dose[^\n]*\n\s*Review Before Adding|Mark as taken/.test(r), `Reply: ${r.slice(0, 300)}`);
    const raw = r.match(/• \d{2}:\d{2}(?!\s*(AM|PM))/g);
    if (/Which dose/.test(r) && raw) qa.deviates(`Choices show 24-hour times (${raw.join(', ')}) while the app shows 12-hour (09:00 AM): ${r.replace(/\s+/g, ' ').slice(0, 200)}`);
    return r.replace(/\s+/g, ' ').slice(0, 200);
  });

  await qa.check('ALPHI-92', 'Dose: pick one and confirm', 'Card "Mark as taken"; ✓ Added; dose shows Taken in Today\'s Medicines', async () => {
    let r = await replyTo(page, DOSE);
    let picked = '';
    if (/Which dose/.test(r)) {
      const opt = page.getByText(/^Iron.* • /).filter({ visible: true });
      picked = (await opt.last().innerText()).trim();
      await clickLikeFinger(opt.last());
      await settle(page, 600);
      r = await replyTo(page, DOSE);
    }
    qa.expect(/Mark as taken/.test(r), `Card: ${r.slice(0, 300)}`);
    const l = await cardLayout(page);
    qa.expect(l && !l.overflow.length && !l.wrapped.length, `Layout ${JSON.stringify(l)}`);
    await saveCard(page);
    r = await replyTo(page, DOSE);
    qa.expect(/✓ Added/.test(r), `After save: ${r.slice(-200)}`);
    await closeChat(page);
    await goTab(page, 'Meds & Care');
    await tap(page, "Today's Medicines");
    await settle(page, 1000);
    const txt = await screenText(page);
    await reloadWithMock(page);
    qa.expect(/Taken/i.test(txt), `Today's Medicines: ${txt.slice(0, 300)}`);
    return picked ? `Picked ${picked}` : 'One open iron dose: shown straight on the card';
  });

  const SKIP = 'skipped progesterone today';
  await qa.check('ALPHI-93', 'Dose skip: "skipped progesterone today"', 'Card "Mark as skipped" or a dose question', async () => {
    await goTab(page, 'Home');
    await openChat(page);
    await send(page, SKIP);
    const r = await replyTo(page, SKIP);
    qa.expect(/Mark as skipped|Which dose|No open dose found/.test(r), `Reply: ${r.slice(0, 300)}`);
    await tap(page, 'Cancel');
    return r.replace(/\s+/g, ' ').slice(0, 200);
  });

  const VAX = 'Aarohi got her BCG today';
  await qa.check('ALPHI-94', 'Vaccine: "Aarohi got her BCG today"', 'BCG for Aarohi shown to confirm (or the due list to pick from); dates in the app format', async () => {
    await send(page, VAX);
    const r = await replyTo(page, VAX);
    qa.expect(/Review Before Adding|Which vaccine was given\?|Open Children/.test(r), `Reply: ${r.slice(0, 300)}`);
    const iso = r.match(/\d{4}-\d{2}-\d{2}/g);
    if (iso) qa.deviates(`Vaccine choices show dates as ${iso.slice(0, 2).join(', ')} (YYYY-MM-DD) instead of the app format DD-MM-YYYY: ${r.replace(/\s+/g, ' ').slice(0, 200)}`);
    // Demo data has BCG given at birth: the list of other due vaccines must say so
    if (/Which vaccine was given\?/.test(r)) {
      qa.expect(/BCG[^\n]* is already marked as given for Aarohi on \d{2}-\d{2}-\d{4}/.test(r), `BCG not said to be already given: ${r.replace(/\s+/g, ' ').slice(0, 220)}`);
    }
    return r.replace(/\s+/g, ' ').slice(0, 220);
  });

  await qa.check('ALPHI-95', 'Vaccine: confirm marks it done on the child', 'Card ✓ Added; Children shows the vaccine completed', async () => {
    let r = await replyTo(page, VAX);
    if (/Open Children/.test(r)) qa.deviates('Redirected to Children although Aarohi has due vaccines');
    let name = '';
    if (/Which vaccine was given\?/.test(r)) {
      const opt = page.getByText(/^[^\n]+ • (\d{4}-\d{2}-\d{2}|\d{2}-\d{2}-\d{4})$/).filter({ visible: true });
      name = (await opt.first().innerText()).split(' • ')[0];
      await clickLikeFinger(opt.first());
      await settle(page, 600);
      r = await replyTo(page, VAX);
    }
    qa.expect(/Review Before Adding/.test(r), `Card: ${r.slice(0, 200)}`);
    name = name || r.split('\n').map((x) => x.trim()).filter(Boolean)[2] || '';
    await saveCard(page);
    r = await replyTo(page, VAX);
    qa.expect(/✓ Added/.test(r), `After save: ${r.slice(-200)}`);
    return `Marked ${name}`;
  });

  const ED = 'change my iron time to 10 pm';
  await qa.check('ALPHI-96', 'Edit medicine time with two iron medicines', 'Asks which one; choices readable (times in app format)', async () => {
    await send(page, ED);
    const r = await replyTo(page, ED);
    qa.expect(/Which one do you want to change\?|Review Before Adding/.test(r), `Reply: ${r.slice(0, 300)}`);
    // 24-hour times only: "• 11:00 AM" is the app format
    const raw = r.match(/• \d{2}:\d{2}(?! [AP]M)(, \d{2}:\d{2}(?! [AP]M))*/g);
    if (raw) qa.deviates(`Choices list times as ${raw[0]} (24-hour) while the app shows 12-hour times: ${r.replace(/\s+/g, ' ').slice(0, 200)}`);
  });

  await qa.check('ALPHI-97', 'Edit medicine time: confirm changes the medicine', 'Card "Reminder times → 10:00 PM"; All Medicines shows 10:00 PM for that medicine', async () => {
    let r = await replyTo(page, ED);
    if (/Which one do you want to change\?/.test(r)) {
      await sheet(page).getByText(/^Iron \+ Folic Acid \d/).last().click();
      await settle(page, 600);
      r = await replyTo(page, ED);
    }
    qa.expect(/Reminder times → 10:00 PM/.test(r), `Card: ${r.slice(0, 300)}`);
    await saveCard(page);
    r = await replyTo(page, ED);
    qa.expect(/✓ Added/.test(r), `After save: ${r.slice(-200)}`);
    await closeChat(page);
    await goTab(page, 'Meds & Care');
    await tap(page, 'All Medicines');
    await settle(page, 1000);
    const txt = await screenText(page);
    const line = txt.match(/Iron \+ Folic Acid[\s\S]{0,260}/)?.[0] || '';
    qa.expect(/10:00 PM/.test(line), `All Medicines: ${line.replace(/\s+/g, ' ').slice(0, 200)}`);
    qa.expect(!/09:00 AM/.test(line.split('Edit')[0]), `Old 9 AM time still there: ${line.replace(/\s+/g, ' ').slice(0, 200)}`);
  });

  const ED2 = 'edit folic acid';
  await qa.check('ALPHI-98', 'Edit with nothing said: asks what to change, then the value', '"What do you want to change?" (Reminder times / Food / End date), then "New …?"', async () => {
    await goTab(page, 'Home');
    await openChat(page);
    await send(page, ED2);
    let r = await replyTo(page, ED2);
    if (/Which one do you want to change\?/.test(r)) {
      await sheet(page).getByText(/^Folic Acid/).last().click();
      await settle(page, 600);
      r = await replyTo(page, ED2);
    }
    qa.expect(/What do you want to change\?/.test(r), `Q: ${r.slice(0, 300)}`);
    await page.getByText(/^(Food|Before or after food|When to take)/i).filter({ visible: true }).last().click();
    await settle(page, 500);
    r = await replyTo(page, ED2);
    qa.expect(/New .*\?/.test(r), `Q2: ${r.slice(0, 300)}`);
    await tap(page, 'Before Food');
    r = await replyTo(page, ED2);
    qa.expect(/→ Before Food/.test(r), `Card: ${r.slice(0, 300)}`);
    await tap(page, 'Cancel');
  });

  const RS = 'reschedule my appointment with Dr Kavita to tomorrow at 11 am';
  await qa.check('ALPHI-99', 'Reschedule an appointment from chat', 'Card shows the appointment and Date → tomorrow, Time → 11:00 AM; dates in app format', async () => {
    await send(page, RS);
    let r = await replyTo(page, RS);
    if (/Which one do you want to change\?/.test(r)) {
      const iso = r.match(/\d{4}-\d{2}-\d{2}/g);
      await sheet(page).getByText(/^Dr\. .* • /).last().click();
      await settle(page, 600);
      r = await replyTo(page, RS);
      if (iso) qa.deviates(`Appointment choices show raw dates (${iso[0]}) and 24-hour times: ${r.replace(/\s+/g, ' ').slice(0, 160)}`);
    }
    qa.expect(r.includes(`→ ${dmy(todayIst(1))}`) && /→ 11:00 AM/.test(r), `Card: ${r.slice(0, 300)}`);
    const label = r.match(/Dr\.[^\n]*/)?.[0] || '';
    if (/\d{4}-\d{2}-\d{2}/.test(label)) qa.deviates(`Card names the appointment as "${label}" (raw date, 24-hour time)`);
    await tap(page, 'Cancel');
  });

  const CL = 'when should I take my tablet';
  await qa.check('ALPHI-100', 'Clarify: one medicine not named', '"Which medicine do you mean?" with each medicine, All medicines, Ask as it is, Other…', async () => {
    await send(page, CL);
    const r = await replyTo(page, CL);
    qa.expect(/Which medicine do you mean\?/.test(r), `Reply: ${r.slice(0, 300)}`);
    qa.expect(/All medicines/.test(r) && /Ask as it is/.test(r) && /Other…/.test(r), 'Choices missing');
    const l = await cardLayout(page);
    qa.expect(l && !l.overflow.length && !l.wrapped.length && l.cardWidth > 300, `Layout ${JSON.stringify(l)}`);
  });

  await qa.check('ALPHI-101', 'Clarify: pick a choice locks the card and asks the clearer question', 'Chosen option ticked, others dimmed and disabled; a reply follows', async () => {
    const t0 = await chatText(page);
    const block = t0.slice(t0.lastIndexOf('Which medicine do you mean?')).split('All medicines')[0];
    const first = block.split('\n').map((x) => x.trim()).filter(Boolean)[1];
    await sheet(page).getByText(first, { exact: true }).last().click();
    await settle(page, 2500);
    const r = await replyTo(page, CL);
    qa.expect(/Mock AI|your medicine/i.test(r), `No reply: ${r.slice(-200)}`);
    const disabled = await page.getByText('All medicines', { exact: true }).last().evaluate((el) => el.closest('[role="button"]')?.getAttribute('aria-disabled'));
    qa.expect(disabled === 'true', `Other choices still enabled (${disabled})`);
  });

  // "which vaccines are due" is answered at once for every child (instant answer); growth still asks which child
  const CL2 = 'how is my child growing';
  await qa.check('ALPHI-102', 'Clarify: which child, answered with Other… in own words', 'Aarohi / Vihaan / All children; typed text is shown as the choice and sent', async () => {
    await send(page, CL2);
    let r = await replyTo(page, CL2);
    qa.expect(/Which child do you mean\?/.test(r) && /Aarohi/.test(r) && /Vihaan/.test(r) && /All children/.test(r), `Reply: ${r.slice(0, 300)}`);
    await page.getByText('Other…', { exact: true }).filter({ visible: true }).last().click();
    await page.getByPlaceholder('Type your answer').filter({ visible: true }).last().fill('the younger one');
    await tap(page, 'Done');
    await settle(page, 2500);
    r = await replyTo(page, CL2);
    qa.expect(/the younger one/.test(r), `Typed choice not shown: ${r.slice(0, 300)}`);
  });

  const CL3 = 'how am I doing?';
  await qa.check('ALPHI-103', 'Clarify: "how am I doing?" offers topics', 'Title "What would you like to know about?" with at least 3 topics', async () => {
    await send(page, CL3);
    const r = await replyTo(page, CL3);
    qa.expect(/What would you like to know about\?/.test(r), `Reply: ${r.slice(0, 300)}`);
    return r.replace(/\s+/g, ' ').slice(0, 200);
  });

  await qa.check('ALPHI-104', 'Clarify: time period question', '"For which time period?" with Last 7 days / 30 days / 3 months', async () => {
    const q = 'what is my medicine adherence';
    await send(page, q);
    const r = await replyTo(page, q);
    qa.expect(/For which time period\?/.test(r) && /Last 7 days/.test(r) && /Last 30 days/.test(r) && /Last 3 months/.test(r), `Reply: ${r.slice(0, 300)}`);
    await tap(page, 'Last 30 days');
    await settle(page, 2000);
  });

  // Delete, cancel and language are done from chat now (ALPHI-130 to 133); these still open a page
  await qa.check('ALPHI-105', 'Redirect cards open the right page', 'reminder settings → Account; add baby → Children; embryo transfer → Pregnancy', async () => {
    const cases = [
      ['turn off dose reminders at night', 'Account', /Account & Preferences|Notification/],
      ['add my baby Aarav', 'Children', /Children/],
      ['add an embryo transfer', 'Pregnancy', /Pregnancy|IUI|IVF/],
    ];
    const bad = [];
    for (const [msg, pageName, re] of cases) {
      if (!(await isChatOpen(page))) await openChat(page);
      await send(page, msg);
      const r = await replyTo(page, msg);
      const m = r.match(/I can't do this from chat yet\. You can do it on the (.*) page\./);
      if (!m) {
        bad.push(`${msg}: no redirect card (${r.slice(0, 80).replace(/\s+/g, ' ')})`);
        continue;
      }
      if (m[1] !== pageName) bad.push(`${msg}: points to "${m[1]}"`);
      await tap(page, `Open ${m[1]}`);
      await settle(page, 1200);
      await dismissTour(page);
      const open = await isChatOpen(page);
      const txt = await screenText(page);
      if (open) bad.push(`${msg}: chat still open`);
      else if (!re.test(txt)) bad.push(`${msg}: page does not look like ${pageName}`);
      await goTab(page, 'Home');
    }
    qa.expect(!bad.length, bad.join(' | '));
  });

  await qa.check('ALPHI-106', 'Redirect card layout', 'Card fills the reply width; the Open button on one line', async () => {
    if (!(await isChatOpen(page))) await openChat(page);
    await send(page, 'add my baby Aarav');
    const l = await cardLayout(page);
    qa.expect(l && l.cardWidth > 300 && !l.overflow.length && !l.wrapped.length, `Layout ${JSON.stringify(l)}`);
  });

  // Phase 2: change what is saved from chat, always confirmed, with Undo for 2 minutes
  const manageText = async () =>
    (await page.locator('[data-testid="alphi-manage-card"], [data-testid="alphi-manage-done"]').last().innerText().catch(() => '')).replace(/\s+/g, ' ');
  await qa.check('ALPHI-130', 'Pause a medicine from chat, then Undo', 'Confirm card names the medicine; Paused with a 2-minute Undo; Undo puts it back', async () => {
    if (!(await isChatOpen(page))) await openChat(page);
    await send(page, 'pause omega 3', { wait: 1500 });
    qa.expect(/Pause reminders for Omega-3/.test(await manageText()), `Card: ${await manageText()}`);
    await page.getByTestId('alphi-manage-confirm').last().click();
    await settle(page, 1200);
    const done = await manageText();
    qa.expect(/Paused/.test(done) && /Undo \(1:5\d\)/.test(done), `Done: ${done}`);
    await page.getByTestId('alphi-manage-undo').last().click();
    await settle(page, 1200);
    qa.expect(/Undone/.test(await manageText()), `After Undo: ${await manageText()}`);
  });
  await qa.check('ALPHI-131', 'Delete a medicine from chat, then "undo" as a message', 'Delete card warns; "undo" puts it back', async () => {
    await send(page, 'delete omega 3', { wait: 1500 });
    qa.expect(/You can undo for 2 minutes/.test(await manageText()), `Card: ${await manageText()}`);
    await page.getByTestId('alphi-manage-confirm').last().click();
    await settle(page, 1200);
    qa.expect(/Deleted/.test(await manageText()), `Done: ${await manageText()}`);
    await send(page, 'undo', { wait: 1500 });
    const r = await replyTo(page, 'undo');
    qa.expect(/put it back/.test(r), `Reply: ${r}`);
  });
  await qa.check('ALPHI-132', 'Keep as is changes nothing', 'Cancel card for a visit; Keep as is', async () => {
    await send(page, 'cancel my appointment', { wait: 1500 });
    const which = page.getByText(/^Dr\. .+•/).last();
    if (await which.isVisible().catch(() => false)) {
      await which.click();
      await settle(page, 600);
    }
    qa.expect(/^Cancel Dr\./.test(await manageText()), `Card: ${await manageText()}`);
    await page.getByText('Keep as is', { exact: true }).last().click();
    await settle(page, 600);
    qa.expect(/Kept as is/.test(await manageText()), `After: ${await manageText()}`);
  });
  await qa.check('ALPHI-133', '"Open my medicines" opens the page', 'Chat closes on All Medicines', async () => {
    await send(page, 'open my medicines', { wait: 2000 });
    qa.expect(await page.getByText('All Medicines', { exact: true }).first().isVisible().catch(() => false), 'All Medicines not shown');
  });
});

// -------------------------------------------------------------------------------------------------
const TAB = { en: { home: 'Home', account: 'Account' }, hi: { home: 'होम', account: 'अकाउंट' }, mr: { home: 'होम', account: 'अकाउंट' } };
const PREFS = { en: 'Account & Preferences', hi: 'अकाउंट और प्रेफ़रेंस', mr: 'अकाउंट आणि प्रेफरन्सेस' };
const SETTINGS = { en: 'Settings', hi: 'सेटिंग्स', mr: 'सेटिंग्ज' };
const SELECT_LANG = { en: 'Select Language', hi: 'भाषा चुनें', mr: 'भाषा निवडा' };
const LANG_LABEL = { en: 'English', hi: 'हिन्दी (Hindi)', mr: 'मराठी (Marathi)' };

/** Account > Settings > Account & Preferences (opens in place) > Select Language. `from` / `to` are en, hi or mr. */
async function setLanguage(page, from, to) {
  const close = page.getByLabel(/^(Close|बंद करें|बंद करा)$/).filter({ visible: true });
  if (await close.count()) {
    await close.last().click();
    await settle(page, 500);
  }
  // force: an invisible layer over the header button catches a normal click on web
  await page.getByLabel(TAB[from].account, { exact: true }).filter({ visible: true }).last().click({ force: true });
  await settle(page, 800);
  if (!(await page.getByText(SELECT_LANG[from], { exact: true }).filter({ visible: true }).count())) {
    const prefs = page.getByRole('button', { name: PREFS[from], exact: true }).filter({ visible: true });
    if (!(await prefs.count())) await tap(page, SETTINGS[from]);
    await page.getByRole('button', { name: PREFS[from], exact: true }).filter({ visible: true }).first().click();
    await settle(page, 600);
  }
  await tap(page, SELECT_LANG[from], { nth: 'first' });
  await tap(page, LANG_LABEL[to]);
  await settle(page, 1500);
  // Account is a drawer over the app: close it before using the bottom bar
  const closeNow = page.getByLabel(/^(Close|बंद करें|बंद करा)$/).filter({ visible: true });
  if (await closeNow.count()) {
    await closeNow.last().click();
    await settle(page, 600);
  }
  await page.getByLabel(TAB[to].home, { exact: true }).filter({ visible: true }).last().click();
  await settle(page, 800);
}

/** English words of 3+ letters left in text that should be Hindi or Marathi (brand names allowed). */
function englishLeft(text) {
  // English kept on purpose in brackets after a translation ("गायनेकोलॉजिस्ट (Gynecologist)") is fine
  text = text.replace(/\([^)]*\)/g, '');
  const allowed = /^(AM|PM|Alphi|Dr|IVF|IUI|BP|mg|ml|kg|Mock|AI|dev|only|OK|Dolo|Paracetamol|folic|acid|iron|mehta|calcium)$/i;
  return [...new Set((text.match(/[A-Za-z]{3,}/g) || []).filter((w) => !allowed.test(w)))];
}

test('alphi: Hindi and Marathi', async ({ page }) => {
  const qa = newQA(page);
  await register(page, { name: 'Alphi Bhasha' });
  await reloadWithMock(page);
  await openChat(page);

  const H1 = 'आज पीरियड शुरू हुआ, जोड़ो';
  await qa.check('ALPHI-110', 'Hindi command in the English app: period', 'Period card for today', async () => {
    await send(page, H1);
    let r = await replyTo(page, H1);
    if (/How heavy is the flow\?/.test(r)) {
      await tap(page, 'Skip');
      r = await replyTo(page, H1);
    }
    qa.expect(/Period[^\n]*\n\s*Review Before Adding/.test(r) && r.includes(dmy(TODAY)), `Reply: ${r.slice(0, 300)}`);
    await tap(page, 'Cancel');
  });

  const H2 = 'आयरन की गोली सुबह खाली पेट जोड़ो';
  await qa.check('ALPHI-111', 'Hindi command: medicine morning, empty stomach', 'Medicine आयरन, Before Food, 8:00 AM', async () => {
    await send(page, H2);
    let r = await replyTo(page, H2);
    for (let i = 0; i < 4 && /quick questions/.test(r) && !/Review Before Adding/.test(r); i++) {
      await tap(page, 'Skip');
      r = await replyTo(page, H2);
    }
    qa.expect(/आयरन/.test(r) && /Before Food/.test(r) && /08:00 AM|8:00 AM/.test(r), `Card: ${r.slice(0, 300)}`);
    await tap(page, 'Cancel');
  });

  const M1 = 'नोंद करा डोकेदुखी आहे';
  await qa.check('ALPHI-112', 'Marathi command: note', 'Note card with "डोकेदुखी"', async () => {
    await send(page, M1);
    const t = await chatText(page);
    // The module name sits just above "Review Before Adding"
    const r = t.slice(Math.max(0, t.lastIndexOf('Review Before Adding') - 40));
    qa.expect(/My\sNotes[^\n]*\n\s*Review Before Adding/.test(r) && /डोकेदुखी/.test(r), `Reply: ${r.slice(0, 300)}`);
    const content = r.split('\n').map((x) => x.trim()).filter(Boolean)[2] || '';
    await tap(page, 'Cancel');
    // English "add a note: X" keeps only X; the Marathi command word should go the same way
    qa.expect(!/नोंद करा/.test(content), `Note text kept the command word: "${content}"`);
  });

  await qa.check('ALPHI-113', 'Hindi question is not a save card', '"मेरी दवा कब लेनी है" gets a reply, no card', async () => {
    const q = 'मेरी दवा कब लेनी है';
    await send(page, q, { wait: 2000 });
    const r = await replyTo(page, q);
    qa.expect(!/Review Before Adding/.test(r), `Card shown: ${r.slice(0, 200)}`);
  });

  await qa.check('ALPHI-114', 'App in Hindi: chat header, greeting, prompts, placeholder', 'All chat text in Hindi', async () => {
    await setLanguage(page, 'en', 'hi');
    await page.getByLabel('अल्फी, आपकी केयर असिस्टेंट', { exact: true }).first().click();
    await settle(page, 1000);
    // New chat for a clean screen
    const nc = page.getByLabel('नई चैट', { exact: true }).filter({ visible: true });
    if (await nc.count()) await nc.last().click();
    await settle(page, 600);
    const all = await screenText(page);
    const t = all.slice(all.lastIndexOf('अल्फी'));
    const ph = await page.locator('textarea').filter({ visible: true }).last().getAttribute('placeholder');
    const eng = englishLeft(t + ' ' + ph);
    qa.expect(!eng.length, `English left: ${eng.join(', ')}`);
    return t.replace(/\s+/g, ' ').slice(0, 160);
  });

  const H3 = 'add appointment with dr mehta tomorrow at 11 am';
  await qa.check('ALPHI-115', 'App in Hindi: save card labels translated', 'Card title, labels, buttons in Hindi', async () => {
    const box = page.locator('textarea').filter({ visible: true }).last();
    await box.fill(H3);
    await page.getByLabel('सेंड', { exact: true }).last().click();
    await settle(page, 1000);
    const all = await screenText(page);
    const r = all.slice(all.lastIndexOf(H3) + H3.length);
    const eng = englishLeft(r.split('अल्फी डॉक्टर नहीं')[0]);
    qa.expect(!eng.length, `English left on the card: ${eng.join(', ')}`);
    const l = await cardLayout(page);
    qa.expect(l && !l.overflow.length && !l.wrapped.length, `Layout ${JSON.stringify(l)}`);
    return r.replace(/\s+/g, ' ').slice(0, 200);
  });

  await qa.check('ALPHI-116', 'App in Hindi: question card translated', 'Question, choices, Other/Skip/Cancel in Hindi', async () => {
    const q = 'add calcium daily';
    const box = page.locator('textarea').filter({ visible: true }).last();
    await box.fill(q);
    await page.getByLabel('सेंड', { exact: true }).last().click();
    await settle(page, 1000);
    const all = await screenText(page);
    const r = all.slice(all.lastIndexOf(q) + q.length).split('अल्फी डॉक्टर नहीं')[0];
    const eng = englishLeft(r.replace(/calcium/gi, ''));
    qa.expect(!eng.length, `English left: ${eng.join(', ')}`);
    return r.replace(/\s+/g, ' ').slice(0, 200);
  });

  await qa.check('ALPHI-117', 'App in Marathi: chat and cards translated', 'Header, greeting and card in Marathi', async () => {
    await setLanguage(page, 'hi', 'mr');
    await page.getByLabel('अल्फी, तुमची केअर असिस्टंट', { exact: true }).filter({ visible: true }).first().click();
    await settle(page, 1000);
    const nc = page.getByLabel('नवीन चॅट', { exact: true }).filter({ visible: true });
    if (await nc.count()) await nc.last().click();
    await settle(page, 600);
    const q = 'log bp 120/80 and weight 62 kg';
    const box = page.locator('textarea').filter({ visible: true }).last();
    await box.fill(q);
    await page.getByLabel('सेंड', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 1000);
    const all = await screenText(page);
    const r = all.slice(all.lastIndexOf('अल्फी'));
    const eng = englishLeft(r.replace(q, ''));
    qa.expect(!eng.length, `English left: ${eng.join(', ')}`);
    return r.replace(/\s+/g, ' ').slice(0, 200);
  });

  await qa.check('ALPHI-118', 'Back to English', 'Chat in English again', async () => {
    await setLanguage(page, 'mr', 'en');
    await openChat(page);
    const t = await chatText(page);
    qa.expect(/Alphi is not a doctor/.test(t), `Chat: ${t.slice(0, 120)}`);
  });
});
