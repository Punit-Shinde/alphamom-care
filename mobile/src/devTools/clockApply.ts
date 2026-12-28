import { DevSettings, Platform } from 'react-native';
import { reloadAppAsync } from 'expo';
import { removeStoredValue, setStoredValue } from '../api/client';
import { cancelAllScheduledMedicineNotifications } from '../services/localNotifications';
import { clearCareReminders } from '../services/careReminders';
import { CLOCK_KEY, type ClockSetting } from './clock';

/** Restarts the JS app so the Date shim is installed (or removed) before anything loads. */
export async function reloadApp(): Promise<void> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.location.reload();
    return;
  }
  try {
    await reloadAppAsync('Fake today changed');
  } catch {
    if (__DEV__) DevSettings.reload();
  }
}

/**
 * Saves a fake clock (null = real today), clears the phone reminders that were set for the old
 * "today" and reloads. On start the app re-arms dose and care reminders against the new clock.
 */
export async function applyClockSetting(setting: ClockSetting | null): Promise<void> {
  if (setting && (setting.days !== 0 || setting.time)) {
    await setStoredValue(CLOCK_KEY, JSON.stringify(setting));
  } else {
    await removeStoredValue(CLOCK_KEY);
  }
  await cancelAllScheduledMedicineNotifications().catch(() => {});
  await clearCareReminders().catch(() => {});
  await reloadApp();
}
