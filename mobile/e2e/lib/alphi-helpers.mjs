// Helpers for the Alphi chat specs. The web build has no on-device model, so the chat is driven
// through the dev-only mock engine (?mockai=1). Save cards, questions, clarify and redirect cards
// are built by the app's parser before any model runs, so they behave as on the phone.
import { BASE_URL, dismissTour, settle } from './qa.mjs';

export const MOCK_URL = `${BASE_URL}/?mockai=1`;
export const PLACEHOLDER = 'Ask about cycles, medicines, visits…';
export const BOT_LABEL = 'Alphi, your care assistant';
/** The chat header's subtitle: "Not available here" where the model cannot run (web without ?mockai=1). */
const SUBTITLE = /^(Runs fully on your phone|Not available here|Quick mode on this phone)$/;

/** Reloads the app with the mock engine on. The account stays signed in (browser storage). */
export async function reloadWithMock(page) {
  await page.goto(MOCK_URL);
  await page.getByLabel('Notifications', { exact: false }).first().waitFor({ timeout: 120_000 });
  await settle(page, 1500);
  await dismissTour(page);
}

/** Opens the chat from the header robot. */
export async function openChat(page) {
  await page.getByLabel(BOT_LABEL, { exact: true }).filter({ visible: true }).first().click();
  await page.getByText(SUBTITLE).filter({ visible: true }).first().waitFor({ timeout: 10_000 });
  await settle(page, 600);
}

export async function closeChat(page) {
  await page.getByLabel('Close', { exact: true }).filter({ visible: true }).last().click();
  await settle(page, 600);
}

export async function isChatOpen(page) {
  return (await page.getByText(SUBTITLE).filter({ visible: true }).count()) > 0;
}

export function chatBox(page) {
  return page.getByPlaceholder(PLACEHOLDER).filter({ visible: true }).last();
}

/** Types a message and presses the Send button. */
export async function send(page, text, { wait = 1000 } = {}) {
  const box = chatBox(page);
  await box.click();
  await box.fill(text);
  await page.getByLabel('Send', { exact: true }).filter({ visible: true }).last().click();
  await settle(page, wait);
}

/** Everything shown in the open chat sheet, below its header. */
export async function chatText(page) {
  const all = await page.evaluate(() => document.body.innerText);
  for (const sub of ['Runs fully on your phone', 'Not available here', 'Quick mode on this phone']) {
    const i = all.lastIndexOf(sub);
    if (i >= 0) return all.slice(i + sub.length);
  }
  return '';
}

/** What the chat shows after the last time `msg` appears (the reply and its cards). */
export async function replyTo(page, msg) {
  const t = await chatText(page);
  const i = t.lastIndexOf(msg);
  const out = i >= 0 ? t.slice(i + msg.length) : t;
  return out.split('Alphi is not a doctor.')[0];
}

/** Picks a typed answer for the question card on top: Other… then the text, then Done. */
export async function answerOther(page, text) {
  // A question with no choices opens its answer box straight away (no Other… button)
  let input = page.getByPlaceholder(/^(Type your answer|Type to find it)$/).filter({ visible: true });
  if (!(await input.count())) {
    await page.getByText('Other…', { exact: true }).filter({ visible: true }).last().click();
    await settle(page, 300);
  }
  input = page.getByPlaceholder(/^(Type your answer|Type to find it)$/).filter({ visible: true }).last();
  await input.fill(text);
  await page.getByText('Done', { exact: true }).filter({ visible: true }).last().click();
  await settle(page, 600);
}

/** The newest multi-line box on a card (the chat's own box is excluded). */
export function cardTextarea(page) {
  return page.locator(`textarea:not([placeholder="${PLACEHOLDER}"])`).filter({ visible: true }).last();
}

/** The input inside the newest card with this placeholder. */
export function cardInput(page, placeholder) {
  return page.getByPlaceholder(placeholder, { exact: true }).filter({ visible: true }).last();
}

/**
 * Layout of the newest save / question / redirect card: its size against the message list,
 * any child sticking out of it, and buttons whose label broke onto two lines.
 */
export async function cardLayout(page) {
  return page.evaluate(() => {
    const isCard = (el) => {
      const s = getComputedStyle(el);
      return parseFloat(s.borderTopWidth) >= 1 && parseFloat(s.paddingTop) === 12 && parseFloat(s.paddingLeft) === 12 && s.backgroundColor === 'rgb(255, 255, 255)' && parseFloat(s.borderTopLeftRadius) >= 8;
    };
    const cards = [...document.querySelectorAll('div')].filter((d) => d.offsetParent && isCard(d));
    const card = cards[cards.length - 1];
    if (!card) return null;
    const cr = card.getBoundingClientRect();
    const bubble = card.parentElement;
    const br = bubble.getBoundingClientRect();
    const list = bubble.parentElement;
    const lr = list.getBoundingClientRect();
    const ls = getComputedStyle(list);
    const listInner = lr.width - parseFloat(ls.paddingLeft) - parseFloat(ls.paddingRight);
    const overflow = [];
    for (const el of card.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.right > cr.right + 1 || r.left < cr.left - 1) overflow.push(`${(el.innerText || el.tagName).slice(0, 30)} (${Math.round(r.left)}-${Math.round(r.right)})`);
    }
    // Buttons: touchables with a single text child; a label wider than one line wraps (taller than ~20px)
    const wrapped = [];
    for (const el of card.querySelectorAll('[role="button"]')) {
      const txt = [...el.querySelectorAll('div[dir="auto"]')].filter((t) => t.innerText.trim());
      for (const t of txt) {
        const lh = parseFloat(getComputedStyle(t).lineHeight) || parseFloat(getComputedStyle(t).fontSize) * 1.4;
        if (t.getBoundingClientRect().height > lh * 1.6) wrapped.push(t.innerText.slice(0, 30));
      }
    }
    return {
      cardWidth: Math.round(cr.width),
      bubbleWidth: Math.round(br.width),
      listInner: Math.round(listInner),
      ratio: br.width / listInner,
      overflow: overflow.slice(0, 5),
      wrapped,
    };
  });
}

/** Width of the newest user bubble and bot bubble against the message list. */
export async function bubbleWidths(page) {
  return page.evaluate(() => {
    const divs = [...document.querySelectorAll('div')].filter((d) => d.offsetParent);
    const isBot = (d) => getComputedStyle(d).borderBottomLeftRadius === '4px' && getComputedStyle(d).borderTopLeftRadius === '16px';
    const users = divs.filter((d) => getComputedStyle(d).borderBottomRightRadius === '4px' && getComputedStyle(d).borderTopRightRadius === '16px');
    const bots = divs.filter(isBot);
    const u = users[users.length - 1];
    const b = bots[bots.length - 1];
    const list = (u || b)?.parentElement;
    if (!list) return null;
    const lr = list.getBoundingClientRect();
    const ls = getComputedStyle(list);
    const inner = lr.width - parseFloat(ls.paddingLeft) - parseFloat(ls.paddingRight);
    return {
      listInner: Math.round(inner),
      user: u ? Math.round(u.getBoundingClientRect().width) : null,
      bot: b ? Math.round(b.getBoundingClientRect().width) : null,
      userRatio: u ? u.getBoundingClientRect().width / inner : null,
      botRatio: b ? b.getBoundingClientRect().width / inner : null,
      userOverflow: u ? u.scrollWidth > u.clientWidth + 1 : null,
    };
  });
}

/** The open chat sheet (smallest box holding the header and the message box), for scoped lookups. */
export function sheet(page) {
  return page
    .locator('div')
    .filter({ has: page.getByText(SUBTITLE) })
    .filter({ has: page.getByPlaceholder(PLACEHOLDER) })
    .last();
}
