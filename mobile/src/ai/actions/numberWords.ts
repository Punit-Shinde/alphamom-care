/**
 * Numbers as people say or type them in English, Hindi and Marathi, turned into digits so the
 * parsers read one form only: "दो हफ्ते" and "do hafte" become "2 हफ्ते" / "2 hafte",
 * "१५ दिन" becomes "15 दिन". Pure, so tests run it without the app.
 */

/** Devanagari digits ०-९ to 0-9 (speech-to-text in Hindi often writes them). */
export function latinDigits(text: string): string {
  return text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
}

// Word → value. Romanised Hindi/Marathi words that are also English words ("do", "das", "nau")
// are only read as numbers right before a unit, never on their own.
const WORDS: Record<string, number> = {
  // English
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fourteen: 14, fifteen: 15, twenty: 20, thirty: 30, forty: 40, sixty: 60, ninety: 90,
  // Hindi, typed in Roman letters
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, panch: 5, paanch: 5, chhe: 6, che: 6, chah: 6, saat: 7, sat: 7,
  aath: 8, aat: 8, nau: 9, das: 10, gyarah: 11, barah: 12, pandrah: 15, pandra: 15, bees: 20, bis: 20, tees: 30, tis: 30,
  // Marathi, typed in Roman letters
  don: 2, pach: 5, saha: 6, daha: 10, pandhra: 15, vees: 20,
  // Hindi (Devanagari)
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'छे': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  'ग्यारह': 11, 'बारह': 12, 'पंद्रह': 15, 'पन्द्रह': 15, 'बीस': 20, 'तीस': 30, 'चालीस': 40, 'साठ': 60, 'नब्बे': 90,
  // Marathi (Devanagari)
  'दोन': 2, 'पाच': 5, 'सहा': 6, 'नऊ': 9, 'दहा': 10, 'अकरा': 11, 'बारा': 12, 'पंधरा': 15, 'वीस': 20, 'चाळीस': 40,
};

/** Words that make the number before them a count: days, weeks, months, times, tablets, hours. */
const UNITS =
  'days?|d|weeks?|wks?|months?|times?|hours?|hrs?|tablets?|tabs?|capsules?|caps?|pills?|glass(?:es)?|' +
  'din|dino|divas|diwas|hafte|hafta|hafton|saptah|mahine|mahina|mahino|baar|bar|vela|veli|goli|goliyan|golya|' +
  'दिन|दिनों|दिवस|दिवसां|हफ्ते|हफ्ता|हफ़्ते|हफ़्ता|हफ्तों|सप्ताह|आठवडे|आठवडा|आठवड्या|महीने|महीना|महीनों|महिने|महिना|महिन्या|' +
  'बार|वेळा|वेळ|घंटे|तास|गोली|गोलियां|गोलियाँ|गोळी|गोळ्या|गिलास|ग्लास';

const WORD_ALT = Object.keys(WORDS)
  .map((w) => w.trim())
  .sort((a, b) => b.length - a.length)
  .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|');

// Devanagari letters are not \w, so the word edges are written out instead of \b
const EDGE_BEFORE = '(^|[^A-Za-z\\u0900-\\u097F])';
const NUMBER_BEFORE_UNIT = new RegExp(`${EDGE_BEFORE}(${WORD_ALT})(\\s+)(?=(?:${UNITS})(?![A-Za-z\\u0900-\\u097F]))`, 'gi');

/** Number words right before a unit become digits; Devanagari digits become 0-9. */
export function normalizeNumbers(text: string): string {
  return latinDigits(text).replace(NUMBER_BEFORE_UNIT, (_m, pre: string, word: string, gap: string) => {
    const v = WORDS[word.toLowerCase()] ?? WORDS[word];
    return v === undefined ? `${pre}${word}${gap}` : `${pre}${v}${gap}`;
  });
}

const DAY_UNIT = 'days?|d|din|dino|divas|diwas|दिन|दिनों|दिवस|दिवसां';
const WEEK_UNIT = 'weeks?|wks?|hafte|hafta|hafton|saptah|हफ्ते|हफ्ता|हफ़्ते|हफ़्ता|हफ्तों|सप्ताह|आठवडे|आठवडा|आठवड्या';
const MONTH_UNIT = 'months?|mahine|mahina|mahino|महीने|महीना|महीनों|महिने|महिना|महिन्या';
const UNIT_END = '(?![a-z\\u0900-\\u097F])';

/**
 * Words that say when a course starts or how often a dose comes, not how long it lasts:
 * "starting in 3 days", "after 2 days", "3 din baad", "every 2 days", "एक दिन छोड़कर".
 * Taken out before the course length is read.
 */
export const NOT_COURSE_RE = new RegExp(
  [
    `\\b(?:starting|start|beginning|begin|from)\\s+(?:in|after)\\s+\\d{1,3}\\s*(?:${DAY_UNIT}|${WEEK_UNIT})${UNIT_END}`,
    `\\b(?:in|after)\\s+\\d{1,3}\\s*(?:${DAY_UNIT}|${WEEK_UNIT})${UNIT_END}`,
    `\\d{1,3}\\s*(?:${DAY_UNIT})\\s*(?:baad|bad|बाद|नंतर|ago|pehle|pahle|पहले|आधी)${UNIT_END}`,
    `\\d{1,3}\\s*(?:दिवसांनी|दिवसानंतर)`,
    `\\bevery\\s+\\d{1,3}\\s*(?:${DAY_UNIT}|${WEEK_UNIT})${UNIT_END}`,
    `(?:\\bhar|हर)\\s+\\d{1,3}\\s*(?:${DAY_UNIT})${UNIT_END}`,
    `\\d{1,3}\\s*(?:${DAY_UNIT})\\s*(?:chhod\\w*|chod\\w*|छोड़\\S*|छोड\\S*|आड)`,
  ].join('|'),
  'gi'
);

/**
 * "15 दिन", "2 hafte", "1 महिना": a course length in days, in any of the three languages.
 * A length marked as one ("for 2 weeks", "x 5 days", "15 दिन तक") wins over a bare one, and a
 * start ("starting in 3 days") or a gap between doses ("every 2 days") is never a length.
 */
export function durationDays(text: string): number | null {
  // "for a week", "for a month": one, but never the "a" of "twice a day"
  const low = normalizeNumbers(text)
    .toLowerCase()
    .replace(/\bfor an? (day|week|month)\b/g, 'for 1 $1')
    .replace(NOT_COURSE_RE, ' ');
  const units: [string, number][] = [
    [DAY_UNIT, 1],
    [WEEK_UNIT, 7],
    [MONTH_UNIT, 30],
  ];
  // Marked: "for 8 weeks", "x 5 days", "15 दिन तक", "2 आठवडे पर्यंत", "10 din ke liye"
  for (const [unit, mult] of units) {
    const m =
      low.match(new RegExp(`(?:\\bfor|\\bx|×)\\s*(\\d{1,3})\\s*(?:${unit})${UNIT_END}`)) ??
      low.match(new RegExp(`(\\d{1,3})\\s*(?:${unit})\\s*(?:tak|तक|पर्यंत|साठी|ke liye|के लिए)`));
    if (m) return Number(m[1]) * mult;
  }
  for (const [unit, mult] of units) {
    const m = low.match(new RegExp(`(\\d{1,3})\\s*(?:${unit})${UNIT_END}`));
    if (m) return Number(m[1]) * mult;
  }
  return null;
}
