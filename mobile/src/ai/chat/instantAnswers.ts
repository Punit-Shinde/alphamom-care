import { addDays, diffDays } from '@shared/dateUtils';
import { t, type Language } from '../../i18n/translations';
import { doseAmountLine, medicineSummaryParts, medicineTitle } from '../../utils/doseDisplay';
import { normalizeNumbers } from '../actions/numberWords';
import { ai, type AiKey } from '../i18n';
import { getAppointments, getChildSummary, getCycleSummary, getPregnancyProgress, type HealthSnapshot } from '../tools/healthTools';

/**
 * The questions asked most often, answered straight from her records: no model, so the answer
 * is instant, exact and works on every phone. Anything less clear-cut goes to the model.
 * Pure, so tests run it without the app.
 */

export type InstantIntent = 'nextDose' | 'todayMeds' | 'nextAppointment' | 'pregnancyWeek' | 'vaccineDue' | 'nextPeriod';

/** Where an answer's facts came from, shown under it ("From: medicines"). */
export type SourceKey = 'meds' | 'appts' | 'preg' | 'child' | 'cycle' | 'vitals' | 'notes' | 'daily' | 'trends' | 'upcoming' | 'doctors' | 'treatment';

export interface InstantAnswer {
  intent: InstantIntent;
  text: string;
  sources: SourceKey[];
}

export interface InstantContext {
  lang: Language;
  today: string;
  /** Now, HH:MM (IST) */
  now: string;
  formatDate: (iso: string) => string;
  formatTime: (hhmm: string) => string;
}

// Questions that want more than a fact (a reason, advice, a comparison) go to the model.
const NEEDS_THINKING =
  /\b(?:prepare|notes? for|questions? for|points|summary|summari[sz]e|why|should|safe|can i|could i|is it ok|okay to|explain|meaning|means|side effects?|trend|average|compare|pattern|missed most|how many times|streak|if i|what if|instead)\b|क्यों|क्यूं|चाहिए|सुरक्षित|मतलब|समझा|का\?|काय करू|का घ्याव|सुरक्षित आहे|का आहे/i;

const PATTERNS: Record<InstantIntent, RegExp> = {
  nextDose:
    /\b(?:next|upcoming)\s+(?:dose|medicine|medication|tablet|pill|injection|syrup|reminder)s?\b|\bwhen\b.*\b(?:take|have)\b.*\b(?:next|dose|medicine|tablet|pill)\b|\b(?:which|what) (?:medicine|tablet|pill|dose) (?:now|next)\b|\bagl[ie] (?:dawa|dawai|goli|khurak|dose)\b|अगली (?:दवा|दवाई|खुराक|गोली|डोज़|डोज)|अगला (?:डोज़|डोज|डोस)|पुढ(?:चा|ची|चे) (?:डोस|गोळी|औषध)|अब कौन सी दवा|आता कोणती (?:गोळी|औषध)/i,
  todayMeds:
    /\b(?:today'?s?|todays|tonight'?s?)\s+(?:medicines?|meds|medications?|tablets?|pills?|doses?|schedule)\b|\b(?:medicines?|meds|medications?|tablets?|pills?|doses?)\s+(?:for |left |pending |remaining )?(?:today|tonight)\b|\b(?:what|which)\b.*\b(?:medicines?|meds|tablets?|pills?|doses?)\b.*\b(?:today|tonight)\b|\bmedicine schedule\b|\baaj (?:ki|kaun si|kya) (?:dawa|dawai|goli)|आज (?:की|कौन सी|कौनसी|क्या) (?:दवा|दवाई|दवाइयाँ|दवाइयां|गोली|खुराक)|आज(?:च्या|ची|चे) (?:औषध|गोळ्या|गोळी|डोस)|आज कोणत(?:ी|्या) (?:औषध|गोळ्या|गोळी)/i,
  nextAppointment:
    /\b(?:next|upcoming)\s+(?:appointment|visit|check-?up|consultation|doctor visit|scan)s?\b|\bwhen\b.*\b(?:appointment|check-?up|doctor visit|see (?:the|my) doctor)\b|\bagl[ie] (?:appointment|visit|checkup)\b|अगली (?:अपॉइंटमेंट|अपॉइन्टमेंट|विज़िट|विजिट|चेकअप|मुलाकात)|पुढ(?:ची|चा|चे) (?:अपॉइंटमेंट|अपॉइन्टमेंट|भेट|तपासणी|चेकअप)|डॉक्टर (?:के पास|से मिलने) कब|डॉक्टरकडे कधी/i,
  pregnancyWeek:
    /\b(?:which|what|how many)\s+(?:pregnancy\s+)?weeks?\b.*\b(?:pregnan\w*|am i|i am|now|running|baby)\b|\bhow far along\b|\bpregnancy week\b|\b(?:my|the|what is my|when is my)\s+due date\b|\bedd\b|\bwhen is (?:my|the) (?:baby|delivery) due\b|कितने (?:हफ्ते|हफ़्ते|वीक)|कौन सा (?:हफ्ता|हफ़्ता|वीक)|कितवा (?:आठवडा|वीक)|किती (?:आठवड|वीक)|ड्यू डेट|डिलीवरी कब|डिलिव्हरी कधी|kitne hafte|kaunsa hafta|kitva aathavda/i,
  vaccineDue:
    /\b(?:next|upcoming|pending|due|overdue)\s+(?:vaccine|vaccination|shot|jab|teeka|tika)s?\b|\b(?:which|what)\s+(?:vaccines?|vaccinations?|shots?)\b.*\b(?:due|next|pending|left|now)\b|\bvaccines?\s+(?:due|pending|left)\b|\bwhen\b.*\b(?:vaccine|vaccination|shot)\b|\bagl[ae] (?:teeka|tika)\b|\b(?:kaun ?sa|konsa|kaunsa) (?:teeka|tika)\b|\b(?:teeka|tika|teeke|tike) (?:baaki|baki|due)\b|अगला टीका|अगली वैक्सीन|कौन सा टीका|कौनसा टीका|बाकी टीके|पुढची लस|कोणती लस|राहिलेल्या लसी/i,
  nextPeriod:
    /\b(?:next|upcoming)\s+(?:period|periods|menstruation|cycle)\b|\bwhen\b.*\b(?:period|periods)\b.*\b(?:come|due|start|expected|next)\b|\bcycle day\b|\bwhich day of (?:my )?cycle\b|\bday of my cycle\b|\bam i late\b|\bperiod (?:kab|kadhi)\b|अगला (?:पीरियड|पिरियड|मासिक)|पीरियड कब|पिरियड कब|माहवारी कब|पुढची पाळी|पाळी कधी|साइकिल का (?:कौन सा )?दिन|सायकलचा (?:कितवा )?दिवस/i,
};

/** Which common question this is, or null when it needs the model (or isn't one). */
export function instantIntent(question: string): InstantIntent | null {
  const q = normalizeNumbers(question).trim();
  if (!q || q.split(/\s+/).length > 14 || NEEDS_THINKING.test(q)) return null;
  for (const intent of Object.keys(PATTERNS) as InstantIntent[]) {
    if (PATTERNS[intent].test(q)) return intent;
  }
  return null;
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const isIso = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** The name she knows a child by, looked up fresh (names saved on medicines go stale after a rename). */
function childNameOf(s: HealthSnapshot, id: unknown, fallback: unknown): string {
  return str(s.children.find((c) => c && c.id === id)?.name) || str(fallback);
}

function ownerOf(s: HealthSnapshot, lang: Language, m: any): string {
  if (m?.forMemberType === 'child' || (m?.forMemberId && m?.forMemberType !== 'self')) {
    return childNameOf(s, m.forMemberId, m.forMemberName) || t(lang, 'medForChild');
  }
  return t(lang, 'relMother');
}

function when(c: InstantContext, date: string, time: string): string {
  const tm = time ? c.formatTime(time) : '';
  if (date === c.today) return tm ? ai(c.lang, 'ia_whenToday', { time: tm }) : ai(c.lang, 'ia_onToday');
  if (date === addDays(c.today, 1)) return tm ? ai(c.lang, 'ia_whenTomorrow', { time: tm }) : ai(c.lang, 'ia_inOneDay');
  return tm ? ai(c.lang, 'ia_whenDate', { date: c.formatDate(date), time: tm }) : c.formatDate(date);
}

/** "in 3 days", "tomorrow", "today". */
function inDays(c: InstantContext, n: number): string {
  if (n <= 0) return ai(c.lang, 'ia_onToday');
  if (n === 1) return ai(c.lang, 'ia_inOneDay');
  return ai(c.lang, 'ia_inDays', { n });
}

const OPEN = new Set(['pending', 'snoozed']);
const FOOD: Record<string, 'beforeFood' | 'afterFood'> = { before_food: 'beforeFood', after_food: 'afterFood' };

/** One dose as a list line: "Mother: Iron (100 mg) · 1 Tablet · After Food". */
function doseLine(s: HealthSnapshot, c: InstantContext, d: any, med: any, showOwner: boolean, status = ''): string {
  const parts = [medicineTitle(med?.medicineName ?? d.medicineName, med?.strength)];
  // The dose row's own amount, or the medicine's when the row has none (older and sample data)
  const amount = str(d.quantity).trim()
    ? doseAmountLine(c.lang, d.quantity, med?.displayForm || med?.form)
    : medicineSummaryParts(c.lang, med ?? {}).join(' · ');
  if (amount) parts.push(amount);
  const food = FOOD[str(med?.foodInstruction)];
  if (food) parts.push(t(c.lang, food));
  if (status) parts.push(status);
  return `- ${showOwner ? `**${ownerOf(s, c.lang, med)}:** ` : ''}${parts.filter(Boolean).join(' · ')}`;
}

function medicineDoses(s: HealthSnapshot) {
  const meds = new Map(s.medicines.map((m) => [m.id, m]));
  // Doses of a deleted medicine, or one stopped for good, are not her schedule any more
  const live = (d: any) => {
    const m = meds.get(d.medicineId);
    return Boolean(m) && m.status !== 'discontinued' && m.status !== 'paused';
  };
  return { meds, doses: s.medicineDoses.filter((d) => d && isIso(d.scheduledDate) && live(d)) };
}

function nextDose(s: HealthSnapshot, c: InstantContext): string {
  const { meds, doses } = medicineDoses(s);
  const key = (d: any) => `${d.scheduledDate} ${str(d.scheduledTime)}`;
  const open = doses.filter((d) => OPEN.has(str(d.status))).sort((a, b) => key(a).localeCompare(key(b)));
  const owners = new Set(open.map((d) => ownerOf(s, c.lang, meds.get(d.medicineId))));
  const showOwner = owners.size > 1 || [...owners].some((o) => o !== t(c.lang, 'relMother'));
  // Due earlier today but not marked: say so first, it is what she most needs to know
  const late = open.filter((d) => d.scheduledDate === c.today && str(d.scheduledTime) < c.now);
  const upcoming = open.filter((d) => key(d) >= `${c.today} ${c.now}`);
  const lines: string[] = [];
  if (upcoming.length) {
    const first = upcoming[0];
    const same = upcoming.filter((d) => key(d) === key(first));
    lines.push(ai(c.lang, 'ia_nextDoseHead', { when: when(c, first.scheduledDate, str(first.scheduledTime)) }));
    for (const d of same) lines.push(doseLine(s, c, d, meds.get(d.medicineId), showOwner));
  } else lines.push(ai(c.lang, 'ia_noNextDose'));
  if (late.length) {
    lines.push('', ai(c.lang, 'ia_notMarked'));
    for (const d of late.slice(0, 5)) {
      lines.push(`${doseLine(s, c, d, meds.get(d.medicineId), showOwner)} · ${c.formatTime(str(d.scheduledTime))}`);
    }
  }
  return lines.join('\n');
}

function todayMeds(s: HealthSnapshot, c: InstantContext): string {
  const { meds, doses } = medicineDoses(s);
  const todays = doses
    .filter((d) => d.scheduledDate === c.today)
    .sort((a, b) => str(a.scheduledTime).localeCompare(str(b.scheduledTime)));
  if (!todays.length) return ai(c.lang, 'ia_noDosesToday');
  const done = todays.filter((d) => ['taken', 'skipped'].includes(str(d.status))).length;
  const owners = new Set(todays.map((d) => ownerOf(s, c.lang, meds.get(d.medicineId))));
  const showOwner = owners.size > 1 || [...owners].some((o) => o !== t(c.lang, 'relMother'));
  const statusWord = (st: string) =>
    st === 'taken' ? `✓ ${t(c.lang, 'taken')}` : st === 'skipped' ? t(c.lang, 'skip') : st === 'missed' ? t(c.lang, 'missed') : t(c.lang, 'pendingLabel');
  const lines = [ai(c.lang, 'ia_todayHead', { done, total: todays.length })];
  let lastTime = '';
  for (const d of todays) {
    const time = str(d.scheduledTime);
    if (time !== lastTime) {
      lines.push('', `**${c.formatTime(time)}**`);
      lastTime = time;
    }
    lines.push(doseLine(s, c, d, meds.get(d.medicineId), showOwner, statusWord(str(d.status))));
  }
  return lines.join('\n');
}

function nextAppointment(s: HealthSnapshot, c: InstantContext): string {
  const r = getAppointments(s, { status: 'upcoming', limit: 1 }, c.today);
  const a = r.appointments[0];
  if (!a) return ai(c.lang, 'ia_noAppt');
  const owner = a.for.startsWith('child ') ? a.for.slice(6) : '';
  const lines = [ai(c.lang, 'ia_nextApptHead', { when: when(c, a.date, a.time ?? '') }) + (a.daysFromToday > 1 ? ` (${inDays(c, a.daysFromToday)})` : '')];
  const who = [a.doctor ? `Dr ${a.doctor.replace(/^dr\.?\s*/i, '')}` : '', a.clinic ?? ''].filter(Boolean).join(', ');
  if (owner) lines.push(`- **${owner}**`);
  if (who) lines.push(`- ${who}`);
  if (a.purpose) lines.push(`- ${a.purpose}`);
  return lines.join('\n');
}

function pregnancyWeek(s: HealthSnapshot, c: InstantContext): string {
  const p: any = getPregnancyProgress(s, {}, c.today);
  if (!p.hasActivePregnancy) return ai(c.lang, 'ia_noPreg');
  const m = /^(\d+) weeks (\d+) days$/.exec(str(p.gestationalAge));
  const age = m ? ai(c.lang, 'ia_weeksDays', { w: m[1], d: m[2] }) : str(p.gestationalAge);
  const lines = [ai(c.lang, 'ia_pregWeek', { age, tri: p.trimester })];
  if (isIso(p.estimatedDueDate)) {
    lines.push(ai(c.lang, 'ia_dueDate', { date: c.formatDate(p.estimatedDueDate), n: Math.max(0, Number(p.daysUntilDueDate) || 0) }));
  }
  return lines.join('\n');
}

function vaccineDue(s: HealthSnapshot, c: InstantContext, question: string): string {
  const all = getChildSummary(s, {}, c.today).children;
  if (!all.length) return ai(c.lang, 'ia_noChild');
  // A child named in the question narrows the answer to that child
  const q = question.toLowerCase();
  const named = all.filter((k) => k.name && q.includes(k.name.toLowerCase()));
  const kids = named.length ? named : all;
  const lines: string[] = [];
  for (const k of kids) {
    if (kids.length > 1 || named.length) lines.push(`**${k.name}**`);
    for (const o of k.vaccines.overdue) {
      lines.push(`- ${ai(c.lang, 'ia_vaxOverdue', { vaccine: o.vaccine, date: c.formatDate(o.dueDate) })}`);
    }
    const n = k.vaccines.next;
    if (n) lines.push(`- ${ai(c.lang, 'ia_vaxNext', { vaccine: n.vaccine, date: c.formatDate(n.dueDate), in: inDays(c, diffDays(c.today, n.dueDate)) })}`);
    if (!n && !k.vaccines.overdue.length) lines.push(`- ${ai(c.lang, 'ia_vaxAllDone')}`);
  }
  return lines.join('\n');
}

function nextPeriod(s: HealthSnapshot, c: InstantContext): string {
  const r: any = getCycleSummary(s, { months: 6 }, c.today);
  if (r.predictionsPausedFor) return ai(c.lang, 'ia_cyclePaused');
  if (!isIso(r.lastPeriodStart)) return ai(c.lang, 'ia_noCycle');
  const lines = [ai(c.lang, 'ia_cycleDay', { n: (Number(r.daysSinceLastPeriod) || 0) + 1, date: c.formatDate(r.lastPeriodStart) })];
  if (isIso(r.predictedNextStart)) {
    const n = diffDays(c.today, r.predictedNextStart);
    lines.push(
      n >= 0
        ? ai(c.lang, 'ia_nextPeriod', { date: c.formatDate(r.predictedNextStart), in: inDays(c, n) })
        : ai(c.lang, 'ia_periodLate', { n: -n, date: c.formatDate(r.predictedNextStart) })
    );
  }
  return lines.join('\n');
}

const SOURCES: Record<InstantIntent, SourceKey[]> = {
  nextDose: ['meds'],
  todayMeds: ['meds'],
  nextAppointment: ['appts'],
  pregnancyWeek: ['preg'],
  vaccineDue: ['child'],
  nextPeriod: ['cycle'],
};

/** The answer for a common question, or null when the model should answer it. */
export function instantAnswer(question: string, s: HealthSnapshot, c: InstantContext): InstantAnswer | null {
  const intent = instantIntent(question);
  if (!intent) return null;
  const text =
    intent === 'nextDose'
      ? nextDose(s, c)
      : intent === 'todayMeds'
        ? todayMeds(s, c)
        : intent === 'nextAppointment'
          ? nextAppointment(s, c)
          : intent === 'pregnancyWeek'
            ? pregnancyWeek(s, c)
            : intent === 'vaccineDue'
              ? vaccineDue(s, c, question)
              : nextPeriod(s, c);
  return { intent, text, sources: SOURCES[intent] };
}

/** Record lookups (tool names) to the "From:" words shown under a model answer. */
const TOOL_SOURCE: Record<string, SourceKey> = {
  getCycleSummary: 'cycle',
  getPregnancyProgress: 'preg',
  getMedicationAdherence: 'meds',
  getMedicines: 'meds',
  getTreatmentCycles: 'treatment',
  getAppointments: 'appts',
  searchNotes: 'notes',
  getHealthRecords: 'vitals',
  getChildSummary: 'child',
  getDailyLog: 'daily',
  getHealthTrends: 'trends',
  getUpcoming: 'upcoming',
  getDoctors: 'doctors',
};

export function sourcesForTools(tools: string[]): SourceKey[] {
  return [...new Set(tools.map((n) => TOOL_SOURCE[n]).filter(Boolean))];
}

/** "From: medicines, appointments" in her language; empty when there are none. */
export function sourcesLine(lang: Language, sources: SourceKey[] | undefined): string {
  if (!sources?.length) return '';
  return ai(lang, 'ia_from', { list: sources.map((k) => ai(lang, `src_${k}` as AiKey)).join(', ') });
}
