/**
 * One icon (MaterialCommunityIcons) and one colour per concept, used on every screen, so the
 * same thing always looks the same. Always shown with its label, never instead of it.
 * Kept free of React Native imports so tests can check every name.
 */
export type AppIconSpec = { name: string; color: string };

const TEAL = '#2B6E70';
const PINK = '#C2185B';
const BLUE = '#1565C0';
const AMBER = '#B76E00';
const GREEN = '#2E7D32';
const RED = '#C62828';
const GREY = '#637381';
const PURPLE = '#6A1B9A';

export const APP_ICONS = {
  // Medicine forms
  med_Tablet: { name: 'pill', color: TEAL },
  med_Capsule: { name: 'pill-multiple', color: TEAL },
  med_Syrup: { name: 'bottle-tonic-plus-outline', color: TEAL },
  med_Injection: { name: 'needle', color: TEAL },
  med_Drops: { name: 'eyedropper', color: TEAL },
  med_Powder: { name: 'shaker-outline', color: TEAL },
  med_Sachet: { name: 'package-variant', color: TEAL },
  med_Other: { name: 'dots-horizontal-circle-outline', color: TEAL },
  // Food
  food_before_food: { name: 'food-off-outline', color: AMBER },
  food_after_food: { name: 'silverware-fork-knife', color: GREEN },
  food_no_instruction: { name: 'clock-outline', color: GREY },
  // Time of day
  time_morning: { name: 'weather-sunset-up', color: '#D97706' },
  time_afternoon: { name: 'white-balance-sunny', color: '#0E7490' },
  time_evening: { name: 'weather-sunset-down', color: PINK },
  time_night: { name: 'weather-night', color: '#4F46E5' },
  // Dose status
  status_taken: { name: 'check-circle', color: GREEN },
  status_missed: { name: 'alert-circle', color: RED },
  status_skipped: { name: 'skip-next-circle-outline', color: GREY },
  status_snoozed: { name: 'alarm-snooze', color: AMBER },
  status_pending: { name: 'clock-outline', color: TEAL },
  // Who it is for
  person_mother: { name: 'face-woman-outline', color: PINK },
  person_child: { name: 'baby-face-outline', color: BLUE },
  // Care items (the calendar's colours, so the legend matches every other screen)
  medicine: { name: 'pill', color: '#16A34A' },
  vaccine: { name: 'shield-check-outline', color: '#7E22CE' },
  appointment: { name: 'stethoscope', color: '#E04A14' },
  milestone: { name: 'star-outline', color: '#334155' },
  daily_log: { name: 'notebook-heart-outline', color: '#0891B2' },
  period: { name: 'water', color: PINK },
  water: { name: 'cup-water', color: BLUE },
  sleep: { name: 'sleep', color: PURPLE },
  kicks: { name: 'foot-print', color: PINK },
  // Schedules and dates
  sched_daily: { name: 'calendar-today', color: TEAL },
  sched_week: { name: 'calendar-range', color: TEAL },
  sched_every: { name: 'repeat', color: TEAL },
  sched_dates: { name: 'calendar-multiselect', color: TEAL },
  date_start: { name: 'calendar-start', color: TEAL },
  date_end: { name: 'flag-checkered', color: TEAL },
  ongoing: { name: 'infinity', color: TEAL },
  // Appointment types (keys are the stored English types, see AppointmentsModal/utils.ts)
  appt_Gynecologist: { name: 'gender-female', color: PINK },
  'appt_IVF Specialist': { name: 'flask-outline', color: PURPLE },
  'appt_IUI Treatment': { name: 'water-plus-outline', color: PURPLE },
  'appt_Embryo Transfer': { name: 'egg-outline', color: PURPLE },
  'appt_Pregnancy Checkups': { name: 'human-pregnant', color: PINK },
  'appt_Ultrasound and Scans': { name: 'monitor-eye', color: BLUE },
  'appt_Blood Tests': { name: 'test-tube', color: RED },
  appt_Pediatrician: { name: 'baby-face-outline', color: BLUE },
  'appt_Vaccination Appointments': { name: 'shield-check-outline', color: '#7E22CE' },
  'appt_Other Doctor Appointments': { name: 'stethoscope', color: '#E04A14' },
  // People and body
  gender_female: { name: 'gender-female', color: PINK },
  gender_male: { name: 'gender-male', color: BLUE },
  gender_other: { name: 'gender-non-binary', color: PURPLE },
  blood_group: { name: 'water-outline', color: RED },
  weight: { name: 'scale-bathroom', color: TEAL },
  height: { name: 'human-male-height', color: TEAL },
  blood_pressure: { name: 'heart-pulse', color: RED },
  blood_sugar: { name: 'water-percent', color: AMBER },
  birthday: { name: 'cake-variant-outline', color: PINK },
  doctor: { name: 'doctor', color: BLUE },
  dentist: { name: 'tooth-outline', color: BLUE },
  clinic: { name: 'hospital-building', color: BLUE },
  phone: { name: 'phone-outline', color: TEAL },
  email: { name: 'email-outline', color: TEAL },
  address: { name: 'map-marker-outline', color: TEAL },
  note: { name: 'note-text-outline', color: TEAL },
  family: { name: 'account-group-outline', color: TEAL },
  reminder: { name: 'bell-ring-outline', color: AMBER },
  scan_report: { name: 'monitor-eye', color: BLUE },
  lab_test: { name: 'test-tube', color: RED },
  embryo: { name: 'egg-outline', color: PURPLE },
  transfer_fresh: { name: 'sprout', color: GREEN },
  transfer_frozen: { name: 'snowflake', color: BLUE },
  pregnancy: { name: 'human-pregnant', color: PINK },
  result_positive: { name: 'plus-circle-outline', color: GREEN },
  result_negative: { name: 'minus-circle-outline', color: GREY },
  result_waiting: { name: 'timer-sand', color: AMBER },
  flag: { name: 'flag-outline', color: TEAL },
  // Period symptoms (keys are the stored symptom words)
  symp_cramps: { name: 'lightning-bolt-outline', color: PINK },
  symp_backache: { name: 'human-handsdown', color: PINK },
  symp_bloating: { name: 'stomach', color: PINK },
  symp_headache: { name: 'head-alert-outline', color: PINK },
  symp_fatigue: { name: 'battery-low', color: PINK },
  symp_mood_swings: { name: 'emoticon-confused-outline', color: PINK },
  symp_nausea: { name: 'emoticon-sick-outline', color: PINK },
  // Moods in care notes
  mood_calm: { name: 'spa-outline', color: GREEN },
  mood_happy: { name: 'emoticon-happy-outline', color: GREEN },
  mood_tired: { name: 'sleep', color: PURPLE },
  mood_anxious: { name: 'head-heart-outline', color: AMBER },
  mood_irritable: { name: 'emoticon-angry-outline', color: RED },
  mood_emotional: { name: 'emoticon-cry-outline', color: BLUE },
  // Actions
  pause: { name: 'pause-circle-outline', color: AMBER },
  resume: { name: 'play-circle-outline', color: GREEN },
  open: { name: 'chevron-right', color: TEAL },
  all_done: { name: 'check-all', color: GREEN },
  edit: { name: 'pencil-outline', color: TEAL },
  delete: { name: 'delete-outline', color: RED },
  add: { name: 'plus', color: TEAL },
  remove: { name: 'minus', color: TEAL },
  scan: { name: 'camera-outline', color: TEAL },
  details: { name: 'tune-variant', color: TEAL },
} satisfies Record<string, AppIconSpec>;

export type AppIconName = keyof typeof APP_ICONS;

/** The icon of a time of day (HH:MM): before 12 morning, before 16 afternoon, before 20 evening. */
export function timeOfDayIcon(hhmm: string): AppIconName {
  const h = Number(String(hhmm).slice(0, 2));
  if (h >= 4 && h < 12) return 'time_morning';
  if (h >= 12 && h < 16) return 'time_afternoon';
  if (h >= 16 && h < 20) return 'time_evening';
  return 'time_night';
}

/** The icon of an appointment type; an unknown type gets the general doctor icon. */
export function appointmentTypeIcon(type: string): AppIconName {
  const key = `appt_${type}` as AppIconName;
  return key in APP_ICONS ? key : 'appt_Other Doctor Appointments';
}

/** The icon of a medicine form; an unknown form gets the "other" icon. */
export function medicineFormIcon(form: string): AppIconName {
  const key = `med_${form}` as AppIconName;
  return key in APP_ICONS ? key : 'med_Other';
}

/** The icon of a dose or vaccine status (taken, missed, skipped, snoozed; anything else is pending). */
export function statusIcon(status: string): AppIconName {
  if (status === 'taken' || status === 'completed' || status === 'given') return 'status_taken';
  if (status === 'missed') return 'status_missed';
  if (status === 'skipped') return 'status_skipped';
  if (status === 'snoozed') return 'status_snoozed';
  return 'status_pending';
}
