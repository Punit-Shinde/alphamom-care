/**
 * Is this message a request to save something, or a question for Alphi? Also the command words
 * taken off a note so the saved text is what she wanted to keep.
 */
import { DOSE_STATEMENT } from './doseLog';
import { escapeRe, POLITE, VAX_GIVEN, VAX_RE } from './draftCommon';

/** Verbs that make a message a save request when it starts with them. */
const LEADING_ADD =
  /^(?:add|log|save|create|record|schedule|book|note|write|jot|enter|track|remind me(?!\s+(?:what|which|when|how|who|where|why|if|whether|of what|about what))|set (?:a |an )?(?:reminder|appointment)|mark|jodo|jod do|likho|likh do|darj karo|lihun|nond kara)\b/i;

/** Words that make a message a save request wherever they are (Hindi and Marathi put the verb last). */
const ANY_ADD_LATIN = /\b(?:add|log|save|jodo|jod do|likho|likh do|darj karo|nond kara|lihun theva|add kara|save kara)\b/i;
export const ANY_ADD_DEVANAGARI = [
  'जोड़ो', 'जोड़ दो', 'जोडो', 'जोड दो', 'जोड़ें', 'लिखो', 'लिख दो', 'लिख लो', 'लिखें', 'दर्ज करो', 'दर्ज करें', 'सेव करो', 'सेव कर दो', 'सेव करें', 'ऐड करो', 'ऐड कर दो', 'नोट करो', 'नोट कर लो', 'नोट कर दो',
  'जोडा', 'लिहा', 'लिहून ठेवा', 'नोंद करा', 'नोंदवा', 'सेव्ह करा', 'ॲड करा', 'अ‍ॅड करा', 'ऍड करा', 'नोट करा',
];

/** Changing something already saved. */
export const EDIT_START =
  /^(?:change|update|edit|modify|move|reschedule|shift|postpone|prepone|correct|fix|badlo|badal do)\b|^(?:बदलो|बदल दो|बदला|बदलून टाका)/i;
/** Hinglish, Hindi and Marathi put the verb later: "iron ka time badlo 8 baje", "आयरन का टाइम बदलो". */
export const EDIT_ANYWHERE = /\b(?:badlo|badal do|change karo|change kar do|update karo)\b|बदलो|बदल दो|बदलून टाका|बदला\b/i;
// "make iron course end on 31 Jan", "set calcium to end on Friday"
const EDIT_END_DATE = /^(?:make|set|extend)\b.*\b(?:end|ends|ending|till|until|upto)\b/i;
export const isEditCommand = (t: string) => EDIT_START.test(t) || EDIT_ANYWHERE.test(t) || EDIT_END_DATE.test(t);
/** Deleting, stopping or cancelling: done on the page itself, not from chat. */
/** A statement that is a log entry, though it has no "add" or "log" word. */
const LOG_STATEMENT =
  /^(?:my\s+|meri\s+|mera\s+)?(?:periods?|mc|mahwari)\s+(?:(?:has\s+|have\s+)?(?:started|came|come|began|begun)|aaj\s+(?:shuru|aaya|aayi|aa gay)|shuru)|^(?:my\s+)?(?:weight|bp|blood pressure|sugar|blood sugar)\s+(?:is|was|today|aaj|:)?\s*\d|^(?:i\s+)?(?:drank|had)\s+\d+\s+(?:glass|glasses|cups?)\b|^(?:i\s+)?slept\s+(?:for\s+)?\d|^(?:the\s+)?baby\s+kicked\s+\d|^(?:मेरा|माझे|माझं)?\s*वजन\s*\d|^(?:मेरी|माझी)?\s*(?:पीरियड|पिरियड|पाळी|माहवारी)\s*(?:आज\s*)?(?:शुरू|आया|आई|आली|सुरू)|(?:वजन|बीपी)\s*\d+.*(?:है|आहे)\s*$/i;

export const RESTRICTED_START =
  /^(?:delete|remove|cancel|stop|pause|resume|restart|discontinue|erase|clear|hatao|hata do|turn (?:off|on)|switch (?:off|on)|mute)\b|^(?:हटाओ|हटा दो|डिलीट|रद्द|बंद करो|बंद करा|काढून टाका)/i;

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

/** A Hindi / Marathi save verb, optionally after "note": "नोंद करा", "नोट जोड़ो", "एक नोट लिखो". Longest first. */
const DEV_CMD = `(?:(?:एक|ही|यह|हे|माझी|मेरी)\\s+)?(?:(?:नोट|नोंद)\\s+)?(?:${[...ANY_ADD_DEVANAGARI]
  .sort((x, y) => y.length - x.length)
  .map(escapeRe)
  .join('|')})`;
/** The verb at the start ("नोंद करा डोकेदुखी आहे") or at the end ("सिरदर्द है, नोट करो"), with "नोट:" alone too. */
const DEV_CMD_START = new RegExp(`^(?:${DEV_CMD}(?=[\\s:,\\-–—]|$)|(?:नोट|नोंद)(?=\\s*:))\\s*[:\\-–—,]?\\s*`);
const DEV_CMD_END = new RegExp(`[\\s,.;:\\-–—]*(?:^|\\s)${DEV_CMD}[\\s.!।]*$`);

/** Removes the "add a note" part so the saved text is what the user wanted to keep. */
export function stripCommand(text: string): string {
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
