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
