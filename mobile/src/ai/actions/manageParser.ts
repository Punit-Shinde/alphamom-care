import { getTodayIstDate } from '@shared/dateUtils';
import type { AlphiPage } from '../store';
import { extractDate } from './draftParser';
import type { ManageAction, ManageTarget, PendingDraft } from './draftTypes';
import { normalizeNumbers } from './numberWords';

/**
 * Commands that manage what is already saved (delete, pause, resume, cancel, snooze, period
 * ended, language), opening a page ("open my medicines") and "undo". Each becomes a confirm card,
 * a page change or an undo; nothing is changed without her tap. Pure, so tests run it.
 */

const POLITE =
  /^(?:(?:please|pls|plz|kindly|hey alphi|alphi|ok|okay|can you|could you|would you|will you|can u|could u|i want to|i want you to|i'd like to|i would like to|help me)\s*,?\s+)+/i;

let seq = 0;
const nextId = () => `mg${Date.now().toString(36)}${++seq}`;

// Verbs at the start (English, Hinglish) or at the end (Hindi, Marathi, Hinglish word order)
const DELETE_START = /^(?:delete|remove|erase|clear|discard|hatao|hata do|mitao|डिलीट करो|हटाओ|हटा दो|काढून टाका|डिलीट करा)\b/i;
const DELETE_END = /\s(?:hatao|hata do|delete karo|delete kar do|remove karo|हटाओ|हटा दो|डिलीट करो|डिलीट कर दो|काढून टाका|डिलीट करा)\s*[.!।]*$/i;
const PAUSE_START = /^(?:pause|stop|discontinue|hold|band karo|बंद करो|थांबवा)\b/i;
const PAUSE_END = /\s(?:band karo|band kar do|rok do|pause karo|stop karo|बंद करो|बंद कर दो|रोक दो|बंद करा|थांबवा)\s*[.!।]*$/i;
const RESUME_START = /^(?:resume|restart|start again|unpause|continue|फिर से शुरू करो|पुन्हा सुरू करा)\b/i;
const RESUME_END = /\s(?:resume karo|phir se shuru karo|fir se shuru karo|फिर से शुरू करो|चालू करो|पुन्हा सुरू करा|परत सुरू करा)\s*[.!।]*$/i;
const CANCEL_START = /^(?:cancel|call off|रद्द करो|रद्द करा)\b/i;
const CANCEL_END = /\s(?:cancel karo|cancel kar do|रद्द करो|रद्द कर दो|रद्द करा|कॅन्सल करा)\s*[.!।]*$/i;
const SNOOZE = /\b(?:snooze|remind me (?:again )?(?:in|after))\b|(?:\s|^)(?:बाद में याद दिलाना|नंतर आठवण करा)/i;

const NOTE_WORD = /\b(?:notes?)\b|नोट|नोंद/i;
const APPT_WORD = /\b(?:appointments?|visits?|check-?ups?|consultations?|dr\.?)\b|अपॉइंटमेंट|अपॉइन्टमेंट|डॉक्टर|भेट/i;
const MED_WORD = /\b(?:medicines?|medications?|meds|tablets?|tabs?|pills?|capsules?|syrups?|injections?|reminders?|doses?|goli|dawa|dawai)\b|दवा|दवाई|गोली|औषध|गोळी|गोळ्या/i;
/** "delete everything", "sab hatao": never one card for all of it. */
const EVERYTHING = /\b(?:everything|every\s+thing|all|sab|sabhi|saare|sare)\b|सब|सारे|सगळ|सर्व/i;
const NOT_MEDICINE = /\b(?:reminders? (?:sound|settings?)|notifications?|alarm sound|account|backup|language)\b/i;

const PERIOD_ENDED =
  /\b(?:period|periods|mc|mahwari|paali)\b.*\b(?:ended|over|stopped|finished|done|khatam|band)\b|\b(?:ended|finished)\b.*\bperiod\b|(?:पीरियड|पिरियड|माहवारी|पाळी|मासिक).*(?:खत्म|ख़त्म|बंद|समाप्त|संपली|थांबली)/i;

const LANG_WORDS: [RegExp, string][] = [
  [/\b(?:hindi)\b|हिंदी|हिन्दी/i, 'hi'],
  [/\b(?:marathi)\b|मराठी/i, 'mr'],
  [/\b(?:english)\b|इंग्लिश|इंग्रजी|अंग्रेज़ी|अंग्रेजी/i, 'en'],
];
const LANG_CMD = /\b(?:language|bhasha|switch to|change to|in hindi|in marathi|in english)\b|भाषा/i;

/** Words that are not the record's name. */
const FILLER =
  /\b(?:delete|remove|erase|clear|discard|pause|stop|discontinue|hold|resume|restart|start|again|unpause|continue|cancel|call|off|snooze|remind|me|in|after|for|the|my|a|an|this|that|medicine|medicines|medication|meds|tablet|tablets|tab|pill|pills|capsule|syrup|injection|reminder|reminders|dose|doses|appointment|appointments|visit|check-?up|with|on|note|notes|about|please|it|karo|kar|do|hatao|hata|band|rok|dr|doctor|mera|meri|mere|wali|wala|ki|ka|ke|goli|dawa|dawai|minutes?|mins?|hours?|hrs?|today|tomorrow|now|abhi|pls|plz|ok|okay|yes|right|away)\b|\d+/gi;

function queryFrom(text: string): string {
  return text
    .replace(/(?:दवा|दवाई|गोली|औषध|गोळी|की|का|के|ची|चा|चे|करो|करा|कर दो|हटाओ|हटा दो|बंद|रद्द|अपॉइंटमेंट|नोट|नोंद|डॉक्टर|फिर से शुरू|पुन्हा सुरू|काढून टाका|डिलीट|थांबवा|रोक दो)/g, ' ')
    .replace(FILLER, ' ')
    .replace(/[^a-z0-9\u0900-\u097f\s.]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function draft(action: ManageAction, target: ManageTarget, query: string, value = ''): PendingDraft {
  return {
    id: nextId(),
    kind: 'manage',
    status: 'pending',
    source: 'chat',
    asks: target === 'app' ? [] : [{ key: 'manageWhich' }],
    manage: { action, target, query, recordId: '', recordLabel: '', value },
  };
}

/** A delete / pause / resume / cancel / snooze / period-ended / language command, or null. */
export function parseManage(raw: string, today = getTodayIstDate()): PendingDraft | null {
  const text = normalizeNumbers(raw.trim()).replace(POLITE, '');
  if (!text || /\?\s*$/.test(text)) return null; // a question about stopping is not a command
  const low = text.toLowerCase();

  // Language
  if (LANG_CMD.test(low) && /\b(?:change|switch|set|make|karo|kar do)\b|करो|करा|बदलो|बदला/i.test(low)) {
    const hit = LANG_WORDS.find(([re]) => re.test(low));
    if (hit) return draft('language', 'app', '', hit[1]);
  }

  // Period ended
  if (PERIOD_ENDED.test(low)) {
    return draft('periodEnd', 'period', '', extractDate(text, today, 'past') ?? today);
  }

  // Snooze a dose
  if (SNOOZE.test(low)) {
    const m = low.match(/(\d{1,3})\s*(min|minutes?|mins|hours?|hrs?|मिनट|मिनिट|घंटे|तास)/);
    const minutes = m ? Number(m[1]) * (/^(?:h|घंटे|तास)/.test(m[2]) ? 60 : 1) : 15;
    return draft('snooze', 'dose', queryFrom(text), String(Math.max(5, Math.min(240, minutes))));
  }

  const is = (start: RegExp, end: RegExp) => start.test(text) || end.test(` ${text}`);
  const action: ManageAction | null = is(DELETE_START, DELETE_END)
    ? 'delete'
    : is(CANCEL_START, CANCEL_END)
      ? 'cancel'
      : is(RESUME_START, RESUME_END)
        ? 'resume'
        : is(PAUSE_START, PAUSE_END)
          ? 'pause'
          : null;
  if (!action) return null;
  if (NOT_MEDICINE.test(low)) return null; // settings and the like: their own pages
  if (EVERYTHING.test(low)) return null;
  // "stop", "stop it", "cancel", "delete": nothing named, so not a command on a record
  const query = queryFrom(text);
  if (!query && !MED_WORD.test(low) && !NOTE_WORD.test(low) && !APPT_WORD.test(low)) return null;

  const target: ManageTarget = NOTE_WORD.test(low) ? 'note' : APPT_WORD.test(low) ? 'appointment' : 'medicine';
  // A medicine is stopped by pausing it; an appointment is cancelled, not paused
  const act: ManageAction =
    target === 'medicine' && action === 'cancel'
      ? 'pause'
      : target === 'appointment' && (action === 'pause' || action === 'resume')
        ? 'cancel'
        : target === 'note' && action !== 'delete'
          ? 'delete'
          : action;
  return draft(act, target, query);
}

// "open my medicines", "show vaccines", "go to settings": the page itself, at once
const OPEN_START =
  /^(?:open|show|go to|goto|take me to|navigate to|switch to|kholo|dikhao|kholo na)\b|(?:\s)(?:kholo|dikhao|खोलो|दिखाओ|उघडा|दाखवा)\s*[.!।]*$|^(?:खोलो|दिखाओ|उघडा|दाखवा)\b/i;
const PAGES: [RegExp, AlphiPage][] = [
  [/\b(?:all medicines|medicine list|my medicines|medicines|meds|tablets)\b|दवाइयाँ|दवाइयां|दवा|औषधे|गोळ्या/i, 'medList'],
  [/\b(?:meds (?:&|and) care|care)\b/i, 'medicines'],
  [/\b(?:appointments?|visits?)\b|अपॉइंटमेंट/i, 'appointments'],
  [/\b(?:vaccines?|vaccinations?|child|children|kids?|baby|growth)\b|टीके|लसी|बच्चे|मुले/i, 'children'],
  [/\b(?:pregnancy|ivf|iui|scans?)\b|प्रेग्नेंसी|गर्भ/i, 'pregnancy'],
  [/\b(?:periods?|cycle|fertility)\b|पीरियड|पाळी/i, 'fertility'],
  [/\b(?:notes?)\b|नोट्स|नोंदी/i, 'careNotes'],
  [/\b(?:vitals|weight|bp|blood pressure|sugar)\b|वजन|बीपी/i, 'health'],
  [/\b(?:doctors?)\b|डॉक्टर/i, 'doctors'],
  [/\b(?:pharmacy|chemist)\b/i, 'pharmacy'],
  [/\b(?:insights?|charts?|analytics|trends)\b/i, 'insights'],
  [/\b(?:settings?|account|profile)\b|सेटिंग/i, 'settings'],
  [/\b(?:home)\b|होम/i, 'home'],
];

/** The page "open X" names, or null when it is not a navigation command. */
export function parseOpen(raw: string): AlphiPage | null {
  const text = raw.trim().replace(POLITE, '').replace(/[?.!।]+$/, '');
  if (!OPEN_START.test(text) || text.split(/\s+/).length > 7) return null;
  // "show my next dose" is a question, not a page
  if (/\b(?:next|when|today|tonight|due|how|what|which|my last|history of)\b/i.test(text)) return null;
  for (const [re, page] of PAGES) if (re.test(text)) return page;
  return null;
}

/** "undo", "undo that", "wapas karo", "पूर्ववत करा". */
export function isUndo(raw: string): boolean {
  return /^(?:undo|undo (?:that|it|last)|revert|put it back|wapas karo|vapas karo|वापस करो|पहले जैसा करो|पूर्ववत करा|परत करा)[.!।\s]*$/i.test(raw.trim().replace(POLITE, ''));
}
