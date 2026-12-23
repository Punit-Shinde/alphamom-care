import { formatGestationalAge, t, type Language } from '../i18n/translations';
import { useActiveMode } from '../state/useActiveMode';

/**
 * The status shown next to the user's name, from the app-wide active mode: an active pregnancy
 * decides it, whatever journey was picked earlier, so Home and Account always agree.
 */
export function journeyStatusLabel(lang: Language, journey: string | undefined, pregnancyWeek?: number | null): string {
  // pregnancyWeek is the current week counted from 1; she sees completed weeks ("11 weeks")
  if (pregnancyWeek) return `${t(lang, 'journey_pregnancy')} • ${formatGestationalAge(lang, pregnancyWeek - 1, 0)}`;
  return t(lang, (`journey_${journey || 'planning'}`) as any);
}

/** Same label for screens that do not already load the dashboard (Account). */
export function useJourneyStatus(lang: Language, journey: string | undefined): string {
  const m = useActiveMode(journey);
  return journeyStatusLabel(lang, m.journey, m.pregnancyWeek);
}
