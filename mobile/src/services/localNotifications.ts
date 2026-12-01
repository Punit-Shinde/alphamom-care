import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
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
  }

  await Notifications.setNotificationCategoryAsync('MEDICINE_DOSE', [
    { identifier: 'TAKEN', buttonTitle: 'Taken', options: { opensAppToForeground: false } },
    { identifier: 'SNOOZE', buttonTitle: 'Snooze 15m', options: { opensAppToForeground: false } },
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
  medicineName: string;
  quantity: string;
  form: string;
  scheduledDate: string;
  scheduledTime: string;
  foodInstructionLabel: string;
}): Promise<void> {
  if (Platform.OS === 'web') return;

  const triggerDate = new Date(`${dose.scheduledDate}T${dose.scheduledTime}:00+05:30`);
  if (isNaN(triggerDate.getTime()) || triggerDate.getTime() <= Date.now()) {
    return;
  }

  await Notifications.scheduleNotificationAsync({
    identifier: `dose-${dose.id}`,
    content: {
      title: `Medicine: ${dose.medicineName}`,
      body: `${dose.quantity} (${dose.form}) • ${dose.scheduledTime} • ${dose.foodInstructionLabel}`,
      categoryIdentifier: 'MEDICINE_DOSE',
      data: { doseId: dose.id, type: 'medicine' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: triggerDate,
      channelId: Platform.OS === 'android' ? 'alphamom-reminders' : undefined,
    },
  });
}

export async function cancelAllScheduledMedicineNotifications(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}

export function registerNotificationResponseListener(
  onMedicineAction: (doseId: string, action: 'taken' | 'snooze' | 'skip') => void | Promise<void>
): () => void {
  if (Platform.OS === 'web') return () => {};
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as { doseId?: string; type?: string } | undefined;
    if (!data?.doseId || data.type !== 'medicine') return;
    const actionId = response.actionIdentifier;
    if (actionId === 'TAKEN') void onMedicineAction(data.doseId, 'taken');
    else if (actionId === 'SNOOZE') void onMedicineAction(data.doseId, 'snooze');
    else if (actionId === 'SKIP') void onMedicineAction(data.doseId, 'skip');
  });
  return () => sub.remove();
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
