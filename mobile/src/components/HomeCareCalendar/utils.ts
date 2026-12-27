import type { MainTab } from '../../screens/DashboardScreen';
import type { PhaseModule } from '@shared/phaseProfile';

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function getChildBirthdayForYear(dob: string, year: number): string | null {
  if (!ISO_DATE_RE.test(dob)) return null;
  const [yStr, mStr, dStr] = dob.split('-');
  const birthYear = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (!birthYear || year <= birthYear) return null;
  let targetDay = day;
  if (month === 2 && day === 29) {
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    if (!isLeap) targetDay = 28;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
}

// Distinct, non-overlapping color palette for each calendar indicator
export const CALENDAR_COLORS = {
  periodBg: '#FAD2DF',       // Rose pink
  periodBorder: '#DC6B8E',   // Swatch outline for contrast on grey legend bar
  periodText: '#9F1239',
  fertileBg: '#DBEAFE',      // Lighter shade of ovulation cobalt blue
  fertileBorder: '#93C5FD',  // Swatch outline for contrast on grey legend bar
  fertileText: '#1E40AF',
  ovulationBg: '#1D4ED8',    // Cobalt blue
  ovulationText: '#FFFFFF',
  appointmentDot: '#E04A14', // Burnt orange
  vaccinationDot: '#7E22CE', // Deep purple
  medicineDot: '#16A34A',    // Emerald green
  milestoneDot: '#334155',   // Dark slate charcoal
  dailyLogDot: '#0891B2',    // Cyan: sleep, water, kicks
};

export type LegendFilterKey =
  | 'period'
  | 'fertile'
  | 'ovulation'
  | 'appointment'
  | 'vaccination'
  | 'medicine'
  | 'milestone'
  | 'dailyLog';

export interface CareMilestone {
  date: string;
  title: string;
  subtitle?: string;
  badge: string;
  tab: MainTab;
  /** The module it belongs to; hidden with it (PHASES-BRIEF.md). */
  module?: PhaseModule;
}

export function journeyToDefaultAppointmentType(activeJourney?: string): string {
  switch (activeJourney) {
    case 'ivf':
      return 'IVF Specialist';
    case 'embryo_transfer':
      return 'Embryo Transfer';
    case 'iui':
      return 'IUI Treatment';
    case 'pregnancy':
      return 'Pregnancy Checkups';
    case 'child_care':
      return 'Pediatrician';
    case 'planning':
    default:
      return 'Gynecologist';
  }
}

/** Cycle estimates share the period form. Other categories without a form open day details. */
export function calendarLogActions(visible: LegendFilterKey[], selected: LegendFilterKey[], future: boolean) {
  const includes = (key: LegendFilterKey) => visible.includes(key) && (!selected.length || selected.includes(key));
  const period = visible.includes('period') && (includes('period') || includes('fertile') || includes('ovulation'));
  const appointment = includes('appointment');
  // Only an explicit Daily log selection opens its editor directly, outside the chooser.
  const dailyLog = !future && selected.length === 1 && includes('dailyLog');
  return { period, appointment, dailyLog };
}
