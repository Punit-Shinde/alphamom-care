export type DraftKind = 'medicine' | 'note' | 'period' | 'health' | 'appointment';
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

export interface PendingDraft {
  id: string;
  kind: DraftKind;
  status: DraftStatus;
  source: 'voice' | 'scan' | 'chat';
  warnings?: string[];
  medicine?: MedicineDraftData;
  note?: NoteDraftData;
  period?: PeriodDraftData;
  health?: HealthDraftData;
  appointment?: AppointmentDraftData;
}
