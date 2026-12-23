export const MEDICINE_FORMS = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Injection',
  'Drops',
  'Powder',
  'Sachet',
  'Other',
] as const;

export const TABLET_QUANTITIES = ['1 Tablet', '2 Tablets', '3 Tablets', '4 Tablets', 'Custom Quantity'] as const;
export const OTHER_UNITS = ['ml', 'Drops', 'Capsules', 'Injections', 'Sachets', 'Scoops', 'Custom Units'] as const;

/** The unit each Medicine Form starts with ('' = the user types one: Other has no unit of its own). */
export const UNIT_FOR_FORM: Record<string, string> = {
  Tablet: 'Tablet',
  Capsule: 'Capsules',
  Syrup: 'ml',
  Injection: 'Injections',
  Drops: 'Drops',
  Powder: 'Scoops',
  Sachet: 'Sachets',
  Other: '',
};

/**
 * Units that make sense for each form, first = the usual one. The form (step 3) already says
 * what it is, so step 4 shows the unit as text and offers only these as one-tap chips.
 */
export const UNIT_CHOICES_FOR_FORM: Record<string, string[]> = {
  Capsule: ['Capsules'],
  Syrup: ['ml', 'Scoops', 'Custom Units'],
  Injection: ['Injections', 'ml', 'Custom Units'],
  Drops: ['Drops', 'ml'],
  Powder: ['Scoops', 'Sachets', 'Custom Units'],
  Sachet: ['Sachets'],
};

// Strictly 15 predefined frequencies — NO "Every 15 Days" option!
export const FREQUENCY_OPTIONS = [
  { key: 'once_daily', label: 'Once Daily' },
  { key: 'twice_daily', label: 'Twice Daily' },
  { key: 'three_times_daily', label: 'Three Times Daily' },
  { key: 'custom_times_per_day', label: 'Custom Times Per Day' },
  { key: 'once_a_week', label: 'Once a Week' },
  { key: 'two_times_a_week', label: 'Two Times a Week' },
  { key: 'custom_times_per_week', label: 'Custom Times Per Week' },
  { key: 'alternate_days', label: 'Alternate Days' },
  { key: 'custom_alternate_day_interval', label: 'Custom Alternate-Day Interval' },
  { key: 'every_21_days', label: 'Every 21 Days' },
  { key: 'custom_number_of_days', label: 'Custom Number of Days' },
  { key: 'once_a_month', label: 'Once a Month' },
  { key: 'custom_times_per_month', label: 'Custom Times Per Month' },
  { key: 'custom_date_based', label: 'Custom Date-Based Schedule' },
  { key: 'custom_interval_based', label: 'Custom Interval-Based Schedule' },
] as const;

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const PAUSE_REASON_KEYS = [
  'pauseReason_sideEffects',
  'pauseReason_doctorAdvised',
  'pauseReason_outOfStock',
  'pauseReason_courseDone',
  'pauseReason_feelingBetter',
  'skipReason_other',
] as const;

export const RESUME_REASON_KEYS = [
  'resumeReason_doctorAdvised',
  'resumeReason_restocked',
  'resumeReason_newCycle',
  'resumeReason_symptomsReturned',
  'skipReason_other',
] as const;

export type MedSubTab = 'today' | 'list' | 'history' | 'family' | 'appointments';

export function journeyToMedContext(activeJourney?: string): string {
  switch (activeJourney) {
    case 'planning':
      return 'pre_pregnancy';
    case 'ivf':
      return 'ivf';
    case 'embryo_transfer':
      return 'post_transfer';
    case 'iui':
      return 'iui';
    case 'pregnancy':
      return 'pregnancy';
    case 'child_care':
    default:
      return 'general';
  }
}
