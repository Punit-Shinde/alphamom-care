import {
  getAppointments,
  getChildSummary,
  getCycleLengthSeries,
  getCycleSummary,
  getDailyDoseGrid,
  getMedicationAdherence,
  getPregnancyProgress,
  snapshotMode,
  type HealthSnapshot,
} from './tools/healthTools';
import { getTodayIstDate } from '@shared/dateUtils';
import {
  getChildGrowth,
  getDailyLogTrends,
  getDoseTiming,
  getMoodAndSymptoms,
  getNext30Days,
  getTreatmentTimeline,
  getVitalsTrends,
  hasActivePregnancy,
  rangeStart,
} from './insightsTrends';
import type { Language } from '../i18n/translations';
import { ai } from './i18n';

/** Everything the Insights screen and Home card draw, computed once per snapshot. */
export type InsightsRange = '7' | '30' | '90' | 'pregnancy';

export function buildInsights(s: HealthSnapshot, range: InsightsRange = '30', today = getTodayIstDate()) {
  const cycle = getCycleSummary(s, { months: 6 }, today);
  const from = rangeStart(s, range, today);
  const rangeDays = Math.max(1, Math.round((Date.parse(today) - Date.parse(from)) / 86_400_000) + 1);
  // "adherence30" is the selected range (30 days by default, which Home shows)
  const adherence30 = getMedicationAdherence(s, { days: rangeDays }, today);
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
    range,
    rangeFrom: from,
    rangeDays,
    pregnancyActive: hasActivePregnancy(s),
    /** Same active mode as Home and Account (pregnancy, transfer, ivf, iui or period). */
    activeMode: snapshotMode(s),
    vitals: getVitalsTrends(s, from, today),
    growth: getChildGrowth(s),
    doseTiming: getDoseTiming(s, from, today),
    mood: getMoodAndSymptoms(s, from, today),
    treatments: getTreatmentTimeline(s),
    next30: getNext30Days(s, today),
    dailyLog: getDailyLogTrends(s, from, today),
    hasAnyData:
      s.periodCycles.length > 0 ||
      s.medicineDoses.length > 0 ||
      s.pregnancies.length > 0 ||
      s.children.length > 0 ||
      s.appointments.length > 0 ||
      s.motherHealthRecords.length > 0 ||
      s.careNotes.length > 0 ||
      s.ivfCycles.length > 0 ||
      s.iuiCycles.length > 0 ||
      s.dailyLogs.length > 0,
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
