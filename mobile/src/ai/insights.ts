import {
  getAppointments,
  getChildSummary,
  getCycleLengthSeries,
  getCycleSummary,
  getDailyDoseGrid,
  getMedicationAdherence,
  getPregnancyProgress,
  type HealthSnapshot,
} from './tools/healthTools';
import { getTodayIstDate } from '../offline/dateUtils';
import type { Language } from '../i18n/translations';
import { ai } from './i18n';

/** Everything the Insights screen and Home card draw, computed once per snapshot. */
export function buildInsights(s: HealthSnapshot, today = getTodayIstDate()) {
  const cycle = getCycleSummary(s, { months: 6 }, today);
  const adherence30 = getMedicationAdherence(s, { days: 30 }, today);
  const adherence7 = getMedicationAdherence(s, { days: 7 }, today);
  return {
    today,
    cycle,
    cycleSeries: getCycleLengthSeries(s, 8, today),
    pregnancy: getPregnancyProgress(s, {}, today),
    adherence30,
    adherence7,
    doseGrid: getDailyDoseGrid(s, 28, today),
    appointments: getAppointments(s, { status: 'upcoming', limit: 3 }, today),
    children: getChildSummary(s, {}, today),
    hasAnyData:
      s.periodCycles.length > 0 ||
      s.medicineDoses.length > 0 ||
      s.pregnancies.length > 0 ||
      s.children.length > 0 ||
      s.appointments.length > 0,
  };
}

export type Insights = ReturnType<typeof buildInsights>;

/** Question pre-filled when the user taps "Ask about these charts". */
export function insightsSeedPrompt(lang: Language, section: 'cycle' | 'medicines' | 'children' | 'all'): string {
  if (section === 'cycle') return ai(lang, 'qp_cycles');
  if (section === 'medicines') return ai(lang, 'qp_meds');
  if (section === 'children') return ai(lang, 'qp_child');
  return ai(lang, 'qp_visit');
}
