import type { AlphiPage } from '../store';

export type DraftKind = 'medicine' | 'note' | 'period' | 'health' | 'appointment' | 'dailyLog' | 'doctor' | 'dose' | 'vaccine' | 'family' | 'edit' | 'redirect' | 'manage' | 'pregScan';
export type DraftStatus = 'pending' | 'added' | 'cancelled';

/** Entries that record something that already happened: their date pickers stop at today. */
export const PAST_ONLY_KINDS: readonly DraftKind[] = ['period', 'health', 'dailyLog', 'vaccine', 'dose'];

export interface MedicineDraftData {
  medicineName: string;
  strength: string;
  strengthUnknown: boolean;
  form: 'Tablet' | 'Capsule' | 'Syrup' | 'Injection' | 'Drops' | 'Powder' | 'Sachet' | 'Other';
  quantityValue: string;
  quantityUnit: string;
  foodInstruction: 'before_food' | 'after_food' | 'no_instruction';
  /** Every day, or spaced out: once a week (on the start date's weekday), alternate days, every N days, once a month. */
  frequencyType:
    | 'once_daily'
    | 'twice_daily'
    | 'three_times_daily'
    | 'once_a_week'
    | 'alternate_days'
    | 'custom_alternate_day_interval'
    | 'once_a_month';
  /** custom_alternate_day_interval: days between doses ("every 10 days"). */
  frequencyConfig?: { intervalDays?: number };
  reminderTimes: string[];
  routeOfAdministration: string;
  startDate: string;
  endDate: string;
  doctorName: string;
  notes: string;
  forMemberType: 'self' | 'child' | 'family';
  /** The child's id and name when the medicine is for a child ("calpol for Aarav"). */
  forMemberId?: string;
  forMemberName?: string;
  /** The photo it was scanned from, kept with the medicine ("photos/scan-1.jpg"). */
  photoUri?: string;
}

export interface NoteDraftData {
  category: 'period' | 'mood' | 'doctor_visit' | 'general';
  date: string;
  moodTag: string;
  title: string;
  content: string;
  /** The photo it was made from, kept with the note. */
  photoUri?: string;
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

/** A pregnancy scan record read from an ultrasound report. */
export interface PregScanDraftData {
  date: string;
  scanType: string;
  /** "24 weeks 3 days • EDD 12-05-2027 • Baby weight 650 g • Heartbeat 148 bpm" */
  findings: string;
  gaWeeks?: number;
  gaDays?: number;
  eddDate?: string;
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
  /** "took it late at 11": when she took it (HH:MM, IST). Empty means just now. */
  takenTime?: string;
  /** "I forgot iron yesterday": the day of the dose. Missing means today. */
  date?: string;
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

/** Deleting, pausing, cancelling or switching something from chat. Always confirmed; most can be undone. */
export type ManageAction = 'delete' | 'pause' | 'resume' | 'cancel' | 'snooze' | 'periodEnd' | 'language';
export type ManageTarget = 'medicine' | 'appointment' | 'note' | 'dose' | 'period' | 'app';

export interface ManageDraftData {
  action: ManageAction;
  target: ManageTarget;
  /** Words from the message used to find the record ("iron", "Dr Shah"). */
  query: string;
  recordId: string;
  recordLabel: string;
  /** snooze: minutes; periodEnd: the end date; language: en / hi / mr. */
  value: string;
  /** How to put it back (set once it is done); null when there is nothing to undo. */
  undo?: { kind: 'restore'; rows: Record<string, any[]> } | { kind: 'put'; path: string; body: Record<string, unknown> } | { kind: 'post'; path: string } | { kind: 'language'; value: string } | null;
  /** Until when Undo is offered (ms since epoch). */
  undoUntil?: number;
  /** When it was done (ms), for "remind again at 4:30". */
  doneAt?: number;
  undone?: boolean;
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
  | 'medFreq'
  | 'medOwner'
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
  | 'manageWhich'
  | 'editField'
  | 'editValue';

export interface DraftAsk {
  key: DraftAskKey;
  /** Choices that come from the user's data (saved doctors, today's doses). */
  options?: { label: string; value: string }[];
  /** vaxWhich: the vaccine named in the message is already recorded (date in the user's format). */
  alreadyGiven?: { vaccine: string; child: string; date: string };
  /** editWhich / manageWhich: what she named matched nothing saved; the choices are everything. */
  noMatch?: string;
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
  pregScan?: PregScanDraftData;
  appointment?: AppointmentDraftData;
  dailyLog?: DailyLogDraftData;
  doctor?: DoctorDraftData;
  dose?: DoseDraftData;
  vaccine?: VaccineDraftData;
  family?: FamilyDraftData;
  edit?: EditDraftData;
  manage?: ManageDraftData;
  redirect?: RedirectDraftData;
  /** Where on the scanned photo this card's words were read, for the cross-check strip. */
  scanSource?: ScanSource;
}

/** A scanned card's place on its photo: the photo to show and the box (photo pixels) of its words. */
export interface ScanSource {
  photo: string;
  box: [number, number, number, number];
  width: number;
  height: number;
}
