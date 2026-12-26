import { create } from 'zustand';
import { getStoredValue, setStoredValue } from '../api/deviceStorage';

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

const usePrefs = create<NotificationPrefs | null>(() => null);
export function useNotificationPrefs() { return usePrefs() ?? DEFAULT_NOTIFICATION_PREFS; }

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

/**
 * Whether a reminder of this kind may show. Kinds: phone reminder `data.type` (medicine,
 * appointment, betaHcg, vaccine) or an in-app notification `category` (medicine, appointment,
 * vaccination). Anything else (family, safety) always shows.
 */
export function isNotificationKindOn(prefs: NotificationPrefs, kind: string | undefined | null): boolean {
  if (kind === 'medicine') return prefs.medicineAlarms;
  if (kind === 'appointment' || kind === 'betaHcg') return prefs.appointmentAlerts;
  if (kind === 'vaccine' || kind === 'vaccination') return prefs.vaccinationAlerts;
  return true;
}

export function getCachedNotificationPrefs(): NotificationPrefs {
  return usePrefs.getState() ?? DEFAULT_NOTIFICATION_PREFS;
}

export async function getNotificationPrefs(): Promise<NotificationPrefs> {
  const cachedPrefs = usePrefs.getState();
  if (cachedPrefs) return cachedPrefs;
  try {
    const raw = await getStoredValue(NOTIF_PREFS_KEY);
    if (raw) {
      if (!usePrefs.getState()) usePrefs.setState(sanitizePrefs(JSON.parse(raw)), true);
      return getCachedNotificationPrefs();
    }
  } catch {
    // fallback to defaults cleanly
  }
  if (!usePrefs.getState()) usePrefs.setState(DEFAULT_NOTIFICATION_PREFS, true);
  return getCachedNotificationPrefs();
}

export async function updateNotificationPrefs(
  patch: Partial<NotificationPrefs>
): Promise<NotificationPrefs> {
  const current = await getNotificationPrefs();
  const next = sanitizePrefs({ ...current, ...patch });
  usePrefs.setState(next, true);
  await setStoredValue(NOTIF_PREFS_KEY, JSON.stringify(next));
  return next;
}
