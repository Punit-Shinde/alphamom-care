import { deriveActiveMode } from '../../state/activeMode';
import type { HealthSnapshot, ToolName } from '../tools/healthTools';
import { normalizeNumbers } from '../actions/numberWords';

/** The app-wide active mode (pregnancy, transfer, ivf, iui or period) for a snapshot. */
const modeOf = (s: HealthSnapshot) => deriveActiveMode(s, s.journey ?? null);
const inTreatment = (s: HealthSnapshot | undefined) => {
  const m = s ? modeOf(s) : null;
  return m === 'ivf' || m === 'transfer' || m === 'iui';
};

/**
 * Picks tools from the question for small models that cannot call tools reliably
 * ("routed" mode). Matches English, Hindi and Marathi keywords.
 */
export interface RoutedCall {
  name: ToolName;
  args: Record<string, unknown>;
}

/**
 * Keywords match from the start of a word, never inside one: "reason" and "person" are not
 * "son", "kidney" is not "kid", "again" is not "gain", "chocolate" is not "late". Most entries
 * are stems ("pregnan", "vaccin") and match any ending; the short words in WHOLE must be the
 * whole word (an English plural is fine). Devanagari has no \\b in JavaScript, so its edges are
 * "not a Devanagari letter or sign".
 */
const WHOLE = new Set([
  'son', 'kid', 'late', 'list', 'plan', 'egg', 'pill', 'flow', 'bp', 'edd', 'pain', 'pani', 'nind', 'ulti', 'ob', 'pms', 'lmp', 'tika', 'week', 'note',
  'किड', 'लस', 'आज', 'पिल', 'एग', 'वेट', 'मूल',
]);
const LATIN_EDGE = 'a-z0-9';
const DEV_EDGE = '\\u0900-\\u097F';
const escapeRe = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function wordPattern(raw: string): string {
  const w = raw.trim().toLowerCase();
  const dev = /[\u0900-\u097F]/.test(w);
  const edge = dev ? DEV_EDGE : LATIN_EDGE;
  const end = WHOLE.has(w) ? (dev ? `(?![${edge}])` : `(?:s|es)?(?![${edge}])`) : '';
  return `(?:^|[^${edge}])${escapeRe(w)}${end}`;
}
const listRes = new WeakMap<string[], RegExp>();
const wordRes = new Map<string, RegExp>();
function wordsRe(words: string[]): RegExp {
  let re = listRes.get(words);
  if (!re) listRes.set(words, (re = new RegExp(words.map(wordPattern).join('|'))));
  return re;
}
/** The first keyword of the list in the question, matched on word edges. */
function firstWord(q: string, words: string[]): string | undefined {
  return words.find((w) => {
    let re = wordRes.get(w);
    if (!re) wordRes.set(w, (re = new RegExp(wordPattern(w))));
    return re.test(q);
  });
}
const has = (q: string, words: string[]) => wordsRe(words).test(q);

// Each list: English; English words spelled in Devanagari (how people mix them); Hindi and Marathi;
// then Hindi and Marathi typed in Roman letters. Very short Roman words are left out: they match inside others.
const CYCLE = [
  'cycle', 'period', 'menstru', 'ovulat', 'fertil', 'pms', 'lmp',
  'पीरियड', 'पिरियड', 'पीरिअड', 'साइकिल', 'सायकल', 'साईकल', 'ओव्हुलेशन', 'ओव्यूलेशन', 'ओवुलेशन', 'फर्टाइल', 'फर्टिलिटी', 'फर्टिलाइल', 'पीएमएस',
  'माहवारी', 'मासिक', 'चक्र', 'पाळी', 'एमसी', 'ओव्ह्यु', 'ओव्यू', 'अंडोत्सर्ग', 'उपजाऊ', 'प्रजनन',
  'mahwari', 'mahavari', 'masik', 'paali', 'chakra',
];
const MEDS = [
  'medic', 'medicine', 'tablet', 'dose', 'pill', 'vitamin', 'streak', 'adherence', 'missed', 'skip', 'injection', 'capsule', 'supplement',
  'मेडिसिन', 'मेडिसीन', 'मेडिकेशन', 'टैबलेट', 'टॅबलेट', 'टेबलेट', 'डोज़', 'डोज', 'डोस', 'पिल', 'विटामिन', 'व्हिटॅमिन', 'स्ट्रीक', 'मिस', 'स्किप', 'इंजेक्शन', 'कैप्सूल', 'कॅप्सूल', 'सप्लीमेंट',
  'दवा', 'दवाई', 'दवाइयाँ', 'गोली', 'गोलियाँ', 'खुराक', 'औषध', 'गोळी', 'गोळ्या',
  'dawa', 'dawai', 'davai', 'goli', 'golya', 'aushadh', 'khurak',
];
const VISIT = [
  'appointment', 'visit', 'doctor', 'checkup', 'check-up', 'scan', 'ob ', 'obgyn', 'gyn', 'clinic', 'hospital', 'sonography', 'ultrasound',
  'अपॉइंटमेंट', 'अपॉइन्टमेंट', 'अपोइंटमेंट', 'डॉक्टर', 'डॉक्टरां', 'डॉक्टरला', 'डाक्टर', 'चेकअप', 'चेक-अप', 'विज़िट', 'विजिट', 'व्हिजिट', 'स्कैन', 'स्कॅन', 'सोनोग्राफी', 'अल्ट्रासाउंड', 'क्लिनिक', 'हॉस्पिटल', 'गायनैक', 'गायनॅक',
  'मुलाकात', 'भेट', 'तपासणी', 'जाँच', 'जांच',
  'daktar', 'doctr', 'mulakat', 'tapasni', 'jaanch',
];
const PREG = [
  'pregnan', 'trimester', 'due date', 'edd', 'baby size', 'week', 'weight', 'bp', 'blood pressure', 'delivery', 'kick',
  'प्रेग्नेंसी', 'प्रेगनेंसी', 'प्रेग्नन्सी', 'प्रेग्नंसी', 'प्रेग्नेंट', 'ट्राइमेस्टर', 'ट्रायमेस्टर', 'ड्यू डेट', 'डिलीवरी', 'डिलिव्हरी', 'वीक', 'वेट', 'बीपी', 'ब्लड प्रेशर', 'किक',
  'गर्भ', 'तिमाही', 'गरोदर', 'वजन', 'प्रसूति', 'प्रसूती', 'हफ्ते', 'हफ़्ते', 'आठवड',
  'garbh', 'garodar', 'hafte', 'aathavda', 'vajan', 'wajan',
];
// The mother's own readings, kept on the Health Vitals page
const VITALS = [
  'weight', 'bp', 'blood pressure', 'sugar', 'glucose', 'vitals', 'reading',
  'वेट', 'बीपी', 'ब्लड प्रेशर', 'शुगर', 'वजन', 'रक्तदाब', 'साखर',
  'vajan', 'wajan', 'sakhar',
];
// Questions about which medicines there are, rather than how doses went
const MED_LIST = [
  'which medic', 'what medic', 'my medic', 'list', 'taking', 'prescri', 'schedule', 'today',
  'लिस्ट', 'शेड्यूल', 'शेड्युल', 'प्रिस्क्रिप्शन', 'टुडे', 'आज',
  'कौन सी', 'कौनसी', 'कौन-सी', 'सूची', 'कोणती', 'कोणत्या', 'यादी', 'कितनी', 'किती',
  'kaun si', 'konti', 'kontya', 'yaadi',
];
const TREATMENT = [
  'ivf', 'iui', 'embryo', 'transfer', 'retrieval', 'egg', 'stimulation', 'trigger', 'insemination', 'beta', 'hcg', 'follicle', 'treatment',
  'आईवीएफ', 'आयवीएफ', 'आई.वी.एफ', 'आईयूआई', 'आययूआय', 'एम्ब्रियो', 'एम्ब्र्यो', 'ट्रांसफर', 'ट्रान्सफर', 'रिट्रीवल', 'एग', 'एग्ज', 'स्टिमुलेशन', 'ट्रिगर', 'बीटा', 'एचसीजी', 'फॉलिकल', 'ट्रीटमेंट',
  'भ्रूण', 'अंडे', 'अंडी', 'उपचार',
];
const CHILD = [
  'vaccin', 'child', 'kid', 'son', 'daughter', 'growth', 'immuni',
  'वैक्सीन', 'वैक्सिन', 'व्हॅक्सिन', 'व्हॅक्सीन', 'चाइल्ड', 'किड', 'ग्रोथ', 'हाइट', 'हाईट',
  'टीका', 'टीके', 'बच्च', 'शिशु', 'बेटा', 'बेटी', 'लस', 'लसी', 'बाळ', 'मूल', 'मुलगा', 'मुलगी', 'लेकरू',
  'bachha', 'baccha', 'bacche', 'baal', 'mulga', 'mulgi', 'teeka', 'tika',
];
const SYMPTOMS = [
  'cramp', 'pain', 'nause', 'vomit', 'headache', 'bleed', 'spotting', 'flow', 'fever', 'tired', 'fatigue', 'mood', 'acne', 'bloat', 'dizzy', 'travel',
  'क्रैम्प', 'क्रॅम्प', 'पेन', 'स्पॉटिंग', 'ब्लीडिंग', 'फ्लो', 'फीवर', 'मूड', 'एक्ने', 'पिंपल', 'ब्लोटिंग', 'उल्टी', 'उलटी',
  'दर्द', 'दुखणे', 'दुख', 'वेदना', 'मरोड़', 'मळमळ', 'जी मिचला', 'सिरदर्द', 'डोकेदुखी', 'खून', 'रक्तस्राव', 'बुखार', 'ताप', 'थकान', 'थकवा', 'चक्कर', 'मुंहासे', 'मुरुम', 'सूजन', 'पेट फूल',
  'dard', 'dukh', 'ulti', 'bukhar', 'thakan', 'thakva', 'chakkar',
];
const NOTES = ['note', 'wrote', 'symptom', 'नोट', 'सिम्पटम', 'सिम्टम', 'लक्षण', 'नोंद', 'लिखा', 'लिहिल'];
const PREPARE = [
  'prepare', 'next visit', 'questions for', 'summary for', 'points for', 'what should i ask', 'ask my doctor', 'ask the doctor', 'discuss with', 'tell my doctor', 'tell the doctor',
  'तैयार', 'तयार', 'प्रिपेयर', 'प्रिपेअर', 'पॉइंट्स', 'पॉईंट्स', 'समरी', 'सारांश',
  'क्या पूछ', 'क्या बोल', 'काय विचार', 'काय सांग', 'डॉक्टर को बता', 'डॉक्टर से पूछ', 'डॉक्टरांना सांग', 'डॉक्टरांना विचार', 'डॉक्टरला सांग', 'डॉक्टरला विचार',
  'kya puch', 'kya pooch', 'kay vichar', 'kay sang',
];
const DAILY = [
  'sleep', 'slept', 'water', 'drank', 'hydrat', 'kick', 'daily log',
  'स्लीप', 'वॉटर', 'किक', 'नींद', 'सोई', 'पानी', 'पिया', 'झोप', 'झोपले', 'पाणी', 'प्याले',
  'neend', 'nind', 'paani', 'pani', 'zop',
];
const TRENDS = [
  'trend', 'gain', 'gained', 'pattern', 'which time', 'what time', 'most missed', 'miss most', 'usually miss', 'late', 'progress', 'improv', 'compare',
  'ट्रेंड', 'पैटर्न', 'बढ़', 'वाढ', 'किस समय', 'कोणत्या वेळी', 'सबसे ज़्यादा', 'सबसे ज्यादा', 'सर्वात जास्त',
];
const UPCOMING = [
  'upcoming', 'coming up', 'next 30', 'next month', 'this month', 'next week', 'due soon', 'what is next', "what's next", 'plan',
  'आने वाल', 'अगले', 'इस महीने', 'पुढील', 'पुढच्या', 'या महिन्यात', 'येणार',
  'aane wale', 'agle', 'pudhil',
];
const CONTACT = [
  'number', 'phone', 'contact', 'call', 'whatsapp', 'address', 'my doctors', 'which doctor', 'family member',
  'नंबर', 'फ़ोन', 'फोन', 'संपर्क', 'कॉल', 'व्हाट्सएप', 'पता', 'पत्ता', 'परिवार', 'कुटुंब',
];
const PREP_NOTE_DAYS = 60;
/** A visit summary reads more of the history than a normal question. */
const MAX_PREP_CALLS = 7;

function isoDaysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Getting ready for a doctor visit: pull every part of the history the user actually keeps,
 * so the points cover their real situation (IVF, cycle, pregnancy, child, medicines, notes).
 */
function routePrepare(snapshot: HealthSnapshot | undefined): RoutedCall[] {
  const s = snapshot;
  const calls: RoutedCall[] = [{ name: 'getAppointments', args: { status: 'all', limit: 4 } }];
  const activePregnancy = s ? modeOf(s) === 'pregnancy' : false;
  if (activePregnancy) calls.push({ name: 'getPregnancyProgress', args: {} });
  if (s && (s.ivfCycles.length || s.iuiCycles.length)) calls.push({ name: 'getTreatmentCycles', args: { limit: 2 } });
  // During a pregnancy or treatment the natural cycle is paused: it matters less for the visit
  if (!activePregnancy && !inTreatment(s) && (!s || s.periodCycles.length || s.fertilityProfile)) {
    calls.push({ name: 'getCycleSummary', args: { months: 6 } });
  }
  if (s?.children.length) calls.push({ name: 'getChildSummary', args: {} });
  if (!s || s.medicines.length) {
    calls.push({ name: 'getMedicines', args: { status: 'active' } });
    calls.push({ name: 'getMedicationAdherence', args: { days: 30 } });
  }
  if (!activePregnancy && s?.motherHealthRecords?.length) calls.push({ name: 'getHealthRecords', args: { limit: 3 } });
  // Notes hold the user's own questions for the doctor: always keep them
  return [...calls.slice(0, MAX_PREP_CALLS - 1), { name: 'searchNotes', args: { startDate: isoDaysAgo(PREP_NOTE_DAYS) } }];
}


/** Which subjects a question names, for spotting questions too vague to answer well. */
export function questionTopics(question: string) {
  const q = ` ${question.toLowerCase()} `;
  return {
    cycle: has(q, CYCLE),
    meds: has(q, MEDS),
    visit: has(q, VISIT),
    pregnancy: has(q, PREG),
    vitals: has(q, VITALS),
    treatment: has(q, TREATMENT),
    child: has(q, CHILD),
    symptoms: has(q, SYMPTOMS),
    notes: has(q, NOTES),
    prepare: has(q, PREPARE),
    daily: has(q, DAILY),
    trends: has(q, TRENDS),
    upcoming: has(q, UPCOMING),
    contact: has(q, CONTACT),
  };
}

export function routeQuestion(question: string, snapshot?: HealthSnapshot): RoutedCall[] {
  const q = ` ${normalizeNumbers(question).toLowerCase()} `;
  const calls: RoutedCall[] = [];
  const add = (name: ToolName, args: Record<string, unknown>) => {
    if (!calls.some((c) => c.name === name)) calls.push({ name, args });
  };

  const monthsMatch = q.match(/(\d{1,2})\s*(months?|cycles?|महीन|महिन|मंथ|साइकिल|सायकल|mahine|mahin)/);
  if (has(q, PREPARE)) return routePrepare(snapshot);

  const daysMatch = q.match(/(\d{1,3})\s*(days?|डेज़|डेज|डे|दिन|दिवस|din|divas)/);
  const weeksMatch = q.match(/(\d{1,2})\s*(weeks?|वीक|हफ्त|हफ़्त|सप्ताह|आठवड|hafte|hafta)/);
  const days = daysMatch ? Number(daysMatch[1]) : weeksMatch ? Number(weeksMatch[1]) * 7 : /week|वीक|हफ्त|हफ़्त|सप्ताह|आठवड|hafta|hafte/.test(q) ? 7 : 30;

  // A medicine named in the question narrows adherence to it.
  const medName = (snapshot?.medicines ?? [])
    .map((m) => String(m.medicineName || ''))
    .filter((n) => n.length >= 3)
    .sort((a, b) => b.length - a.length)
    .find((n) => q.includes(n.toLowerCase()) || q.includes(n.toLowerCase().split(/[\s+]/)[0]));

  if (has(q, CYCLE)) add('getCycleSummary', { months: monthsMatch ? Math.min(12, Number(monthsMatch[1])) : 6 });
  if (has(q, TREATMENT)) add('getTreatmentCycles', { limit: 2 });
  if (has(q, MEDS) || medName) {
    // Both views: the list answers "what am I taking", adherence answers "how am I doing"
    if (has(q, MED_LIST) || !/miss|skip|streak|adherence|taken|मिस|स्किप|स्ट्रीक|छूट|चुक|बुडाल|ली गई|घेतल/.test(q)) {
      add('getMedicines', { status: 'active', ...(medName ? { medicationName: medName } : {}) });
    }
    add('getMedicationAdherence', { days, ...(medName ? { medicationName: medName } : {}) });
  }
  const activePregnancy = snapshot ? modeOf(snapshot) === 'pregnancy' : undefined;
  // Weight or BP without a pregnancy is a Health Vitals question, not a pregnancy one
  if (has(q, VITALS) && activePregnancy !== true) add('getHealthRecords', {});
  if (has(q, PREG) && !has(q, CHILD) && (activePregnancy !== false || !has(q, VITALS))) add('getPregnancyProgress', {});
  if (has(q, CHILD)) add('getChildSummary', {});
  if (has(q, DAILY)) add('getDailyLog', { days: Math.min(90, days === 30 && !daysMatch ? 7 : days) });
  if (has(q, TRENDS)) add('getHealthTrends', { days: days === 30 && !daysMatch && !weeksMatch ? 30 : days });
  if (has(q, UPCOMING)) add('getUpcoming', {});
  if (has(q, CONTACT) || /\bdr\.?\s+[a-z]/.test(q)) {
    const drName = q.match(/\bdr\.?\s+([a-z]{3,})/)?.[1];
    add('getDoctors', drName ? { name: drName } : {});
  }
  if (has(q, VISIT)) add('getAppointments', { status: /past|last|previous|पिछल|पिछले|मागील|मागच|लास्ट|पास्ट|गयी|झालेल|pichl|magch/.test(q) ? 'past' : 'upcoming', limit: 3 });

  const symptom = firstWord(q, SYMPTOMS)?.trim();
  if (symptom) add('searchNotes', { keyword: symptom });
  else if (has(q, NOTES)) {
    const about = q.match(/(?:about|on|regarding)\s+([a-z]{3,})/);
    if (about) add('searchNotes', { keyword: about[1] });
  }

  if (calls.length === 0) {
    // Nothing named: look at what the user actually keeps, not a fixed set of pages
    const s = snapshot;
    const mode = s ? modeOf(s) : 'period';
    // Mid-treatment, the current IVF / IUI cycle comes first
    if (inTreatment(s)) add('getTreatmentCycles', { limit: 1 });
    if (!s || s.medicines.length) add('getMedicines', { status: 'active' });
    if (mode === 'pregnancy') add('getPregnancyProgress', {});
    if (s?.children.length) add('getChildSummary', {});
    if (s && (s.ivfCycles.length || s.iuiCycles.length)) add('getTreatmentCycles', { limit: 1 });
    if (mode === 'period' && (!s || s.periodCycles.length || s.fertilityProfile)) add('getCycleSummary', { months: 6 });
    if (!s || s.appointments.length) add('getAppointments', { status: 'upcoming', limit: 3 });
    if (calls.length === 0) add('getMedicines', { status: 'active' });
  }
  return calls.slice(0, 3);
}
