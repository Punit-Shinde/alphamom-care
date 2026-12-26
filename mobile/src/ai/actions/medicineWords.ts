import type { MedicineDraftData } from './draftTypes';

/**
 * Medicine details said in words, in English, Hindi and Marathi: how often when it is not every
 * day ("once a week", "एक दिन छोड़कर", "दिवसाआड"), and how much per dose ("2 tablets", "half
 * tablet", "आधी गोळी", "5 ml"). Text here has already been through normalizeNumbers, so "एक"
 * before "दिन" or "बार" is "1". Pure, so tests run it.
 */

export type MedFrequency = MedicineDraftData['frequencyType'];
export const DAILY_FREQS: MedFrequency[] = ['once_daily', 'twice_daily', 'three_times_daily'];
export const isDaily = (f: MedFrequency) => DAILY_FREQS.includes(f);

const WEEKDAY = '(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)';

const WEEKLY_RE = new RegExp(
  [
    '\\b(?:once|1\\s*times?|one\\s+time)\\s+(?:a|per|every|in\\s+a)\\s+(?:week|wk)\\b',
    '\\bonce\\s+weekly\\b',
    '\\bweekly\\b',
    '\\b(?:every|each)\\s+week\\b',
    `\\b(?:every|each)\\s+${WEEKDAY}\\b`,
    '\\bhafte\\s+(?:me|mein|main)\\s+(?:ek|1)\\s+(?:baar|bar)\\b',
    '(?:हफ्ते|हफ़्ते|सप्ताह)\\s+में\\s+(?:एक|1)\\s+(?:बार|दिन)',
    '(?:हर|प्रत्येक)\\s+(?:हफ्ते|हफ़्ते|सप्ताह|आठवड्याला|आठवड्यात)',
    'आठवड्यातून\\s+(?:एकदा|1\\s*(?:वेळा|वेळ|दिवस))',
    'आठवड्याला\\s+एकदा',
  ].join('|'),
  'i'
);

const ALTERNATE_RE = new RegExp(
  [
    '\\b(?:on\\s+)?alternate\\s+days?\\b',
    '\\bevery\\s+(?:alternate|other|second|2nd)\\s+day\\b',
    '\\bevery\\s+2\\s*days?\\b',
    '\\b(?:ek\\s+|1\\s+)?din\\s+(?:chhod|chod)\\s*(?:kar|ke|kr)\\b',
    '(?:एक\\s+|1\\s+)?दिन\\s+(?:छोड़|छोड)\\s*(?:कर|के)',
    '(?:एक\\s+|1\\s+)?दिवसा\\s*आड',
    '(?:एक\\s+|1\\s+)?दिवस\\s+आड',
  ].join('|'),
  'i'
);

const MONTHLY_RE =
  /\b(?:once|1\s*times?)\s+(?:a|per|every|in\s+a)\s+month\b|\bmonthly\b|\b(?:every|each)\s+month\b|(?:महीने|महिने)\s+में\s+(?:एक|1)\s+बार|महिन्यातून\s+एकदा|(?:हर|प्रत्येक)\s+(?:महीने|महिन्याला)/i;

/** "every 3 days", "har 10 din", "every 2 weeks" */
const EVERY_N_RE = /\bevery\s+(\d{1,2})\s*(days?|weeks?)\b|(?:\bhar|हर)\s+(\d{1,2})\s*(?:din|दिन)(?![a-z\u0900-\u097F])/i;

/** Several days a week, which needs her to pick the days: asked, never saved as daily. */
const SOME_DAYS_A_WEEK_RE =
  /\b(?:twice|thrice|[2-6]\s*times?|two\s+times|three\s+times)\s+(?:a|per|every|in\s+a)\s+week\b|\bhafte\s+(?:me|mein|main)\s+[2-6]\s+(?:baar|bar)\b|(?:हफ्ते|हफ़्ते|सप्ताह)\s+में\s+[2-6]\s+(?:बार|दिन)|आठवड्यातून\s+(?:दोनदा|तीनदा|[2-6]\s*(?:वेळा|वेळ|दिवस))/i;

export interface SpacedSchedule {
  frequencyType: MedFrequency;
  intervalDays?: number;
}

/**
 * How often, when it is not every day. 'ask' when it said something the card cannot hold
 * without her choice ("twice a week": which days). null when nothing like that is said.
 */
export function spacedSchedule(text: string): SpacedSchedule | 'ask' | null {
  const low = text.toLowerCase();
  if (SOME_DAYS_A_WEEK_RE.test(low)) return 'ask';
  if (ALTERNATE_RE.test(low)) return { frequencyType: 'alternate_days' };
  const every = low.match(EVERY_N_RE);
  if (every) {
    const n = Number(every[1] ?? every[3]) * (every[2] && /^week/.test(every[2]) ? 7 : 1);
    if (n === 1) return null;
    if (n === 2) return { frequencyType: 'alternate_days' };
    if (n === 7) return { frequencyType: 'once_a_week' };
    if (n >= 3 && n <= 60) return { frequencyType: 'custom_alternate_day_interval', intervalDays: n };
    return 'ask';
  }
  if (WEEKLY_RE.test(low)) return { frequencyType: 'once_a_week' };
  if (MONTHLY_RE.test(low)) return { frequencyType: 'once_a_month' };
  return null;
}

/** Takes the how-often words out, so they never end up in the medicine's name. */
export function stripScheduleWords(text: string): string {
  let out = text;
  for (const re of [SOME_DAYS_A_WEEK_RE, ALTERNATE_RE, EVERY_N_RE, WEEKLY_RE, MONTHLY_RE]) {
    out = out.replace(new RegExp(re.source, 'gi'), ' ');
  }
  return out;
}

// ---------------------------------------------------------------------------------------
// How much per dose
// ---------------------------------------------------------------------------------------

const HALF = 'half|adha|aadha|adhi|aadhi|ardha|ardhi|आधा|आधी|अर्धा|अर्धी|अर्ध';
const ONE_AND_HALF = 'dedh|डेढ़|डेढ|दीड';
const AMOUNT = `(\\d+(?:\\.\\d+)?(?:\\s*\\/\\s*\\d+)?|½|¼|${HALF}|${ONE_AND_HALF})`;
const COUNT_UNIT =
  'tablets?|tabs?|capsules?|caps?|pills?|goli|goliyan|golya|sachets?|drops?|गोली|गोलियां|गोलियाँ|गोळी|गोळ्या|टैबलेट|टॅबलेट|टेबलेट|कैप्सूल|कॅप्सूल|बूंद|बूँद|थेंब';
const NOT_LETTER = '(?![a-z\\u0900-\\u097F])';
const COUNT_RE = new RegExp(`(?<![\\d./])${AMOUNT}\\s*(?:(?:a|an|of\\s+a)\\s+)?(?:${COUNT_UNIT})${NOT_LETTER}`, 'i');
// "5 ml", but not the "5 ml" of a strength written "120 mg/5 ml"
const ML_RE = /(?<![\d.]|\/\s*)(\d+(?:\.\d+)?)\s*(?:ml|मिली|एमएल)(?![a-z\u0900-\u097F])/i;

/** "1/2", "half", "डेढ़" as a number; null when it is not one. */
function amountValue(raw: string): number | null {
  const s = raw.toLowerCase().replace(/\s+/g, '');
  if (new RegExp(`^(?:${HALF})$`).test(s) || s === '½') return 0.5;
  if (new RegExp(`^(?:${ONE_AND_HALF})$`).test(s)) return 1.5;
  if (s === '¼') return 0.25;
  const frac = s.match(/^(\d+)\/(\d+)$/);
  if (frac) return Number(frac[2]) ? Number(frac[1]) / Number(frac[2]) : null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Liquids are measured in ml per dose, so "5 ml" on them is the dose, not the strength. */
export const isLiquidForm = (form: MedicineDraftData['form']) => form === 'Syrup' || form === 'Drops' || form === 'Injection';

export interface DoseAmount {
  value: string;
  /** 'ml' for a measured liquid; empty means the form's own unit (tablets, capsules). */
  unit: '' | 'ml';
  /** The words it was read from, so they can be taken out of the name. */
  words: string;
}

/**
 * How much per dose: "2 tablets" = 2, "half tablet" / "1/2 tablet" / "आधी गोळी" = 0.5, and
 * "5 ml" of a syrup = 5 ml. Counts above 5 tablets or 60 ml are a pack size on a bill, not a
 * dose, and are not read. null when nothing is said.
 */
export function doseAmount(text: string, form: MedicineDraftData['form']): DoseAmount | null {
  const count = text.match(COUNT_RE);
  if (count) {
    const v = amountValue(count[1]);
    if (v !== null && v > 0 && v <= 5) return { value: String(v), unit: '', words: count[0] };
  }
  if (isLiquidForm(form)) {
    const ml = text.match(ML_RE);
    if (ml) {
      const v = Number(ml[1]);
      if (v > 0 && v <= 60) return { value: String(v), unit: 'ml', words: ml[0] };
    }
  }
  return null;
}

/** Owner words that mean her child: "my son", "बेटी", "मुलासाठी". Not "baby" or "बाळ": while pregnant
 * that is often the unborn baby, and her own supplement must not move to an older child. */
export const CHILD_WORD_RE =
  /\b(?:son|daughter|child|kid|beta|bete|beti|bachcha|bachche|bacha|bachi|mulga|mulgi|mulasathi|mulisathi|bal|bala)\b|बेटा|बेटे|बेटी|बच्चा|बच्चे|बच्ची|मुलगा|मुलगी|मुलासाठी|मुलीसाठी|मुलाला|मुलीला/i;

/** The words of "for my son", "mere bete ke liye", "माझ्या मुलासाठी", taken out of a medicine name. */
export const CHILD_PHRASE_RE =
  /(?:\b(?:for|to)\s+)?(?:\b(?:my|our|mere|meri|mera|majha|majhi|majhya)\s+)?(?:\b(?:son|daughter|child|kid|beta|bete|beti|bachcha|bachche|bacha|bachi|mulga|mulgi|mulasathi|mulisathi|bal|bala)\b(?:'s)?(?:\s+(?:ke liye|ko|ka|ki|sathi))?)|(?:(?:मेरे|मेरी|मेरा|माझ्या|माझी|माझा)\s+)?(?:बेटा|बेटे|बेटी|बच्चा|बच्चे|बच्ची|मुलगा|मुलगी|मुलासाठी|मुलीसाठी|मुलाला|मुलीला)(?:\s*(?:के लिए|को|का|की|साठी))?/gi;
