import { apiRequest, clearAuthToken } from '../api/client';
import { clearCareReminders } from './careReminders';
import { cancelAllScheduledMedicineNotifications } from './localNotifications';

export async function logout() {
  try {
    await apiRequest('/auth/logout', { method: 'POST' });
  } catch {
    // Still clear the local session when offline.
  }
  await cancelAllScheduledMedicineNotifications().catch(() => {});
  await clearCareReminders();
  await clearAuthToken();
}
