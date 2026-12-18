export interface OfflineUserData {
  user: any;
  fertilityProfile: any | null;
  periodCycles: any[];
  ivfCycles: any[];
  iuiCycles: any[];
  pregnancies: any[];
  medicines: any[];
  medicineDoses: any[];
  familyLinks: any[];
  familyAlerts: any[];
  children: any[];
  vaccineRecords: any[];
  growthRecords: any[];
  appointments: any[];
  notifications: any[];
  motherHealthRecords: any[];
  careNotes: any[];
  doctorContacts: any[];
  familyCareProfiles: any[];
  /** One row per day: sleep hours, water glasses, baby kick count. */
  dailyLogs: any[];
}

export interface OfflineDatabase {
  otpSessions: Record<string, { mobile: string; otp: string; purpose: string; expiresAt: number }>;
  tokens: Record<string, string>; // token -> userId
  usersByMobile: Record<string, string>; // normalizedMobile -> userId
  userData: Record<string, OfflineUserData>;
}

export type CollectionKey = Exclude<keyof OfflineUserData, 'user' | 'fertilityProfile'>;

export function createEmptyDatabase(): OfflineDatabase {
  return { otpSessions: {}, tokens: {}, usersByMobile: {}, userData: {} };
}
