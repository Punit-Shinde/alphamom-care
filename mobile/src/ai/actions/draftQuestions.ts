import { addDays, getTodayIstDate } from '@shared/dateUtils';
import { t, translateFoodInstruction, type Language } from '../../i18n/translations';
import { ai } from '../i18n';
import type { DraftAsk, EditField, MedicineDraftData, PendingDraft } from './draftTypes';
import { isDaily } from './medicineWords';

/** Choices offered when "twice a week" or similar needs her to say how often. */
const FREQ_CHOICES: MedicineDraftData['frequencyType'][] = ['once_a_week', 'alternate_days', 'once_daily'];

/** "I couldn't find X": shown above the full list when what she named matched nothing saved. */
const NO_MATCH: Record<Language, string> = {
  en: 'I couldn\'t find “{q}”. Pick one below, or keep everything as it is.',
  hi: '“{q}” नहीं मिला। नीचे से कोई एक चुनें, या सब जैसा है वैसा रहने दें।',
  mr: '“{q}” सापडले नाही. खालीलपैकी एक निवडा, किंवा सर्व जसे आहे तसे राहू द्या.',
};

/**
 * Questions Alphi asks before showing a save card, when the message left something out.
 * Each has a few choices, plus "Other" (typed or picked) and "Skip" (keep what the card shows).
 */
/** search: typed words narrow the listed choices (records, doses, vaccines) instead of adding a new value. */
export type OtherInput = 'text' | 'number' | 'phone' | 'time' | 'date' | 'search';

export interface DraftQuestion {
  title: string;
  options: { label: string; value: string }[];
  /** How "Other" is answered; missing means there is no Other choice. */
  other?: OtherInput;
}

const fill = (s: string, vars: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ''));

const FOODS: MedicineDraftData['foodInstruction'][] = ['before_food', 'after_food', 'no_instruction'];
const SPECIALTIES = ['Gynecologist', 'Pediatrician', 'General Physician', 'Fertility Specialist'] as const;
const SPEC_KEY: Record<(typeof SPECIALTIES)[number], 'specGyn' | 'specPeds' | 'specGp' | 'specFertility'> = {
  Gynecologist: 'specGyn',
  Pediatrician: 'specPeds',
  'General Physician': 'specGp',
  'Fertility Specialist': 'specFertility',
};

const EDIT_FIELDS: Record<'medicine' | 'appointment' | 'doctor', EditField[]> = {
  medicine: ['times', 'food', 'endDate'],
  appointment: ['date', 'time'],
  doctor: ['phone'],
};
const FIELD_KEY: Record<EditField, 'editFieldTimes' | 'editFieldFood' | 'editFieldEndDate' | 'editFieldDate' | 'editFieldTime' | 'editFieldPhone'> = {
  times: 'editFieldTimes',
  food: 'editFieldFood',
  endDate: 'editFieldEndDate',
  date: 'editFieldDate',
  time: 'editFieldTime',
  phone: 'editFieldPhone',
};
/** Relations offered as choices; the parser knows more (RELATIONS). */
const REL_KEY: Record<string, 'relMother' | 'relFather' | 'relHusband' | 'relMotherInLaw' | 'relSister' | 'relBrother'> = {
  Mother: 'relMother',
  Father: 'relFather',
  Husband: 'relHusband',
  'Mother-in-law': 'relMotherInLaw',
  Sister: 'relSister',
  Brother: 'relBrother',
};
export const editFieldLabel = (lang: Language, f: EditField) => t(lang, FIELD_KEY[f]);
/** Relation in the app's language, for the save card. */
export const relationLabel = (lang: Language, rel: string) => (REL_KEY[rel] ? t(lang, REL_KEY[rel]) : rel);

/** Name shown inside a question ("When do you take Folvite?"). */
function subject(d: PendingDraft): string {
  return d.medicine?.medicineName || d.dose?.medicineName || d.doctor?.doctorName || '';
}

export function buildQuestion(
  d: PendingDraft,
  ask: DraftAsk,
  lang: Language,
  formatTime: (hhmm: string) => string,
  today = getTodayIstDate()
): DraftQuestion {
  const name = subject(d);
  const slot = (key: 'slot_morning' | 'slot_afternoon' | 'slot_evening' | 'slot_night', time: string) =>
    `${ai(lang, key)} (${formatTime(time)})`;
  const timeChoices = () => [
    { label: slot('slot_morning', '08:00'), value: '08:00' },
    { label: slot('slot_afternoon', '14:00'), value: '14:00' },
    { label: slot('slot_evening', '18:00'), value: '18:00' },
    { label: slot('slot_night', '21:00'), value: '21:00' },
    { label: `${ai(lang, 'slot_morning')} + ${ai(lang, 'slot_night')}`, value: '08:00,21:00' },
    { label: t(lang, 'optThreeTimes'), value: '08:00,14:00,21:00' },
  ];
  switch (ask.key) {
    case 'vaxWhich':
      return { title: t(lang, 'askVaxWhich'), options: ask.options ?? [], other: 'search' };
    case 'familyName':
      return { title: t(lang, 'askFamilyName'), options: [], other: 'text' };
    case 'familyRelation':
      return {
        title: t(lang, 'askFamilyRelation'),
        options: Object.entries(REL_KEY).map(([value, key]) => ({ label: t(lang, key), value })),
        other: 'text',
      };
    case 'familyMobile':
      return { title: t(lang, 'askFamilyMobile'), options: [], other: 'phone' };
    case 'editWhich':
      return { title: ask.noMatch ? fill(NO_MATCH[lang] ?? NO_MATCH.en, { q: ask.noMatch }) : t(lang, 'askEditWhich'), options: ask.options ?? [], other: 'search' };
    case 'manageWhich':
      return { title: ask.noMatch ? fill(NO_MATCH[lang] ?? NO_MATCH.en, { q: ask.noMatch }) : ai(lang, 'mg_which'), options: ask.options ?? [], other: 'search' };
    case 'medFreq':
      return {
        title: name ? `${name}: ${t(lang, 'reminderFrequency')}` : t(lang, 'reminderFrequency'),
        options: FREQ_CHOICES.map((f) => ({ label: t(lang, `freq_${f}` as any), value: f })),
      };
    case 'medOwner':
      return { title: t(lang, 'medForWhomLabel'), options: ask.options ?? [] };
    case 'editField':
      return {
        title: t(lang, 'askEditField'),
        options: EDIT_FIELDS[d.edit?.target ?? 'medicine'].map((f) => ({ label: editFieldLabel(lang, f), value: f })),
        other: 'search',
      };
    case 'editValue': {
      const f = d.edit?.pendingField || 'times';
      const title = fill(t(lang, 'askEditValue'), { field: editFieldLabel(lang, f) });
      if (f === 'times') return { title, options: timeChoices(), other: 'time' };
      if (f === 'food') return { title, options: FOODS.map((x) => ({ label: translateFoodInstruction(lang, x), value: x })), other: 'text' };
      if (f === 'endDate')
        return {
          title,
          options: [7, 15, 30].map((n) => ({ label: fill(t(lang, 'optPlusDays'), { n }), value: addDays(today, n) })),
          other: 'date',
        };
      if (f === 'date')
        return {
          title,
          options: [
            { label: t(lang, 'optToday'), value: today },
            { label: t(lang, 'optTomorrow'), value: addDays(today, 1) },
            { label: t(lang, 'optDayAfter'), value: addDays(today, 2) },
          ],
          other: 'date',
        };
      if (f === 'time') return { title, options: ['10:00', '12:00', '17:00'].map((x) => ({ label: formatTime(x), value: x })), other: 'time' };
      return { title, options: [], other: 'phone' };
    }
    case 'medStrength':
      return {
        title: fill(t(lang, 'askMedStrength'), { name }),
        options: [{ label: t(lang, 'strengthDontKnow'), value: '__unknown' }],
        other: 'text',
      };
    case 'medTimes': {
      const freq = d.medicine?.frequencyType;
      const two = [
        { label: `${ai(lang, 'slot_morning')} + ${ai(lang, 'slot_night')}`, value: '08:00,21:00' },
        { label: `${ai(lang, 'slot_morning')} + ${ai(lang, 'slot_evening')}`, value: '08:00,18:00' },
      ];
      const three = [{ label: t(lang, 'optThreeTimes'), value: '08:00,14:00,21:00' }];
      const one = [
        { label: slot('slot_morning', '08:00'), value: '08:00' },
        { label: slot('slot_afternoon', '14:00'), value: '14:00' },
        { label: slot('slot_evening', '18:00'), value: '18:00' },
        { label: slot('slot_night', '21:00'), value: '21:00' },
      ];
      // Only times that fit what the message said ("twice daily" leaves the pairs)
      const options = freq === 'twice_daily' && d.medicine?.reminderTimes.length ? two : freq === 'three_times_daily' ? three : [...one, ...two, ...three];
      return { title: fill(t(lang, 'askMedTimes'), { name }), options, other: 'time' };
    }
    case 'medFood':
      return {
        title: fill(t(lang, 'askMedFood'), { name }),
        options: FOODS.map((f) => ({ label: translateFoodInstruction(lang, f), value: f })),
        other: 'text',
      };
    case 'medDays':
      return {
        title: fill(t(lang, 'askMedDays'), { name }),
        options: [5, 7, 15, 30, 90].map((n) => ({ label: fill(t(lang, 'optNDays'), { n }), value: String(n) })),
        other: 'number',
      };
    case 'date': {
      const future = d.kind === 'appointment';
      const options = future
        ? [
            { label: t(lang, 'optToday'), value: today },
            { label: t(lang, 'optTomorrow'), value: addDays(today, 1) },
            { label: t(lang, 'optDayAfter'), value: addDays(today, 2) },
          ]
        : [
            { label: t(lang, 'optToday'), value: today },
            { label: t(lang, 'optYesterday'), value: addDays(today, -1) },
            { label: t(lang, 'opt2DaysAgo'), value: addDays(today, -2) },
          ];
      const title =
        d.kind === 'appointment' ? t(lang, 'askApptDate') : d.kind === 'period' ? t(lang, 'askPeriodDate') : t(lang, 'askDate');
      return { title, options, other: 'date' };
    }
    case 'apptDoctor':
      return { title: t(lang, 'askApptDoctor'), options: ask.options ?? [], other: 'text' };
    case 'apptTime':
      return {
        title: t(lang, 'askApptTime'),
        options: ['10:00', '12:00', '17:00'].map((x) => ({ label: formatTime(x), value: x })),
        other: 'time',
      };
    case 'periodFlow':
      return {
        title: t(lang, 'askPeriodFlow'),
        options: [
          { label: t(lang, 'flowLow'), value: 'low' },
          { label: t(lang, 'flowMedium'), value: 'medium' },
          { label: t(lang, 'flowHeavy'), value: 'heavy' },
        ],
        other: 'text',
      };
    case 'doctorSpecialty':
      return {
        title: fill(t(lang, 'askDoctorSpecialty'), { name: name ? `Dr. ${name}` : t(lang, 'doctorContactsTitle') }),
        options: SPECIALTIES.map((sp) => ({ label: t(lang, SPEC_KEY[sp]), value: sp })),
        other: 'text',
      };
    case 'doctorPhone':
      return {
        title: fill(t(lang, 'askDoctorPhone'), { name: name ? `Dr. ${name}` : t(lang, 'doctorContactsTitle') }),
        options: [],
        other: 'phone',
      };
    case 'doseWhich':
      return {
        title: name ? fill(t(lang, 'askDoseWhich'), { name }) : t(lang, 'askDoseWhichAny'),
        options: ask.options ?? [],
        other: 'search',
      };
  }
}

/** Food words in a typed answer, in English, Hindi and Marathi. */
function foodFromText(v: string): MedicineDraftData['foodInstruction'] | null {
  if (FOODS.includes(v as MedicineDraftData['foodInstruction'])) return v as MedicineDraftData['foodInstruction'];
  const low = v.toLowerCase();
  if (/before|empty|khali|pehle|पहले|खाली|आधी|पूर्वी|उपाशी/.test(low)) return 'before_food';
  if (/after|baad|बाद|नंतर/.test(low)) return 'after_food';
  if (/any ?time|no instruction|with or without|kabhi bhi|कभी भी|केव्हाही/.test(low)) return 'no_instruction';
  return null;
}

const addNote = (notes: string, extra: string, max: number) => (notes ? `${notes}\n${extra}` : extra).slice(0, max);

/** Applies the answer to the first question and moves on to the next one. */
export function answerAsk(d: PendingDraft, value: string | null): PendingDraft {
  const [ask, ...rest] = d.asks ?? [];
  if (!ask) return d;
  const next: PendingDraft = { ...d, asks: rest };
  if (value === null) {
    // Skip: keep what the card already shows. Skipping "what to change" also skips its value.
    if (ask.key === 'editField') next.asks = rest.filter((a) => a.key !== 'editValue');
    return next;
  }
  const v = value.trim();
  if (!v) return next;
  switch (ask.key) {
    case 'medStrength':
      if (next.medicine)
        next.medicine =
          v === '__unknown'
            ? { ...next.medicine, strength: "Don't know", strengthUnknown: true }
            : { ...next.medicine, strength: v.slice(0, 30), strengthUnknown: false };
      break;
    case 'medTimes': {
      if (!next.medicine) break;
      const times = [...new Set(v.split(',').filter((x) => /^\d{2}:\d{2}$/.test(x)))].sort();
      if (!times.length) break;
      // A weekly or alternate-day medicine stays so; a daily one follows the number of times
      const frequencyType: MedicineDraftData['frequencyType'] = !isDaily(next.medicine.frequencyType)
        ? next.medicine.frequencyType
        : times.length >= 3
          ? 'three_times_daily'
          : times.length === 2
            ? 'twice_daily'
            : 'once_daily';
      next.medicine = { ...next.medicine, reminderTimes: times, frequencyType };
      next.warnings = (next.warnings ?? []).filter((w) => w !== 'missing_time');
      break;
    }
    case 'medFreq':
      if (next.medicine && FREQ_CHOICES.includes(v as MedicineDraftData['frequencyType'])) {
        const f = v as MedicineDraftData['frequencyType'];
        next.medicine = {
          ...next.medicine,
          frequencyType: f,
          frequencyConfig: undefined,
          reminderTimes: f === 'once_daily' ? next.medicine.reminderTimes.slice(0, 1) : next.medicine.reminderTimes,
        };
      }
      break;
    case 'medOwner': {
      const [id, childName] = v.split('|');
      if (next.medicine && id) next.medicine = { ...next.medicine, forMemberType: 'child', forMemberId: id, forMemberName: childName || '' };
      break;
    }
    case 'medFood': {
      if (!next.medicine) break;
      // A typed answer that is not before/after food ("with milk") is kept in the medicine's notes
      const food = foodFromText(v);
      next.medicine = food
        ? { ...next.medicine, foodInstruction: food }
        : { ...next.medicine, notes: addNote(next.medicine.notes, v, 500) };
      break;
    }
    case 'medDays': {
      const n = Math.max(1, Math.min(180, Math.round(Number(v)) || 0));
      if (next.medicine && n) next.medicine = { ...next.medicine, endDate: addDays(next.medicine.startDate, n - 1) };
      break;
    }
    case 'date':
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) break;
      if (next.period) next.period = { ...next.period, startDate: v };
      if (next.health) next.health = { ...next.health, date: v };
      if (next.appointment) next.appointment = { ...next.appointment, appointmentDate: v };
      if (next.dailyLog) next.dailyLog = { ...next.dailyLog, date: v };
      if (next.note) next.note = { ...next.note, date: v };
      // "Aarav got BCG": the day it was given
      if (next.vaccine) next.vaccine = { ...next.vaccine, actualDate: v };
      break;
    case 'apptDoctor': {
      if (!next.appointment) break;
      const [doctorName, clinic] = v.split('|');
      next.appointment = {
        ...next.appointment,
        doctorName: doctorName.replace(/^dr\.?\s+/i, '').slice(0, 60),
        clinicOrHospital: clinic || next.appointment.clinicOrHospital,
      };
      next.warnings = (next.warnings ?? []).filter((w) => w !== 'missing_doctor');
      break;
    }
    case 'apptTime':
      if (next.appointment && /^\d{2}:\d{2}$/.test(v)) next.appointment = { ...next.appointment, appointmentTime: v };
      break;
    case 'periodFlow': {
      if (!next.period) break;
      const low = v.toLowerCase();
      const flow: '' | 'low' | 'medium' | 'heavy' = ['low', 'medium', 'heavy'].includes(v)
        ? (v as 'low' | 'medium' | 'heavy')
        : /heavy|ज़्यादा|ज्यादा|जास्त/.test(low)
          ? 'heavy'
          : /medium|normal|moderate|सामान्य|मध्यम/.test(low)
            ? 'medium'
            : /low|light|spotting|कम|हलका/.test(low)
              ? 'low'
              : '';
      next.period = flow ? { ...next.period, flowIntensity: flow } : { ...next.period, notes: addNote(next.period.notes, v, 500) };
      break;
    }
    case 'doctorSpecialty':
      if (next.doctor) next.doctor = { ...next.doctor, specialty: v.slice(0, 60) };
      break;
    case 'doctorPhone':
      if (next.doctor) next.doctor = { ...next.doctor, phone: v.replace(/[^\d+]/g, '').slice(0, 15) };
      break;
    case 'vaxWhich': {
      const [childId, vaccineId, vaccineName, childName] = v.split('|');
      if (next.vaccine) next.vaccine = { ...next.vaccine, childId, vaccineId, vaccineName, childName: childName || '' };
      break;
    }
    case 'familyName':
      if (next.family) next.family = { ...next.family, name: v.slice(0, 60) };
      break;
    case 'familyRelation':
      if (next.family) next.family = { ...next.family, relationship: v.slice(0, 40) };
      break;
    case 'familyMobile':
      if (next.family) next.family = { ...next.family, mobile: v.replace(/[^\d+]/g, '').slice(0, 15) };
      break;
    case 'editWhich': {
      const [recordId, recordLabel, recordStart] = v.split('|');
      if (next.edit) next.edit = { ...next.edit, recordId, recordLabel, recordStart: recordStart || '' };
      break;
    }
    case 'manageWhich': {
      const [recordId, recordLabel, extra] = v.split('|');
      if (next.manage) next.manage = { ...next.manage, recordId, recordLabel, ...(extra ? { value: next.manage.value || extra } : {}) };
      break;
    }
    case 'editField':
      if (next.edit) next.edit = { ...next.edit, pendingField: v as EditField };
      break;
    case 'editValue':
      if (next.edit && next.edit.pendingField) {
        const f = next.edit.pendingField;
        const val = f === 'phone' ? v.replace(/[^\d+]/g, '').slice(0, 15) : f === 'food' ? foodFromText(v) : v;
        if (!val) break;
        next.edit = { ...next.edit, changes: { ...next.edit.changes, [f]: val } };
      }
      break;
    case 'doseWhich': {
      const [doseId, scheduledTime, medicineName] = v.split('|');
      if (next.dose) next.dose = { ...next.dose, doseId, scheduledTime, medicineName: medicineName || next.dose.medicineName };
      break;
    }
  }
  return next;
}
