import { t, translateRouteOfAdmin, type Language } from '../i18n/translations';
import { doseUnitKey, formatDoseAmount, translateDoseQuantityText } from '../screens/MedicineScreen/doseUnits';

/** A strength worth showing: not empty, not "Don't know" / "not sure" saved by the forms. */
export function shownStrength(strength?: string | null): string {
  const s = String(strength ?? '').trim();
  if (!s || /^(?:don'?t know|not sure|unknown|-|–)$/i.test(s)) return '';
  return s;
}

/** "Dydrogesterone (10 mg)", or the name alone when the strength is not known. */
export function medicineTitle(name?: string | null, strength?: string | null): string {
  const n = String(name ?? '').trim();
  const s = shownStrength(strength);
  return s ? `${n} (${s})` : n;
}

/** Preview distinct medicines and the span of their scheduled dates on the earlier-dose slide. */
export function missedDosePreview(
  rows: { medicineName?: string; strength?: string; scheduledDate?: string }[],
  formatDate: (date: string) => string
) {
  const medicines = new Set<string>();
  let first = '';
  let last = '';
  for (const row of rows) {
    if (row.medicineName?.trim()) medicines.add(medicineTitle(row.medicineName, row.strength));
    const date = row.scheduledDate;
    if (!date) continue;
    if (!first || date < first) first = date;
    if (date > last) last = date;
  }
  const names = [...medicines].slice(0, 2).join(', ');
  return {
    medicines: medicines.size > 2 ? names + ' (+' + (medicines.size - 2) + ')' : names,
    dates: !first ? '' : first === last ? formatDate(first) : formatDate(first) + ' \u2192 ' + formatDate(last),
  };
}

/** The form adds nothing when the unit already names it: "1 Tablet", not "1 Tablet (Tablet)". */
function formRepeatsUnit(unit?: string | null, form?: string | null): boolean {
  const u = doseUnitKey(unit);
  return Boolean(u && u === doseUnitKey(form));
}

/** Translated form name, or the text as saved for a form she typed. */
export function formLabel(lang: Language, form?: string | null): string {
  const f = String(form ?? '').trim();
  if (!f) return '';
  const key = `medForm_${f}` as Parameters<typeof t>[1];
  const tr = t(lang, key);
  return tr && tr !== key ? tr : f;
}

/** A dose row's amount: "1 Tablet", "5 ml (Syrup)". The form shows only when the unit doesn't say it. */
export function doseAmountLine(lang: Language, quantityText?: string | null, form?: string | null): string {
  const amount = translateDoseQuantityText(lang, quantityText);
  const unit = /^\S+(?:\s+\d+\/\d+)?\s+(.+)$/.exec(String(quantityText ?? '').trim())?.[1];
  if (!form || formRepeatsUnit(unit, form)) return amount;
  return `${amount} (${formLabel(lang, form)})`;
}

/** The route that goes without saying for each form: an injection is injected. */
const DEFAULT_ROUTE_FOR_FORM: Record<string, string> = {
  Tablet: 'by_mouth',
  Capsule: 'by_mouth',
  Syrup: 'by_mouth',
  Injection: 'injection',
  Drops: 'eye_ear_nose_drops',
};

/**
 * The medicine list line: "1 Injection • Once Daily" instead of "1 Injection • Injection •
 * Injection • Once Daily". The form shows only when the unit doesn't name it, and the route only
 * when it isn't the usual one for the form.
 */
export function medicineSummaryParts(
  lang: Language,
  m: { quantityValue?: string | number | null; quantityUnit?: string | null; displayForm?: string | null; routeOfAdministration?: string | null }
): string[] {
  const parts = [formatDoseAmount(lang, m.quantityValue, m.quantityUnit)];
  if (m.displayForm && !formRepeatsUnit(m.quantityUnit, m.displayForm)) parts.push(formLabel(lang, m.displayForm));
  const route = String(m.routeOfAdministration ?? '').trim();
  if (route && DEFAULT_ROUTE_FOR_FORM[String(m.displayForm ?? '')] !== route) parts.push(translateRouteOfAdmin(lang, route));
  return parts.filter(Boolean);
}

/** Whose medicine or vaccine a row is. */
export interface Owner {
  key: string;
  label: string;
  color: { bg: string; fg: string; border: string };
}

/** One colour per person, the same everywhere in the app. */
// Theme colours written out (info, success, warning, purple): this file stays importable in tests
const CHILD_COLORS = [
  { bg: '#E9FBF9', fg: '#003768', border: '#CAFDF5' },
  { bg: '#EBFAEC', fg: '#065E49', border: '#D3FCD2' },
  { bg: '#FFF9E6', fg: '#7A4100', border: '#FFF5CC' },
  { bg: '#F4EEFF', fg: '#4A2C8F', border: '#E3D7FF' },
];
const SELF_COLOR = { bg: '#FBE2E6', fg: '#B54860', border: '#F6C9D2' };

function childColor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CHILD_COLORS[h % CHILD_COLORS.length];
}

/** A dose or medicine row's owner: Mother, or the child's name. */
export function doseOwner(
  lang: Language,
  row: { forMemberType?: string | null; forMemberId?: string | null; forMemberName?: string | null }
): Owner {
  if (row.forMemberType === 'child' || row.forMemberName) {
    const id = String(row.forMemberId || row.forMemberName || 'child');
    return { key: `child:${id}`, label: String(row.forMemberName || '').trim() || t(lang, 'medForChild'), color: childColor(id) };
  }
  return { key: 'self', label: t(lang, 'relMother'), color: SELF_COLOR };
}

/** A vaccine row's owner (always a child). */
export function childOwner(childId?: string | null, childName?: string | null): Owner {
  const id = String(childId || childName || 'child');
  return { key: `child:${id}`, label: String(childName || '').trim(), color: childColor(id) };
}

/**
 * Groups rows by person, Mother first, then children in the order they first appear. Within a
 * group the original order (time of day) is kept.
 */
export function groupByOwner<T>(rows: T[], ownerOf: (row: T) => Owner): { owner: Owner; items: T[] }[] {
  const groups = new Map<string, { owner: Owner; items: T[] }>();
  for (const r of rows) {
    const o = ownerOf(r);
    const g = groups.get(o.key) ?? { owner: o, items: [] };
    g.items.push(r);
    groups.set(o.key, g);
  }
  return [...groups.values()].sort((a, b) => (a.owner.key === 'self' ? -1 : b.owner.key === 'self' ? 1 : 0));
}
