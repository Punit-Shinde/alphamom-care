import { t, type Language } from '../../../i18n/translations';
import type { AppIconName } from '../../../utils/appIcons';

/**
 * The common specialties, one tap each. The stored value is English (as Alphi and the
 * appointment types write it); the chip shows it in her language.
 */
export const SPECIALTIES = [
  { value: 'Gynecologist', key: 'docSpec_Gynecologist', icon: 'appt_Gynecologist', also: ['gynaecologist', 'gynec', 'gynae'] },
  { value: 'Pediatrician', key: 'docSpec_Pediatrician', icon: 'appt_Pediatrician', also: ['paediatrician'] },
  { value: 'IVF Specialist', key: 'docSpec_IVF Specialist', icon: 'appt_IVF Specialist', also: ['ivf'] },
  { value: 'General Physician', key: 'docSpec_General Physician', icon: 'doctor', also: ['gp', 'physician'] },
  { value: 'Dentist', key: 'docSpec_Dentist', icon: 'dentist', also: [] },
  { value: 'Other', key: 'docSpec_Other', icon: 'edit', also: [] },
] as const satisfies readonly { value: string; key: string; icon: AppIconName; also: readonly string[] }[];

const known = SPECIALTIES.filter((s) => s.value !== 'Other');

/** The chip a saved specialty belongs to: null when empty, "Other" when it is typed text. */
export function specialtyChoice(saved: string): string | null {
  const s = saved.trim().toLowerCase();
  if (!s) return null;
  const hit = known.find((k) => k.value.toLowerCase() === s || (k.also as readonly string[]).includes(s));
  return hit ? hit.value : 'Other';
}

/** A saved specialty in her language when it is one of the chips; typed text as it is. */
export function specialtyLabel(lang: Language, saved: string): string {
  const choice = specialtyChoice(saved);
  const hit = known.find((k) => k.value === choice);
  return hit ? t(lang, hit.key) : saved;
}
