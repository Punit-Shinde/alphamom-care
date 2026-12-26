import { getTodayIstDate } from '@shared/dateUtils';
import { t, type Language } from '../../i18n/translations';
import type { HealthSnapshot } from '../tools/healthTools';
import { deriveActiveMode } from '../../state/activeMode';
import { questionTopics } from './router';
import { isModuleVisible, type PhaseProfile } from '@shared/phaseProfile';

/**
 * A question that could mean more than one thing. Alphi shows the choices; each one sends a
 * clearer question. "Ask as it is" sends the original.
 */
export interface Clarification {
  title: string;
  options: { label: string; question: string }[];
}

const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

const GREETING =
  /^(?:hi|hii+|hello|hey|thanks|thank you|thx|ok|okay|cool|great|nice|bye|good (?:morning|afternoon|evening|night)|namaste|namaskar)\b|^(?:नमस्ते|नमस्कार|धन्यवाद|शुक्रिया|ठीक है|हाय|हॅलो)/i;
/** A range already named: a number of days or weeks, or a calendar word. */
const HAS_RANGE =
  /\d+\s*(?:days?|weeks?|months?|दिन|दिवस|हफ्त|आठवड|महीन|महिन)|\b(?:today|yesterday|this week|last week|this month|last month|week|month|year)\b|आज|कल|काल|इस हफ्ते|या आठवड्यात|इस महीने|या महिन्यात/i;
const ASKS_OVER_TIME =
  /\b(?:average|avg|trend|trends|pattern|adherence|progress|compare|how often|how many times|how am i doing|how have i been|how well)\b|औसत|सरासरी|ट्रेंड|पैटर्न|कितनी बार|किती वेळा/i;
/** "it", "my tablet", "the dose": one medicine, not named. */
const ONE_MEDICINE =
  /\b(?:this medicine|my medicine|my tablet|the tablet|this tablet|my dose|the dose|next dose|my pill|the pill|my injection)\b|यह दवा|ये दवा|मेरी दवा|यह गोली|ही गोळी|हे औषध|माझे औषध|माझी गोळी/i;
/** Asking how things are, with no subject: "how am I doing?", "any update?". */
const STATUS =
  /\b(?:how am i|how am i doing|how is everything|how's everything|how are things|any updates?|any news|what'?s new|status|overview|summary|report|update me)\b|कैसा चल|क्या हाल|सब ठीक|कसं चाललंय|काय चाललंय|सगळं ठीक|अपडेट|सारांश/i;
/**
 * Routine questions the app answers across every medicine at once (streak, today's doses, missed,
 * the next dose, the list). "My medicine" there means all of them, so there is nothing to pick.
 */
const ALL_MEDS_ROUTINE =
  /\b(?:streaks?|list|schedule|took|taken|miss|missed|skip|skipped|due|next dose|remind|reminders?|pending|left|today|tonight|yesterday)\b|स्ट्रीक|सिलसिला|सलग|सूची|यादी|शेड्यूल|ली\?|ली क्या|लिया|छूट|मिस|बाकी|आज|घेतल|चुकल|बुडाल/i;
/** Short replies to what Alphi just said. */
const FOLLOW_UP =
  /^(?:yes|yeah|yep|yup|no|nope|nah|why|why not|how|really|sure|ok|okay|and|what about|haan|ha|han|nahi|nahin|kyu|kyun|kyon|kaise|aur|ho|nako|ka|हाँ|हां|हो|नहीं|नाही|क्यों|क्यूं|का|कैसे|कसे|और|आणि)\b|^(?:हाँ|हां|हो|नहीं|नाही|क्यों|क्यूं|का|कैसे|कसे|और|आणि)/i;
const ALL_WORDS = /\b(?:all|every|each|both|medicines|tablets|pills|kids|children)\b|सभी|सारी|सब|सगळ्या|सर्व|दोनों|दोन्ही/i;

/**
 * Returns choices when the question is unclear for the records this user keeps, else null.
 * Only one thing is asked per question: which medicine or child, then the time span, then the topic.
 */
export function clarifyQuestion(
  question: string,
  s: HealthSnapshot,
  lang: Language,
  today = getTodayIstDate(),
  /** Her stage: topics of hidden modules are not offered */
  profile?: PhaseProfile,
  /** Right after an Alphi reply: a short "yes", "why?" or "and Aarav?" is a follow-up, not a new topic */
  followUp = false
): Clarification | null {
  const q = question.trim();
  if (!q || GREETING.test(q)) return null;
  const low = q.toLowerCase();
  const topics = questionTopics(q);

  // Which medicine, when the question means one but names none
  const active = s.medicines.filter((m) => m?.status === 'active' && String(m.medicineName || '').trim());
  const namesOne = active.some((m) => {
    const n = String(m.medicineName).toLowerCase();
    return low.includes(n) || low.includes(n.split(/[\s+]/)[0]);
  });
  if (active.length > 1 && !namesOne && ONE_MEDICINE.test(low) && !ALL_MEDS_ROUTINE.test(low) && !ALL_WORDS.test(low) && !ASKS_OVER_TIME.test(low)) {
    const names = [...new Set(active.map((m) => String(m.medicineName).trim()))].slice(0, 5);
    if (names.length > 1) {
      return {
        title: t(lang, 'clarifyMed'),
        options: [
          ...names.map((name) => ({ label: name, question: `${q} ${fill(t(lang, 'clarifyAbout'), { name })}` })),
          { label: t(lang, 'clarifyAllMeds'), question: `${q} ${fill(t(lang, 'clarifyAbout'), { name: t(lang, 'clarifyAllMeds') })}` },
        ],
      };
    }
  }

  // Which child, with more than one and none named
  if (topics.child && s.children.length > 1 && !ALL_WORDS.test(low)) {
    const kids = s.children.map((c) => String(c?.name || '').trim()).filter(Boolean);
    if (kids.length > 1 && !kids.some((k) => low.includes(k.toLowerCase()))) {
      return {
        title: t(lang, 'clarifyChild'),
        options: [
          ...kids.slice(0, 5).map((name) => ({ label: name, question: `${q} ${fill(t(lang, 'clarifyFor'), { name })}` })),
          { label: t(lang, 'clarifyAllChildren'), question: `${q} ${fill(t(lang, 'clarifyFor'), { name: t(lang, 'clarifyAllChildren') })}` },
        ],
      };
    }
  }

  // Which time span, for averages and trends with none named
  const overTime = topics.meds || topics.daily || topics.vitals || topics.trends || topics.cycle;
  if (overTime && ASKS_OVER_TIME.test(low) && !HAS_RANGE.test(low)) {
    return {
      title: t(lang, 'clarifyRange'),
      options: [
        { label: t(lang, 'clarifyRange7'), question: `${q} ${t(lang, 'clarifyRangeQ7')}` },
        { label: t(lang, 'clarifyRange30'), question: `${q} ${t(lang, 'clarifyRangeQ30')}` },
        { label: t(lang, 'clarifyRange90'), question: `${q} ${t(lang, 'clarifyRangeQ90')}` },
      ],
    };
  }

  // No subject at all ("how am I doing?", "any update?"): offer what this user actually keeps
  const named = Object.values(topics).some(Boolean);
  const words = low.split(/\s+/).filter(Boolean).length;
  // The topic picker is for a short message that starts a conversation, never for a reply to Alphi
  if (!named && (STATUS.test(low) || (words <= 2 && !followUp)) && !(followUp && FOLLOW_UP.test(low))) {
    // Same active mode as the rest of the app: pregnancy, an IVF / IUI cycle, or the period cycle
    const mode = deriveActiveMode(s, s.journey ?? null);
    const opts: { label: string; question: string }[] = [];
    if (active.length) opts.push({ label: t(lang, 'topicMeds'), question: t(lang, 'topicMedsQ') });
    if (mode === 'pregnancy') opts.push({ label: t(lang, 'topicPregnancy'), question: t(lang, 'topicPregnancyQ') });
    else if (mode !== 'period') opts.push({ label: t(lang, 'topicTreatment'), question: t(lang, 'topicTreatmentQ') });
    else if ((s.periodCycles.length || s.fertilityProfile) && (!profile || isModuleVisible(profile, 'fertility'))) opts.push({ label: t(lang, 'topicCycle'), question: t(lang, 'topicCycleQ') });
    if (s.children.length && (!profile || isModuleVisible(profile, 'children'))) opts.push({ label: t(lang, 'topicChild'), question: t(lang, 'topicChildQ') });
    if (s.appointments.some((a) => String(a?.appointmentDate) >= today)) opts.push({ label: t(lang, 'topicAppts'), question: t(lang, 'topicApptsQ') });
    if (s.dailyLogs.length) opts.push({ label: t(lang, 'topicDaily'), question: t(lang, 'topicDailyQ') });
    if (s.motherHealthRecords.length) opts.push({ label: t(lang, 'topicVitals'), question: t(lang, 'topicVitalsQ') });
    // With one subject or none there is nothing to choose between
    if (opts.length >= 2) {
      opts.push({ label: t(lang, 'topicAll'), question: t(lang, 'topicAllQ') });
      return { title: t(lang, 'clarifyTopic'), options: opts.slice(0, 7) };
    }
  }
  return null;
}
