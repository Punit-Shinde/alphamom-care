import { quantityOf } from '@shared/inputRules';
import { t, type Language } from '../../i18n/translations';

type UnitKey = 'tablet' | 'capsule' | 'injection' | 'drop' | 'sachet' | 'scoop' | 'ml' | 'pessary' | 'vial' | 'ampoule' | 'pen';

/**
 * A dose unit is stored as its English word ("Tablet", "Capsules", "ml"), which is also its key:
 * old rows keep working and anything that prints the raw value still reads well. The app shows
 * known units translated (singular or plural by the amount); a unit the user typed is shown as typed.
 */
const UNIT_KEYS: Record<string, UnitKey> = {
  tablet: 'tablet',
  tablets: 'tablet',
  tab: 'tablet',
  tabs: 'tablet',
  capsule: 'capsule',
  capsules: 'capsule',
  cap: 'capsule',
  injection: 'injection',
  injections: 'injection',
  drop: 'drop',
  drops: 'drop',
  sachet: 'sachet',
  sachets: 'sachet',
  scoop: 'scoop',
  scoops: 'scoop',
  ml: 'ml',
  pessary: 'pessary',
  pessaries: 'pessary',
  vial: 'vial',
  vials: 'vial',
  ampoule: 'ampoule',
  ampoules: 'ampoule',
  pen: 'pen',
  pens: 'pen',
};

export function doseUnitKey(unit?: string | null): UnitKey | null {
  return UNIT_KEYS[String(unit ?? '').trim().toLowerCase()] ?? null;
}

/** A unit in the app's language: "2 Tablets" -> "2 गोळ्या". Unknown units come back as typed. */
export function translateDoseUnit(lang: Language, unit?: string | null, quantity?: unknown): string {
  const key = doseUnitKey(unit);
  if (!key) return String(unit ?? '').trim();
  const q = quantityOf(quantity);
  const plural = q !== null && Number.isFinite(q) && q > 1;
  return t(lang, `doseUnit_${key}_${plural ? 'other' : 'one'}` as any);
}

/** "1" + "Tablet" -> "1 Tablet", translated. */
export function formatDoseAmount(lang: Language, value?: string | number | null, unit?: string | null): string {
  const v = String(value ?? '').trim();
  return [v, translateDoseUnit(lang, unit, v)].filter(Boolean).join(' ');
}

/** A dose row's quantity text ("1 Tablet", "1 1/2 Tablets"), saved in English, shown in the app's language. */
export function translateDoseQuantityText(lang: Language, text?: string | null): string {
  const s = String(text ?? '').trim();
  const m = /^(\S+(?:\s+\d+\/\d+)?)\s+(.+)$/.exec(s);
  return m ? formatDoseAmount(lang, m[1], m[2]) : s;
}
