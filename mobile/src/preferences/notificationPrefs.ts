import { getStoredValue, setStoredValue } from '../api/client';

/** Snooze choices, the same in Notification Settings (the default) and the dose Snooze dialog. */
export const SNOOZE_MINUTE_CHOICES = [5, 10, 15, 30] as const;

export type SnoozeMinutesPref = (typeof SNOOZE_MINUTE_CHOICES)[number];

export interface NotificationPrefs {
  medicineAlarms: boolean;
  appointmentAlerts: boolean;
  vaccinationAlerts: boolean;
  alarmSound: boolean;
  snoozeMinutes: SnoozeMinutesPref;
}

const NOTIF_PREFS_KEY = 'alphamom_notification_prefs';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  medicineAlarms: true,
  appointmentAlerts: true,
  vaccinationAlerts: true,
  alarmSound: true,
  snoozeMinutes: 15,
};

let cachedPrefs: NotificationPrefs | null = null;

function sanitizePrefs(raw: Partial<NotificationPrefs> | null | undefined): NotificationPrefs {
  const s = Number(raw?.snoozeMinutes);
  const validSnooze: SnoozeMinutesPref = (SNOOZE_MINUTE_CHOICES as readonly number[]).includes(s)
    ? (s as SnoozeMinutesPref)
    : DEFAULT_NOTIFICATION_PREFS.snoozeMinutes;
  return {
    medicineAlarms:
      typeof raw?.medicineAlarms === 'boolean'
        ? raw.medicineAlarms
        : DEFAULT_NOTIFICATION_PREFS.medicineAlarms,
    appointmentAlerts:
      typeof raw?.appointmentAlerts === 'boolean'
        ? raw.appointmentAlerts
        : DEFAULT_NOTIFICATION_PREFS.appointmentAlerts,
    vaccinationAlerts:
      typeof raw?.vaccinationAlerts === 'boolean'
        ? raw.vaccinationAlerts
        : DEFAULT_NOTIFICATION_PREFS.vaccinationAlerts,
    alarmSound:
      typeof raw?.alarmSound === 'boolean'
        ? raw.alarmSound
        : DEFAULT_NOTIFICATION_PREFS.alarmSound,
    snoozeMinutes: validSnooze,
  };
}

export function getCachedNotificationPrefs(): NotificationPrefs {
  return cachedPrefs ?? DEFAULT_NOTIFICATION_PREFS;
}

export async function getNotificationPrefs(): Promise<NotificationPrefs> {
  if (cachedPrefs) return cachedPrefs;
  try {
    const raw = await getStoredValue(NOTIF_PREFS_KEY);
    if (raw) {
      cachedPrefs = sanitizePrefs(JSON.parse(raw));
      return cachedPrefs;
    }
  } catch {
    // fallback to defaults cleanly
  }
  cachedPrefs = { ...DEFAULT_NOTIFICATION_PREFS };
  return cachedPrefs;
}

export async function updateNotificationPrefs(
  patch: Partial<NotificationPrefs>
): Promise<NotificationPrefs> {
  const current = await getNotificationPrefs();
  const next = sanitizePrefs({ ...current, ...patch });
  cachedPrefs = next;
  await setStoredValue(NOTIF_PREFS_KEY, JSON.stringify(next));
  return next;
}
