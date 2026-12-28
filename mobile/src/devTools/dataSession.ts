import { apiRequest, clearAuthToken, getAuthToken, setAuthToken, setCachedUser } from '../api/client';
import { setAiState } from '../ai/store';
import { invalidateHealthSnapshot } from '../ai/tools/snapshot';
import { clearInsightsCache } from '../ai/useInsights';
import { clearChatHistory } from '../ai/chat/history';
import { resetTourSession } from '../components/Tour';
import { loadDb, replaceOfflineData, wipeOfflineData } from '../offline/storage';
import { clearCareReminders, syncCareReminders } from '../services/careReminders';
import { cancelAllScheduledMedicineNotifications, rearmAllUpcomingMedicineDoses } from '../services/localNotifications';
import { refreshActiveMode } from '../state/useActiveMode';
import { appActions } from '../stores/app';
import { readSnapshot, saveSnapshot, type SnapshotInfo } from './dataSnapshots';

/**
 * Tester tools: wipe, save and restore the whole offline store, and bring the app's screens in
 * line with it without a restart. Same clean-up as Account > Log out (MainAppShell onLoggedOut).
 */
const tick = (ms = 60) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Caches that hold the previous data: Alphi's snapshot and insights, open overlays, the tour. */
function dropCaches(): void {
  invalidateHealthSnapshot();
  clearInsightsCache();
  setAiState({ chatOpen: false, insightsOpen: false, playgroundOpen: false, seedPrompt: null });
  resetTourSession();
}

/** Signed out: the app shows the start (sign-in) screen. */
async function signOutHere(): Promise<void> {
  await cancelAllScheduledMedicineNotifications().catch(() => undefined);
  await clearCareReminders().catch(() => undefined);
  await clearChatHistory().catch(() => undefined);
  dropCaches();
  await clearAuthToken();
  await setCachedUser(null);
  appActions.activeTab('home');
  appActions.user(null);
}

/** Wipes every account on this phone, the session and scheduled alarms, then opens the start screen. */
export async function resetAllData(): Promise<void> {
  await wipeOfflineData();
  await signOutHere();
}

export async function saveCurrentSnapshot(name: string): Promise<SnapshotInfo> {
  return saveSnapshot(name, await loadDb());
}

/**
 * Replaces the store with a saved copy. The same session stays signed in when the copy has its
 * token; otherwise the app goes to sign-in. Returns whether she is still signed in.
 */
export async function restoreSnapshotById(id: string): Promise<boolean> {
  const copy = await readSnapshot(id);
  const token = await getAuthToken();
  const keeps = !!token && !!copy.tokens?.[token] && !!copy.userData?.[copy.tokens[token]];
  await replaceOfflineData(copy);
  if (!keeps || !token) {
    await signOutHere();
    return false;
  }
  // Unmount the signed-in shell so every screen loads again from the restored data
  await cancelAllScheduledMedicineNotifications().catch(() => undefined);
  dropCaches();
  appActions.user(null);
  await tick();
  await setAuthToken(token);
  const res = await apiRequest<{ user: any }>('/account/profile');
  await setCachedUser(res.user);
  appActions.activeTab('home');
  appActions.user(res.user);
  await refreshActiveMode().catch(() => undefined);
  // Alarms of the restored medicines and appointments
  void rearmAllUpcomingMedicineDoses().catch(() => undefined);
  void syncCareReminders().catch(() => undefined);
  return true;
}
