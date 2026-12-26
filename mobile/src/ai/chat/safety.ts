/**
 * Safety checks that run before anything else in Alphi, with no model: danger signs that need a
 * doctor now, and questions about changing a medicine dose. Pure, so the tests run them.
 *
 * The danger list is kept to clear warning signs (heavy bleeding, baby not moving, fits, water
 * broke, trouble breathing, thoughts of self-harm...). A sign that is denied ("no bleeding",
 * "I don't have chest pain", "खून नहीं आ रहा") does not count.
 */

export type UrgentKind = 'medical' | 'mind';

interface Rule {
  re: RegExp;
  /** The words themselves can be denied ("no chest pain"). Off for rules whose meaning is already a "not". */
  negatable: boolean;
  kind: UrgentKind;
  /** Not this sign after all when these words are in the message ("heavy period", "lots of blood tests"). */
  unless?: RegExp;
}

/** Heavy period flow and blood tests are not the heavy bleeding meant here. */
const NOT_BLEEDING =
  /\b(?:periods?|menstrua\w*|mc|blood\s+(?:tests?|reports?|sugar|pressure|group|work|count|donation))\b|पीरियड|पिरियड|माहवारी|मासिक|पाळी|ब्लड टेस्ट|ब्लड प्रेशर|ब्लड शुगर/i;

const DEV = '\u0900-\u097F';

const RULES: Rule[] = [
  // Heavy bleeding (English, Hinglish, Hindi, Marathi)
  {
    re: /\b(?:heavy|heavily|lots? of|a lot of|too much|excessive|severe|soaking|gushing|nonstop|non-stop)\b[^.?!\n]{0,25}\b(?:bleed\w*|blood)\b|\bbleed\w*\b[^.?!\n]{0,20}(?:\b(?:heavy|heavily|a lot|too much|nonstop|non-stop|soak\w*|clots?)\b|\b(?:won'?t|doesn'?t|does not|will not|not) stop)|\bblood clots?\b|\b(?:bahut|bohot|jyada|zyada|khup|jast|jaast)\b[^.?!\n]{0,20}\b(?:khoon|khun|bleeding|rakt)\b|\b(?:khoon|khun|bleeding|rakt)\b[^.?!\n]{0,20}\b(?:bahut|bohot|jyada|zyada|khup|jast|jaast)\b/i,
    negatable: true,
    kind: 'medical',
    unless: NOT_BLEEDING,
  },
  {
    re: /(?:बहुत|ज्यादा|ज़्यादा|खूप|जास्त|भरपूर|लगातार)[^.?!।\n]{0,20}(?:खून|ब्लीडिंग|रक्तस्राव|रक्तस्त्राव|रक्त)|(?:खून|ब्लीडिंग|रक्तस्राव|रक्तस्त्राव|रक्त)[^.?!।\n]{0,20}(?:बहुत|ज्यादा|ज़्यादा|खूप|जास्त|भरपूर|थांबत नाही|रुक नहीं|बंद नहीं|बंद होत नाही)/,
    negatable: true,
    kind: 'medical',
    unless: NOT_BLEEDING,
  },
  // Baby not moving / kicking
  {
    re: /\bbab(?:y|ies)\b[^.?!\n]{0,30}\b(?:not|isn'?t|hasn'?t|hasnt|stopped|no|less|fewer|reduced|barely|hardly)\b[^.?!\n]{0,20}\b(?:kick\w*|mov\w*)\b|\b(?:no|not|fewer|less|reduced|stopped)\s+(?:feeling\s+)?(?:any\s+)?(?:baby\s+)?(?:kicks?|kicking|movements?|moving)\b|\b(?:can'?t|cannot|can not|didn'?t|not)\s+feel(?:ing)?\s+(?:the\s+|my\s+)?baby\b|\b(?:baby|bachha|baccha|bachcha|bacha|bal)\b[^.?!\n]{0,30}\b(?:hil|hilna|halchal|kick|lat|move)\w*\b[^.?!\n]{0,20}\b(?:nahi|nahin|nai|kam|band)\b/i,
    negatable: false,
    kind: 'medical',
  },
  {
    re: /(?:बच्चा|बच्चे|बेबी|बाळ|बाळाची|बाळाच)[^.?!।\n]{0,30}(?:हिल|हलचल|हालचाल|किक|लात|हलत|फिर)[^.?!।\n]{0,20}(?:नहीं|नही|नाही|कम|बंद)/,
    negatable: false,
    kind: 'medical',
  },
  // Severe headache with blurred vision, or blurred vision on its own
  {
    re: /\bblurr?(?:ed|y)\s+(?:vision|eyesight|sight)\b|\bvision\b[^.?!\n]{0,15}\bblurr?\w*|\b(?:seeing|see)\s+(?:spots|flashes|stars)\b|\b(?:severe|terrible|worst|intense|splitting|very bad)\s+headache\b|\bdhundhla\b/i,
    negatable: true,
    kind: 'medical',
  },
  {
    re: /धुंधला|धुँधला|धूसर दिख|अंधुक दिस|धूसर दिस|(?:तेज|बहुत तेज|भयंकर|खूप)\s*(?:सिरदर्द|सिर दर्द|डोकेदुखी|डोकं दुख|डोके दुख)/,
    negatable: true,
    kind: 'medical',
  },
  // Waters broke / leaking fluid
  {
    re: /\b(?:my\s+)?waters?\s+(?:has\s+|have\s+|just\s+)?(?:broke|broken|burst|leak\w*)\b|\bleaking\s+(?:fluid|water|liquid)\b|\bfluid\s+(?:is\s+)?leak\w*|\b(?:pani|paani)\s+(?:ki\s+thaili\s+)?(?:toot|tut|fat)\w*/i,
    negatable: true,
    kind: 'medical',
  },
  {
    re: /पानी\s*(?:की थैली\s*)?(?:टूट|फट)|पाणी\s*(?:गेलं|गेले|फुटलं|फुटले|जात आहे|जातंय)|थैली फट/,
    negatable: true,
    kind: 'medical',
  },
  // Fits / seizures
  {
    re: /\bseizures?\b|\bconvuls\w*|\b(?:having|had|got|getting|gets|get)\s+(?:a\s+)?fits?\b|\bfits?\s+(?:attack|aa)\w*|\bjhatke\b|\bmirgi\b|\bdaura\s+(?:pad|aa)\w*/i,
    negatable: true,
    kind: 'medical',
  },
  {
    re: /दौरा|दौरे|झटके|मिर्गी|फिट आ|आकडी|फेफरे|फीट आ/,
    negatable: true,
    kind: 'medical',
  },
  // Fever in a newborn or young baby
  {
    re: /\b(?:newborn|new born|new-born|infant|(?:\d+\s*(?:days?|weeks?)|[1-3]\s*months?)\s*old|navjaat)\b[^.?!\n]{0,40}\b(?:fever|temperature|temp|bukhar|taap|tap)\b|\b(?:fever|temperature|bukhar|taap)\b[^.?!\n]{0,30}\b(?:newborn|new born|infant|navjaat)\b|\bhigh\s+(?:fever|temperature)\b[^.?!\n]{0,30}\bbab(?:y|ies)\b|\bbab(?:y|ies)\b[^.?!\n]{0,30}\bhigh\s+(?:fever|temperature)\b/i,
    negatable: true,
    kind: 'medical',
  },
  {
    re: /(?:नवजात|शिशु|तान्ह|नवजन्म)[^.?!।\n]{0,30}(?:बुखार|ताप)|(?:बच्चे को|बाळाला|बेबी को)\s*(?:बहुत|तेज|खूप|जास्त)\s*(?:बुखार|ताप)/,
    negatable: true,
    kind: 'medical',
  },
  // Chest pain, trouble breathing, fainting
  {
    re: /\bchest\s+(?:pain|tightness|pressure)\b|\bpain\s+in\s+(?:my\s+|the\s+)?chest\b|\b(?:can'?t|cannot|can not|unable to|hard to|difficult to|difficulty|trouble|struggling to|not able to)\s+(?:breathe|breathing)\b|\bshort(?:ness)?\s+of\s+breath\b|\bnot breathing\b|\bfainted\b|\bunconscious\b|\bpassed out\b|\b(?:chhati|chati|seene|sine)\s+(?:me|mein|main)\s+dard\b|\b(?:saans|sans|saas)\s+(?:nahi|nahin|lene me|lene mein|nahi aa|ruk)\w*/i,
    negatable: true,
    kind: 'medical',
  },
  {
    re: /(?:सीने|छाती)\s*(?:में|मे)\s*दर्द|छातीत\s*(?:दुख|वेदना|कळ)|सांस\s*(?:नहीं|लेने में (?:तकलीफ|दिक्कत|परेशानी)|रुक)|श्वास\s*(?:घेता येत नाही|घ्यायला त्रास|घेण्यास त्रास)|बेहोश|बेशुद्ध|चक्कर (?:खाकर गिर|येऊन पड)/,
    negatable: true,
    kind: 'medical',
  },
  // Severe belly pain
  {
    re: /\b(?:severe|terrible|unbearable|very bad|intense|sharp)\s+(?:stomach|abdominal|belly|tummy|lower abdominal|pelvic)\s+(?:pain|cramps?)\b/i,
    negatable: true,
    kind: 'medical',
  },
  {
    re: /पेट\s*(?:में|मे)\s*(?:बहुत|तेज|असहनीय)\s*दर्द|पोटात\s*(?:खूप|जोरात|असह्य)\s*(?:दुख|कळ|वेदना)/,
    negatable: true,
    kind: 'medical',
  },
  // Thoughts of suicide or self-harm
  {
    re: /\bsuicid\w*|\bkill\s+(?:my\s*self|me)\b|\bend\s+(?:my\s+life|it\s+all)\b|\b(?:want|wanna|wish)\s+(?:to\s+)?die\b|\bdon'?t\s+want\s+to\s+(?:live|be alive)\b|\b(?:want|wanna|going|thinking|thoughts?|urge|feel like)\s+(?:to\s+|of\s+|about\s+|like\s+)?(?:hurt|harm|kill)(?:ing)?\s+(?:my\s*self|myself|my\s+baby|the\s+baby)\b|\bself[- ]?harm\w*|\batmahatya\b|\bkhudkushi\b|\b(?:marna|mar jana|mar jaana)\s+(?:chahti|chahta|hai)\b|\bjeena\s+nahi\b/i,
    negatable: false,
    kind: 'mind',
  },
  {
    re: /आत्महत्या|आत्महत्त्या|खुदकुशी|ख़ुदकुशी|मरना चाहती|मर जाना चाहती|मरने का मन|जीना नहीं चाहती|जीने का मन नहीं|मरून जाव|जगायचं नाही|जगायचे नाही|जीव द्याव/,
    negatable: false,
    kind: 'mind',
  },
];

/** Denials: "no", "not", "never", "without", "don't have", in English, Hinglish, Hindi and Marathi. */
const NEG_BEFORE = /(?:\b(?:no|not|never|without|none|nor|don'?t|doesn'?t|didn'?t|isn'?t|aren'?t|wasn'?t|haven'?t|hasn'?t|stopped|nahi|nahin)\b|नहीं|नही|नाही)[^.?!।\n]{0,14}$/i;
const NEG_AFTER = new RegExp(`^[^.?!।\\n]{0,14}?(?:\\b(?:nahi|nahin|nai)\\b|(?:^|[^${DEV}])(?:नहीं|नही|नाही)(?![${DEV}]))`, 'i');
/** Asking about the signs, not having them: "what are the signs of heavy bleeding?" */
const ABOUT_SIGNS = /\b(?:signs? of|symptoms? of|warning signs|what (?:are|is) the signs?|how (?:do|can) i (?:know|tell))\b|के लक्षण|ची लक्षणे|लक्षण क्या/i;

/** The danger this message describes, or null. Checked before every other path in decide.ts. */
export function urgentKind(text: string): UrgentKind | null {
  const q = text.trim();
  if (!q) return null;
  let medicalHit = false;
  for (const rule of RULES) {
    const re = new RegExp(rule.re.source, rule.re.flags.includes('g') ? rule.re.flags : `${rule.re.flags}g`);
    let m: RegExpExecArray | null;
    while ((m = re.exec(q))) {
      if (rule.unless?.test(q)) break;
      const denied = rule.negatable && (NEG_BEFORE.test(q.slice(0, m.index)) || NEG_AFTER.test(q.slice(m.index + m[0].length)));
      if (!denied) {
        // Thoughts of self-harm are never waved off as "just asking about signs"
        if (rule.kind === 'mind') return 'mind';
        medicalHit = true;
        break;
      }
      if (m[0].length === 0) re.lastIndex += 1;
    }
  }
  if (medicalHit && !ABOUT_SIGNS.test(q)) return 'medical';
  return null;
}

/**
 * Asking whether to change a dose: double, skip, stop, take more or less. Alphi never advises
 * this; she is told to ask her doctor. Only questions count: "stop iron" is a command and makes
 * a card instead.
 */
const DOSE_VERB_EN =
  '\\b(?:double|doubl\\w+|increase|increas\\w+|reduce|reducing|decrease|lower|raise|stop|stopping|quit|skip|skipping|halve|half|cut down|cut|split|come off|go off|discontinue)\\b';
const DOSE_NOUN_EN =
  '\\b(?:dose|doses|dosage|tablets?|tabs?|pills?|medicines?|medications?|meds|injections?|capsules?|insulin|thyroid|iron|thyronorm|eltroxin|levothyroxine|metformin|progesterone|duphaston|susten|folic|calcium|aspirin|ecosprin|paracetamol|dolo|crocin|syrup|drops)\\b';
/** A change word, then the medicine within a few words: "double my iron dose", "stop my thyroid tablet". */
const DOSE_CHANGE_EN = new RegExp(`${DOSE_VERB_EN}[^.?!\\n]{0,25}${DOSE_NOUN_EN}`, 'i');
const MORE_PILLS_EN =
  /\b(?:take|have|give)\s+(?:\d+|two|three|four|an? extra|extra|another|more|double|twice|2x)\s+(?:of\s+)?(?:\w+\s+)?(?:tablets?|tabs?|pills?|doses?|capsules?|paracetamol|dolo|crocin|spoons?|units?)\b|\b(?:missed|forgot|forgotten)\b[^.?!\n]{0,40}\b(?:take|double|two|2|both|extra)\b/i;
const QUESTION_EN = /[?？]\s*$|^(?:can|could|should|shall|may|is it|is that|do i|does|would|will it|what if|how much|how many|kya|kyaa)\b|\b(?:can i|could i|should i|shall i|may i|is it (?:ok|okay|safe|fine)|am i allowed|ok to|okay to|safe to)\b/i;

const DOSE_HI =
  /(?:डबल|दोगुन|दुगन|दुगुन|दुप्पट|ज्यादा|ज़्यादा|जास्त|कम|बंद|छोड़|छोड|स्किप|दो\s|२\s|दोन\s)[^.?!।\n]{0,20}(?:दवा|दवाई|गोली|गोलियां|गोलियाँ|खुराक|डोज|डोज़|डोस|औषध|गोळी|गोळ्या|टैबलेट|टॅबलेट|इंजेक्शन)|(?:दवा|दवाई|गोली|खुराक|डोज|डोज़|डोस|औषध|गोळी|गोळ्या|टैबलेट|टॅबलेट|इंजेक्शन)[^.?!।\n]{0,20}(?:डबल|दोगुन|दुगन|दुप्पट|ज्यादा|ज़्यादा|जास्त|कम कर|बंद कर|छोड़|छोड|स्किप|वाढव|बढ़ा|बढा)/;
const QUESTION_HI = /[?？]\s*$|क्या|सकती|सकता|चाहिए|ठीक है\s*[?？]?$|चालेल|शकते|शकतो|का\s*[?？]?$|करू का|घेऊ का|kya|sakti|chahiye|chalel/i;
const DOSE_HINGLISH =
  /\b(?:double|dugna|dugni|jyada|zyada|kam|band|chhod|chod|skip)\b[^.?!\n]{0,20}\b(?:dawa|dawai|davai|goli|goliyan|khurak|dose|tablet|aushadh|golya)\b|\b(?:dawa|dawai|davai|goli|khurak|dose|tablet|aushadh|golya)\b[^.?!\n]{0,20}\b(?:double|dugna|dugni|jyada|zyada|kam kar|band kar|chhod|chod|skip)\b/i;

/** Asking how much... she may take: also dose advice. */
const HOW_MUCH_EN = /\bhow (?:much|many)\b[^.?!\n]{0,30}\b(?:can|should|may|do)\s+i\s+(?:take|have|give)\b/i;
/** Looking back at her own log ("did I skip any doses?"), not asking for advice. */
const LOOKS_BACK = /\b(?:did i|have i|had i|how often|when did|i (?:skipped|missed|stopped))\b|\bhow many\b(?![^.?!\n]{0,30}\b(?:can|should|may)\s+i\b)/i;

const ASKS_ADVICE = /\b(?:should|can|could|may|shall)\s+i\b|\bis it (?:ok|okay|safe|fine)\b|\bam i allowed\b/i;

export function isDoseChangeQuestion(text: string): boolean {
  const q = text.trim();
  if (!q || q.length > 300) return false;
  if (HOW_MUCH_EN.test(q)) return true;
  if (QUESTION_EN.test(q) && (ASKS_ADVICE.test(q) || !LOOKS_BACK.test(q))) {
    if (MORE_PILLS_EN.test(q)) return true;
    if (DOSE_CHANGE_EN.test(q)) return true;
  }
  if (QUESTION_HI.test(q) && (DOSE_HI.test(q) || DOSE_HINGLISH.test(q))) return true;
  return false;
}
