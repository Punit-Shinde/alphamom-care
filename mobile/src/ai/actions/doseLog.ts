import type { PendingDraft } from './draftTypes';

/**
 * "I took my iron", "मैंने आयरन की गोली ली", "मी आयर्न घेतली", "I forgot iron yesterday",
 * "I didn't take iron today": marking a dose taken or skipped. Which dose is asked once that
 * day's doses are known. Pure, so tests run it.
 */

/** A statement about a dose (taken, skipped, forgotten), in English, Hinglish, Hindi and Marathi. */
export const DOSE_STATEMENT =
  /^(?:i\s+)?(?:(?:have|had|just|already)\s+)*(?:took|taken|skipped|missed|forgot)\b|^(?:i\s+)?(?:did\s*n[o']?t|didnt|have\s*n[o']?t|havent|never)\s+(?:take|taken|had)\b|मैंने\s.*\s(?:ले ली|ली है|लिया|ली|खा ली|खाई|नहीं ली|नही ली)\s*[।.!]*$|^मैं\s.*(?:भूल गई|भूल गया|लेना भूल)|मी\s.*(?:घेतल|विसरले|विसरली|घ्यायला विसर)|(?:नहीं|नही)\s+(?:ली|लिया|खाई)\s*[।.!]*$|घेतली नाही|घेतला नाही|^[a-z0-9 .-]{2,40}\s(?:le li|le liya|kha li|kha liya|li hai|le li hai|nahi li|nahi liya|bhool gayi|bhul gayi|bhool gaya|bhul gaya)\s*[.!]*$/i;

/** The message is about a dose, wherever the words are. */
export const ABOUT_A_DOSE =
  /\b(?:took|taken|missed|skipped|forgot|did\s*n[o']?t\s+take|didnt\s+take|have\s*n[o']?t\s+taken|le li|le liya|kha li|kha liya|nahi li|nahi liya)\b|ले ली|ली है|लिया|(?:^|\s)(?:ली|खाई)(?=\s|[।.!]|$)|खा ली|घेतल|विसरले|विसरली|भूल गई|भूल गया/i;

/** Not taken: skipped, missed, forgotten or "didn't take". */
const NOT_TAKEN =
  /\b(?:skipped|skip|missed|forgot|forget|did\s*n[o']?t\s+take|didnt\s+take|have\s*n[o']?t\s+taken|havent\s+taken|not\s+taken|never\s+took|nahi li|nahi liya|bhool|bhul)\b|नहीं ली|नहीं लिया|नही ली|नहीं खाई|भूल|घेतली नाही|घेतला नाही|विसर|चुकली/i;

/** Words of the statement that are not the medicine's name. */
const LATIN_WORDS =
  /\b(?:i|have|has|had|just|already|took|taken|take|missed|skipped|skip|forgot|forget|did|didn'?t|didnt|not|haven'?t|havent|never|to|mark(?:ed)?|as|my|dose|doses|today|yesterday|kal|it|this|morning|night|le|li|liya|kha|hai|ki|ka|goli|nahi|bhool|bhul|gayi|gaya)\b/gi;
const DEV_WORDS = new Set([
  'मैंने', 'मैं', 'मी', 'ली', 'लिया', 'ले', 'है', 'खा', 'खाई', 'नहीं', 'नही', 'भूल', 'गई', 'गया', 'लेना', 'की', 'का', 'के', 'गोली', 'दवा', 'दवाई',
  'घेतली', 'घेतला', 'घेतल्या', 'घेतले', 'घ्यायला', 'नाही', 'विसरले', 'विसरली', 'माझी', 'माझा', 'मेरी', 'मेरा', 'गोळी', 'औषध', 'आज', 'कल', 'काल',
  'सुबह', 'रात', 'सकाळी', 'रात्री',
]);

/** Common medicine words written in Devanagari, so they match the names she saved in English. */
const DEV_MEDICINE: Record<string, string> = {
  'आयरन': 'iron', 'आयर्न': 'iron', 'आइरन': 'iron', 'आयरन्': 'iron',
  'कैल्शियम': 'calcium', 'कॅल्शियम': 'calcium', 'कैल्सियम': 'calcium', 'कॅल्शिअम': 'calcium',
  'फोलिक': 'folic', 'फॉलिक': 'folic', 'एसिड': 'acid', 'ॲसिड': 'acid', 'अ‍ॅसिड': 'acid', 'ऍसिड': 'acid',
  'विटामिन': 'vitamin', 'व्हिटॅमिन': 'vitamin', 'प्रोजेस्टेरोन': 'progesterone', 'थायरॉइड': 'thyroid', 'थायरॉईड': 'thyroid',
};

/** "iron and folic acid", "आयरन और कैल्शियम": one card per medicine. */
const AND_SPLIT = /\s*,\s*|\s+(?:and|aur|plus|&|और|आणि|व)\s+/i;

const pad = (n: number) => String(n).padStart(2, '0');

export interface DoseLogHelpers {
  cleanName: (text: string) => string;
  explicitTimes: (text: string) => string[];
  pastDate: (text: string) => string | null;
  nextId: () => string;
}

/** One dose card per medicine named; one card with no name when none is. */
export function parseDoseLog(text: string, source: PendingDraft['source'], today: string, h: DoseLogHelpers): PendingDraft[] {
  const low = text.toLowerCase();
  const skipped = NOT_TAKEN.test(low);
  // "I forgot iron yesterday": that day's dose. Never a day ahead.
  const said = h.pastDate(text);
  const date = said && said < today ? said : undefined;
  // "took my calcium late at 11": the time she took it
  const bareAt = low.match(/\b(?:at|around|by)\s+(\d{1,2})(?::(\d{2}))?\b(?!\s*(?:am|pm|a\.m|p\.m))/);
  // A bare "at 11": 7 to 11 is the morning, 1 to 6 the afternoon (the server never saves a future time)
  const bareTime =
    bareAt && Number(bareAt[1]) >= 1 && Number(bareAt[1]) <= 12
      ? `${pad(Number(bareAt[1]) <= 6 ? Number(bareAt[1]) + 12 : Number(bareAt[1]) % 24)}:${bareAt[2] ?? '00'}`
      : '';
  const takenTime = !skipped && /\b(?:at|around|by|late)\b|बजे|वाजता|baje/i.test(low) ? (h.explicitTimes(text)[0] ?? bareTime) : '';
  const rest = text
    .replace(/\b(?:late|at|around)\b\s*(?:\d{1,2}(?::\d{2})?\s*(?:am|pm)?)?/gi, ' ')
    .replace(LATIN_WORDS, ' ')
    .split(/\s+/)
    .filter((w) => !DEV_WORDS.has(w.replace(/[,.!?।]/g, '')))
    .join(' ');
  const names = rest
    .split(AND_SPLIT)
    .map((part) =>
      h
        .cleanName(part)
        .split(/\s+/)
        .map((w) => DEV_MEDICINE[w] ?? w)
        .join(' ')
        .replace(/^(?:of|the)\s+/i, '')
        .trim()
    )
    .filter((n) => n.length >= 2);
  return (names.length ? names.slice(0, 4) : ['']).map((name) => ({
    id: h.nextId(),
    kind: 'dose',
    status: 'pending',
    source,
    asks: [{ key: 'doseWhich' }],
    dose: {
      medicineName: name.slice(0, 80),
      action: skipped ? 'skip' : 'taken',
      doseId: '',
      scheduledTime: '',
      ...(takenTime ? { takenTime } : {}),
      ...(date ? { date } : {}),
    },
  }));
}
