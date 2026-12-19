import { useEffect, useState } from 'react';
import { apiRequest, onApiMutation } from '../api/client';
import { t, type Language } from '../i18n/translations';

/**
 * The status shown next to the user's name. An active pregnancy decides it, whatever journey
 * was picked earlier (planning, child care), so Home and Account always agree.
 */
export function journeyStatusLabel(lang: Language, journey: string | undefined, pregnancyWeek?: number | null): string {
  if (pregnancyWeek) return `${t(lang, 'journey_pregnancy')} • ${t(lang, 'weekLabel')} ${pregnancyWeek}`;
  return t(lang, (`journey_${journey || 'planning'}`) as any);
}

/** Same label for screens that do not already load the pregnancy (Account). */
export function useJourneyStatus(lang: Language, journey: string | undefined): string {
  const [week, setWeek] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      apiRequest<{ activePregnancy: any }>('/pregnancy')
        .then((r) => alive && setWeek(r.activePregnancy?.progress?.gestationalWeek ?? null))
        .catch(() => undefined);
    void load();
    const off = onApiMutation((path) => {
      if (path.startsWith('/pregnancy')) void load();
    });
    return () => {
      alive = false;
      off();
    };
  }, []);
  return journeyStatusLabel(lang, journey, week);
}
