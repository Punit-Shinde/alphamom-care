import { escapeRe } from './draftCommon';
import { CHILD_PHRASE_RE, CHILD_WORD_RE } from './medicineWords';
import type { PendingDraft } from './draftTypes';

/**
 * "Calpol for Aarav", "Aarav ke liye syrup": a medicine card is for the child named in the
 * message. Sets the owner and takes the name (and its joining word) out of the medicine name.
 * "for my son", "बेटी के लिए", "मुलासाठी", "baby": her only child; with several children she is
 * asked which. Children come from her records; nothing changes when no child is meant.
 */
export function assignChildOwner(drafts: PendingDraft[], message: string, children: { id: string; name: string }[]): PendingDraft[] {
  if (!drafts.some((d) => d.kind === 'medicine')) return drafts;
  const low = message.toLowerCase();
  // Devanagari letters are not \w: the word edges are written out
  const edge = '[^a-z\\u0900-\\u097F]';
  const kids = children.filter((c) => String(c?.name ?? '').trim().length >= 2);
  const kid = [...kids]
    .sort((a, b) => b.name.length - a.name.length)
    .find((c) => new RegExp(`(?:^|${edge})${escapeRe(c.name.toLowerCase())}(?:'s)?(?=$|${edge})`).test(low));
  const childWord = !kid && kids.length > 0 && CHILD_WORD_RE.test(low);
  if (!kid && !childWord) return drafts;
  const only = kid ?? (kids.length === 1 ? kids[0] : null);
  const nameRe = kid
    ? new RegExp(`\\s*(?:\\bfor\\s+)?${escapeRe(kid.name)}(?:'s)?(?:\\s+(?:ke liye|ko|ka|ki|साठी|के लिए|को))?\\s*`, 'i')
    : CHILD_PHRASE_RE;
  return drafts.map((d) => {
    if (d.kind !== 'medicine' || !d.medicine) return d;
    const name = d.medicine.medicineName.replace(nameRe, ' ').replace(/\s+/g, ' ').trim();
    const medicineName = name || d.medicine.medicineName;
    if (only) {
      return {
        ...d,
        medicine: { ...d.medicine, medicineName, forMemberType: 'child', forMemberId: only.id, forMemberName: only.name },
      };
    }
    // "for my son" with more than one child: she picks which
    const options = kids.slice(0, 6).map((c) => ({ label: c.name, value: `${c.id}|${c.name.replace(/\|/g, ' ')}` }));
    return { ...d, medicine: { ...d.medicine, medicineName }, asks: [{ key: 'medOwner', options }, ...(d.asks ?? []).filter((a) => a.key !== 'medOwner')] };
  });
}
