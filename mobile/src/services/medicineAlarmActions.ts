import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { apiRequest } from '../api/client';
import { getNotificationPrefs } from '../preferences/notificationPrefs';
import { scheduleMedicineAlarm } from './localNotifications';

const ALARM_ACTION_TASK = 'medicine-alarm-action';
const ACTIONS: Record<string, 'taken' | 'snooze' | 'skip'> = { TAKEN: 'taken', SNOOZE: 'snooze', SKIP: 'skip' };
const handled = new Set<string>();

/** Handles Taken / Snooze / Skip pressed on a dose alarm, whether the app is open, in the background or closed. */
async function handleAlarmResponse(response: Notifications.NotificationResponse): Promise<void> {
  const action = ACTIONS[response.actionIdentifier];
  const request = response.notification.request;
  const data = request.content.data as { doseId?: string; type?: string } | undefined;
  if (!action || !data?.doseId || data.type !== 'medicine') return;

  // On Android the listener and the background task can both receive the same press
  const key = `${request.identifier}:${response.notification.date}:${action}`;
  if (handled.has(key)) return;
  handled.add(key);

  await Notifications.dismissNotificationAsync(request.identifier).catch(() => {});
  const snoozeMins = (await getNotificationPrefs()).snoozeMinutes;
  if (action === 'snooze') {
    await scheduleMedicineAlarm(
      request.identifier,
      { title: request.content.title, body: request.content.body, data: request.content.data ?? {} },
      new Date(Date.now() + snoozeMins * 60_000)
    ).catch(() => {});
  }
  try {
    await apiRequest(`/medicines/doses/${data.doseId}/action`, {
      method: 'POST',
      body: { action, snoozeMinutes: snoozeMins },
    });
  } catch {
    // signed out or server unreachable: the dose stays pending in the app
  }
}

if (Platform.OS !== 'web') {
  TaskManager.defineTask<Notifications.NotificationTaskPayload>(ALARM_ACTION_TASK, async ({ data }) => {
    if (data && 'actionIdentifier' in data) await handleAlarmResponse(data);
  });
  Notifications.registerTaskAsync(ALARM_ACTION_TASK).catch(() => {});
  Notifications.addNotificationResponseReceivedListener((response) => {
    void handleAlarmResponse(response);
  });
}
