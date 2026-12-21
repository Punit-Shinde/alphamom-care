import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { apiRequest } from '../api/client';
import { getNotificationPrefs } from '../preferences/notificationPrefs';
import { markDoseHandled, scheduleMedicineAlarm } from './localNotifications';

const ALARM_ACTION_TASK = 'medicine-alarm-action';
const ACTIONS: Record<string, 'taken' | 'snooze' | 'skip'> = { TAKEN: 'taken', SNOOZE: 'snooze', SKIP: 'skip' };
const handled = new Set<string>();

export interface PendingSkipPrompt {
  doseId: string;
  medicineName?: string;
}

let pendingSkipPrompt: PendingSkipPrompt | null = null;
const skipListeners = new Set<(prompt: PendingSkipPrompt | null) => void>();

export function getPendingSkipPrompt(): PendingSkipPrompt | null {
  return pendingSkipPrompt;
}

export function clearPendingSkipPrompt(): void {
  pendingSkipPrompt = null;
  skipListeners.forEach((fn) => fn(null));
}

export function subscribePendingSkipPrompt(fn: (prompt: PendingSkipPrompt | null) => void): () => void {
  skipListeners.add(fn);
  if (pendingSkipPrompt) fn(pendingSkipPrompt);
  return () => skipListeners.delete(fn);
}

function setPendingSkipPrompt(prompt: PendingSkipPrompt): void {
  pendingSkipPrompt = prompt;
  skipListeners.forEach((fn) => fn(prompt));
}

/** Handles Taken / Snooze / Skip pressed on a dose alarm, whether the app is open, in the background or closed. */
async function handleAlarmResponse(response: Notifications.NotificationResponse): Promise<void> {
  const action = ACTIONS[response.actionIdentifier];
  const request = response.notification.request;
  const data = request.content.data as { doseId?: string; medicineName?: string; type?: string } | undefined;
  if (!action || !data?.doseId || data.type !== 'medicine') return;

  // On Android the listener and the background task can both receive the same press
  const key = `${request.identifier}:${response.notification.date}:${action}`;
  if (handled.has(key)) return;
  handled.add(key);

  await Notifications.dismissNotificationAsync(request.identifier).catch(() => {});

  // When user taps Skip on a notification, open the app to let them add a reason / skip-upto note
  if (action === 'skip') {
    // Name from the data (titles are translated); older reminders only carry it in an English title
    const titleStr = String(request.content.title || '');
    const parsedName = data.medicineName || titleStr.replace(/^Medicine:\s*/i, '').trim();
    setPendingSkipPrompt({ doseId: data.doseId, medicineName: parsedName });
    return;
  }

  const snoozeMins = (await getNotificationPrefs()).snoozeMinutes;
  if (action === 'taken') {
    markDoseHandled(data.doseId);
    // This press may run in the background task, whose "handled" list the app does not share:
    // also take off any copy of this alarm the app re-armed, so it cannot ring again
    await Notifications.cancelScheduledNotificationAsync(request.identifier).catch(() => {});
  }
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

/**
 * Picks up an alarm button that opened the app from closed. The response listener can miss the
 * press that launched the app (it may run before the listener exists, or in the background task),
 * so Skip would open the app on Home without its skip sheet. Safe to call more than once: each
 * press is handled once.
 */
export async function handleLaunchAlarmResponse(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const last = await Notifications.getLastNotificationResponseAsync();
    if (last && ACTIONS[last.actionIdentifier]) {
      await handleAlarmResponse(last);
      await Notifications.clearLastNotificationResponseAsync().catch(() => {});
    }
  } catch {
    // Expo Go or no native module: nothing to pick up
  }
}

// Runs at startup from index.ts. Expo Go lacks some of these native pieces, so each one is
// guarded: a missing one must never stop the app from opening.
if (Platform.OS !== 'web') {
  try {
    TaskManager.defineTask<Notifications.NotificationTaskPayload>(ALARM_ACTION_TASK, async ({ data }) => {
      if (data && 'actionIdentifier' in data) await handleAlarmResponse(data);
    });
    Promise.resolve(Notifications.registerTaskAsync(ALARM_ACTION_TASK)).catch(() => {});
  } catch (e) {
    console.warn('[alarm actions] background task unavailable:', e instanceof Error ? e.message : e);
  }
  try {
    Notifications.addNotificationResponseReceivedListener((response) => {
      void handleAlarmResponse(response);
    });
  } catch (e) {
    console.warn('[alarm actions] response listener unavailable:', e instanceof Error ? e.message : e);
  }
}
