import { parseReport, reportKind } from './reportParser';
import { addDays, diffDays, getDayOfWeek, getTodayIstDate } from '@shared/dateUtils';
import { durationDays, normalizeNumbers, NOT_COURSE_RE } from './numberWords';
import { ABOUT_A_DOSE, DOSE_STATEMENT, parseDoseLog } from './doseLog';
import { CHILD_PHRASE_RE, CHILD_WORD_RE, doseAmount, isDaily, isLiquidForm, spacedSchedule, stripScheduleWords } from './medicineWords';
import type { AlphiPage } from '../store';
import type { DraftAsk, MedicineDraftData, PendingDraft } from './draftTypes';
import { FAMILY_SHARING_ENABLED } from '../../config/features';

let draftSeq = 0;
const nextDraftId = () => `draft_${Date.now().toString(36)}_${++draftSeq}`;

/** Server limits for free text, so a long message never makes the save fail. */
/** Placeholder title of a scanned note; the chat swaps in the translated title. */
export const SCAN_NOTE_TITLE = 'Scanned Note / Document';
export const DRAFT_LIMITS = { periodNotes: 500, healthNotes: 1000, appointmentNotes: 1000, noteContent: 2000, scanNote: 1500 };
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

// ---------------------------------------------------------------------------------------
// Is this a request to save something, or a question for Alphi?
// ---------------------------------------------------------------------------------------

const POLITE = /^(?:(?:please|pls|plz|kindly|hey alphi|alphi|ok|okay|can you|could you|would you|will you|can u|could u|i want to|i want you to|i'd like to|i would like to|help me)\s*,?\s+)+/i;

/** Verbs that make a message a save request when it starts with them. */
const LEADING_ADD =
  /^(?:add|log|save|create|record|schedule|book|note|write|jot|enter|track|remind me(?!\s+(?:what|which|when|how|who|where|why|if|whether|of what|about what))|set (?:a |an )?(?:reminder|appointment)|mark|jodo|jod do|likho|likh do|darj karo|lihun|nond kara)\b/i;

/** Words that make a message a save request wherever they are (Hindi and Marathi put the verb last). */
const ANY_ADD_LATIN = /\b(?:add|log|save|jodo|jod do|likho|likh do|darj karo|nond kara|lihun theva|add kara|save kara)\b/i;
const ANY_ADD_DEVANAGARI = [
  'जोड़ो', 'जोड़ दो', 'जोडो', 'जोड दो', 'जोड़ें', 'लिखो', 'लिख दो', 'लिख लो', 'लिखें', 'दर्ज करो', 'दर्ज करें', 'सेव करो', 'सेव कर दो', 'सेव करें', 'ऐड करो', 'ऐड कर दो', 'नोट करो', 'नोट कर लो', 'नोट कर दो',
  'जोडा', 'लिहा', 'लिहून ठेवा', 'नोंद करा', 'नोंदवा', 'सेव्ह करा', 'ॲड करा', 'अ‍ॅड करा', 'ऍड करा', 'नोट करा',
];

/** Changing something already saved. */
export const EDIT_START =
  /^(?:change|update|edit|modify|move|reschedule|shift|postpone|prepone|correct|fix|badlo|badal do)\b|^(?:बदलो|बदल दो|बदला|बदलून टाका)/i;
/** Hinglish, Hindi and Marathi put the verb later: "iron ka time badlo 8 baje", "आयरन का टाइम बदलो". */
const EDIT_ANYWHERE = /\b(?:badlo|badal do|change karo|change kar do|update karo)\b|बदलो|बदल दो|बदलून टाका|बदला\b/i;
// "make iron course end on 31 Jan", "set calcium to end on Friday"
const EDIT_END_DATE = /^(?:make|set|extend)\b.*\b(?:end|ends|ending|till|until|upto)\b/i;
const isEditCommand = (t: string) => EDIT_START.test(t) || EDIT_ANYWHERE.test(t) || EDIT_END_DATE.test(t);
/** Deleting, stopping or cancelling: done on the page itself, not from chat. */
/** A statement that is a log entry, though it has no "add" or "log" word. */
const LOG_STATEMENT =
  /^(?:my\s+|meri\s+|mera\s+)?(?:periods?|mc|mahwari)\s+(?:(?:has\s+|have\s+)?(?:started|came|come|began|begun)|aaj\s+(?:shuru|aaya|aayi|aa gay)|shuru)|^(?:my\s+)?(?:weight|bp|blood pressure|sugar|blood sugar)\s+(?:is|was|today|aaj|:)?\s*\d|^(?:i\s+)?(?:drank|had)\s+\d+\s+(?:glass|glasses|cups?)\b|^(?:i\s+)?slept\s+(?:for\s+)?\d|^(?:the\s+)?baby\s+kicked\s+\d|^(?:मेरा|माझे|माझं)?\s*वजन\s*\d|^(?:मेरी|माझी)?\s*(?:पीरियड|पिरियड|पाळी|माहवारी)\s*(?:आज\s*)?(?:शुरू|आया|आई|आली|सुरू)|(?:वजन|बीपी)\s*\d+.*(?:है|आहे)\s*$/i;

export const RESTRICTED_START =
  /^(?:delete|remove|cancel|stop|pause|resume|restart|discontinue|erase|clear|hatao|hata do|turn (?:off|on)|switch (?:off|on)|mute)\b|^(?:हटाओ|हटा दो|डिलीट|रद्द|बंद करो|बंद करा|काढून टाका)/i;
const VAX_RE =
  /\b(?:vaccin\w*|shots?|jabs?|teeka|tika|immuni[sz]\w*|bcg|opv|ipv|penta\w*|rota\w*|mmr|measles|hep(?:atitis)?\s*b|dpt|pcv|typhoid)\b|टीका|टीके|वैक्सीन|लस/i;
const VAX_GIVEN = /\b(?:got|given|gave|took|taken|done|completed|lagwaya|lagaya|lagwa)\b|लगवाया|लगाया|लगा|लगी|दिली|दिला|घेतली|घेतला|झाली|झाला/i;

const QUESTION_START =
  /^(?:what|whats|what's|how|when|which|why|who|where|is|are|am|do|does|did|was|were|have|has|can|could|should|would|will|show|tell|list|give|explain|summari[sz]e|compare|check|kya|kab|kitn|kaun|kaise|kyon|kyu|kay|kadhi|kiti|kont|kasa|kase)\b/i;
const QUESTION_START_DEVANAGARI = ['क्या', 'कब', 'कितन', 'कौन', 'कैसे', 'क्यों', 'क्यूं', 'बताओ', 'बताइए', 'दिखाओ', 'काय', 'कधी', 'किती', 'कोणत', 'कसे', 'कसा', 'सांगा', 'दाखवा'];

/**
 * True when the message asks to save something. Questions ("what is my medicine schedule",
 * "how many periods did I record") go to Alphi instead, even when they contain "schedule"
 * or "record".
 */
export function isSaveRequest(raw: string): boolean {
  const text = raw.trim().replace(POLITE, '');
  if (!text) return false;
  const endsWithQuestionMark = /[?？]\s*$/.test(text);
  // "Remind me why…?" asks Alphi something; "remind me to take iron at 9?" is still a reminder
  if (endsWithQuestionMark && /^remind me\b(?!\s+to\b)/i.test(text)) return false;
  if (LEADING_ADD.test(text)) return true;
  if (DOSE_STATEMENT.test(text) && !endsWithQuestionMark) return true;
  // Statements that log something: "my period started today", "my weight is 62 kg", "slept 7 hours"
  if (LOG_STATEMENT.test(text) && !endsWithQuestionMark && !QUESTION_START.test(text)) return true;
  if ((isEditCommand(text) || RESTRICTED_START.test(text)) && !endsWithQuestionMark) return true;
  const isQuestion =
    endsWithQuestionMark || QUESTION_START.test(text) || QUESTION_START_DEVANAGARI.some((w) => text.startsWith(w));
  if (isQuestion) return false;
  // "Aarav got his BCG today"
  if (VAX_RE.test(text) && VAX_GIVEN.test(text)) return true;
  return ANY_ADD_LATIN.test(text) || ANY_ADD_DEVANAGARI.some((w) => text.includes(w));
}

// ---------------------------------------------------------------------------------------
// Dates: today, yesterday, tomorrow, N days ago, in N days, weekdays, 15 March, 15/03/2026
// ---------------------------------------------------------------------------------------

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
// Full names only: "sat" or "sun" inside a sentence is rarely a day
const WEEKDAYS: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
const pad = (n: number) => String(n).padStart(2, '0');

function validIso(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/**
 * Finds a date in the message. `direction` says which way a date without a year leans:
 * a period or a reading is in the past, an appointment is ahead.
 */
export function extractDate(text: string, today: string, direction: 'past' | 'future'): string | null {
  const low = ` ${text.toLowerCase()} `;
  const iso = low.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return validIso(+iso[1], +iso[2], +iso[3]);
  const dmy = low.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/);
  if (dmy) return validIso(+dmy[3], +dmy[2], +dmy[1]);
  // "on 12/12" without a year (not "1-0-1" doses, "6.5 kg" or "120/80")
  // "1/2 tablet" is half a tablet, not 1 February
  const dm2 = low.match(
    /(?<![\d/-])(\d{1,2})[/-](\d{1,2})(?![\d/-])(?!\s*(?:(?:a|an|of\s+a)\s+)?(?:tab|tabs|tablets?|caps?|capsules?|pills?|goli|sachets?|drops?|spoons?|ml|mg|mcg|गोली|गोळी|टैबलेट|टॅबलेट|कैप्सूल|कॅप्सूल)(?![a-z\u0900-\u097F]))/
  );
  if (dm2) {
    const thisYear = Number(today.slice(0, 4));
    const c = validIso(thisYear, +dm2[2], +dm2[1]);
    if (c) {
      if (direction === 'past' && c > today) return validIso(thisYear - 1, +dm2[2], +dm2[1]);
      if (direction === 'future' && c < today) return validIso(thisYear + 1, +dm2[2], +dm2[1]);
      return c;
    }
  }

  if (/\bday before yesterday\b|परसों|parso/.test(low) && direction === 'past') return addDays(today, -2);
  if (/\bday after tomorrow\b|परसों|parso/.test(low) && direction === 'future') return addDays(today, 2);
  // Devanagari has no \b in JS regex: match whole words between spaces or punctuation
  const dev = (w: string) => new RegExp(`[\\s,.!?।]${w}[\\s,.!?।]`).test(low);
  if (/\byesterday\b|\bkaal\b/.test(low) || dev('काल')) return addDays(today, -1);
  if (/\btomorrow\b|\budya\b/.test(low) || dev('उद्या')) return addDays(today, 1);
  // Hindi "kal" means both yesterday and tomorrow: the kind of entry decides
  if (/\bkal\b/.test(low) || dev('कल')) return addDays(today, direction === 'past' ? -1 : 1);
  if (/\btoday\b|\btonight\b|\bthis morning\b|\baaj\b/.test(low) || dev('आज')) return today;

  const ago = low.match(/\b(\d{1,3})\s*days?\s*ago\b|\b(\d{1,3})\s*(?:din|दिन)\s*(?:pehle|pahle|पहले)/);
  if (ago) return addDays(today, -Number(ago[1] ?? ago[2]));
  const ahead = low.match(/\bin\s+(\d{1,3})\s*days?\b|\bafter\s+(\d{1,3})\s*days?\b/);
  if (ahead) return addDays(today, Number(ahead[1] ?? ahead[2]));

  const monthNames = Object.keys(MONTHS).join('|');
  const dm = low.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?(${monthNames})\\b\\.?(?:,?\\s*(\\d{4}))?`));
  const md = low.match(new RegExp(`\\b(${monthNames})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s*(\\d{4}))?`));
  const parts = dm ? { d: +dm[1], m: MONTHS[dm[2]], y: dm[3] } : md ? { d: +md[2], m: MONTHS[md[1]], y: md[3] } : null;
  if (parts) {
    const thisYear = Number(today.slice(0, 4));
    if (parts.y) return validIso(+parts.y, parts.m, parts.d);
    const candidate = validIso(thisYear, parts.m, parts.d);
    if (!candidate) return null;
    if (direction === 'past' && candidate > today) return validIso(thisYear - 1, parts.m, parts.d);
    if (direction === 'future' && candidate < today) return validIso(thisYear + 1, parts.m, parts.d);
    return candidate;
  }

  const wd = low.match(/\b(last|next|this|on)?\s*(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
  if (wd) {
    const target = WEEKDAYS[wd[2]];
    const now = getDayOfWeek(today);
    if (direction === 'past' || wd[1] === 'last') {
      const back = (now - target + 7) % 7 || 7;
      return addDays(today, -back);
    }
    const fwd = (target - now + 7) % 7 || 7;
    return addDays(today, fwd);
  }
  return null;
}

// ---------------------------------------------------------------------------------------
// Medicines
// ---------------------------------------------------------------------------------------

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

function detectFood(line: string): MedicineDraftData['foodInstruction'] {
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

function slotTimes(line: string): string[] {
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

function detectFrequency(line: string): MedicineDraftData['frequencyType'] {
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

function extractExplicitTimes(text: string): string[] {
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
const INJECTION_ROUTE_RE =
  /(?<=^|[\s(,;])(?:s\s*\/\s*c|s\.c\.?|sc|sq|subcut|i\s*\/\s*m|i\.m\.?|im|i\s*\/\s*v|i\.v\.?|iv)(?=$|[\s).,;:])/i;

/** A name needs one real word: three letters in a row. "25/50/", "0.25/" and "S/C" have none. */
const NAME_WORD_RE = /[A-Za-z\u0900-\u097F]{3,}/;

function cleanMedicineNameFromLine(line: string): string {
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
function extractDurationDays(line: string): number | null {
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

function parseMedicineLine(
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

// ---------------------------------------------------------------------------------------
// Intents
// ---------------------------------------------------------------------------------------

const hasAny = (low: string, words: string[]) => words.some((w) => low.includes(w));

/** Family relations Alphi recognises, saved in English like the Family form. */
export const RELATIONS: [RegExp, string][] = [
  [/\b(mother[- ]in[- ]law|saas|sasu)\b|सास|सासू/i, 'Mother-in-law'],
  [/\b(father[- ]in[- ]law|sasur|sasre)\b|ससुर|सासरे/i, 'Father-in-law'],
  [/\b(grand ?mother|grandma|dadi|nani|aaji)\b|दादी|नानी|आजी/i, 'Grandmother'],
  [/\b(grand ?father|grandpa|dada ji|nana|ajoba)\b|दादा जी|नाना|आजोबा/i, 'Grandfather'],
  [/\b(mother|mom|mum|maa|mummy|aai)\b|माँ|मां|आई|मम्मी/i, 'Mother'],
  [/\b(father|dad|papa|baba|pappa)\b|पिता|पापा|बाबा|वडील/i, 'Father'],
  [/\b(husband|pati|navra|hubby)\b|पति|नवरा/i, 'Husband'],
  [/\b(sister|didi|behen|bahen|tai)\b|बहन|दीदी|बहीण|ताई/i, 'Sister'],
  [/\b(brother|bhai|bhaiya|dada)\b|भाई|भैया|भाऊ|दादा/i, 'Brother'],
];

const PERIOD_RE = /\b(period|periods|menstrual|menses|mahavari|mahwari|paali|pali)\b/i;
const PERIOD_DEV = ['पीरियड', 'पिरियड', 'माहवारी', 'मासिक धर्म', 'पाळी', 'एमसी'];
const MED_RE = /\b(med|meds|medicine|medicines|medication|tablet|tab|capsule|cap|syrup|injection|pill|pills|dawai|dawa|goli|mg|mcg|iu|folic|iron|calcium|vitamin|progesterone|supplement)\b/i;
const MED_DEV = ['दवा', 'दवाई', 'गोली', 'औषध', 'गोळी', 'टैबलेट', 'टॅबलेट', 'कैप्सूल', 'कॅप्सूल', 'इंजेक्शन', 'सिरप', 'विटामिन', 'व्हिटॅमिन'];
const APPT_RE = /\b(appointment|checkup|check-up|consultation|visit)\b/i;
const APPT_DEV = ['अपॉइंटमेंट', 'अपॉइन्टमेंट', 'चेकअप', 'चेक-अप', 'भेट', 'मुलाकात'];
const NOTE_RE = /\b(note|notes|mood|feel|feeling|felt|question|questions|diary|journal)\b/i;
const NOTE_DEV = ['नोट', 'नोंद', 'मूड', 'महसूस', 'वाटत', 'सवाल', 'प्रश्न'];

/** Removes the "add a note" part so the saved text is what the user wanted to keep. */
const escapeRe = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A Hindi / Marathi save verb, optionally after "note": "नोंद करा", "नोट जोड़ो", "एक नोट लिखो". Longest first. */
const DEV_CMD = `(?:(?:एक|ही|यह|हे|माझी|मेरी)\\s+)?(?:(?:नोट|नोंद)\\s+)?(?:${[...ANY_ADD_DEVANAGARI]
  .sort((x, y) => y.length - x.length)
  .map(escapeRe)
  .join('|')})`;
/** The verb at the start ("नोंद करा डोकेदुखी आहे") or at the end ("सिरदर्द है, नोट करो"), with "नोट:" alone too. */
const DEV_CMD_START = new RegExp(`^(?:${DEV_CMD}(?=[\\s:,\\-–—]|$)|(?:नोट|नोंद)(?=\\s*:))\\s*[:\\-–—,]?\\s*`);
const DEV_CMD_END = new RegExp(`[\\s,.;:\\-–—]*(?:^|\\s)${DEV_CMD}[\\s.!।]*$`);

function stripCommand(text: string): string {
  return text
    .replace(POLITE, '')
    .replace(DEV_CMD_START, '')
    .replace(DEV_CMD_END, '')
    .replace(
      /^(?:add|log|save|create|record|write|jot|note|enter|track|mark)(?:\s+down)?\b\s*(?:(?:a|an|my|new|the|this)\s+)*(?:(?:care\s+)?note|notes|entry|record|reading|period|vitals)?\s*(?:(?:for|about|that|saying|:)\s*)?/i,
      ''
    )
    .replace(/^[:\-–—,]\s*/, '')
    .replace(/[,.\s]+(?:please\s+)?(?:log|add|save|note) (?:it|this|that)[.!]*$/i, '')
    .trim();
}

/**
 * Parses a pharmacy bill / prescription OCR block OR a user's voice/text request
 * into one or more pending drafts that MUST be reviewed & confirmed by the user before saving.
 * Questions return no drafts, so they reach Alphi.
 */
/**
 * A scanned photo: what she wants done with it, and her own words for it ("add these for 2
 * weeks, morning and night after food").
 */
export interface ScanOptions {
  intent?: 'medicines' | 'note';
  instruction?: string;
}

function scanNoteDraft(text: string, today: string): PendingDraft {
  return {
    id: nextDraftId(),
    kind: 'note',
    status: 'pending',
    source: 'scan',
    warnings: looksGarbled(text, 'text') ? ['low_ocr'] : undefined,
    note: {
      category: 'doctor_visit',
      date: today,
      moodTag: '',
      title: SCAN_NOTE_TITLE,
      content: clip(text, DRAFT_LIMITS.scanNote),
    },
  };
}

const scanNameKey = (d: PendingDraft) => (d.medicine?.medicineName ?? '').toLowerCase().replace(/[^a-z0-9\u0900-\u097F]/g, '');

/**
 * Two scanned medicine cards with the same key are one medicine read twice: same name, same
 * strength and same times. Use it wherever scanned rows are merged.
 */
export function scanDedupeKey(d: PendingDraft): string {
  const m = d.medicine;
  if (!m) return `${d.kind}:${d.id}`;
  const strength = m.strength.toLowerCase().replace(/\s+/g, '');
  return [scanNameKey(d), strength, m.frequencyType, [...m.reminderTimes].sort().join(',')].join('|');
}

/** Same name, and strength and times that match or are missing on one of them. */
function sameScannedMedicine(a: PendingDraft, b: PendingDraft): boolean {
  if (!a.medicine || !b.medicine || scanNameKey(a) !== scanNameKey(b)) return false;
  const strength = (d: PendingDraft) => d.medicine!.strength.toLowerCase().replace(/\s+/g, '');
  const times = (d: PendingDraft) => [...d.medicine!.reminderTimes].sort().join(',');
  const fits = (x: string, y: string) => !x || !y || x === y;
  return fits(strength(a), strength(b)) && fits(times(a), times(b));
}

/**
 * Cards from a lab or ultrasound report: a pregnancy scan record and the mother's vitals it
 * gives (Hb and thyroid go in the vitals notes). [] when the text is not a report.
 */
export function reportDrafts(text: string, source: PendingDraft['source'], today = getTodayIstDate()): PendingDraft[] {
  const r = parseReport(normalizeNumbers(text), today);
  const out: PendingDraft[] = [];
  if (r.pregScan) out.push({ id: nextDraftId(), kind: 'pregScan', status: 'pending', source, pregScan: r.pregScan });
  if (r.health) out.push({ id: nextDraftId(), kind: 'health', status: 'pending', source, health: r.health });
  return out;
}

/**
 * Her instruction typed with the photo applies to every medicine read from it: times of day,
 * how often, food and course length. What it settles is no longer asked.
 */
/**
 * One line she chose on the scan screen, read as a medicine. Unlike a whole scan, the line is
 * not filtered by "looks like a medicine": she said it is one.
 */
export function parseScanRow(line: string, today = getTodayIstDate()): PendingDraft | null {
  const text = normalizeNumbers(line.trim());
  if (!text) return null;
  const doc = text.match(/\bdr\.?\s+([a-z]+(?:\s+[a-z]+)?)/i);
  return parseMedicineLine(text, 'scan', today, doc ? doc[1].trim() : '');
}

export function applyScanInstruction(drafts: PendingDraft[], instruction: string, today = getTodayIstDate()): PendingDraft[] {
  const text = normalizeNumbers(instruction.trim());
  if (!text) return drafts;
  // "iron for 2 weeks; calcium at night": each part goes to the medicine it names. A part that
  // names none applies to every medicine no part names.
  const clauses = text.split(/[;\n]|\.\s|,\s*(?:and\s+|aur\s+)?|\s(?:and|aur|और|आणि)\s(?=\S+\s+(?:\d|for|at|in|morning|night|after|before|once|twice|ke|की|का|ची|रात|सकाळी|सुबह))/i)
    .map((c) => c.trim())
    .filter(Boolean);
  const nameKey = (d: PendingDraft) =>
    (d.medicine?.medicineName ?? '').toLowerCase().split(/\s+/).find((w) => w.length >= 3 && !/^(?:tab|tablet|cap|syrup|inj)$/.test(w)) ?? '';
  const names = (c: string) => drafts.filter((d) => d.kind === 'medicine' && nameKey(d) && c.toLowerCase().includes(nameKey(d)));
  const named = clauses.filter((c) => names(c).length > 0);
  if (!named.length || drafts.filter((d) => d.kind === 'medicine').length < 2) return applyInstructionLine(drafts, text, today);
  const general = clauses.filter((c) => !names(c).length).join(', ');
  const namedIds = new Set(named.flatMap((c) => names(c).map((d) => d.id)));
  return drafts.map((d) => {
    if (d.kind !== 'medicine' || !d.medicine) return d;
    let next = [d];
    if (!namedIds.has(d.id) && general) next = applyInstructionLine(next, general, today);
    for (const c of named) if (names(c).some((x) => x.id === d.id)) next = applyInstructionLine(next, c, today);
    return next[0];
  });
}

/** One instruction applied to every medicine card given. */
function applyInstructionLine(drafts: PendingDraft[], line: string, today: string): PendingDraft[] {
  let times = extractExplicitTimes(line);
  if (times.length === 0) times = slotTimes(line);
  const freqWords = /\b(tds|tid|three\s*times|thrice|bd|bid|twice|two\s*times|once)\b|तीन बार|दो बार|दोन वेळा|तीनदा|दोनदा/i.test(line);
  let frequencyType = detectFrequency(line);
  const spaced = spacedSchedule(line);
  if (times.length === 0 && freqWords) times = defaultTimesForFrequency(frequencyType);
  if (isDaily(frequencyType)) {
    if (times.length >= 3) frequencyType = 'three_times_daily';
    else if (times.length === 2) frequencyType = 'twice_daily';
    else if (times.length === 1) frequencyType = 'once_daily';
  }
  const food = detectFood(line);
  const days = extractDurationDays(line);
  const startDate = extractDate(line, today, 'future');
  return drafts.map((d) => {
    if (d.kind !== 'medicine' || !d.medicine) return d;
    const m = { ...d.medicine };
    let asks = d.asks ?? [];
    if (times.length) {
      m.reminderTimes = times;
      // Times alone keep a weekly or alternate-day medicine as it is
      if (isDaily(m.frequencyType) || !isDaily(frequencyType)) m.frequencyType = frequencyType;
      asks = asks.filter((a) => a.key !== 'medTimes');
    }
    if (spaced && spaced !== 'ask') {
      m.frequencyType = spaced.frequencyType;
      m.frequencyConfig = spaced.intervalDays ? { intervalDays: spaced.intervalDays } : undefined;
    } else if (spaced === 'ask' && !asks.some((a) => a.key === 'medFreq')) {
      asks = [{ key: 'medFreq' }, ...asks];
    }
    if (food !== 'no_instruction') {
      m.foodInstruction = food;
      asks = asks.filter((a) => a.key !== 'medFood');
    }
    if (startDate) m.startDate = startDate;
    if (days) {
      m.endDate = addDays(m.startDate, Math.max(1, Math.min(180, days)) - 1);
      asks = asks.filter((a) => a.key !== 'medDays');
    } else if (startDate) {
      // Same course length from the new start
      m.endDate = addDays(startDate, Math.max(0, diffDays(d.medicine.startDate, d.medicine.endDate)));
    }
    const warnings = (d.warnings ?? []).filter((w) => !(w === 'missing_time' && m.reminderTimes.length));
    return { ...d, medicine: m, asks, warnings: warnings.length ? warnings : undefined };
  });
}

export function parseTextToDrafts(
  rawText: string,
  source: 'voice' | 'scan' | 'chat',
  today = getTodayIstDate(),
  scan: ScanOptions = {}
): PendingDraft[] {
  // Spoken and typed numbers in any of the three languages read as digits ("दो हफ्ते" = "2 हफ्ते")
  const text = normalizeNumbers(rawText.trim());
  if (!text) return [];
  // She asked for a note: the photo's text is kept as it is, nothing is read as a medicine
  if (source === 'scan' && scan.intent === 'note') return [scanNoteDraft(text, today)];
  const low = text.toLowerCase();
  // A scan report told in chat ("scan report: baby weight 1.2 kg, all normal")
  if (source !== 'scan' && reportKind(text) === 'scan' && /\b(?:report|scan|usg|ultra\s*sound|sonography)\b/i.test(text)) {
    const fromReport = reportDrafts(text, source, today).filter((d) => d.kind === 'pregScan');
    if (fromReport.length) return fromReport;
  }

  // Extract doctor name if mentioned
  const docMatch = text.match(/\bdr\.?\s+([a-z]+(?:\s+(?!on\b|at\b|for\b|in\b|tomorrow\b|today\b)[a-z]+)?)/i);
  const sharedDoctor = docMatch ? docMatch[1].trim() : '';

  // 1. Scanned Pharmacy Bill / Prescription: parse each medicine-like line
  if (source === 'scan') {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 2)
      // Header and footer rows; an item row keeps its price or expiry on the same line, so only the start counts
      .filter(
        (l) =>
          !/^(?:grand\s*)?(?:total|subtotal|gst|gstin|tax|invoice|bill|date|amount|net|thank|pharmacy|address|phone|mob|dl\s*no|cashier)\b/i.test(l)
      );
    // Prescriptions print name, strength, route and dose in columns, and the photo reader can
    // return each column piece on its own line. A line with no name ("25/50/100 mg", "S/C",
    // "OD") belongs to the medicine above it, so rows are rebuilt before parsing.
    const rows: string[] = [];
    for (const line of lines) {
      const hasName = NAME_WORD_RE.test(cleanMedicineNameFromLine(line));
      if (hasName || rows.length === 0) rows.push(line);
      else rows[rows.length - 1] += ` ${line}`;
    }
    const looksLikeMed = (row: string) =>
      /\b(tab|tabs|cap|caps|syp|inj|drops|mg|mcg|ml|iu|1-0-1|1-1-1|1-0-0|0-0-1|od|bd|tds|daily|acid|calcium|iron|vitamin|progesterone|folic)\b/i.test(row) ||
      INJECTION_ROUTE_RE.test(row);
    const medDrafts: PendingDraft[] = [];
    for (const row of rows) {
      if (!looksLikeMed(row)) continue;
      const d = parseMedicineLine(row, 'scan', today, sharedDoctor);
      if (!d?.medicine) continue;
      // The same medicine read twice (both sides of a bill, a repeated row) is one card. Two
      // strengths or two schedules of one medicine ("Progesterone 200 mg 1-0-0" and "100 mg
      // 0-0-1") are two cards. A repeat missing the strength or times fills in what it can.
      const same = medDrafts.find((x) => sameScannedMedicine(x, d));
      if (same?.medicine) {
        const m = same.medicine;
        if (!m.strength && d.medicine.strength) same.medicine = { ...m, strength: d.medicine.strength };
        continue;
      }
      medDrafts.push(d);
    }
    if (medDrafts.length > 0) return scan.instruction ? applyScanInstruction(medDrafts, scan.instruction, today) : medDrafts;
    // Fallback: offer the scanned text as a Care Note for Doctor / General review
    return [scanNoteDraft(text, today)];
  }

  // 2. Chat / Voice: only an explicit request to save makes a draft
  if (!isSaveRequest(text)) return [];
  const redirect = (page: AlphiPage): PendingDraft[] => [
    { id: nextDraftId(), kind: 'redirect', status: 'pending', source, redirect: { page } },
  ];
  const isAppt = APPT_RE.test(low) || hasAny(low, APPT_DEV) || /\b(reschedule|postpone|prepone)\b/i.test(low);
  const isDoctorWord = /\b(?:doctor|dr\.?)(?=\s|$)|डॉक्टर/i.test(low);
  const phoneM = text.match(/(?:\+?91[\s-]?)?\b([6-9]\d{4}\s?\d{5})\b/);
  const pageFor = (): AlphiPage | null =>
    isAppt
      ? 'appointments'
      : /\bnotes?\b|नोट|नोंद/i.test(low)
        ? 'careNotes'
        : FAMILY_SHARING_ENABLED && /\b(family|caregiver)\b|परिवार|कुटुंब/i.test(low)
          ? 'family'
          : VAX_RE.test(low) || /\b(child|baby|son|daughter|kid|growth|height)\b|बच्च|बाळ/i.test(low)
            ? 'children'
            : /\b(ivf|iui|embryo|transfer|scan|ultrasound|milestone|pregnan\w*|lmp|due date)\b|प्रेग्न|गर्भ|गरोदर/i.test(low)
              ? 'pregnancy'
              : PERIOD_RE.test(low) || hasAny(low, PERIOD_DEV) || /\bcycle\b/i.test(low)
                ? 'fertility'
                : /\b(weight|bp|blood pressure|sugar|reading|vitals)\b|वजन|बीपी|शुगर/i.test(low)
                  ? 'health'
                  : /\b(daily log|sleep|water)\b/i.test(low)
                    ? 'home'
                    : isDoctorWord
                      ? 'doctors'
                      : /\b(pharmacy|chemist)\b/i.test(low)
                        ? 'pharmacy'
                        : /\b(backup|restore|language|setting|settings|account|profile|notification|alarm sound|password)\b|भाषा|सेटिंग/i.test(low)
                          ? 'settings'
                          : MED_RE.test(low) || hasAny(low, MED_DEV)
                            ? 'medList'
                            : null;

  // Deleting, stopping, pausing or cancelling: open the page where it is done
  // Reminder settings (sound, quiet hours, on / off) are on the Settings page
  if (/\b(?:turn|switch)\s+(?:off|on)\b.*\b(?:reminders?|notifications?|alarms?)\b|\b(?:reminders?|notifications?|alarms?)\b.*\b(?:off|on|mute|silent|sound|volume)\b/i.test(low) && !MED_RE.test(low.replace(/\b(?:dose|doses)\b/g, ''))) return redirect('settings');
  if (RESTRICTED_START.test(text.replace(POLITE, ''))) {
    // "stop", "cancel", "delete everything": no object named, so no card; Alphi asks instead
    const rest = text
      .replace(POLITE, '')
      .replace(RESTRICTED_START, ' ')
      .replace(/\b(?:it|this|that|them|all|everything|every\s*thing|sab|sabhi|kuch|please|now|abhi|the|my|off|on)\b|सब|सब कुछ|सगळं|सगळे|सर्व|करो|करा|दो/gi, ' ')
      .trim();
    if (!rest || /\b(?:all|everything)\b|सब|सगळ|सर्व/i.test(low)) return [];
    return redirect(pageFor() ?? 'medList');
  }

  // Things only the app's own forms handle: a child, growth, a custom vaccine, pregnancy and IVF setup, settings
  if (
    /\b(?:child|baby|son|daughter|kid)\b.*\b(?:profile|details)\b|\badd\s+(?:a\s+|my\s+|new\s+)?(?:child|baby|son|daughter|kid)\b|\b(?:growth|height|head circumference)\b|\bcustom vaccine\b/i.test(low)
  ) {
    return redirect('children');
  }
  if (
    /\b(?:ivf|iui)\s+cycle|\bembryo\s+transfer|\begg\s+retrieval|\b(?:ultrasound|scan|sonography)\s+(?:report|result|record|finding)s?|\bmilestone|\b(?:start|set\s*up|add|new)\s+(?:a\s+|my\s+)?pregnancy\b|\blmp\b|\bdue date\b/i.test(low) &&
    !isAppt &&
    !/\bnote\b/i.test(low) &&
    !MED_RE.test(low)
  ) {
    return redirect('pregnancy');
  }
  if (/\b(backup|restore|language|settings?|password|alarm sound|notification settings?)\b|भाषा|सेटिंग/i.test(low)) return redirect('settings');
  if (/\bcycle (?:length|settings?)\b/i.test(low)) return redirect('fertility');

  // Changing something saved: a medicine, an appointment or a doctor's phone here; the rest on its page
  if (isEditCommand(text.replace(POLITE, ''))) {
    const target: 'medicine' | 'appointment' | 'doctor' | null = isAppt
      ? 'appointment'
      : isDoctorWord && (phoneM || /\b(phone|number|mobile|contact)\b|नंबर/i.test(low))
        ? 'doctor'
        : pageFor() && !['medList', 'home'].includes(pageFor()!)
          ? null
          : 'medicine';
    if (!target) return redirect(pageFor()!);
    const changes: Partial<Record<'times' | 'food' | 'endDate' | 'date' | 'time' | 'phone', string>> = {};
    let query = '';
    if (target === 'medicine') {
      const times = extractExplicitTimes(text).length ? extractExplicitTimes(text) : slotTimes(text);
      if (times.length) changes.times = times.join(',');
      const food = detectFood(text);
      if (food !== 'no_instruction') changes.food = food;
      const until = /\b(?:till|until|upto|up to|end(?:s|ing)?(?: on)?)\b/i.test(low) ? extractDate(text, today, 'future') : null;
      const days = extractDurationDays(text);
      if (until) changes.endDate = until;
      else if (days) changes.endDate = `+${days}`;
      query = cleanMedicineNameFromLine(
        text
          .replace(POLITE, '')
          .replace(EDIT_START, ' ')
          .replace(EDIT_ANYWHERE, ' ')
          .replace(/^(?:make|set|extend)\b/i, ' ')
          .replace(/\b(?:end|ends|ending|on)\b/gi, ' ')
          .replace(/\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/gi, ' ')
          .replace(/\b(?:the|my|of|for|to|time|times|timing|timings|reminder|reminders|alarm|schedule|dose|course|end date|from|till|until|upto|ka|ki|ke|baje)\b|टाइम|का|की/gi, ' ')
      );
    } else if (target === 'appointment') {
      const d = extractDate(text, today, 'future');
      const tm = extractExplicitTimes(text)[0];
      if (d) changes.date = d;
      if (tm) changes.time = tm;
      query = sharedDoctor;
    } else {
      if (phoneM) changes.phone = phoneM[1].replace(/\s/g, '');
      query = sharedDoctor;
    }
    const hasChange = Object.keys(changes).length > 0;
    return [
      {
        id: nextDraftId(),
        kind: 'edit',
        status: 'pending',
        source,
        asks: [{ key: 'editWhich' }, ...(hasChange ? [] : [{ key: 'editField' as const }, { key: 'editValue' as const }])],
        edit: { target, query: query.slice(0, 80), recordId: '', recordLabel: '', recordStart: '', changes, pendingField: '' },
      },
    ];
  }

  // A child's vaccine given ("Aarav got BCG today", "mark penta 1 as given")
  if (VAX_RE.test(low) && (VAX_GIVEN.test(low) || /^mark\b/i.test(text.replace(POLITE, '')))) {
    const stated = extractDate(text, today, 'past');
    return [
      {
        id: nextDraftId(),
        kind: 'vaccine',
        status: 'pending',
        source,
        asks: [{ key: 'vaxWhich' }, ...(stated ? [] : [{ key: 'date' as const }])],
        vaccine: { childId: '', childName: '', vaccineId: '', vaccineName: '', query: text.slice(0, 160), actualDate: stated ?? today },
      },
    ];
  }

  // A family member being cared for ("add my mother Sunita to family, 98xxxxxxxx")
  const relation = RELATIONS.find(([re]) => re.test(low))?.[1] ?? '';
  const familyWord = /\b(family|parivar)\b|परिवार|कुटुंब/i.test(low);
  // Family sharing is hidden: don't turn "add my mother to family" into a note card
  if (!FAMILY_SHARING_ENABLED && familyWord && !isAppt && !MED_RE.test(low)) return [];
  if (FAMILY_SHARING_ENABLED && (familyWord || (relation && (phoneM || /\b(care for|look after|caring for)\b/i.test(low)))) && !isAppt && !MED_RE.test(low) && !hasAny(low, MED_DEV)) {
    const name = text
      .replace(POLITE, '')
      .replace(/^(?:add|save|create|new)\s+/i, '')
      .replace(phoneM?.[0] ?? '\u0000', ' ')
      .replace(/\b(?:my|a|an|new|the|as|to|in|into|family|member|members|profile|parivar|list|care|for|look|after|caring|mobile|phone|number|is|named|called|with)\b/gi, ' ')
      .replace(RELATIONS.find(([re]) => re.test(low))?.[0] ?? /\u0000/, ' ')
      .replace(/[,;:.]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .slice(0, 3)
      .join(' ');
    return [
      {
        id: nextDraftId(),
        kind: 'family',
        status: 'pending',
        source,
        asks: [
          ...(name ? [] : [{ key: 'familyName' as const }]),
          ...(relation ? [] : [{ key: 'familyRelation' as const }]),
          ...(phoneM ? [] : [{ key: 'familyMobile' as const }]),
        ],
        family: { name: name.slice(0, 60), relationship: relation, mobile: phoneM ? phoneM[1].replace(/\s/g, '') : '' },
      },
    ];
  }

  const isNote = NOTE_RE.test(low) || hasAny(low, NOTE_DEV);
  // "I took my progesterone" marks a dose; which dose is asked once today's doses are known
  const aboutADose = ABOUT_A_DOSE.test(low);
  const explicitNote = /\bnote\b|नोट|नोंद/i.test(low);

  // Period intent ("add a note about my period cramps" is a note, not a new period)
  if ((PERIOD_RE.test(low) || hasAny(low, PERIOD_DEV)) && !explicitNote && !aboutADose) {
    const statedStart = extractDate(text, today, 'past');
    const flowIntensity = /\bheavy\b|ज़्यादा|जास्त/i.test(low)
      ? 'heavy'
      : /\b(medium|moderate|normal)\b/i.test(low)
        ? 'medium'
        : /\b(low|light|spotting)\b|कम/i.test(low)
          ? 'low'
          : '';
    const symptoms: string[] = [];
    if (/\bcramp|ऐंठन|मरोड़/i.test(low)) symptoms.push('cramps');
    if (/\bback\s*(ache|pain)|backache|कमर दर्द|पाठदुखी/i.test(low)) symptoms.push('backache');
    if (/\bbloat/i.test(low)) symptoms.push('bloating');
    if (/\bheadache|सिरदर्द|डोकेदुखी/i.test(low)) symptoms.push('headache');
    if (/\b(tired|fatigue)|थकान|थकवा/i.test(low)) symptoms.push('fatigue');
    if (/\bmood/i.test(low)) symptoms.push('mood_swings');
    if (/\bnausea|मळमळ|जी मिचला/i.test(low)) symptoms.push('nausea');
    return [
      {
        id: nextDraftId(),
        kind: 'period',
        status: 'pending',
        source,
        asks: [...(statedStart ? [] : [{ key: 'date' as const }]), ...(flowIntensity ? [] : [{ key: 'periodFlow' as const }])],
        period: {
          startDate: statedStart ?? today,
          endDate: '',
          flowIntensity,
          symptoms,
          notes: clip(stripCommand(text), DRAFT_LIMITS.periodNotes),
        },
      },
    ];
  }

  // Marking a dose taken or skipped: one card per medicine named
  if (aboutADose && !explicitNote && !PERIOD_RE.test(low) && !hasAny(low, PERIOD_DEV)) {
    return parseDoseLog(text, source, today, {
      cleanName: cleanMedicineNameFromLine,
      explicitTimes: extractExplicitTimes,
      pastDate: (t) => extractDate(t, today, 'past'),
      nextId: nextDraftId,
    });
  }

  // A doctor's contact ("add doctor Dr Mehta, gynecologist, 98xxxxxxxx")
  const phoneMatch = text.match(/(?:\+?91[\s-]?)?\b([6-9]\d{4}\s?\d{5})\b/);
  const doctorWord = /\b(?:doctor|dr\.?)(?=\s|$)|डॉक्टर/i.test(low);
  const doctorContact =
    doctorWord &&
    !APPT_RE.test(low) &&
    !hasAny(low, APPT_DEV) &&
    !explicitNote &&
    (Boolean(phoneMatch) ||
      /\b(contact|number|phone|mobile|whatsapp)\b|नंबर|संपर्क/i.test(low) ||
      /^(?:(?:please|pls)\s+)?(?:add|save)\s+(?:a\s+|new\s+|my\s+)?(?:doctor|dr\b)/i.test(text));
  if (doctorContact) {
    const SPECIALTIES: [RegExp, string][] = [
      [/\b(gyn(?:a?e)?c(?:ologist)?|obgyn|ob-gyn|obstetrician)\b|गायन/i, 'Gynecologist'],
      [/\b(p(?:a)?ediatrician|child specialist|baby doctor)\b|बाल रोग/i, 'Pediatrician'],
      [/\b(general physician|gp|physician|family doctor)\b/i, 'General Physician'],
      [/\b(ivf|fertility|reproductive)\b/i, 'Fertility Specialist'],
      [/\b(dentist)\b/i, 'Dentist'],
      [/\b(dermatologist|skin)\b/i, 'Dermatologist'],
      [/\b(radiologist|sonologist)\b/i, 'Radiologist'],
    ];
    const specialty = SPECIALTIES.find(([re]) => re.test(text))?.[1] ?? '';
    const clinic = text.match(/\b(?:at|from)\s+([A-Za-z][A-Za-z .'&]{1,50}?(?:clinic|hospital|nursing home|centre|center|maternity))\b/i)?.[1]?.trim() ?? '';
    const name =
      sharedDoctor ||
      text
        .replace(POLITE, '')
        .replace(/^(?:add|save|create|new)\s+/i, '')
        .replace(/^(?:(?:a|my|new|the)\s+)*(?:doctor(?:'s)?|dr\.?)\s*(?:contact|number)?\s*/i, '')
        .split(/[,;]|\s+(?:at|from|phone|number|mobile|is)\s+|\d/i)[0]
        .replace(/\b(?:contact|number|phone|mobile)\b/gi, '')
        .trim();
    // "Dr Mehta gynecologist": the specialty is not part of the name
    const cleanName = SPECIALTIES.reduce((n, [re]) => n.replace(new RegExp(re.source, 'gi'), ''), name).replace(/\s+/g, ' ').trim();
    return [
      {
        id: nextDraftId(),
        kind: 'doctor',
        status: 'pending',
        source,
        warnings: cleanName ? undefined : ['missing_doctor'],
        asks: [...(specialty ? [] : [{ key: 'doctorSpecialty' as const }]), ...(phoneMatch ? [] : [{ key: 'doctorPhone' as const }])],
        doctor: {
          doctorName: cleanName.slice(0, 60),
          specialty,
          clinicOrHospital: clinic,
          phone: phoneMatch ? phoneMatch[1].replace(/\s/g, '') : '',
        },
      },
    ];
  }

  // Appointment intent (skip if explicitly framed as a note for the doctor's next visit)
  if ((APPT_RE.test(low) || hasAny(low, APPT_DEV) || (sharedDoctor && /\b(schedule|book)\b/i.test(low))) && !explicitNote) {
    const times = extractExplicitTimes(text);
    const statedDate = extractDate(text, today, 'future');
    return [
      {
        id: nextDraftId(),
        kind: 'appointment',
        status: 'pending',
        source,
        warnings: [...(sharedDoctor ? [] : ['missing_doctor']), ...(times[0] ? [] : ['missing_time'])],
        asks: [
          ...(sharedDoctor ? [] : [{ key: 'apptDoctor' as const }]),
          ...(statedDate ? [] : [{ key: 'date' as const }]),
          ...(times[0] ? [] : [{ key: 'apptTime' as const }]),
        ],
        appointment: {
          appointmentType: 'Gynecologist',
          doctorName: sharedDoctor,
          clinicOrHospital: '',
          appointmentDate: statedDate ?? today,
          appointmentTime: times[0] || '',
          purpose: '',
          notes: clip(stripCommand(text), DRAFT_LIMITS.appointmentNotes),
        },
      },
    ];
  }

  // Daily log: sleep hours, glasses of water, baby kicks
  const sleepM =
    low.match(/\b(?:slept|sleep|sleeping|neend|zop)\b\D{0,15}?(\d{1,2}(?:\.\d)?)\s*(?:h|hr|hrs|hours?|ghante)?\b/) ??
    low.match(/\b(\d{1,2}(?:\.\d)?)\s*(?:h|hr|hrs|hours?|ghante)\s+(?:of\s+)?(?:sleep|neend)/) ??
    low.match(/(?:नींद|झोप)\D{0,10}?(\d{1,2}(?:\.\d)?)/) ??
    low.match(/(\d{1,2}(?:\.\d)?)\s*(?:घंटे|तास)\s*(?:की\s*)?(?:नींद|झोप)/);
  const waterM =
    low.match(/\b(\d{1,2})\s*(?:glass(?:es)?|gilas|glas)\b/) ??
    low.match(/\b(?:water|pani|paani)\b\D{0,12}?(\d{1,2})\b/) ??
    low.match(/(\d{1,2})\s*(?:गिलास|ग्लास)/) ??
    low.match(/(?:पानी|पाणी)\D{0,10}?(\d{1,2})/);
  const kicksM =
    low.match(/\b(\d{1,3})\s*(?:kicks?|movements?)\b/) ?? low.match(/\bkicked\s+(\d{1,3})\s*(?:times?|baar)\b/) ?? low.match(/\bkicks?\b\D{0,12}?(\d{1,3})\b/) ?? low.match(/(\d{1,3})\s*(?:किक)/);
  if ((sleepM || waterM || kicksM) && !explicitNote) {
    const statedDay = extractDate(text, today, 'past');
    return [
      {
        id: nextDraftId(),
        kind: 'dailyLog',
        status: 'pending',
        source,
        asks: statedDay || /\blast night\b|कल रात|काल रात्री/i.test(low) ? [] : [{ key: 'date' }],
        dailyLog: {
          date: statedDay ?? (/\blast night\b|कल रात|काल रात्री/i.test(low) ? addDays(today, -1) : today),
          sleepHours: sleepM ? sleepM[1] : '',
          waterGlasses: waterM ? waterM[1] : '',
          kickCount: kicksM ? kicksM[1] : '',
        },
      },
    ];
  }

  // Health Vitals intent (after appointments, whose text can hold numbers that look like readings)
  const weightMatch =
    text.match(/\b(\d{2,3}(?:\.\d+)?)\s*(?:kg|kgs|kilo|kilos)\b/i) ?? text.match(/(\d{2,3}(?:\.\d+)?)\s*(?:किलो|किग्रा|केजी)/);
  // A bare NN/NN is often a date ("on 12/12"): blood pressure needs its keyword and a believable range
  const bpRaw =
    text.match(/(?:\bbp\b|blood\s*pressure|बीपी|ब्लड प्रेशर|रक्तदाब)\s*(?:is|was|of|:|=|-)?\s*(\d{2,3})\s*\/\s*(\d{2,3})\b/i) ??
    text.match(/\b(\d{2,3})\s*\/\s*(\d{2,3})\s*(?:bp\b|mm\s*hg|mmhg)/i);
  const bpMatch = bpRaw && +bpRaw[1] >= 70 && +bpRaw[1] <= 250 && +bpRaw[2] >= 40 && +bpRaw[2] <= 150 ? bpRaw : null;
  const sugarMatch = text.match(/\b(?:sugar|glucose|शुगर)\s*(?:level)?\s*(?:is|was|:|=|of)?\s*(\d{2,3})\b/i);
  if ((weightMatch || bpMatch || sugarMatch) && !explicitNote) {
    const statedReading = extractDate(text, today, 'past');
    return [
      {
        id: nextDraftId(),
        kind: 'health',
        status: 'pending',
        source,
        asks: statedReading ? [] : [{ key: 'date' }],
        health: {
          date: statedReading ?? today,
          weightKg: weightMatch ? weightMatch[1] : '',
          bloodPressure: bpMatch ? `${bpMatch[1]}/${bpMatch[2]}` : '',
          bloodSugar: sugarMatch ? sugarMatch[1] : '',
          notes: clip(stripCommand(text), DRAFT_LIMITS.healthNotes),
        },
      },
    ];
  }

  // Medicine intent (before notes, so "add folic acid, I feel better on it" is still a medicine).
  if ((MED_RE.test(low) || hasAny(low, MED_DEV)) && !explicitNote && !aboutADose) {
    const medDraft = parseMedicineLine(text, source, today, sharedDoctor);
    if (medDraft) return [medDraft];
  }

  // "add doxinate at 10 pm": no medicine word, but a reminder time or a dose schedule and no note
  // words. A name the app does not know is still a medicine when it comes with when to take it.
  const doseSchedule =
    extractExplicitTimes(text).length > 0 ||
    /\b(?:once|twice|thrice|daily|every day|after food|before food|morning and night|at bedtime|bedtime|at night|in the morning|every morning|every night|bd|tds|od|1-0-1|1-1-1|\d\s*times?\s*(?:a|per)\s*day)\b/i.test(low);
  if (doseSchedule && !isNote && !aboutADose && !isAppt && !isDoctorWord) {
    const medDraft = parseMedicineLine(text, source, today, sharedDoctor);
    if (medDraft) return [medDraft];
  }

  // Note intent, and anything else the user explicitly asked to save
  const category = /\b(doctor|dr|visit|ask|question)\b|डॉक्टर/i.test(low)
    ? 'doctor_visit'
    : PERIOD_RE.test(low) || /\b(cramp|bleed|spotting)\b/i.test(low) || hasAny(low, PERIOD_DEV)
      ? 'period'
      : /\b(mood|feel|feeling|felt|calm|happy|tired|anxious|irritable|emotional)\b/i.test(low)
        ? 'mood'
        : 'general';
  const moodMatch = low.match(/\b(calm|happy|tired|anxious|irritable|emotional)\b/);
  // "add", "save", "note" alone: nothing to save yet, so no card; Alphi asks what to add
  const stripped = stripCommand(text);
  if (!stripped || /^(?:it|this|that|something|anything|please|a|an|the|new|medicine|note|appointment|entry|record)[.!]*$/i.test(stripped)) return [];
  const content = stripped;
  if (!isNote && content.length < 3) return [];
  return [
    {
      id: nextDraftId(),
      kind: 'note',
      status: 'pending',
      source,
      note: {
        category,
        date: extractDate(text, today, 'past') ?? today,
        moodTag: moodMatch ? moodMatch[1] : '',
        title: '',
        content: clip(content, DRAFT_LIMITS.noteContent),
      },
    },
  ];
}

/**
 * "Calpol for Aarav", "Aarav ke liye syrup": a medicine card is for the child named in the
 * message. Sets the owner and takes the name (and its joining word) out of the medicine name.
 * "for my son", "बेटी के लिए", "मुलासाठी", "baby": her only child; with several children she is
 * asked which. Children come from her records; nothing changes when no child is meant.
 */
export function assignChildOwner(drafts: PendingDraft[], message: string, children: { id: string; name: string }[]): PendingDraft[] {
  if (!drafts.some((d) => d.kind === 'medicine')) return drafts;
  const low = message.toLowerCase();
  // Devanagari letters are not \w: the word edges are written out
  const edge = '[^a-z\\u0900-\\u097F]';
  const kids = children.filter((c) => String(c?.name ?? '').trim().length >= 2);
  const kid = [...kids]
    .sort((a, b) => b.name.length - a.name.length)
    .find((c) => new RegExp(`(?:^|${edge})${escapeRe(c.name.toLowerCase())}(?:'s)?(?=$|${edge})`).test(low));
  const childWord = !kid && kids.length > 0 && CHILD_WORD_RE.test(low);
  if (!kid && !childWord) return drafts;
  const only = kid ?? (kids.length === 1 ? kids[0] : null);
  const nameRe = kid
    ? new RegExp(`\\s*(?:\\bfor\\s+)?${escapeRe(kid.name)}(?:'s)?(?:\\s+(?:ke liye|ko|ka|ki|साठी|के लिए|को))?\\s*`, 'i')
    : CHILD_PHRASE_RE;
  return drafts.map((d) => {
    if (d.kind !== 'medicine' || !d.medicine) return d;
    const name = d.medicine.medicineName.replace(nameRe, ' ').replace(/\s+/g, ' ').trim();
    const medicineName = name || d.medicine.medicineName;
    if (only) {
      return {
        ...d,
        medicine: { ...d.medicine, medicineName, forMemberType: 'child', forMemberId: only.id, forMemberName: only.name },
      };
    }
    // "for my son" with more than one child: she picks which
    const options = kids.slice(0, 6).map((c) => ({ label: c.name, value: `${c.id}|${c.name.replace(/\|/g, ' ')}` }));
    return { ...d, medicine: { ...d.medicine, medicineName }, asks: [{ key: 'medOwner', options }, ...(d.asks ?? []).filter((a) => a.key !== 'medOwner')] };
  });
}
