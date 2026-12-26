/** Guards on what the on-device model is sent and what it replies (kept free of native code for tests). */

/** Record lookups that describe the user's children rather than the mother herself. */
const CHILD_TOOLS = new Set(['getChildSummary']);

/**
 * The routed-mode message: today's date, the mother's records and her children's records in
 * separate, labelled blocks, so a small model never mixes up the date, the mother and a child
 * (for example "I am 2026-12-18 and I am 36 months old").
 */
export function buildRoutedMessage(today: string, sections: { name: string; text: string }[], question: string): string {
  const mother = sections.filter((x) => !CHILD_TOOLS.has(x.name)).map((x) => x.text);
  const kids = sections.filter((x) => CHILD_TOOLS.has(x.name)).map((x) => x.text);
  const parts = [`TODAY'S DATE: ${today}`];
  if (mother.length) parts.push(`THE MOTHER'S RECORDS (she is the user asking):\n${mother.join('\n\n')}`);
  if (kids.length) parts.push(`HER CHILDREN'S RECORDS (about the children, not the mother):\n${kids.join('\n\n')}`);
  parts.push(`THE MOTHER'S QUESTION: ${question}`);
  return parts.join('\n\n');
}

/**
 * Finds a reply that has started looping (a small model repeating the same sentence, like
 * "I was celebrating the pregnancy." over and over). Returns the text cut before the first
 * repeat, or null while the reply is fine.
 */
export function cutRepetition(text: string): string | null {
  // Sentences end at . ! ? or the Hindi full stop, or at a line break
  const re = /[^.!?\u0964\n]+[.!?\u0964]*/g;
  const seen = new Map<string, number>();
  let kept = '';
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const at = m.index;
    const key = m[0].trim().toLowerCase().replace(/[\s.,!?;:'"()*\-\u0964]+/g, ' ').trim();
    if (key.length < 12) continue;
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    if (count === 2) kept = text.slice(0, at).trimEnd();
    if (count >= 3) return kept;
  }
  return null;
}

/**
 * Advice to change a dose in the model's reply: "take 2 tablets", "double your dose", "increase
 * your dose", "stop taking it", "you can skip it". Told not to (the system prompt), a small model
 * still does sometimes. Words that warn against it ("never double a missed dose") are fine.
 */
const DOSE_ADVICE = [
  /\b(?:take|have|give)\s+(?:\d+|two|three|four|an? extra|extra|another|both|double|twice the)\s+(?:of\s+(?:your|the|these|those)\s+)?(?:\w+\s+)?(?:tablets?|tabs?|pills?|doses?|capsules?|injections?|units?|spoons?)\b/i,
  /\b(?:double|increase|raise|reduce|decrease|lower|halve|change|adjust)\s+(?:your|the|this|that|her|his|my)\s+(?:\w+\s+)?(?:dose|doses|dosage|tablets?|pills?|medicines?|medication|insulin)\b/i,
  /\b(?:stop|quit|discontinue)\s+(?:taking|using)\b|\b(?:you\s+(?:can|may|could|should)\s+)(?:skip|stop|double|halve)\b|\b(?:it(?:'s| is)\s+(?:ok|okay|fine|safe)\s+to\s+(?:skip|stop|double|take (?:two|2|extra|more)))\b/i,
  /(?:डबल|दोगुनी|दुगनी|दुप्पट)\s*(?:कर|घ्या|ले)|(?:दवा|गोली|खुराक|औषध|गोळी)\s*(?:बंद कर दें|बंद करें|बंद करा|छोड़ दें|छोड दें)/,
];
const WARNS = /\b(?:don'?t|do not|never|not|avoid|without (?:asking|checking|talking))\b[^.!?\n]{0,25}$/i;
const WARNS_HI = /(?:न करें|ना करें|नका|मत|नहीं|नाही)/;

/** True when the reply tells her to change a dose. */
export function hasDoseAdvice(text: string): boolean {
  return sentencesOf(text).some(adviceIn);
}

function sentencesOf(text: string): string[] {
  return text.match(/[^.!?\u0964\n]+[.!?\u0964]*\n?|\n/g) ?? [];
}

function adviceIn(sentence: string): boolean {
  if (WARNS_HI.test(sentence)) return false;
  return DOSE_ADVICE.some((re) => {
    const m = re.exec(sentence);
    return !!m && !WARNS.test(sentence.slice(0, m.index));
  });
}

/**
 * Takes out sentences that tell her to change a dose and adds the safe line once. Run on the
 * final reply, in her language (safeLine comes from i18n).
 */
export function guardDoseAdvice(text: string, safeLine: string): string {
  const parts = sentencesOf(text);
  if (!parts.some(adviceIn)) return text;
  const kept = parts.filter((p) => !adviceIn(p)).join('').trim();
  return kept ? `${kept}\n\n${safeLine}` : safeLine;
}
