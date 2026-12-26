/**
 * One medicine from a line of text: name, strength, form, dose amount, times, food, course
 * length. Used for typed and spoken requests and for each row of a scanned prescription.
 */
import { addDays } from '@shared/dateUtils';
import { durationDays, NOT_COURSE_RE } from './numberWords';
import { doseAmount, isDaily, isLiquidForm, spacedSchedule, stripScheduleWords } from './medicineWords';
import { extractDate, pad } from './dateParse';
import { nextDraftId, POLITE } from './draftCommon';
import type { DraftAsk, MedicineDraftData, PendingDraft } from './draftTypes';

function detectForm(line: string): MedicineDraftData['form'] {
  const low = line.toLowerCase();
  if (/\b(tab|tablet|tablets)\b|टैबलेट|टॅबलेट|गोली|गोळी/.test(low)) return 'Tablet';
  if (/\b(cap|capsule|capsules)\b|कैप्सूल|कॅप्सूल/.test(low)) return 'Capsule';
  if (/\b(syp|syrup|liquid|susp)\b|सिरप/.test(low)) return 'Syrup';
  if (/\b(inj|injection|shot)\b|इंजेक्शन/.test(low)) return 'Injection';
  if (/\b(drop|drops)\b/.test(low)) return 'Drops';
  if (/\b(powder)\b/.test(low)) return 'Powder';
  if (/\b(sachet)\b/.test(low)) return 'Sachet';
  return 'Tablet';
}

function defaultUnitForForm(form: MedicineDraftData['form']): string {
  switch (form) {
    case 'Tablet':
      return 'Tablet';
    case 'Capsule':
      return 'Capsules';
    case 'Syrup':
      return 'ml';
    case 'Injection':
      return 'Injections';
    case 'Drops':
      return 'Drops';
    case 'Sachet':
      return 'Sachets';
    default:
      return form;
  }
}

export function detectFood(line: string): MedicineDraftData['foodInstruction'] {
  const low = line.toLowerCase();
  if (/before\s+(food|meal|meals|breakfast|lunch|dinner)|khane\s+se\s+pehle|empty\s+stomach|khali\s+pet|खाने से पहले|खाली पेट|जेवणापूर्वी|जेवणाआधी|उपाशीपोटी|रिकाम्या पोटी/.test(low)) {
    return 'before_food';
  }
  if (/after\s+(food|meal|meals|breakfast|lunch|dinner)|khane\s+ke\s+baad|khana\s+khane\s+ke\s+baad|खाने के बाद|खाना खाने के बाद|जेवणानंतर|जेवणा नंतर|जेवल्यानंतर/.test(low)) {
    return 'after_food';
  }
  return 'no_instruction';
}

/** Usual reminder time for each time of day the message names. */
const SLOT_TIMES: { time: string; re: RegExp }[] = [
  { time: '08:00', re: /\b(morning|breakfast|subah|savere)\b|सुबह|सवेरे|सकाळी|नाश्त/ },
  { time: '14:00', re: /\b(afternoon|lunch|dopahar|dupar)\b|दोपहर|दुपारी/ },
  { time: '18:00', re: /\b(evening|shaam|sham)\b|शाम|संध्याकाळी/ },
  { time: '21:00', re: /\b(night|bedtime|bed time|dinner|raat|hs)\b|रात|रात्री/ },
];

export function slotTimes(line: string): string[] {
  const low = line.toLowerCase();
  // Prescription pattern: 1-0-1 = morning, afternoon, night
  const pattern = low.match(/\b([01])-([01])-([01])\b/);
  if (pattern) {
    return [pattern[1] === '1' ? '08:00' : '', pattern[2] === '1' ? '14:00' : '', pattern[3] === '1' ? '21:00' : ''].filter(Boolean);
  }
  return SLOT_TIMES.filter((s) => s.re.test(low)).map((s) => s.time);
}

/** Default times for a frequency when the message names none. Once a day (or less) is left for the user to pick. */
export function defaultTimesForFrequency(freq: MedicineDraftData['frequencyType']): string[] {
  if (freq === 'twice_daily') return ['08:00', '21:00'];
  if (freq === 'three_times_daily') return ['08:00', '14:00', '21:00'];
  return [];
}

export function detectFrequency(line: string): MedicineDraftData['frequencyType'] {
  // "once a week", "alternate days", "एक दिन छोड़कर", "दिवसाआड": not every day
  const spaced = spacedSchedule(line);
  if (spaced && spaced !== 'ask') return spaced.frequencyType;
  const low = line.toLowerCase();
  if (/\b(tds|tid|three\s*times|3\s*times|thrice|1-1-1|teen\s*baar|3\s*baar)\b|तीन बार|3 बार|तीन वेळा|3 वेळा|तीनदा/.test(low)) return 'three_times_daily';
  if (/\b(bd|bid|twice|two\s*times|2\s*times|1-0-1|1-1-0|0-1-1|do\s*baar|2\s*baar)\b|दो बार|2 बार|दोन वेळा|2 वेळा|दोनदा/.test(low)) return 'twice_daily';
  // Two or three times of day named ("morning and night") also set the frequency
  const slots = slotTimes(line).length;
  if (slots >= 3) return 'three_times_daily';
  if (slots === 2) return 'twice_daily';
  return 'once_daily';
}

export function extractExplicitTimes(text: string): string[] {
  const matches: string[] = [];
  const re = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?(?![\d/])/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const rawH = Number(m[1]);
    const min = m[2] ? Number(m[2]) : 0;
    const ampm = m[3]?.toLowerCase().replace(/\./g, '');
    if (!m[2] && !ampm) continue; // avoid matching plain numbers like "5 mg" or "30 days"
    if (min < 0 || min > 59 || rawH > 23 || (ampm && (rawH < 1 || rawH > 12))) continue;
    let h = rawH;
    if (ampm === 'pm' && h < 12) h += 12;
    if (ampm === 'am' && h === 12) h = 0;
    matches.push(`${pad(h)}:${pad(min)}`);
  }
  // Hindi and Marathi clock times: "raat 8 baje", "सुबह 9 बजे", "रात्री 10 वाजता". The time-of-day
  // word decides morning or evening; without one, 7 to 11 is morning and 1 to 6 is afternoon.
  const said =
    /(?:(subah|savere|sakali|dopahar|dupari|shaam|sham|sandhyakali|raat|ratri|सुबह|सवेरे|सकाळी|दोपहर|दुपारी|शाम|संध्याकाळी|रात्री|रात)\s*(?:ko\s+|को\s+)?)?(\d{1,2})(?::(\d{2}))?\s*(?:baje|bje|बजे|वाजता|वाजे)/gi;
  while ((m = said.exec(text)) !== null) {
    const part = (m[1] ?? '').toLowerCase();
    let h = Number(m[2]);
    const min = m[3] ? Number(m[3]) : 0;
    if (h < 1 || h > 12 || min > 59) continue;
    const morning = /subah|savere|sakali|सुबह|सवेरे|सकाळी/.test(part);
    const afternoon = /dopahar|dupari|दोपहर|दुपारी/.test(part);
    const evening = /shaam|sham|sandhyakali|शाम|संध्याकाळी/.test(part);
    const night = /raat|ratri|रात/.test(part);
    if (morning) h = h === 12 ? 0 : h;
    else if (afternoon) h = h <= 5 ? h + 12 : h;
    else if (evening) h = h < 12 ? h + 12 : h;
    else if (night) h = h >= 6 && h < 12 ? h + 12 : h === 12 ? 0 : h;
    else h = h <= 6 ? h + 12 : h;
    matches.push(`${pad(h)}:${pad(min)}`);
  }
  return [...new Set(matches)].sort();
}

function extractStrength(line: string, form?: MedicineDraftData['form']): { strength: string; strengthUnknown: boolean } {
  // "25/50/100 mg" is one strength series, read whole. On a syrup, drops or an injection "5 ml"
  // is how much per dose, not the strength.
  const m = isLiquidForm(form ?? 'Tablet')
    ? line.match(/(?<![\d.])(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)*)\s*(mg|mcg|g|gm|iu)\b/i)
    : line.match(/(?<![\d.])(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)*)\s*(mg|mcg|g|gm|ml|iu)\b/i);
  if (m) return { strength: `${m[1].replace(/\s+/g, '')} ${m[2].toLowerCase()}`.slice(0, 30), strengthUnknown: false };
  // Not read: leave it empty and editable. "Don't know" is only ever her own choice.
  return { strength: '', strengthUnknown: false };
}

const DEV_DROP = new Set([
  'की', 'का', 'के', 'को', 'ची', 'चा', 'चे', 'मेरी', 'मेरा', 'माझी', 'माझा', 'रोज़', 'रोज', 'रोज़ाना', 'दो', 'लो', 'करो', 'करा', 'करें', 'कर',
  'जोड़ो', 'जोडो', 'जोड़', 'जोड', 'जोड़ें', 'जोडा', 'लिखो', 'लिख', 'लिखें', 'लिहा', 'दर्ज', 'सेव', 'सेव्ह', 'ऐड', 'ॲड', 'नोट', 'नोंद', 'नोंदवा',
  'दवा', 'दवाई', 'गोली', 'गोलियां', 'औषध', 'गोळी', 'गोळ्या', 'टैबलेट', 'टॅबलेट', 'कैप्सूल', 'कॅप्सूल', 'इंजेक्शन', 'सिरप',
  // Times of day, how often, and food words
  'सुबह', 'सवेरे', 'दोपहर', 'शाम', 'रात', 'रात्री', 'सकाळी', 'दुपारी', 'संध्याकाळी', 'और', 'आणि', 'व',
  'एक', 'तीन', 'बार', 'वेळा', 'दोनदा', 'तीनदा', 'दोन', 'में', 'मध्ये', 'दिन', 'दिवसातून',
  'खाने', 'खाना', 'से', 'पहले', 'बाद', 'खाली', 'पेट', 'जेवणापूर्वी', 'जेवणानंतर', 'जेवणाआधी', 'जेवल्यानंतर', 'उपाशीपोटी',
  // How much and from when ("आधी गोळी", "कल से", "उद्यापासून")
  'आधा', 'आधी', 'अर्धा', 'अर्धी', 'डेढ़', 'दीड', 'कल', 'आज', 'उद्या', 'उद्यापासून', 'पासून', 'तक', 'पर्यंत',
]);

const MED_WORDS = '(?:medicines?|medications?|meds?|tablets?|tabs?|capsules?|caps?|syrups?|injections?|pills?|dawai|dawa|goli)';

/**
 * Route and dosing shorthand printed in its own column on prescriptions ("S/C", "IM", "SOS").
 * They describe the medicine on the row; they are never a medicine name.
 */
const ROUTE_TOKEN_RE =
  /(?<=^|[\s(,;])(?:s\s*\/\s*c|s\.c\.?|sc|sq|subcut|i\s*\/\s*m|i\.m\.?|im|i\s*\/\s*v|i\.v\.?|iv|p\s*\/\s*o|p\.o\.?|po|s\s*\/\s*l|sl|pr|pv|sos|prn|stat|hs|qid|qds|sig)(?=$|[\s).,;:])/gi;
export const INJECTION_ROUTE_RE =
  /(?<=^|[\s(,;])(?:s\s*\/\s*c|s\.c\.?|sc|sq|subcut|i\s*\/\s*m|i\.m\.?|im|i\s*\/\s*v|i\.v\.?|iv)(?=$|[\s).,;:])/i;

/** A name needs one real word: three letters in a row. "25/50/", "0.25/" and "S/C" have none. */
export const NAME_WORD_RE = /[A-Za-z\u0900-\u097F]{3,}/;

export function cleanMedicineNameFromLine(line: string): string {
  return stripScheduleWords(line)
    .trim()
    .replace(POLITE, '')
    .replace(/^(?:add|log|save|create|record|start|note|track|remind me to take|remind me|take)\s+/i, '')
    .replace(/^(?:(?:a|an|my|new|the|one)\s+)+/i, '')
    .replace(new RegExp(`^${MED_WORDS}\\s+(?:(?:called|named|for)\\s+)?`, 'i'), '')
    .replace(/^(?:rx|tab\.?|cap\.?|syp\.?|inj\.?)\s+/i, '')
    .replace(/\bdr\.?\s+[a-z]+(?:\s+[a-z]+)?/gi, '')
    // When it starts ("starting in 3 days", "from 1 Jan", "from monday") and how often ("once a week")
    .replace(NOT_COURSE_RE, ' ')
    .replace(
      /\b(?:starting|start|beginning|from)\s+(?:on\s+|from\s+)?(?:\d{1,2}(?:st|nd|rd|th)?\s*(?:of\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:\s+\d{4})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?|\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|(?:next\s+)?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday|week|month)|today|tomorrow)\b/gi,
      ' '
    )
    .replace(/(?:^|\s)(?:से शुरू|पासून सुरू|पासून)(?=\s|$)/g, ' ')
    .replace(/\b(?:starting|from)\s*$/i, ' ')
    .replace(/(?<![\d./])(?:\d+\s*\/\s*\d+|half|adha|aadha|adhi|aadhi|dedh)\s*(?:(?:a|an|of\s+a)\s+)?(?=(?:tab|tabs|tablets?|caps?|capsules?|pills?|goli)\b)/gi, ' ')
    .replace(/\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)*\s*(?:mg|mcg|g|gm|ml|iu)\b/gi, '')
    .replace(ROUTE_TOKEN_RE, ' ')
    .replace(/\b(?:od|bd|tds|tid|bid|1-0-1|1-1-1|1-0-0|0-0-1)\b/gi, '')
    .replace(/\b(?:before|after)\s+(?:food|meal|meals|breakfast|lunch|dinner)\b|\bempty\s+stomach\b|\b(?:khana\s+)?khane\s+(?:se\s+pehle|ke\s+baad)\b/gi, '')
    .replace(/\b\d\s*times?\s*(?:a|per)\s*day\b/gi, '')
    .replace(/\b(?:once|twice|thrice|three times|two times|daily|every\s+day|a day|per day|at night|in the morning|in the evening|in the afternoon|morning|afternoon|evening|night|bedtime|subah|shaam|sham|raat|dopahar|khali pet|teen baar|do baar|ek baar|roz|rozana|for\s+\d+\s+(?:days?|weeks?))\b/gi, '')
    .replace(/\b[01]-[01]-[01]\b/g, '')
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)/gi, '')
    .replace(/\b\d{1,2}:\d{2}\b/g, '')
    .replace(/\b(?:from|starting)?\s*(?:today|tomorrow)\b/gi, '')
    .replace(new RegExp(`\\b${MED_WORDS}\\b`, 'gi'), '')
    .replace(/\b(?:to my list|to the list|in the app|please|reminder|reminders|for me)\b/gi, '')
    .replace(/\b(?:log|add|save) it\b/gi, '')
    // Course length and bill details printed on the same line as the item
    .replace(/\b(?:for|x|×)?\s*\d{1,3}\s*(?:days?|d|weeks?|wks?|months?|din|dino|divas|hafte|hafta|mahine|mahina)\b/gi, '')
    .replace(/(?:^|\s)\d{1,3}\s*(?:दिन|दिनों|दिवस|हफ्ते|हफ्ता|हफ़्ते|सप्ताह|आठवडे|आठवडा|महीने|महीना|महिने|महिना)(?=\s|$)/g, ' ')
    // Hinglish joining and command words ("ke liye add karo", "ki goli jodo")
    .replace(/\b(?:ke liye|ke lie|ki|ka|ke|ko|add karo|add kar do|add kara|karo|kar do|jodo|jod do|likho|baje|wali)\b/gi, ' ')
    // "for nausea", "for my headache": the reason, not part of the name
    .replace(/\s+(?:for|against)\s+(?:my\s+|the\s+)?[a-z]+(?:\s+[a-z]+)?\s*$/i, '')
    .replace(/(?:\b(?:rs|inr|mrp)\.?|₹)\s*:?\s*[\d,]+(?:\.\d+)?/gi, '')
    .replace(/\bexp(?:iry)?\.?\s*(?:date)?\s*:?\s*\d{1,2}\s*[/-]\s*\d{2,4}/gi, '')
    .replace(/\b(?:batch|b\.?\s*no|qty|quantity|hsn|mfg)\.?\s*:?\s*[a-z0-9/-]+/gi, '')
    .replace(/(?:^|\s)\d+(?:\.\d+)?(?=\s|$)/g, ' ')
    .split(/\s+/)
    // Hindi and Marathi: drop the verb, the medicine word and the little joining words
    .filter((w) => !DEV_DROP.has(w.replace(/[,.!?।]/g, '')))
    // Leftover number and symbol pieces ("25/50/", "200)/300/") are not part of a name
    .filter((w) => /[A-Za-z\u0900-\u097F]/.test(w))
    .join(' ')
    .replace(/[-–—,:;|।]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(?:\s+(?:at|and|on|of|with|for|to|by|from))+$/i, '')
    .replace(/^(?:(?:at|and|on|of|with|for|to|by|from)\s+)+/i, '');
}

/** Course length: "for 5 days", "x 5 days", "5 days", "2 weeks", "1 month". */
export function extractDurationDays(line: string): number | null {
  // English, Hindi and Marathi units and number words ("15 दिन", "do hafte", "एक महिना")
  return durationDays(line);
}

const SHORT_CAPS_OK = new Set(['DHA', 'EPA', 'HCL', 'SR', 'XR', 'CR', 'ER', 'DSR', 'MR', 'IV', 'BD', 'TDS', 'OD', 'HS', 'SOS', 'ODT', 'DT', 'SYP', 'TAB', 'CAP', 'INJ', 'MCG', 'MG', 'ML', 'IU', 'PCM', 'ORS', 'GM', 'KG', 'CM']);
const UNIT_AFTER_DIGIT = /^\d+(?:\.\d+)?(?:mg|mcg|ml|iu|g|gm|kg|cm|mm|k|l|x|s|st|nd|rd|th|%)?$/i;

/**
 * True when a scanned word looks like a misread rather than a real word, for example "9yp",
 * "25ol5", "cALPOL", "QGH" or empty brackets "()".
 */
function wordLooksGarbled(word: string): boolean {
  const w = word.replace(/^[^A-Za-z0-9\u0900-\u097F(]+|[^A-Za-z0-9\u0900-\u097F)]+$/g, '');
  if (!w) return false;
  if (/\(\s*\)/.test(w)) return true;
  if (/\d/.test(w) && /[a-z]/i.test(w)) {
    // "500mg", "10ml", "2nd" are fine; letters between digits ("25ol5") or after a leading digit ("9yp") are not
    if (UNIT_AFTER_DIGIT.test(w)) return false;
    if (/^[a-z]{1,3}\d{1,2}$/i.test(w)) return false; // B12, D3, K2, CoQ10-like codes
    if (/\d[a-z]+\d/i.test(w) || /^\d+[a-z]+$/i.test(w)) return true;
  }
  // A capital in the middle of a lowercase run: "cALPOL", "paRacetamol"
  if (/[a-z][A-Z]/.test(w) && !/^[A-Z][a-z]+[A-Z][a-z]+$/.test(w)) return true;
  // Three or more capitals with no vowel that are not a known short form: "QGH"
  if (/^[A-Z]{3,}$/.test(w) && !/[AEIOU]/.test(w) && !SHORT_CAPS_OK.has(w)) return true;
  return false;
}

/**
 * True when scanned text is likely misread: a name with any garbled word, or a longer text
 * where many words are garbled. Such drafts are flagged and must be checked before saving.
 */
export function looksGarbled(text: string, mode: 'name' | 'text' = 'name'): boolean {
  if (/\(\s*\)/.test(text)) return true;
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  const bad = words.filter(wordLooksGarbled).length;
  if (mode === 'name') return bad > 0;
  // Long text: also count lines of mostly symbols
  const symbols = (text.match(/[^A-Za-z0-9\u0900-\u097F\s.,:;()\-+/%&'"#₹]/g) || []).length;
  return bad / words.length > 0.2 || symbols / Math.max(1, text.length) > 0.15;
}

export function parseMedicineLine(
  line: string,
  source: 'voice' | 'scan' | 'chat',
  today: string,
  sharedDoctor = ''
): PendingDraft | null {
  // The name is in the first clause that has one: "add Doxinate 10 mg at 9 pm, I feel nausea" is Doxinate
  const clauses = source === 'scan' ? [line] : [...line.split(/\s*[,;]\s*|\s+-\s+/), line];
  const cleaned = clauses
    .map(cleanMedicineNameFromLine)
    .find((n) => n.length >= 2 && (source !== 'scan' || NAME_WORD_RE.test(n)));
  if (!cleaned) return null;
  // "S/C", "IM", "IV" on the row mean an injection, unless the row names another form
  const form =
    INJECTION_ROUTE_RE.test(line) && !/\b(tab|tablet|tablets|cap|capsule|capsules|syp|syrup|drops?)\b/i.test(line)
      ? 'Injection'
      : detectForm(line);
  const { strength, strengthUnknown } = extractStrength(line, form);
  // "2 tablets", "1/2 tablet", "आधी गोळी", "5 ml" of a syrup: how much per dose
  const amount = doseAmount(line, form);
  // Without the dose amount, "1/2" is never read as a date
  const lineNoAmount = amount ? line.replace(amount.words, ' ') : line;
  const foodInstruction = detectFood(line);
  // Clock times first, then times of day ("morning and night"), then the frequency's usual times
  let reminderTimes = extractExplicitTimes(line);
  if (reminderTimes.length === 0) reminderTimes = slotTimes(line);
  const spaced = spacedSchedule(line);
  // "twice a week" is asked; until she answers it is not every day
  let frequencyType = spaced === 'ask' ? 'once_a_week' : detectFrequency(line);
  if (reminderTimes.length === 0) reminderTimes = defaultTimesForFrequency(frequencyType);
  // A weekly or alternate-day medicine keeps its frequency whatever the number of times
  if (isDaily(frequencyType)) {
    if (reminderTimes.length >= 3) frequencyType = 'three_times_daily';
    else if (reminderTimes.length === 2 && frequencyType === 'once_daily') frequencyType = 'twice_daily';
  }
  const statedDays = extractDurationDays(line);
  const durationDays = statedDays ?? 30;
  // Anything the message did not say is asked, not assumed
  const asks: DraftAsk[] = [];
  // "twice a week": which days is hers to pick, never saved as every day
  if (spaced === 'ask') asks.push({ key: 'medFreq' });
  if (!strength && source !== 'scan') asks.push({ key: 'medStrength' });
  if (extractExplicitTimes(line).length === 0 && slotTimes(line).length === 0) asks.push({ key: 'medTimes' });
  if (foodInstruction === 'no_instruction' && !/any\s*time|no (?:food )?instruction|with or without/i.test(line)) asks.push({ key: 'medFood' });
  if (statedDays === null) asks.push({ key: 'medDays' });
  const startDate = source === 'scan' ? today : extractDate(lineNoAmount, today, 'future') ?? today;
  const endDate = addDays(startDate, Math.max(1, Math.min(180, durationDays)) - 1);
  const warnings: string[] = [];
  if (reminderTimes.length === 0) warnings.push('missing_time');
  // A misread scan name must be checked before it can be saved
  if (source === 'scan' && looksGarbled(cleaned)) warnings.push('low_ocr');

  return {
    id: nextDraftId(),
    kind: 'medicine',
    status: 'pending',
    source,
    warnings: warnings.length ? warnings : undefined,
    asks,
    medicine: {
      medicineName: cleaned.slice(0, 80),
      strength,
      strengthUnknown,
      form,
      quantityValue: amount?.value ?? '1',
      quantityUnit: amount?.unit || defaultUnitForForm(form),
      foodInstruction,
      frequencyType,
      ...(spaced && spaced !== 'ask' && spaced.intervalDays ? { frequencyConfig: { intervalDays: spaced.intervalDays } } : {}),
      reminderTimes,
      routeOfAdministration: form === 'Injection' ? 'injection' : form === 'Drops' ? 'eye_ear_nose_drops' : 'by_mouth',
      startDate,
      endDate,
      doctorName: sharedDoctor,
      notes: '',
      forMemberType: 'self',
    },
  };
}
