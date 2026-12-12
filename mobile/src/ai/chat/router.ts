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

const CYCLE = ['cycle', 'period', 'menstru', 'ovulat', 'fertile', 'pms', 'पीरियड', 'माहवारी', 'मासिक', 'चक्र', 'पाळी', 'ओव्ह्यु', 'ओव्यू'];
const MEDS = ['medic', 'medicine', 'tablet', 'dose', 'pill', 'vitamin', 'streak', 'adherence', 'missed', 'skip', 'दवा', 'दवाई', 'गोली', 'खुराक', 'औषध', 'गोळी', 'डोस'];
const VISIT = ['appointment', 'visit', 'doctor', 'checkup', 'check-up', 'scan', 'ob ', 'obgyn', 'gyn', 'अपॉइंटमेंट', 'डॉक्टर', 'मुलाकात', 'भेट', 'तपासणी'];
const PREG = ['pregnan', 'trimester', 'due date', 'edd', 'baby size', 'week', 'weight', 'bp', 'blood pressure', 'गर्भ', 'प्रेग्नेंसी', 'तिमाही', 'गरोदर', 'वजन'];
const CHILD = ['vaccin', 'child', 'kid', 'son', 'daughter', 'growth', 'immuni', 'टीका', 'टीके', 'बच्च', 'शिशु', 'लस', 'बाळ', 'मूल'];
const SYMPTOMS = ['cramp', 'pain', 'nause', 'vomit', 'headache', 'bleed', 'spotting', 'flow', 'fever', 'tired', 'fatigue', 'mood', 'acne', 'bloat', 'dizzy', 'travel'];
const NOTES = ['note', 'wrote', 'symptom', 'नोट', 'लक्षण', 'नोंद'];
const PREPARE = ['prepare', 'next visit', 'questions for', 'summary for', 'summar', 'तैयार', 'तयार'];

export function routeQuestion(question: string, snapshot?: HealthSnapshot): RoutedCall[] {
  const q = ` ${question.toLowerCase()} `;
  const calls: RoutedCall[] = [];
  const add = (name: ToolName, args: Record<string, unknown>) => {
    if (!calls.some((c) => c.name === name)) calls.push({ name, args });
  };

  const monthsMatch = q.match(/(\d{1,2})\s*(months?|cycles?|महीन|महिन)/);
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
  if (has(q, MEDS) || medName) add('getMedicationAdherence', { days, ...(medName ? { medicationName: medName } : {}) });
  if (has(q, PREG) && !has(q, CHILD)) add('getPregnancyProgress', {});
  if (has(q, CHILD)) add('getChildSummary', {});
  if (has(q, VISIT) || has(q, PREPARE)) add('getAppointments', { status: /past|last|previous|पिछल|मागील/.test(q) ? 'past' : 'upcoming', limit: 3 });

  const symptom = SYMPTOMS.find((s) => q.includes(s));
  if (symptom) add('searchNotes', { keyword: symptom });
  else if (has(q, NOTES)) {
    const about = q.match(/(?:about|on|regarding)\s+([a-z]{3,})/);
    if (about) add('searchNotes', { keyword: about[1] });
  }

  if (has(q, PREPARE)) {
    add('getMedicationAdherence', { days: 30 });
    add('getPregnancyProgress', {});
  }

  if (calls.length === 0) {
    add('getCycleSummary', { months: 6 });
    add('getMedicationAdherence', { days: 7 });
    add('getAppointments', { status: 'upcoming', limit: 3 });
  }
  return calls.slice(0, 3);
}
