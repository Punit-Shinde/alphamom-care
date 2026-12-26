/**
 * Small pieces every draft builder shares: ids, text limits and the keyword lists that say what
 * a message is about.
 */
import type { PendingDraft } from './draftTypes';

let draftSeq = 0;
export const nextDraftId = () => `draft_${Date.now().toString(36)}_${++draftSeq}`;

/** Server limits for free text, so a long message never makes the save fail. */
/** Placeholder title of a scanned note; the chat swaps in the translated title. */
export const SCAN_NOTE_TITLE = 'Scanned Note / Document';
export const DRAFT_LIMITS = { periodNotes: 500, healthNotes: 1000, appointmentNotes: 1000, noteContent: 2000, scanNote: 1500 };
export const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

/** Polite openings taken off before a message is read ("please", "can you", "hey alphi"). */
export const POLITE = /^(?:(?:please|pls|plz|kindly|hey alphi|alphi|ok|okay|can you|could you|would you|will you|can u|could u|i want to|i want you to|i'd like to|i would like to|help me)\s*,?\s+)+/i;

export const hasAny = (low: string, words: string[]) => words.some((w) => low.includes(w));
export const escapeRe = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const VAX_RE =
  /\b(?:vaccin\w*|shots?|jabs?|teeka|tika|immuni[sz]\w*|bcg|opv|ipv|penta\w*|rota\w*|mmr|measles|hep(?:atitis)?\s*b|dpt|pcv|typhoid)\b|टीका|टीके|वैक्सीन|लस/i;
export const VAX_GIVEN = /\b(?:got|given|gave|took|taken|done|completed|lagwaya|lagaya|lagwa)\b|लगवाया|लगाया|लगा|लगी|दिली|दिला|घेतली|घेतला|झाली|झाला/i;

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

export const PERIOD_RE = /\b(period|periods|menstrual|menses|mahavari|mahwari|paali|pali)\b/i;
export const PERIOD_DEV = ['पीरियड', 'पिरियड', 'माहवारी', 'मासिक धर्म', 'पाळी', 'एमसी'];
export const MED_RE = /\b(med|meds|medicine|medicines|medication|tablet|tab|capsule|cap|syrup|injection|pill|pills|dawai|dawa|goli|mg|mcg|iu|folic|iron|calcium|vitamin|progesterone|supplement)\b/i;
export const MED_DEV = ['दवा', 'दवाई', 'गोली', 'औषध', 'गोळी', 'टैबलेट', 'टॅबलेट', 'कैप्सूल', 'कॅप्सूल', 'इंजेक्शन', 'सिरप', 'विटामिन', 'व्हिटॅमिन'];
export const APPT_RE = /\b(appointment|checkup|check-up|consultation|visit)\b/i;
export const APPT_DEV = ['अपॉइंटमेंट', 'अपॉइन्टमेंट', 'चेकअप', 'चेक-अप', 'भेट', 'मुलाकात'];
export const NOTE_RE = /\b(note|notes|mood|feel|feeling|felt|question|questions|diary|journal)\b/i;
export const NOTE_DEV = ['नोट', 'नोंद', 'मूड', 'महसूस', 'वाटत', 'सवाल', 'प्रश्न'];

/** Who said it: typed, spoken or read from a photo. */
export type DraftSource = PendingDraft['source'];
