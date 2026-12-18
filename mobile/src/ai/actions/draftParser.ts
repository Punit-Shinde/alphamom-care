import { addDays, getDayOfWeek, getTodayIstDate } from '@shared/dateUtils';
import type { MedicineDraftData, PendingDraft } from './draftTypes';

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
  const isQuestion =
    endsWithQuestionMark || QUESTION_START.test(text) || QUESTION_START_DEVANAGARI.some((w) => text.startsWith(w));
  if (isQuestion) return false;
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
  const dm2 = low.match(/(?<![\d/-])(\d{1,2})[/-](\d{1,2})(?![\d/-])/);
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
  { time: '21:00', re: /\b(night|bedtime|bed time|dinner|raat)\b|रात|रात्री/ },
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

/** Default times for a frequency when the message names none. Once a day is left for the user to pick. */
export function defaultTimesForFrequency(freq: MedicineDraftData['frequencyType']): string[] {
  if (freq === 'twice_daily') return ['08:00', '21:00'];
  if (freq === 'three_times_daily') return ['08:00', '14:00', '21:00'];
  return [];
}

function detectFrequency(line: string): MedicineDraftData['frequencyType'] {
  const low = line.toLowerCase();
  if (/\b(tds|tid|three\s*times|thrice|1-1-1|teen\s*baar)\b|तीन बार|तीन वेळा|तीनदा/.test(low)) return 'three_times_daily';
  if (/\b(bd|bid|twice|two\s*times|1-0-1|1-1-0|0-1-1|do\s*baar)\b|दो बार|दोन वेळा|दोनदा/.test(low)) return 'twice_daily';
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
  return [...new Set(matches)].sort();
}

function extractStrength(line: string): { strength: string; strengthUnknown: boolean } {
  const m = line.match(/\b(\d+(?:\.\d+)?)\s*(mg|mcg|g|gm|ml|iu)\b/i);
  if (m) return { strength: `${m[1]} ${m[2].toLowerCase()}`, strengthUnknown: false };
  return { strength: "Don't know", strengthUnknown: true };
}

const DEV_DROP = new Set([
  'की', 'का', 'के', 'को', 'ची', 'चा', 'चे', 'मेरी', 'मेरा', 'माझी', 'माझा', 'रोज़', 'रोज', 'रोज़ाना', 'दो', 'लो', 'करो', 'करा', 'करें', 'कर',
  'जोड़ो', 'जोडो', 'जोड़', 'जोड', 'जोड़ें', 'जोडा', 'लिखो', 'लिख', 'लिखें', 'लिहा', 'दर्ज', 'सेव', 'सेव्ह', 'ऐड', 'ॲड', 'नोट', 'नोंद', 'नोंदवा',
  'दवा', 'दवाई', 'गोली', 'गोलियां', 'औषध', 'गोळी', 'गोळ्या', 'टैबलेट', 'टॅबलेट', 'कैप्सूल', 'कॅप्सूल', 'इंजेक्शन', 'सिरप',
  // Times of day, how often, and food words
  'सुबह', 'सवेरे', 'दोपहर', 'शाम', 'रात', 'रात्री', 'सकाळी', 'दुपारी', 'संध्याकाळी', 'और', 'आणि', 'व',
  'एक', 'तीन', 'बार', 'वेळा', 'दोनदा', 'तीनदा', 'दोन', 'में', 'मध्ये', 'दिन', 'दिवसातून',
  'खाने', 'खाना', 'से', 'पहले', 'बाद', 'खाली', 'पेट', 'जेवणापूर्वी', 'जेवणानंतर', 'जेवणाआधी', 'जेवल्यानंतर', 'उपाशीपोटी',
]);

const MED_WORDS = '(?:medicines?|medications?|meds?|tablets?|tabs?|capsules?|caps?|syrups?|injections?|pills?|dawai|dawa|goli)';

function cleanMedicineNameFromLine(line: string): string {
  return line
    .replace(POLITE, '')
    .replace(/^(?:add|log|save|create|record|start|note|track|remind me to take|remind me|take)\s+/i, '')
    .replace(/^(?:(?:a|an|my|new|the|one)\s+)+/i, '')
    .replace(new RegExp(`^${MED_WORDS}\\s+(?:(?:called|named|for)\\s+)?`, 'i'), '')
    .replace(/^(?:rx|tab\.?|cap\.?|syp\.?|inj\.?)\s+/i, '')
    .replace(/\bdr\.?\s+[a-z]+(?:\s+[a-z]+)?/gi, '')
    .replace(/\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|gm|ml|iu)\b/gi, '')
    .replace(/\b(?:od|bd|tds|tid|bid|1-0-1|1-1-1|1-0-0|0-0-1)\b/gi, '')
    .replace(/\b(?:before|after)\s+(?:food|meal|meals|breakfast|lunch|dinner)\b|\bempty\s+stomach\b|\b(?:khana\s+)?khane\s+(?:se\s+pehle|ke\s+baad)\b/gi, '')
    .replace(/\b(?:once|twice|thrice|three times|two times|daily|every\s+day|a day|per day|at night|in the morning|in the evening|in the afternoon|morning|afternoon|evening|night|bedtime|subah|shaam|sham|raat|dopahar|khali pet|teen baar|do baar|ek baar|roz|rozana|for\s+\d+\s+(?:days?|weeks?))\b/gi, '')
    .replace(/\b[01]-[01]-[01]\b/g, '')
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)/gi, '')
    .replace(/\b\d{1,2}:\d{2}\b/g, '')
    .replace(/\b(?:from|starting)?\s*(?:today|tomorrow)\b/gi, '')
    .replace(new RegExp(`\\b${MED_WORDS}\\b`, 'gi'), '')
    .replace(/\b(?:to my list|to the list|in the app|please|reminder|reminders|for me)\b/gi, '')
    .replace(/\b(?:log|add|save) it\b/gi, '')
    // Course length and bill details printed on the same line as the item
    .replace(/\b(?:for|x|×)?\s*\d{1,3}\s*(?:days?|d|weeks?|wks?|months?)\b/gi, '')
    .replace(/(?:\b(?:rs|inr|mrp)\.?|₹)\s*:?\s*[\d,]+(?:\.\d+)?/gi, '')
    .replace(/\bexp(?:iry)?\.?\s*(?:date)?\s*:?\s*\d{1,2}\s*[/-]\s*\d{2,4}/gi, '')
    .replace(/\b(?:batch|b\.?\s*no|qty|quantity|hsn|mfg)\.?\s*:?\s*[a-z0-9/-]+/gi, '')
    .replace(/(?:^|\s)\d+(?:\.\d+)?(?=\s|$)/g, ' ')
    .split(/\s+/)
    // Hindi and Marathi: drop the verb, the medicine word and the little joining words
    .filter((w) => !DEV_DROP.has(w.replace(/[,.!?।]/g, '')))
    .join(' ')
    .replace(/[-–—,:;|।]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(?:\s+(?:at|and|on|of|with|for|to|by|from))+$/i, '')
    .replace(/^(?:(?:at|and|on|of|with|for|to|by|from)\s+)+/i, '');
}

/** Course length: "for 5 days", "x 5 days", "5 days", "2 weeks", "1 month". */
function extractDurationDays(line: string): number | null {
  const low = line.toLowerCase();
  const d = low.match(/\b(?:for|x|×)?\s*(\d{1,3})\s*(?:days?|d)\b(?!\s*ago)/);
  if (d) return Number(d[1]);
  const w = low.match(/\b(?:for|x|×)?\s*(\d{1,2})\s*(?:weeks?|wks?)\b/);
  if (w) return Number(w[1]) * 7;
  const m = low.match(/\b(?:for|x|×)?\s*(\d{1,2})\s*months?\b/);
  if (m) return Number(m[1]) * 30;
  return null;
}

function parseMedicineLine(
  line: string,
  source: 'voice' | 'scan' | 'chat',
  today: string,
  sharedDoctor = ''
): PendingDraft | null {
  // The name is in the first clause that has one: "add Doxinate 10 mg at 9 pm, I feel nausea" is Doxinate
  const clauses = source === 'scan' ? [line] : [...line.split(/\s*[,;]\s*|\s+-\s+/), line];
  const cleaned = clauses.map(cleanMedicineNameFromLine).find((n) => n.length >= 2);
  if (!cleaned) return null;
  const form = detectForm(line);
  const { strength, strengthUnknown } = extractStrength(line);
  const foodInstruction = detectFood(line);
  // Clock times first, then times of day ("morning and night"), then the frequency's usual times
  let reminderTimes = extractExplicitTimes(line);
  if (reminderTimes.length === 0) reminderTimes = slotTimes(line);
  let frequencyType = detectFrequency(line);
  if (reminderTimes.length === 0) reminderTimes = defaultTimesForFrequency(frequencyType);
  if (reminderTimes.length >= 3) frequencyType = 'three_times_daily';
  else if (reminderTimes.length === 2 && frequencyType === 'once_daily') frequencyType = 'twice_daily';
  const durationDays = extractDurationDays(line) ?? 30;
  const startDate = source === 'scan' ? today : extractDate(line, today, 'future') ?? today;
  const endDate = addDays(startDate, Math.max(1, Math.min(180, durationDays)) - 1);

  return {
    id: nextDraftId(),
    kind: 'medicine',
    status: 'pending',
    source,
    warnings: reminderTimes.length === 0 ? ['missing_time'] : undefined,
    medicine: {
      medicineName: cleaned.slice(0, 80),
      strength,
      strengthUnknown,
      form,
      quantityValue: '1',
      quantityUnit: defaultUnitForForm(form),
      foodInstruction,
      frequencyType,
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

const PERIOD_RE = /\b(period|periods|menstrual|menses|mahavari|mahwari|paali|pali)\b/i;
const PERIOD_DEV = ['पीरियड', 'पिरियड', 'माहवारी', 'मासिक धर्म', 'पाळी', 'एमसी'];
const MED_RE = /\b(med|meds|medicine|medicines|medication|tablet|tab|capsule|cap|syrup|injection|pill|pills|dawai|dawa|goli|mg|mcg|iu|folic|iron|calcium|vitamin|progesterone|supplement)\b/i;
const MED_DEV = ['दवा', 'दवाई', 'गोली', 'औषध', 'गोळी', 'टैबलेट', 'टॅबलेट', 'कैप्सूल', 'कॅप्सूल', 'इंजेक्शन', 'सिरप', 'विटामिन', 'व्हिटॅमिन'];
const APPT_RE = /\b(appointment|checkup|check-up|consultation|visit)\b/i;
const APPT_DEV = ['अपॉइंटमेंट', 'अपॉइन्टमेंट', 'चेकअप', 'चेक-अप', 'भेट', 'मुलाकात'];
const NOTE_RE = /\b(note|notes|mood|feel|feeling|felt|question|questions|diary|journal)\b/i;
const NOTE_DEV = ['नोट', 'नोंद', 'मूड', 'महसूस', 'वाटत', 'सवाल', 'प्रश्न'];

/** Removes the "add a note" part so the saved text is what the user wanted to keep. */
function stripCommand(text: string): string {
  return text
    .replace(POLITE, '')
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
export function parseTextToDrafts(
  rawText: string,
  source: 'voice' | 'scan' | 'chat',
  today = getTodayIstDate()
): PendingDraft[] {
  const text = rawText.trim();
  if (!text) return [];
  const low = text.toLowerCase();

  // Extract doctor name if mentioned
  const docMatch = text.match(/\bdr\.?\s+([a-z]+(?:\s+(?!on\b|at\b|for\b|in\b|tomorrow\b|today\b)[a-z]+)?)/i);
  const sharedDoctor = docMatch ? docMatch[1].trim() : '';

  // 1. Scanned Pharmacy Bill / Prescription: parse each medicine-like line
  if (source === 'scan') {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 3);
    const medDrafts: PendingDraft[] = [];
    for (const line of lines) {
      // Header and footer rows; an item row keeps its price or expiry on the same line, so only the start counts
      if (/^(?:grand\s*)?(?:total|subtotal|gst|gstin|tax|invoice|bill|date|amount|net|thank|pharmacy|address|phone|mob|dl\s*no|cashier)\b/i.test(line)) {
        continue;
      }
      const looksLikeMed =
        /\b(tab|tabs|cap|caps|syp|inj|drops|mg|mcg|ml|iu|1-0-1|1-1-1|1-0-0|0-0-1|od|bd|tds|daily|acid|calcium|iron|vitamin|progesterone|folic)\b/i.test(
          line
        );
      if (looksLikeMed) {
        const d = parseMedicineLine(line, 'scan', today, sharedDoctor);
        if (d) medDrafts.push(d);
      }
    }
    if (medDrafts.length > 0) return medDrafts;
    // Fallback: offer the scanned text as a Care Note for Doctor / General review
    return [
      {
        id: nextDraftId(),
        kind: 'note',
        status: 'pending',
        source: 'scan',
        note: {
          category: 'doctor_visit',
          date: today,
          moodTag: '',
          title: SCAN_NOTE_TITLE,
          content: clip(text, DRAFT_LIMITS.scanNote),
        },
      },
    ];
  }

  // 2. Chat / Voice: only an explicit request to save makes a draft
  if (!isSaveRequest(text)) return [];

  const isNote = NOTE_RE.test(low) || hasAny(low, NOTE_DEV);
  const explicitNote = /\bnote\b|नोट|नोंद/i.test(low);

  // Period intent ("add a note about my period cramps" is a note, not a new period)
  if ((PERIOD_RE.test(low) || hasAny(low, PERIOD_DEV)) && !explicitNote) {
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
        period: {
          startDate: extractDate(text, today, 'past') ?? today,
          endDate: '',
          flowIntensity,
          symptoms,
          notes: clip(stripCommand(text), DRAFT_LIMITS.periodNotes),
        },
      },
    ];
  }

  // Appointment intent (skip if explicitly framed as a note for the doctor's next visit)
  if ((APPT_RE.test(low) || hasAny(low, APPT_DEV) || (sharedDoctor && /\b(schedule|book)\b/i.test(low))) && !explicitNote) {
    const times = extractExplicitTimes(text);
    return [
      {
        id: nextDraftId(),
        kind: 'appointment',
        status: 'pending',
        source,
        warnings: [...(sharedDoctor ? [] : ['missing_doctor']), ...(times[0] ? [] : ['missing_time'])],
        appointment: {
          appointmentType: 'Gynecologist',
          doctorName: sharedDoctor,
          clinicOrHospital: '',
          appointmentDate: extractDate(text, today, 'future') ?? today,
          appointmentTime: times[0] || '',
          purpose: '',
          notes: clip(stripCommand(text), DRAFT_LIMITS.appointmentNotes),
        },
      },
    ];
  }

  // Health Vitals intent (after appointments, whose text can hold numbers that look like readings)
  const weightMatch = text.match(/\b(\d{2,3}(?:\.\d+)?)\s*(?:kg|kgs|kilo|kilos)\b/i);
  // A bare NN/NN is often a date ("on 12/12"): blood pressure needs its keyword and a believable range
  const bpRaw =
    text.match(/(?:\bbp\b|blood\s*pressure|बीपी|ब्लड प्रेशर|रक्तदाब)\s*(?:is|was|of|:|=|-)?\s*(\d{2,3})\s*\/\s*(\d{2,3})\b/i) ??
    text.match(/\b(\d{2,3})\s*\/\s*(\d{2,3})\s*(?:bp\b|mm\s*hg|mmhg)/i);
  const bpMatch = bpRaw && +bpRaw[1] >= 70 && +bpRaw[1] <= 250 && +bpRaw[2] >= 40 && +bpRaw[2] <= 150 ? bpRaw : null;
  const sugarMatch = text.match(/\b(?:sugar|glucose|शुगर)\s*(?:level)?\s*(?:is|was|:|=|of)?\s*(\d{2,3})\b/i);
  if ((weightMatch || bpMatch || sugarMatch) && !explicitNote) {
    return [
      {
        id: nextDraftId(),
        kind: 'health',
        status: 'pending',
        source,
        health: {
          date: extractDate(text, today, 'past') ?? today,
          weightKg: weightMatch ? weightMatch[1] : '',
          bloodPressure: bpMatch ? `${bpMatch[1]}/${bpMatch[2]}` : '',
          bloodSugar: sugarMatch ? sugarMatch[1] : '',
          notes: clip(stripCommand(text), DRAFT_LIMITS.healthNotes),
        },
      },
    ];
  }

  // Medicine intent (before notes, so "add folic acid, I feel better on it" is still a medicine).
  // "I took my progesterone, log it" is about a dose, not a new medicine: it becomes a note.
  const aboutADose = /\b(took|taken|missed|skipped|forgot)\b/i.test(low);
  if ((MED_RE.test(low) || hasAny(low, MED_DEV)) && !explicitNote && !aboutADose) {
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
  const content = stripCommand(text) || text;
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
