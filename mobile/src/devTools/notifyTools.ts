import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { apiRequest, getStoredLanguage } from '../api/client';
import { getNotificationPrefs } from '../preferences/notificationPrefs';
import { doseAlarmContent, scheduleMedicineAlarm, type DoseAlarmInput } from '../services/localNotifications';
import { scheduleSampleCareReminder } from '../services/careReminders';
import { realNow } from './clock';

/** Phone notifications exist only in the native app. */
export const NOTIFY_SUPPORTED = Platform.OS !== 'web';

/** Samples ring this long after the tap: time to lock the phone or leave the app. */
const FIRE_DELAY_MS = 4000;

export type SampleKind = 'dose' | 'appointment' | 'vaccine' | 'betaHcg';

export interface ScheduledRow {
  id: string;
  title: string;
  kind: string;
  /** Real time it rings, or null when the trigger has no fixed time. */
  when: number | null;
}

async function ensurePermission(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

/** The next real pending dose, so Taken / Skip on the sample act on a real record. */
async function nextRealDose(): Promise<DoseAlarmInput | null> {
  try {
    const res = await apiRequest<{ items: { medicine: any; upcomingDoses: any[] }[] }>('/medicines/upcoming-doses');
    for (const { medicine, upcomingDoses } of res.items || []) {
      const occ = (upcomingDoses || []).find((o) => (o.status ?? 'pending') === 'pending');
      if (!occ) continue;
      return {
        id: String(occ.id),
        medicineId: String(medicine.id),
        medicineName: medicine.medicineName,
        quantity: `${medicine.quantityValue} ${medicine.quantityUnit}`,
        form: medicine.displayForm,
        scheduledDate: occ.scheduled_date ?? occ.scheduledDate,
        scheduledTime: occ.scheduled_time ?? occ.scheduledTime,
        foodInstructionLabel: medicine.foodInstructionLabel,
        strength: medicine.strength,
        forMemberType: medicine.forMemberType,
        forMemberName: medicine.forMemberName,
      };
    }
  } catch {
    // signed out or no medicines: fall back to a made-up dose
  }
  return null;
}

/** Schedules one sample reminder a few seconds from now (real time). Returns a line for the tester. */
export async function fireSample(kind: SampleKind): Promise<string> {
  if (!NOTIFY_SUPPORTED) return 'Phone notifications do not exist on web.';
  if (!(await ensurePermission())) return 'Notification permission is not granted.';
  const when = new Date(realNow() + FIRE_DELAY_MS);
  const secs = FIRE_DELAY_MS / 1000;
  if (kind === 'dose') {
    if (!(await getNotificationPrefs()).medicineAlarms) return 'Medicine alarms are switched off in Notification settings.';
    const real = await nextRealDose();
    const dose: DoseAlarmInput = real ?? {
      id: 'devtools-sample',
      medicineName: 'Folic Acid',
      quantity: '1 tablet',
      form: 'Tablet',
      scheduledDate: when.toISOString().slice(0, 10),
      scheduledTime: '09:00',
      foodInstructionLabel: 'After Food',
      strength: '5 mg',
    };
    const lang = await getStoredLanguage();
    await scheduleMedicineAlarm(`devtools-dose-${dose.id}-${when.getTime()}`, doseAlarmContent(dose, lang), when);
    return real
      ? `Dose alarm for ${dose.medicineName} (${dose.scheduledDate} ${dose.scheduledTime}) rings in ${secs}s. Taken / Skip really change that dose.`
      : `Sample dose alarm rings in ${secs}s. No real dose found, so Taken / Skip will fail.`;
  }
  await scheduleSampleCareReminder(kind, when);
  return `Sample ${kind} reminder rings in ${secs}s.`;
}

function triggerTime(trigger: unknown): number | null {
  const t = trigger as Record<string, any> | null;
  if (!t) return null;
  for (const key of ['value', 'timestamp', 'date']) {
    const v = t[key];
    if (typeof v === 'number') return v;
    if (typeof v === 'string' || v instanceof Date) {
      const ms = new Date(v).getTime();
      if (!isNaN(ms)) return ms;
    }
  }
  const c = t.dateComponents;
  if (c && c.year != null && c.month != null && c.day != null) {
    return new Date(c.year, c.month - 1, c.day, c.hour ?? 0, c.minute ?? 0, c.second ?? 0).getTime();
  }
  return null;
}

/** Everything the phone has scheduled for this app, soonest first. */
export async function listScheduled(): Promise<ScheduledRow[]> {
  if (!NOTIFY_SUPPORTED) return [];
  const all = await Notifications.getAllScheduledNotificationsAsync();
  return all
    .map((n) => ({
      id: n.identifier,
      title: n.content.title ?? '(no title)',
      kind: String((n.content.data as { type?: string } | undefined)?.type ?? (n.trigger as { type?: string } | null)?.type ?? '?'),
      when: triggerTime(n.trigger),
    }))
    .sort((a, b) => (a.when ?? Infinity) - (b.when ?? Infinity));
}

export async function cancelAllScheduled(): Promise<void> {
  if (!NOTIFY_SUPPORTED) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}
