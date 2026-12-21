import type { AlphiPage } from '../store';

export type DraftKind = 'medicine' | 'note' | 'period' | 'health' | 'appointment' | 'dailyLog' | 'doctor' | 'dose' | 'vaccine' | 'family' | 'edit' | 'redirect';
export type DraftStatus = 'pending' | 'added' | 'cancelled';

export interface MedicineDraftData {
  medicineName: string;
  strength: string;
  strengthUnknown: boolean;
  form: 'Tablet' | 'Capsule' | 'Syrup' | 'Injection' | 'Drops' | 'Powder' | 'Sachet' | 'Other';
  quantityValue: string;
  quantityUnit: string;
  foodInstruction: 'before_food' | 'after_food' | 'no_instruction';
  frequencyType: 'once_daily' | 'twice_daily' | 'three_times_daily';
  reminderTimes: string[];
  routeOfAdministration: string;
  startDate: string;
  endDate: string;
  doctorName: string;
  notes: string;
  forMemberType: 'self' | 'child' | 'family';
}

export interface NoteDraftData {
  category: 'period' | 'mood' | 'doctor_visit' | 'general';
  date: string;
  moodTag: string;
  title: string;
  content: string;
}

export interface PeriodDraftData {
  startDate: string;
  endDate: string;
  flowIntensity: '' | 'low' | 'medium' | 'heavy';
  symptoms: string[];
  notes: string;
}

export interface HealthDraftData {
  date: string;
  weightKg: string;
  bloodPressure: string;
  bloodSugar: string;
  notes: string;
}

export interface AppointmentDraftData {
  appointmentType: string;
  doctorName: string;
  clinicOrHospital: string;
  appointmentDate: string;
  appointmentTime: string;
  purpose: string;
  notes: string;
}

export interface DailyLogDraftData {
  date: string;
  sleepHours: string;
  waterGlasses: string;
  kickCount: string;
}

export interface DoctorDraftData {
  doctorName: string;
  specialty: string;
  clinicOrHospital: string;
  phone: string;
}

/** Marking one of today's doses taken or skipped. The dose is picked by the user, never guessed. */
export interface DoseDraftData {
  medicineName: string;
  action: 'taken' | 'skip';
  doseId: string;
  scheduledTime: string;
}

/** Marking a child's vaccine as given. The vaccine is picked by the user from the due list. */
export interface VaccineDraftData {
  childId: string;
  childName: string;
  vaccineId: string;
  vaccineName: string;
  /** Words from the message used to find the vaccine ("BCG", "penta"). */
  query: string;
  actualDate: string;
}

export interface FamilyDraftData {
  name: string;
  relationship: string;
  mobile: string;
}

export type EditTarget = 'medicine' | 'appointment' | 'doctor';
export type EditField = 'times' | 'food' | 'endDate' | 'date' | 'time' | 'phone';

/** Changing one saved record. Only the fields in `changes` are sent. */
export interface EditDraftData {
  target: EditTarget;
  /** Words from the message used to find the record. */
  query: string;
  recordId: string;
  recordLabel: string;
  /** Start date of a medicine, so a course length can become an end date. */
  recordStart: string;
  changes: Partial<Record<EditField, string>>;
  /** The field still waiting for a value (set by the "what to change" answer). */
  pendingField: EditField | '';
}

/** Something Alphi cannot do from chat: the card opens the right page instead. */
export interface RedirectDraftData {
  page: AlphiPage;
}

/**
 * Something Alphi could not tell from the message. Each one is asked as a multiple-choice
 * question (with Other and Skip) before the preview card is shown.
 */
export type DraftAskKey =
  | 'medTimes'
  | 'medFood'
  | 'medDays'
  | 'medStrength'
  | 'date'
  | 'apptDoctor'
  | 'apptTime'
  | 'periodFlow'
  | 'doctorSpecialty'
  | 'doctorPhone'
  | 'doseWhich'
  | 'vaxWhich'
  | 'familyName'
  | 'familyRelation'
  | 'familyMobile'
  | 'editWhich'
  | 'editField'
  | 'editValue';

export interface DraftAsk {
  key: DraftAskKey;
  /** Choices that come from the user's data (saved doctors, today's doses). */
  options?: { label: string; value: string }[];
  /** vaxWhich: the vaccine named in the message is already recorded (date in the user's format). */
  alreadyGiven?: { vaccine: string; child: string; date: string };
}

export interface PendingDraft {
  id: string;
  kind: DraftKind;
  status: DraftStatus;
  source: 'voice' | 'scan' | 'chat';
  warnings?: string[];
  /** Questions still to ask, first one shown. Empty or missing: show the preview card. */
  asks?: DraftAsk[];
  medicine?: MedicineDraftData;
  note?: NoteDraftData;
  period?: PeriodDraftData;
  health?: HealthDraftData;
  appointment?: AppointmentDraftData;
  dailyLog?: DailyLogDraftData;
  doctor?: DoctorDraftData;
  dose?: DoseDraftData;
  vaccine?: VaccineDraftData;
  family?: FamilyDraftData;
  edit?: EditDraftData;
  redirect?: RedirectDraftData;
}
