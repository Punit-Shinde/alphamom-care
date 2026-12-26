import { useStore } from 'zustand';
import { appActions, useAppStore, notificationStore } from '../stores/app';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { registerLanguageChanger, setAiState } from '../ai/store';
import { countUnreadAlerts } from '../ai/botFlags';
import {
  apiRequest,
  clearAuthToken,
  getAuthToken,
  getCachedUser,
  isAuthError,
  onApiMutation,
  setCachedUser,
  getStoredLanguage,
  setStoredLanguage,
} from '../api/client';
import { formatLocalizedNotification, type Language } from '../i18n/translations';
import { getNotificationPrefs, isNotificationKindOn } from '../preferences/notificationPrefs';
import { cleanOrphanPhotos } from '../services/scanPhotos';
import {
  initializeNotifications,
  rearmAllUpcomingMedicineDoses,
  triggerWebOrFallbackToast,
} from '../services/localNotifications';
import { startCareReminderSync, syncCareReminders } from '../services/careReminders';

/**
 * App start-up and signed-in state: language, the restored session, the active tab and the
 * notifications polled while signed in.
 */
const emptyNotifications: any[] = [];
export function useAppBootstrap() {
  const { booting, lang, user, activeTab, medSubTab, liveAlert, drawerOpen } = useAppStore();
  const { booting: setBooting, lang: setLang, user: setUserState, activeTab: setActiveTab,
    medSubTab: setMedSubTab, liveAlert: setLiveAlert, drawerOpen: setDrawerOpen } = appActions;
  const notifications = useStore(notificationStore, s => s.data) ?? emptyNotifications;
  const setUser = useCallback((u: any) => {
    setUserState(u);
    void setCachedUser(u);
  }, [setUserState]);

  useEffect(() => {
    (async () => {
      try {
        const savedLang = await getStoredLanguage();
        setLang(savedLang);
        void getNotificationPrefs();
        initializeNotifications().catch(() => {});

        const token = await getAuthToken();
        if (token) {
          try {
            const res = await apiRequest<{ user: any }>('/account/profile');
            setUser(res.user);
            // Days after today still ring even if Home is not opened that day
            rearmAllUpcomingMedicineDoses().catch(() => {});
            if (res.user?.language) {
              setLang(res.user.language);
              await setStoredLanguage(res.user.language);
            }
          } catch (err) {
            // Only a rejected token ends the session; on a network error or timeout the app
            // opens with the last loaded profile
            if (isAuthError(err)) {
              await clearAuthToken();
              await setCachedUser(null);
            } else {
              setUserState(await getCachedUser());
            }
          }
        }
      } finally {
        setBooting(false);
      }
    })();
  }, [setBooting, setLang, setUser, setUserState]);

  // The header bot shows its alert face only while action-needed notifications are unread
  useEffect(() => {
    setAiState({ unreadAlerts: countUnreadAlerts(notifications) });
  }, [notifications]);

  const refreshNotifications = useCallback(async () => {
    const loaded = await notificationStore.run(async () => {
      await apiRequest('/notifications/tick', { method: 'POST', body: {} });
      const res = await apiRequest<{ notifications: any[] }>('/notifications');
      return res.notifications || [];
    }, true);
    if (loaded) {
      const list = notificationStore.getState().data ?? [];
      // No pop-up for a kind she switched off (cards made before the switch stay in the bell)
      const prefs = await getNotificationPrefs();
      const unread = list.find((n) => n.status !== 'read' && isNotificationKindOn(prefs, n.category));
      if (unread) {
        setLiveAlert(unread);
        const loc = formatLocalizedNotification(
          unread,
          lang,
          (v) => String(v || ''),
          (tm) => String(tm || '')
        );
        triggerWebOrFallbackToast(loc.title, loc.body);
      }
    }
  }, [lang, setLiveAlert]);

  // Load notifications immediately and poll every 30s when signed in
  useEffect(() => {
    if (!user) {
      notificationStore.reset();
      setLiveAlert(null);
      return;
    }
    void refreshNotifications();
    // Phone reminders for appointments, vaccines and beta-hCG, kept in step with the records
    startCareReminderSync();
    const timer = setInterval(() => {
      void refreshNotifications();
    }, 30_000);
    // Taken / Skip pressed on a phone notification (possibly while the app was in the background)
    // must show in the bell straight away, not at the next poll
    let soon: ReturnType<typeof setTimeout> | null = null;
    const refreshSoon = () => {
      if (soon) clearTimeout(soon);
      soon = setTimeout(() => void refreshNotifications(), 400);
    };
    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active') refreshSoon();
    });
    const offMutation = onApiMutation((path) => {
      if (path.startsWith('/medicines/doses')) refreshSoon();
    });
    // Photos of deleted medicines and notes: tidied once, well after start-up so it never slows it
    const tidy = setTimeout(() => {
      void apiRequest<any>('/account/backup')
        .then((data) => cleanOrphanPhotos(data))
        .catch(() => {});
    }, 60_000);
    return () => {
      clearTimeout(tidy);
      clearInterval(timer);
      if (soon) clearTimeout(soon);
      appSub.remove();
      offMutation();
    };
  }, [user, refreshNotifications, setLiveAlert]);

  const handleChangeLang = async (next: Language) => {
    setLang(next);
    await setStoredLanguage(next);
    // Scheduled reminders carry their text: rebuild them in the new language
    void syncCareReminders().catch(() => {});
  };

  // Alphi can change the language from chat ("switch to Hindi"), after her tap
  const changeLangRef = useRef(handleChangeLang);
  useEffect(() => {
    changeLangRef.current = handleChangeLang;
  });
  useEffect(() => registerLanguageChanger((l) => changeLangRef.current(l)), []);

  return {
    booting,
    lang,
    user,
    setUser,
    activeTab,
    setActiveTab,
    medSubTab,
    setMedSubTab,
    liveAlert,
    setLiveAlert,
    notifications,
    drawerOpen,
    setDrawerOpen,
    refreshNotifications,
    handleChangeLang,
  };
}
