import type { HealthSnapshot, ToolName } from '../tools/healthTools';

/**
 * Picks tools from the question for small models that cannot call tools reliably
 * ("routed" mode). Matches English, Hindi and Marathi keywords.
 */
export interface RoutedCall {
  name: ToolName;
  args: Record<string, unknown>;
}

const has = (q: string, words: string[]) => words.some((w) => q.includes(w));

const CYCLE = ['cycle', 'period', 'menstru', 'ovulat', 'fertil', 'pms', 'lmp', 'पीरियड', 'माहवारी', 'मासिक', 'चक्र', 'पाळी', 'ओव्ह्यु', 'ओव्यू'];
const MEDS = ['medic', 'medicine', 'tablet', 'dose', 'pill', 'vitamin', 'streak', 'adherence', 'missed', 'skip', 'दवा', 'दवाई', 'गोली', 'खुराक', 'औषध', 'गोळी', 'डोस'];
const VISIT = ['appointment', 'visit', 'doctor', 'checkup', 'check-up', 'scan', 'ob ', 'obgyn', 'gyn', 'अपॉइंटमेंट', 'डॉक्टर', 'मुलाकात', 'भेट', 'तपासणी'];
const PREG = ['pregnan', 'trimester', 'due date', 'edd', 'baby size', 'week', 'weight', 'bp', 'blood pressure', 'गर्भ', 'प्रेग्नेंसी', 'तिमाही', 'गरोदर', 'वजन'];
// Questions about which medicines there are, rather than how doses went
const MED_LIST = ['which medic', 'what medic', 'my medic', 'list', 'taking', 'prescri', 'schedule', 'today', 'कौन सी दवा', 'कौनसी', 'सूची', 'कोणती', 'यादी'];
const TREATMENT = ['ivf', 'iui', 'embryo', 'transfer', 'retrieval', 'egg', 'stimulation', 'trigger', 'insemination', 'beta', 'hcg', 'आईवीएफ', 'आयवीएफ', 'भ्रूण'];
const CHILD = ['vaccin', 'child', 'kid', 'son', 'daughter', 'growth', 'immuni', 'टीका', 'टीके', 'बच्च', 'शिशु', 'लस', 'बाळ', 'मूल'];
const SYMPTOMS = ['cramp', 'pain', 'nause', 'vomit', 'headache', 'bleed', 'spotting', 'flow', 'fever', 'tired', 'fatigue', 'mood', 'acne', 'bloat', 'dizzy', 'travel'];
const NOTES = ['note', 'wrote', 'symptom', 'नोट', 'लक्षण', 'नोंद'];
const PREPARE = [
  'prepare', 'next visit', 'questions for', 'summary for', 'points for', 'what should i ask', 'ask my doctor', 'ask the doctor', 'discuss with', 'tell my doctor', 'tell the doctor',
  'तैयार', 'तयार', 'क्या पूछ', 'काय विचार', 'डॉक्टर को बता', 'डॉक्टरांना सांग',
];
const PREP_NOTE_DAYS = 60;
/** A visit summary reads more of the history than a normal question. */
const MAX_PREP_CALLS = 6;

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
  const activePregnancy = s?.pregnancies.some((p) => p?.isActive === true || p?.isActive === 1);
  if (activePregnancy) calls.push({ name: 'getPregnancyProgress', args: {} });
  if (s && (s.ivfCycles.length || s.iuiCycles.length)) calls.push({ name: 'getTreatmentCycles', args: { limit: 2 } });
  if (!activePregnancy && (!s || s.periodCycles.length || s.fertilityProfile)) calls.push({ name: 'getCycleSummary', args: { months: 6 } });
  if (s?.children.length) calls.push({ name: 'getChildSummary', args: {} });
  if (!s || s.medicines.length) {
    calls.push({ name: 'getMedicines', args: { status: 'active' } });
    calls.push({ name: 'getMedicationAdherence', args: { days: 30 } });
  }
  calls.push({ name: 'searchNotes', args: { startDate: isoDaysAgo(PREP_NOTE_DAYS) } });
  return calls.slice(0, MAX_PREP_CALLS);
}


export function routeQuestion(question: string, snapshot?: HealthSnapshot): RoutedCall[] {
  const q = ` ${question.toLowerCase()} `;
  const calls: RoutedCall[] = [];
  const add = (name: ToolName, args: Record<string, unknown>) => {
    if (!calls.some((c) => c.name === name)) calls.push({ name, args });
  };

  const monthsMatch = q.match(/(\d{1,2})\s*(months?|cycles?|महीन|महिन)/);
  if (has(q, PREPARE)) return routePrepare(snapshot);

  const daysMatch = q.match(/(\d{1,3})\s*(days?|दिन|दिवस)/);
  const weeksMatch = q.match(/(\d{1,2})\s*(weeks?|सप्ताह|आठवड)/);
  const days = daysMatch ? Number(daysMatch[1]) : weeksMatch ? Number(weeksMatch[1]) * 7 : /week|सप्ताह|आठवड/.test(q) ? 7 : 30;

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
    if (has(q, MED_LIST) || !/missed|skip|streak|adherence|taken|छूट|चुक/.test(q)) {
      add('getMedicines', { status: 'active', ...(medName ? { medicationName: medName } : {}) });
    }
    add('getMedicationAdherence', { days, ...(medName ? { medicationName: medName } : {}) });
  }
  if (has(q, PREG) && !has(q, CHILD)) add('getPregnancyProgress', {});
  if (has(q, CHILD)) add('getChildSummary', {});
  if (has(q, VISIT)) add('getAppointments', { status: /past|last|previous|पिछल|मागील/.test(q) ? 'past' : 'upcoming', limit: 3 });

  const symptom = SYMPTOMS.find((s) => q.includes(s));
  if (symptom) add('searchNotes', { keyword: symptom });
  else if (has(q, NOTES)) {
    const about = q.match(/(?:about|on|regarding)\s+([a-z]{3,})/);
    if (about) add('searchNotes', { keyword: about[1] });
  }

  if (calls.length === 0) {
    // Nothing named: look at what the user actually keeps, not a fixed set of pages
    const s = snapshot;
    if (!s || s.medicines.length) add('getMedicines', { status: 'active' });
    if (s?.pregnancies.some((p) => p?.isActive === true || p?.isActive === 1)) add('getPregnancyProgress', {});
    if (s?.children.length) add('getChildSummary', {});
    if (s && (s.ivfCycles.length || s.iuiCycles.length)) add('getTreatmentCycles', { limit: 1 });
    if (!s || s.periodCycles.length || s.fertilityProfile) add('getCycleSummary', { months: 6 });
    if (!s || s.appointments.length) add('getAppointments', { status: 'upcoming', limit: 3 });
    if (calls.length === 0) add('getMedicines', { status: 'active' });
  }
  return calls.slice(0, 3);
}
