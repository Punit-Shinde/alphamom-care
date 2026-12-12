import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { getCachedNotificationPrefs, getNotificationPrefs } from '../preferences/notificationPrefs';

const MEDICINE_ALARM_CHANNEL = 'medicine-alarm';
/** Android fixes a channel's sound once created, so "alarm sound off" needs its own channel. */
const MEDICINE_SILENT_CHANNEL = 'medicine-alarm-silent';
const ALARM_SOUND = 'dose_alarm.wav';

Notifications.setNotificationHandler({
  handleNotification: async () => {
    const soundEnabled = getCachedNotificationPrefs().alarmSound;
    return {
      shouldShowAlert: true,
      shouldPlaySound: soundEnabled,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    };
  },
});

export async function initializeNotifications(): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // ignore web notification permission error
      }
    }
    return true;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('alphamom-reminders', {
      name: 'AlphaMom Care Reminders',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#5BB5B5',
    });
    await Notifications.setNotificationChannelAsync(MEDICINE_ALARM_CHANNEL, {
      name: 'Medicine alarms',
      description: 'Rings like an alarm when a dose is due',
      importance: Notifications.AndroidImportance.MAX,
      sound: ALARM_SOUND,
      audioAttributes: {
        usage: Notifications.AndroidAudioUsage.ALARM,
        contentType: Notifications.AndroidAudioContentType.SONIFICATION,
      },
      vibrationPattern: [0, 800, 400, 800, 400, 800],
      bypassDnd: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      lightColor: '#5BB5B5',
    });
    await Notifications.setNotificationChannelAsync(MEDICINE_SILENT_CHANNEL, {
      name: 'Medicine reminders (no sound)',
      description: 'Used when the alarm sound is turned off',
      importance: Notifications.AndroidImportance.HIGH,
      sound: null,
      vibrationPattern: [0, 800, 400, 800],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      lightColor: '#5BB5B5',
    });
  }

  await Notifications.setNotificationCategoryAsync('MEDICINE_DOSE', [
    { identifier: 'TAKEN', buttonTitle: 'Taken', options: { opensAppToForeground: false } },
    { identifier: 'SNOOZE', buttonTitle: 'Snooze', options: { opensAppToForeground: false } },
    { identifier: 'SKIP', buttonTitle: 'Skip', options: { opensAppToForeground: false } },
  ]);

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  return finalStatus === 'granted';
}

export async function scheduleMedicineLocalNotification(dose: {
  id: string;
  medicineId?: string;
  medicineName: string;
  quantity: string;
  form: string;
  scheduledDate: string;
  scheduledTime: string;
  foodInstructionLabel: string;
}, at?: Date): Promise<void> {
  if (Platform.OS === 'web') return;
  const prefs = await getNotificationPrefs();
  if (!prefs.medicineAlarms) return;

  const triggerDate = at ?? new Date(`${dose.scheduledDate}T${dose.scheduledTime}:00+05:30`);
  if (isNaN(triggerDate.getTime()) || triggerDate.getTime() <= Date.now()) {
    return;
  }

  await scheduleMedicineAlarm(
    `dose-${dose.id}`,
    {
      title: `Medicine: ${dose.medicineName}`,
      body: `${dose.quantity} (${dose.form}) • ${dose.scheduledTime} • ${dose.foodInstructionLabel}`,
      data: { doseId: dose.id, medicineId: dose.medicineId ?? null, type: 'medicine' },
    },
    triggerDate
  );
}

/** Schedules a dose alarm: alarm sound and volume, stays in the tray until handled, with Taken / Snooze / Skip. */
export async function scheduleMedicineAlarm(
  identifier: string,
  content: { title: string | null; body: string | null; data: Record<string, unknown> },
  date: Date
): Promise<void> {
  const prefs = await getNotificationPrefs();
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: {
      ...content,
      categoryIdentifier: 'MEDICINE_DOSE',
      sound: prefs.alarmSound ? ALARM_SOUND : undefined,
      sticky: true,
      autoDismiss: false,
      priority: Notifications.AndroidNotificationPriority.MAX,
      interruptionLevel: 'timeSensitive',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date,
      channelId:
        Platform.OS === 'android' ? (prefs.alarmSound ? MEDICINE_ALARM_CHANNEL : MEDICINE_SILENT_CHANNEL) : undefined,
    },
  });
}

/**
 * Schedules the upcoming doses a medicine create/edit/resume response returned.
 * Accepts both server rows (snake_case) and offline doses (camelCase).
 */
export async function scheduleUpcomingMedicineDoses(medicine: any, upcomingDoses: any[] | undefined): Promise<void> {
  if (!medicine) return;
  for (const occ of upcomingDoses || []) {
    if ((occ.status ?? 'pending') !== 'pending') continue;
    await scheduleMedicineLocalNotification({
      id: String(occ.id),
      medicineId: String(medicine.id),
      medicineName: medicine.medicineName,
      quantity: `${medicine.quantityValue} ${medicine.quantityUnit}`,
      form: medicine.displayForm,
      scheduledDate: occ.scheduled_date ?? occ.scheduledDate,
      scheduledTime: occ.scheduled_time ?? occ.scheduledTime,
      foodInstructionLabel: medicine.foodInstructionLabel,
    }).catch(() => {});
  }
}

/** Cancels the phone reminder of one dose (marked taken, skipped or missed in the app). */
export async function cancelDoseLocalNotification(doseId: string): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelScheduledNotificationAsync(`dose-${doseId}`);
}

/** Updates the phone reminders after a dose action: cancel on taken/skip/missed, ring again after a snooze. */
export async function applyDoseActionToLocalNotification(
  dose: Parameters<typeof scheduleMedicineLocalNotification>[0],
  action: 'taken' | 'snooze' | 'skip' | 'missed',
  snoozeMinutes?: number
): Promise<void> {
  if (action === 'snooze') {
    const mins = snoozeMinutes ?? (await getNotificationPrefs()).snoozeMinutes;
    await scheduleMedicineLocalNotification(dose, new Date(Date.now() + mins * 60_000));
  } else {
    await cancelDoseLocalNotification(dose.id);
  }
}

/** Cancels every scheduled phone reminder for one medicine (pause, delete, edit). */
export async function cancelMedicineLocalNotifications(medicineId: string): Promise<void> {
  if (Platform.OS === 'web') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const req of scheduled) {
    const data = req.content.data as { type?: string; medicineId?: string | null } | undefined;
    if (data?.type === 'medicine' && data.medicineId === medicineId) {
      await Notifications.cancelScheduledNotificationAsync(req.identifier);
    }
  }
}

/** Cancels every scheduled medicine reminder (logout, account delete). */
export async function cancelAllScheduledMedicineNotifications(): Promise<void> {
  if (Platform.OS === 'web') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const req of scheduled) {
    const data = req.content.data as { type?: string } | undefined;
    if (data?.type === 'medicine' || req.identifier.startsWith('dose-')) {
      await Notifications.cancelScheduledNotificationAsync(req.identifier);
    }
  }
}

export function triggerWebOrFallbackToast(title: string, body: string): void {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
    } catch {
      // fallback handled by UI banner
    }
  }
}
