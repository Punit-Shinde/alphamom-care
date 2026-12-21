/**
 * Input checks shared by the server and the app's offline mode, and the ranges the app's pickers
 * and inline errors use. Every refusal throws an InputError whose message is one of INPUT_ERRORS:
 * the app maps the message back to its code (the translation key of the same name).
 */
import { diffDays, getTodayIstDate } from './dateUtils.js';

/** Allowed ranges. The app reuses these for pickers (minDate / maxDate) and inline checks. */
export const INPUT_LIMITS = {
  growth: {
    weightKg: { min: 0.3, max: 80 },
    heightCm: { min: 20, max: 180 },
    headCircumferenceCm: { min: 20, max: 70 },
  },
  /** Mother's vitals (Health Vitals and the Pregnancy page's Mother's Health Record) */
  vitals: {
    weightKg: { min: 20, max: 250 },
    systolic: { min: 60, max: 250 },
    diastolic: { min: 30, max: 160 },
    bloodSugarMgDl: { min: 20, max: 600 },
  },
  dailyLog: {
    sleepHours: { min: 0, max: 24 },
    waterGlasses: { min: 0, max: 40 },
    kickCount: { min: 0, max: 200 },
  },
  /** IVF eggs retrieved / embryos frozen */
  ivfCount: { min: 0, max: 100 },
  /** Quantity per dose: above 0, at most this */
  medicineQuantityMax: 1000,
  /** Custom alternate-day interval / custom number of days */
  repeatIntervalDays: { min: 2, max: 365 },
  pregnancy: {
    /** The last period can be at most 42 weeks 6 days ago (the tracker shows up to Week 42) */
    maxLmpDaysAgo: 293,
    /** A due date from today to 280 days ahead */
    maxEddDaysAhead: 280,
  },
  /** Digits in a doctor's phone or WhatsApp number (landline with STD code up to +country mobile) */
  phoneDigits: { min: 8, max: 15 },
  nameMaxLength: 120,
  /** A child's birth weight and length (newborn range, same as the server) */
  birth: {
    weightKg: { min: 0.3, max: 10 },
    heightCm: { min: 20, max: 80 },
  },
} as const;

const L = INPUT_LIMITS;

export const INPUT_ERRORS = {
  inputNameRequired: 'Please enter your name.',
  inputChildNameRequired: "Please enter the child's name.",
  inputBirthWeight: `Birth weight must be a number from ${L.birth.weightKg.min} to ${L.birth.weightKg.max} kg.`,
  inputBirthHeight: `Birth height must be a number from ${L.birth.heightCm.min} to ${L.birth.heightCm.max} cm.`,
  inputDateInvalid: 'Please pick a valid date.',
  inputDateInFuture: 'The date cannot be in the future.',
  inputDateBeforeBirth: 'The date cannot be before the date of birth.',
  inputGrowthEmpty: 'Enter the weight, height or head size.',
  inputGrowthWeight: `Weight must be a number from ${L.growth.weightKg.min} to ${L.growth.weightKg.max} kg.`,
  inputGrowthHeight: `Height must be a number from ${L.growth.heightCm.min} to ${L.growth.heightCm.max} cm.`,
  inputGrowthHead: `Head size must be a number from ${L.growth.headCircumferenceCm.min} to ${L.growth.headCircumferenceCm.max} cm.`,
  inputVitalsEmpty: 'Enter at least one value.',
  inputVitalsWeight: `Weight must be a number from ${L.vitals.weightKg.min} to ${L.vitals.weightKg.max} kg.`,
  inputVitalsBp: `Blood pressure must look like 120/80 (top ${L.vitals.systolic.min}-${L.vitals.systolic.max}, bottom ${L.vitals.diastolic.min}-${L.vitals.diastolic.max}).`,
  inputVitalsSugar: `Blood sugar must be a number from ${L.vitals.bloodSugarMgDl.min} to ${L.vitals.bloodSugarMgDl.max} mg/dL.`,
  inputSleepRange: `Sleep must be a number from ${L.dailyLog.sleepHours.min} to ${L.dailyLog.sleepHours.max} hours.`,
  inputWaterRange: `Water must be a number from ${L.dailyLog.waterGlasses.min} to ${L.dailyLog.waterGlasses.max} glasses.`,
  inputKicksRange: `Baby kicks must be a number from ${L.dailyLog.kickCount.min} to ${L.dailyLog.kickCount.max}.`,
  inputIvfEmpty: 'Enter at least a start, egg retrieval or transfer date.',
  inputIuiEmpty: 'Enter at least a start, trigger injection or IUI date.',
  inputCountWhole: `Counts must be whole numbers from ${L.ivfCount.min} to ${L.ivfCount.max}.`,
  inputTransferBeforeStart: 'The transfer date cannot be before the cycle start.',
  inputTransferBeforeRetrieval: 'A fresh transfer cannot be before egg retrieval.',
  inputTriggerAfterIui: 'The trigger injection must be on or before the IUI date.',
  inputPhoneInvalid: `Please enter a valid phone number (${L.phoneDigits.min} to ${L.phoneDigits.max} digits).`,
  inputEmailInvalid: 'Please enter a valid email address.',
  inputQuantityInvalid: `Quantity per dose must be a number above 0 and at most ${L.medicineQuantityMax}.`,
  inputChildRequired: 'Please choose the child this medicine is for.',
  inputOnceWeekOneDay: 'Once a Week needs exactly one day of the week.',
  inputOnceMonthOneDay: 'Once a Month needs exactly one day of the month (1 to 31).',
  inputMonthDaysInvalid: 'Days of the month must be numbers from 1 to 31, separated by commas.',
  inputRepeatInterval: `Repeat every must be a whole number of days from ${L.repeatIntervalDays.min} to ${L.repeatIntervalDays.max}.`,
  inputIntervalInvalid: 'Please enter whole numbers above 0 for the interval.',
  inputPeriodStartFuture: 'The period start date cannot be in the future.',
  inputPeriodEndFuture: 'The period end date cannot be in the future.',
  inputPeriodEndBeforeStart: 'The end date cannot be before the start date.',
  inputPeriodDuplicate: 'A period starting on this date is already logged.',
  inputPeriodOverlap: 'These dates overlap a period you already logged.',
  inputLmpRange: 'The last period date must be within the last 42 weeks and not in the future.',
  inputEddRange: `The due date must be between today and ${L.pregnancy.maxEddDaysAhead} days from today.`,
  inputReminderAfterVaccine: 'The reminder date cannot be after the vaccine date.',
} as const;

export type InputErrorCode = keyof typeof INPUT_ERRORS;

export class InputError extends Error {
  code: InputErrorCode;
  constructor(code: InputErrorCode) {
    super(INPUT_ERRORS[code]);
    this.name = 'InputError';
    this.code = code;
  }
}

/** The code of a message made by InputError (also when it came back from the server as text). */
export function inputErrorCodeFor(message: string): InputErrorCode | null {
  const hit = (Object.keys(INPUT_ERRORS) as InputErrorCode[]).find((k) => INPUT_ERRORS[k] === message);
  return hit ?? null;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isIso = (v: unknown): v is string => typeof v === 'string' && ISO.test(v);
const blank = (v: unknown) => v === undefined || v === null || String(v).trim() === '';

/** A number typed or sent as text; null when blank; NaN when not a number at all. */
function numberOf(v: unknown): number | null {
  if (blank(v)) return null;
  if (typeof v === 'number') return v;
  const s = String(v).trim();
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

/** A dose amount: "2", "0.5", "1/2", "1 1/2" or "½" (half tablets are common). */
export function quantityOf(v: unknown): number | null {
  if (blank(v)) return null;
  if (typeof v === 'number') return v;
  const s = String(v).trim().replace('½', ' 1/2').replace('¼', ' 1/4').replace('¾', ' 3/4').trim();
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(s);
  if (mixed) return Number(mixed[3]) ? Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]) : NaN;
  const frac = /^(\d+)\/(\d+)$/.exec(s);
  if (frac) return Number(frac[2]) ? Number(frac[1]) / Number(frac[2]) : NaN;
  return numberOf(s);
}

function inRange(n: number, r: { min: number; max: number }) {
  return Number.isFinite(n) && n >= r.min && n <= r.max;
}

/**
 * An Indian mobile: 10 digits starting 6-9, optionally written with +91, 91 or 0 in front.
 * Returns +91XXXXXXXXXX, or null when it is not one.
 */
export function normalizeIndianMobileOrNull(raw: string): string | null {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

/** A name that must not be empty (profile, register). Returns it trimmed. */
export function checkPersonName(name: unknown): string {
  const s = String(name ?? '').trim();
  if (!s) throw new InputError('inputNameRequired');
  return s.slice(0, L.nameMaxLength);
}

/**
 * A child profile (create, or the fields an edit sends): name required and at most nameMaxLength,
 * birth weight / length in the newborn range when given. Returns the trimmed name if one was sent.
 */
export function checkChildProfile(c: { name?: unknown; birthWeightKg?: unknown; birthHeightCm?: unknown }, { partial = false } = {}) {
  let name: string | undefined;
  if (!partial || c.name !== undefined) {
    name = String(c.name ?? '').trim();
    if (!name) throw new InputError('inputChildNameRequired');
    name = name.slice(0, L.nameMaxLength);
  }
  const w = numberOf(c.birthWeightKg);
  if (w !== null && !inRange(w, L.birth.weightKg)) throw new InputError('inputBirthWeight');
  const h = numberOf(c.birthHeightCm);
  if (h !== null && !inRange(h, L.birth.heightCm)) throw new InputError('inputBirthHeight');
  return name;
}

/** A date of an event that already happened: valid, not in the future, not before `notBefore` (a birth date). */
export function checkPastDate(date: unknown, notBefore?: string | null, today = getTodayIstDate()): string {
  if (!isIso(date)) throw new InputError('inputDateInvalid');
  if (date > today) throw new InputError('inputDateInFuture');
  if (notBefore && isIso(notBefore) && date < notBefore) throw new InputError('inputDateBeforeBirth');
  return date;
}

export interface GrowthReading {
  weightKg: number | null;
  heightCm: number | null;
  headCircumferenceCm: number | null;
}

/** A child's growth reading: at least one measurement, each a number in range. */
export function checkGrowthReading(b: { weightKg?: unknown; heightCm?: unknown; headCircumferenceCm?: unknown }): GrowthReading {
  const w = numberOf(b.weightKg);
  const h = numberOf(b.heightCm);
  const hc = numberOf(b.headCircumferenceCm);
  if (w === null && h === null && hc === null) throw new InputError('inputGrowthEmpty');
  if (w !== null && !inRange(w, L.growth.weightKg)) throw new InputError('inputGrowthWeight');
  if (h !== null && !inRange(h, L.growth.heightCm)) throw new InputError('inputGrowthHeight');
  if (hc !== null && !inRange(hc, L.growth.headCircumferenceCm)) throw new InputError('inputGrowthHead');
  return { weightKg: w, heightCm: h, headCircumferenceCm: hc };
}

/**
 * Mother's vitals (kept as the text she typed): at least one value or a note, and each value
 * a sensible number. Blood pressure is "120/80".
 */
export function checkVitals(b: { weightKg?: unknown; bloodPressure?: unknown; bloodSugar?: unknown; notes?: unknown }) {
  const weightKg = String(b.weightKg ?? '').trim();
  const bloodPressure = String(b.bloodPressure ?? '').trim();
  const bloodSugar = String(b.bloodSugar ?? '').trim();
  const notes = String(b.notes ?? '').trim();
  if (!weightKg && !bloodPressure && !bloodSugar && !notes) throw new InputError('inputVitalsEmpty');
  if (weightKg && !inRange(numberOf(weightKg) ?? NaN, L.vitals.weightKg)) throw new InputError('inputVitalsWeight');
  if (bloodPressure) {
    const m = /^(\d{2,3})\s*\/\s*(\d{2,3})$/.exec(bloodPressure);
    const sys = m ? Number(m[1]) : NaN;
    const dia = m ? Number(m[2]) : NaN;
    if (!inRange(sys, L.vitals.systolic) || !inRange(dia, L.vitals.diastolic) || dia >= sys) {
      throw new InputError('inputVitalsBp');
    }
  }
  if (bloodSugar && !inRange(numberOf(bloodSugar) ?? NaN, L.vitals.bloodSugarMgDl)) throw new InputError('inputVitalsSugar');
  return { weightKg, bloodPressure, bloodSugar, notes };
}

/** One daily-log value: null when cleared, else a number in range (to the nearest half). Out of range is refused, never capped. */
export function checkDailyLogValue(kind: 'sleepHours' | 'waterGlasses' | 'kickCount', v: unknown): number | null {
  const n = numberOf(v);
  if (n === null) return null;
  const code = kind === 'sleepHours' ? 'inputSleepRange' : kind === 'waterGlasses' ? 'inputWaterRange' : 'inputKicksRange';
  if (!inRange(n, L.dailyLog[kind])) throw new InputError(code);
  return Math.round(n * 2) / 2;
}

function checkCount(v: unknown): number | null {
  const n = numberOf(v);
  if (n === null) return null;
  if (!Number.isInteger(n) || !inRange(n, L.ivfCount)) throw new InputError('inputCountWhole');
  return n;
}

/** An IVF cycle as it will be saved (the stored row merged with the change). Returns the counts as numbers. */
export function checkIvfCycle(c: {
  startDate?: string | null;
  stimulationStartDate?: string | null;
  eggRetrievalDate?: string | null;
  embryoTransferDate?: string | null;
  transferType?: string | null;
  eggsRetrieved?: unknown;
  embryosFrozen?: unknown;
}) {
  if (!isIso(c.startDate) && !isIso(c.stimulationStartDate) && !isIso(c.eggRetrievalDate) && !isIso(c.embryoTransferDate)) {
    throw new InputError('inputIvfEmpty');
  }
  const eggsRetrieved = checkCount(c.eggsRetrieved);
  const embryosFrozen = checkCount(c.embryosFrozen);
  if (isIso(c.embryoTransferDate)) {
    if (isIso(c.startDate) && c.embryoTransferDate < c.startDate) throw new InputError('inputTransferBeforeStart');
    if (c.transferType !== 'frozen' && isIso(c.eggRetrievalDate) && c.embryoTransferDate < c.eggRetrievalDate) {
      throw new InputError('inputTransferBeforeRetrieval');
    }
  }
  return { eggsRetrieved, embryosFrozen };
}

/** An IUI cycle as it will be saved. */
export function checkIuiCycle(c: { startDate?: string | null; triggerInjectionDate?: string | null; iuiProcedureDate?: string | null }) {
  if (!isIso(c.startDate) && !isIso(c.triggerInjectionDate) && !isIso(c.iuiProcedureDate)) {
    throw new InputError('inputIuiEmpty');
  }
  if (isIso(c.triggerInjectionDate) && isIso(c.iuiProcedureDate) && c.triggerInjectionDate > c.iuiProcedureDate) {
    throw new InputError('inputTriggerAfterIui');
  }
}

/** A phone number a doctor can be called on: digits with optional + - ( ) and spaces. */
export function isValidPhone(v: string): boolean {
  if (!/^\+?[\d\s\-()]+$/.test(v)) return false;
  const digits = v.replace(/\D/g, '').length;
  return digits >= L.phoneDigits.min && digits <= L.phoneDigits.max;
}

export function isValidEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
}

/** Doctor contact: phone, WhatsApp and email are optional but must be valid when given. */
export function checkDoctorContact(b: { phone?: unknown; whatsapp?: unknown; email?: unknown }) {
  for (const key of ['phone', 'whatsapp'] as const) {
    const v = String(b[key] ?? '').trim();
    if (v && !isValidPhone(v)) throw new InputError('inputPhoneInvalid');
  }
  const email = String(b.email ?? '').trim();
  if (email && !isValidEmail(email)) throw new InputError('inputEmailInvalid');
}

/**
 * Rules for a medicine entry on top of the schedule check (validateFrequencyAndTimes):
 * quantity, who it is for, and the frequency fields a form can get wrong.
 */
export function checkMedicineEntry(m: {
  quantityValue?: unknown;
  forMemberType?: string | null;
  forMemberId?: string | null;
  forMemberName?: string | null;
  frequencyType?: string | null;
  frequencyConfig?: {
    weekdays?: unknown[];
    monthDays?: unknown[];
    intervalDays?: unknown;
    intervalHours?: unknown;
    activeDays?: unknown;
    restDays?: unknown;
  } | null;
}) {
  const q = quantityOf(m.quantityValue);
  if (q !== null && (!Number.isFinite(q) || q <= 0 || q > L.medicineQuantityMax)) {
    throw new InputError('inputQuantityInvalid');
  }
  if (m.forMemberType === 'child' && !String(m.forMemberId ?? '').trim() && !String(m.forMemberName ?? '').trim()) {
    throw new InputError('inputChildRequired');
  }
  const cfg = m.frequencyConfig || {};
  if (m.frequencyType === 'once_a_week' && (cfg.weekdays?.length ?? 0) > 1) throw new InputError('inputOnceWeekOneDay');
  if (m.frequencyType === 'once_a_month' && (cfg.monthDays?.length ?? 0) > 1) throw new InputError('inputOnceMonthOneDay');
  if (
    (m.frequencyType === 'once_a_month' || m.frequencyType === 'custom_times_per_month') &&
    (cfg.monthDays || []).some((d) => !Number.isInteger(d) || (d as number) < 1 || (d as number) > 31)
  ) {
    throw new InputError('inputMonthDaysInvalid');
  }
  if (m.frequencyType === 'custom_alternate_day_interval' || m.frequencyType === 'custom_number_of_days') {
    const n = numberOf(cfg.intervalDays);
    if (n === null || !Number.isInteger(n) || !inRange(n, L.repeatIntervalDays)) throw new InputError('inputRepeatInterval');
  }
  if (m.frequencyType === 'custom_interval_based') {
    for (const key of ['intervalDays', 'intervalHours', 'activeDays', 'restDays'] as const) {
      if (cfg[key] === undefined) continue;
      const n = numberOf(cfg[key]);
      if (n === null || !Number.isInteger(n) || n < 1 || n > 365) throw new InputError('inputIntervalInvalid');
    }
  }
}

/**
 * A logged period: not in the future, end not before start, and not the same as or overlapping
 * another logged period. Only dates she entered can collide: a period with no end date is just
 * its start day.
 */
export function checkPeriodEntry(
  entry: { id?: string; startDate?: unknown; endDate?: unknown },
  others: Array<{ id?: string; startDate?: string; endDate?: string | null }>,
  today = getTodayIstDate()
) {
  if (!isIso(entry.startDate)) throw new InputError('inputDateInvalid');
  const start = entry.startDate;
  const end = isIso(entry.endDate) ? entry.endDate : null;
  if (!blank(entry.endDate) && !end) throw new InputError('inputDateInvalid');
  if (start > today) throw new InputError('inputPeriodStartFuture');
  if (end && end > today) throw new InputError('inputPeriodEndFuture');
  if (end && end < start) throw new InputError('inputPeriodEndBeforeStart');
  const mine = end ?? start;
  for (const o of others) {
    if (!isIso(o.startDate) || (entry.id && o.id === entry.id)) continue;
    if (o.startDate === start) throw new InputError('inputPeriodDuplicate');
    const theirs = isIso(o.endDate) && o.endDate >= o.startDate ? o.endDate : o.startDate;
    if (start <= theirs && o.startDate <= mine) throw new InputError('inputPeriodOverlap');
  }
}

/** Dates of a running pregnancy: LMP within the last 42 weeks (and not ahead), due date today to 280 days ahead. */
export function checkPregnancyDates(d: { lmpDate?: string | null; eddDate?: string | null }, today = getTodayIstDate()) {
  if (d.eddDate) {
    if (!isIso(d.eddDate)) throw new InputError('inputDateInvalid');
    const ahead = diffDays(today, d.eddDate);
    if (ahead < 0 || ahead > L.pregnancy.maxEddDaysAhead) throw new InputError('inputEddRange');
  }
  if (d.lmpDate) {
    if (!isIso(d.lmpDate)) throw new InputError('inputDateInvalid');
    const ago = diffDays(d.lmpDate, today);
    if (ago < 0 || ago > L.pregnancy.maxLmpDaysAgo) throw new InputError('inputLmpRange');
  }
}

/** A custom vaccine's reminder must not come after the vaccine date. */
export function checkVaccineReminder(recommendedDate?: string | null, reminderDate?: string | null) {
  if (isIso(recommendedDate) && isIso(reminderDate) && reminderDate > recommendedDate) {
    throw new InputError('inputReminderAfterVaccine');
  }
}
