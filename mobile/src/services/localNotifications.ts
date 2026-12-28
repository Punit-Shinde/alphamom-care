import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidAudioContentType, AndroidAudioUsage, AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { getNotificationPrefs, isNotificationKindOn } from '../preferences/notificationPrefs';
import { apiRequest, getStoredLanguage } from '../api/client';
import { doseWithForm, medicineWithStrength, t, translateFoodInstruction, TRANSLATIONS } from '../i18n/translations';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { showAppAlert } from '../components/CommonUI/appAlertStore';

/** A medicine form ("Tablet") or food label ("After Food") in the user's language, as phone notifications show it. */
function localizeDoseParts(lang: Awaited<ReturnType<typeof getStoredLanguage>>, form: string, foodLabel: string) {
  const formKey = `medForm_${form}`;
  const formText = formKey in TRANSLATIONS.en ? t(lang, formKey as any) : form;
  const instr =
    foodLabel === 'Before Food' ? 'before_food' : foodLabel === 'After Food' ? 'after_food' : foodLabel === 'No Food Instruction' ? 'no_instruction' : null;
  return { formText, foodText: translateFoodInstruction(lang, instr, foodLabel) };
}

const MEDICINE_ALARM_CHANNEL = 'medicine-alarm';
/** Android fixes a channel's sound once created, so "alarm sound off" needs its own channel. */
const MEDICINE_SILENT_CHANNEL = 'medicine-alarm-silent';
const ALARM_SOUND = 'dose_alarm.wav';

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const prefs = await getNotificationPrefs();
    // A reminder of a kind switched off stays silent and hidden, even one set before the switch
    const type = (notification.request.content.data as { type?: string } | undefined)?.type;
    if (!isNotificationKindOn(prefs, type)) {
      return { shouldShowAlert: false, shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: false, shouldShowList: false };
    }
    return {
      shouldShowAlert: true,
      shouldPlaySound: prefs.alarmSound,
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

  const lang = await getStoredLanguage();
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('alphamom-reminders', {
      name: t(lang, 'notifChannelReminders'),
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#14B5C0',
    });
    await Notifications.setNotificationChannelAsync(MEDICINE_ALARM_CHANNEL, {
      name: t(lang, 'notifChannelAlarms'),
      description: t(lang, 'notifChannelAlarmsDesc'),
      importance: AndroidImportance.MAX,
      sound: ALARM_SOUND,
      audioAttributes: {
        usage: AndroidAudioUsage.ALARM,
        contentType: AndroidAudioContentType.SONIFICATION,
      },
      vibrationPattern: [0, 800, 400, 800, 400, 800],
      bypassDnd: true,
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      lightColor: '#14B5C0',
    });
    await Notifications.setNotificationChannelAsync(MEDICINE_SILENT_CHANNEL, {
      name: t(lang, 'notifChannelSilent'),
      description: t(lang, 'notifChannelSilentDesc'),
      importance: AndroidImportance.HIGH,
      sound: null,
      vibrationPattern: [0, 800, 400, 800],
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      lightColor: '#14B5C0',
    });
  }

  await Notifications.setNotificationCategoryAsync('MEDICINE_DOSE', [
    { identifier: 'TAKEN', buttonTitle: t(lang, 'taken'), options: { opensAppToForeground: false } },
    { identifier: 'SNOOZE', buttonTitle: t(lang, 'snooze'), options: { opensAppToForeground: false } },
    { identifier: 'SKIP', buttonTitle: t(lang, 'skip'), options: { opensAppToForeground: true } },
  ]);

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  return finalStatus === 'granted';
}

/**
 * Doses already taken, skipped or missed in this app session. A reminder for one of these is never
 * re-armed, even by a refresh that read the dose list just before the action was saved.
 */
const handledDoseIds = new Set<string>();

export function markDoseHandled(doseId: string): void {
  handledDoseIds.add(String(doseId));
}

export interface DoseAlarmInput {
  id: string;
  medicineId?: string;
  medicineName: string;
  quantity: string;
  form: string;
  scheduledDate: string;
  scheduledTime: string;
  foodInstructionLabel: string;
  strength?: string;
  forMemberType?: string;
  forMemberName?: string;
}

/** Title, body and data of a dose alarm as the phone shows it (also used by the tester tools). */
export function doseAlarmContent(dose: DoseAlarmInput, lang: Awaited<ReturnType<typeof getStoredLanguage>>) {
  const { formText, foodText } = localizeDoseParts(lang, dose.form, dose.foodInstructionLabel);
  return {
    // A child's dose says whose it is first: "Trisha • Medicine: Calpol (120 mg)"
    title: `${dose.forMemberType === 'child' && dose.forMemberName ? `${dose.forMemberName} • ` : ''}${t(lang, 'notifMedicineTitle').replace(
      '{name}',
      medicineWithStrength(dose.medicineName, dose.strength)
    )}`,
    body: [doseWithForm(dose.quantity, dose.form) === String(dose.quantity ?? '').trim() ? dose.quantity : `${dose.quantity} (${formText})`, dose.scheduledTime, foodText].filter(Boolean).join(' • '),
    // medicineName is kept in data: the title is translated, so Skip cannot read the name from it
    data: { doseId: dose.id, medicineId: dose.medicineId ?? null, medicineName: dose.medicineName, type: 'medicine' },
  };
}

export async function scheduleMedicineLocalNotification(dose: DoseAlarmInput, at?: Date): Promise<void> {
  if (Platform.OS === 'web') return;
  const prefs = await getNotificationPrefs();
  if (!prefs.medicineAlarms) return;

  const triggerDate = at ?? new Date(`${dose.scheduledDate}T${dose.scheduledTime}:00+05:30`);
  if (isNaN(triggerDate.getTime()) || triggerDate.getTime() <= Date.now()) {
    return;
  }
  // A snooze (explicit time) re-arms on purpose; a plain reschedule must not bring back a handled dose
  if (!at && handledDoseIds.has(String(dose.id))) return;
  // Nor one that already rang and is still in the tray: re-arming it would ring a second time
  if (!at && (await isDoseAlarmInTray(dose.id))) return;

  const lang = await getStoredLanguage();
  // Switched off while this was being prepared: set nothing
  if (!(await getNotificationPrefs()).medicineAlarms) return;
  await scheduleMedicineAlarm(`dose-${dose.id}`, doseAlarmContent(dose, lang), triggerDate);
  // Handled while this was being scheduled: take it straight back off
  if (!at && handledDoseIds.has(String(dose.id))) {
    await Notifications.cancelScheduledNotificationAsync(`dose-${dose.id}`).catch(() => {});
  }
}

/** Schedules a dose alarm: alarm sound and volume, stays in the tray until handled, with Taken / Snooze / Skip. */
export async function scheduleMedicineAlarm(
  identifier: string,
  content: { title: string | null; body: string | null; data: Record<string, unknown> },
  date: Date
): Promise<void> {
  const prefs = await getNotificationPrefs();
  // Medicine alarms off: nothing rings, not even a snooze pressed on an alarm already showing
  if (!prefs.medicineAlarms) return;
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
      // Android: a real alarm (setAlarmClock) rings at the set minute. The default can be moved
      // by the system and some phones' battery savers, which rang a 10:00 dose at 9:58.
      // Needs the exact-alarm permission (ensureExactAlarmPermission), else it is best effort.
      delivery: 'alarmClock',
    },
  });
  // Switched off while it was being set (the switch cancels only what is already scheduled)
  if (!(await getNotificationPrefs()).medicineAlarms) {
    await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
  }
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
      strength: medicine.strength,
      forMemberType: medicine.forMemberType,
      forMemberName: medicine.forMemberName,
    }).catch(() => {});
  }
}

/**
 * Re-arms the next reminders of every active medicine (app start, alarms switched back on),
 * so days after today still ring even if Home is not opened that day.
 */
export async function rearmAllUpcomingMedicineDoses(): Promise<void> {
  if (Platform.OS === 'web') return;
  if (!(await getNotificationPrefs()).medicineAlarms) return;
  const res = await apiRequest<{ items: { medicine: any; upcomingDoses: any[] }[] }>('/medicines/upcoming-doses');
  for (const item of res.items || []) {
    await scheduleUpcomingMedicineDoses(item.medicine, item.upcomingDoses);
  }
}

async function isDoseAlarmInTray(doseId: string): Promise<boolean> {
  try {
    const shown = await Notifications.getPresentedNotificationsAsync();
    return shown.some((n) => n.request.identifier === `dose-${doseId}`);
  } catch {
    return false;
  }
}

const EXACT_ALARM_ASKED_KEY = 'alphamom:exactAlarmAsked';
let exactAlarmAskedThisSession = false;

/**
 * Android 14+ denies exact alarms to new installs, and without them dose alarms ring at an
 * approximate time. Asks once (app-styled, then the system screen); when allowed, the alarms
 * already set are set again so they ring on the minute too. `force` asks even if asked before.
 */
export async function ensureExactAlarmPermission(force = false): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const current = await Notifications.getExactAlarmPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    if (!force && (exactAlarmAskedThisSession || (await AsyncStorage.getItem(EXACT_ALARM_ASKED_KEY)))) return false;
    exactAlarmAskedThisSession = true;
    await AsyncStorage.setItem(EXACT_ALARM_ASKED_KEY, '1');
    const lang = await getStoredLanguage();
    return await new Promise<boolean>((resolve) => {
      showAppAlert({
        title: t(lang, 'exactAlarmTitle'),
        message: t(lang, 'exactAlarmMsg'),
        buttons: [
          {
            label: t(lang, 'exactAlarmAllow'),
            tone: 'teal',
            onPress: () => {
              void (async () => {
                const res = await Notifications.requestExactAlarmPermissionsAsync().catch(() => null);
                if (res?.granted) await rescheduleMedicineAlarmsForSoundChange().catch(() => {});
                resolve(Boolean(res?.granted));
              })();
            },
          },
          { label: t(lang, 'notNow'), tone: 'cancel', onPress: () => resolve(false) },
        ],
      });
    });
  } catch {
    return false;
  }
}

/** Cancels the phone reminder of one dose (marked taken, skipped or missed in the app). */
export async function cancelDoseLocalNotification(doseId: string): Promise<void> {
  if (Platform.OS === 'web') return;
  markDoseHandled(doseId);
  await Notifications.cancelScheduledNotificationAsync(`dose-${doseId}`).catch(() => {});
  // Also clear it from the tray if it already rang, which stops the alarm sound
  await Notifications.dismissNotificationAsync(`dose-${doseId}`).catch(() => {});
}

/** Updates the phone reminders after a dose action: cancel on taken/skip/missed, ring again after a snooze. */
export async function applyDoseActionToLocalNotification(
  dose: Parameters<typeof scheduleMedicineLocalNotification>[0],
  action: 'taken' | 'snooze' | 'skip' | 'missed',
  snoozeMinutes?: number
): Promise<void> {
  if (action === 'snooze') {
    const mins = snoozeMinutes ?? (await getNotificationPrefs()).snoozeMinutes;
    // The ringing one goes away; it rings again after the snooze
    await Notifications.dismissNotificationAsync(`dose-${dose.id}`).catch(() => {});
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
  // Also clear any of its reminders already showing (and ringing)
  await dismissPresentedMedicineNotifications((data) => data?.medicineId === medicineId);
}

type MedicineNotifData = { type?: string; doseId?: string; medicineId?: string | null } | undefined;

/** Removes medicine reminders already showing in the tray that match `shouldDismiss`. */
async function dismissPresentedMedicineNotifications(shouldDismiss: (data: MedicineNotifData) => boolean): Promise<void> {
  if (Platform.OS === 'web') return;
  const presented = await Notifications.getPresentedNotificationsAsync().catch(() => []);
  for (const n of presented) {
    const data = n.request.content.data as MedicineNotifData;
    const isMedicine = data?.type === 'medicine' || n.request.identifier.startsWith('dose-');
    if (isMedicine && shouldDismiss(data)) {
      await Notifications.dismissNotificationAsync(n.request.identifier).catch(() => {});
    }
  }
}

/**
 * Clears tray reminders for doses that are no longer open (taken, skipped or marked missed),
 * including ones the app marked missed on its own. `openDoseIds` are today's pending or snoozed doses.
 */
export async function dismissStaleDoseNotifications(openDoseIds: string[]): Promise<void> {
  const open = new Set(openDoseIds.map(String));
  await dismissPresentedMedicineNotifications((data) => !!data?.doseId && !open.has(String(data.doseId)));
}

/** Re-arms every scheduled medicine reminder so a changed alarm-sound setting applies to them too. */
export async function rescheduleMedicineAlarmsForSoundChange(): Promise<void> {
  if (Platform.OS === 'web') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const req of scheduled) {
    const data = req.content.data as MedicineNotifData;
    if (data?.type !== 'medicine') continue;
    const trig = req.trigger as { value?: number; date?: number | string | Date } | null;
    const when = trig?.value ?? trig?.date;
    const date = when != null ? new Date(when) : null;
    if (!date || isNaN(date.getTime()) || date.getTime() <= Date.now()) continue;
    await Notifications.cancelScheduledNotificationAsync(req.identifier).catch(() => {});
    await scheduleMedicineAlarm(
      req.identifier,
      { title: req.content.title, body: req.content.body, data: (req.content.data as Record<string, unknown>) ?? {} },
      date
    ).catch(() => {});
  }
}

/** Cancels every scheduled medicine reminder (logout, account delete). */
export async function cancelAllScheduledMedicineNotifications(): Promise<void> {
  if (Platform.OS === 'web') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const req of scheduled) {
    const data = req.content.data as { type?: string } | undefined;
    if (data?.type === 'medicine' || req.identifier.startsWith('dose-')) {
      // One that fails must not leave the rest set
      await Notifications.cancelScheduledNotificationAsync(req.identifier).catch(() => {});
    }
  }
  await dismissPresentedMedicineNotifications(() => true);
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
