export const APPOINTMENT_TYPES = [
  'Gynecologist',
  'IVF Specialist',
  'IUI Treatment',
  'Embryo Transfer',
  'Pregnancy Checkups',
  'Ultrasound and Scans',
  'Blood Tests',
  'Pediatrician',
  'Vaccination Appointments',
  'Other Doctor Appointments',
] as const;

export const REMINDER_OPTIONS: Array<{ offset: 5 | 4 | 3 | 0; key: 'rem_5' | 'rem_4' | 'rem_3' | 'rem_0' }> = [
  { offset: 5, key: 'rem_5' },
  { offset: 4, key: 'rem_4' },
  { offset: 3, key: 'rem_3' },
  { offset: 0, key: 'rem_0' },
];

export interface AppointmentItem {
  id: string;
  childId: string | null;
  /** Filled in by the screen from the children list (not stored): whose visit it is */
  childName?: string;
  appointmentType: string;
  doctorName: string;
  clinicOrHospital: string;
  appointmentDate: string;
  appointmentTime: string;
  purpose: string;
  notes: string;
  reminderOffsets: number[];
  status: string;
}
