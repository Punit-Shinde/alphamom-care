import { useFields, field } from '../../stores/useFields';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { getAiState, setAiState, subscribeAi, useAiState, type AlphiPage } from '../../ai/store';
import { initModelRuntime } from '../../ai/model/modelRuntime';
import { initBotFlagSync } from '../../ai/botFlags';
import { invalidateHealthSnapshot } from '../../ai/tools/snapshot';
import { clearInsightsCache } from '../../ai/useInsights';
import { clearChatHistory } from '../../ai/chat/history';
import { apiRequest } from '../../api/client';
import { BotPlayground } from '../../components/ai/BotPlayground';
import { CareChatSheet } from '../../components/ai/CareChatSheet';
import { useKeyboardHeight } from '../../components/CommonUI';
import { FakeClockMarker } from '../../devTools/clockMarker';
import { useAdminTools } from '../../preferences/adminTools';
import { NetworkFaultsBanner } from '../../devTools/networkBanner';
import {
  initTours,
  playTours,
  resetTourSession,
  setTourPlayer,
  setTourTabFilter,
  startTour,
  TOUR_ORDER,
  TOURS,
  TourOverlay,
  useFirstVisitTour,
  type TourId,
} from '../../components/Tour';
import { findDose, NotificationDetailDialog, type NotificationTarget } from '../../components/NotificationDetailDialog';
import { getNotificationPrefs } from '../../preferences/notificationPrefs';
import { DoseActionModals } from '../../components/DoseActionModals';
import {
  clearPendingSkipPrompt,
  handleLaunchAlarmResponse,
  subscribePendingSkipPrompt,
} from '../../services/medicineAlarmActions';
import { applyDoseActionToLocalNotification, triggerWebOrFallbackToast } from '../../services/localNotifications';
import { t, type Language } from '../../i18n/translations';
import { resetTabPages, useTabOnMainPage } from '../../preferences/tabSessionState';
import { CareNotesScreen } from '../../screens/CareNotesScreen';
import { ChildCareScreen } from '../../screens/ChildCareScreen';
import { DashboardScreen, type MainTab } from '../../screens/DashboardScreen';
import { DoctorContactsScreen } from '../../screens/DoctorContactsScreen';
import { FertilityScreen } from '../../screens/FertilityScreen';
import { GlobalHealthScreen } from '../../screens/GlobalHealthScreen';
import { HealthInsightsScreen } from '../../screens/HealthInsightsScreen';
import { MedicineScreen } from '../../screens/MedicineScreen';
import { PharmacyContactScreen } from '../../screens/PharmacyContactScreen';
import { PregnancyIvfScreen } from '../../screens/PregnancyIvfScreen';
import { SettingsScreen } from '../../screens/SettingsScreen';
import { AppHeader } from './components/AppHeader';
import { BottomNav } from './components/BottomNav';
import { LiveAlertBanner } from './components/LiveAlertBanner';
import { MarkAllReadDialog } from './components/MarkAllReadDialog';
import { NotificationDrawer } from './components/NotificationDrawer';
import { useDrawerAnimation } from '../../components/useDrawerAnimation';
import { isNotificationShown } from './utils';
import { isTabVisible } from '../tabLabels';
import { styles } from './styles';
import { COLORS } from '../../theme';
import { useActiveMode } from '../../state/useActiveMode';
import { clearCareReminders } from '../../services/careReminders';

export function MainAppShell({
  lang,
  user,
  activeTab,
  medSubTab,
  liveAlert,
  notifications,
  drawerOpen,
  setDrawerOpen,
  refreshNotifications,
  setActiveTab,
  setMedSubTab,
  setLiveAlert,
  handleChangeLang,
  setUser,
}: {
  lang: Language;
  user: any;
  activeTab: MainTab;
  medSubTab: 'today' | 'list' | 'history' | 'family' | 'appointments';
  liveAlert: any;
  notifications: any[];
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  refreshNotifications: () => Promise<void>;
  setActiveTab: (t: MainTab) => void;
  setMedSubTab: (s: 'today' | 'list' | 'history' | 'family' | 'appointments') => void;
  setLiveAlert: (a: any) => void;
  handleChangeLang: (l: Language) => void;
  setUser: (u: any) => void;
}) {
  const insets = useSafeAreaInsets();
  const topInset = insets.top > 0 ? insets.top : Platform.OS === 'android' ? 28 : 0;
  const bottomInset = insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 16 : 8;
  // One active mode for the whole app (pregnancy, transfer, IVF, IUI, period), from the records
  const activeModeState = useActiveMode(user?.activeJourney);
  // Her phase decides which tabs show; a hidden module's notifications and links never show
  const profile = activeModeState.profile;
  const tabShown = (tab: MainTab) => isTabVisible(profile, tab);
  const shownNotifications = notifications.filter((n) => isNotificationShown(n, profile));
  const liveAlertShown = liveAlert && isNotificationShown(liveAlert, profile) ? liveAlert : null;
  const unreadCount = shownNotifications.filter((n) => n.status !== 'read').length;
  const [{ pharmacyOpen, doctorsOpen, notesOpen, healthOpen, notifSkipTarget }, {
    pharmacyOpen: setPharmacyOpen,
    doctorsOpen: setDoctorsOpen,
    notesOpen: setNotesOpen,
    healthOpen: setHealthOpen,
    notifSkipTarget: setNotifSkipTarget,
  }] = useFields(() => ({
    pharmacyOpen: false,
    doctorsOpen: false,
    notesOpen: false,
    healthOpen: false,
    notifSkipTarget: field<any | null>(null),
  }));
  const insightsOpen = useAiState((s) => s.insightsOpen);
  const playgroundOpen = useAiState((s) => s.playgroundOpen);
  useEffect(() => {
    initModelRuntime();
    initBotFlagSync();
  }, []);

  // Android back on a page with nothing of its own to close: Health Insights closes, any other
  // tab goes Home, and only Home leaves the app. Pages and dialogs that handle back register
  // later, so they still get the press first.
  const backState = useRef({ insightsOpen, activeTab, setActiveTab });
  useEffect(() => {
    backState.current = { insightsOpen, activeTab, setActiveTab };
  });
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const s = backState.current;
      if (s.insightsOpen) {
        setAiState({ insightsOpen: false });
        return true;
      }
      if (s.activeTab !== 'home') {
        s.setActiveTab('home');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  // Her stage changed while she was on a tab it hides (e.g. Pregnancy after the pregnancy ended,
  // Child after turning it off): go Home
  const activeTabHidden = !tabShown(activeTab);
  useEffect(() => {
    if (activeTabHidden) setActiveTab('home');
  }, [activeTabHidden, setActiveTab]);

  // When Skip is tapped on a medicine notification, open the app and show the Skip Reason + Up-To modal
  useEffect(() => {
    // Skip pressed while the app was closed: the press is read here once the app is up
    void handleLaunchAlarmResponse();
    return subscribePendingSkipPrompt((prompt) => {
      if (!prompt) return;
      clearPendingSkipPrompt();
      void (async () => {
        try {
          const res = await apiRequest<{ doses: any[] }>('/medicines/doses/today');
          const match = (res.doses || []).find((d) => d.id === prompt.doseId);
          setNotifSkipTarget(match || { id: prompt.doseId, medicineName: prompt.medicineName || '' });
        } catch {
          setNotifSkipTarget({ id: prompt.doseId, medicineName: prompt.medicineName || '' });
        }
      })();
    });
  }, [setNotifSkipTarget]);
  const [{ medShortcutSeq }, { medShortcutSeq: setMedShortcutSeq }] = useFields(() => ({ medShortcutSeq: 0 }));
  const closeOverlays = () => {
    setPharmacyOpen(false);
    setDoctorsOpen(false);
    setNotesOpen(false);
    setHealthOpen(false);
    setAiState({ insightsOpen: false });
  };

  const openAllMedicines = () => {
    closeOverlays();
    setMedSubTab('list');
    setMedShortcutSeq((s) => s + 1);
    setActiveTab('medicines');
  };
  const [accountActive, setAccountActive] = useState(false);
  // Which page Account opens on: the header logo opens Advanced & Demo Tools when admin tools are on
  const [{ accountStart }, { accountStart: setAccountStart }] = useFields(() => ({ accountStart: field<'account' | 'advanced'>('account') }));
  const adminTools = useAdminTools();
  const { slideAnim, fadeAnim, closeDrawer } = useDrawerAnimation(drawerOpen, setDrawerOpen);

  // "Open page" buttons in Alphi's chat, for things Alphi cannot do there
  const openPageRef = useRef<(page: AlphiPage) => void>(() => {});
  useEffect(() => {
    openPageRef.current = (page) => {
      if (drawerOpen) closeDrawer();
      if (page === 'settings') {
        setAccountActive(true);
        return;
      }
      closeOverlays();
      // Asked from inside Account (My Phase): the page opens in front, not behind the drawer
      setAccountActive(false);
      const medSub: Partial<Record<AlphiPage, 'today' | 'list' | 'family' | 'appointments'>> = {
        medicines: 'today',
        medList: 'list',
        appointments: 'appointments',
        family: 'family',
      };
      const sub = medSub[page];
      if (sub) {
        setMedSubTab(sub);
        setMedShortcutSeq((n) => n + 1);
        setActiveTab('medicines');
      } else if (page === 'doctors') setDoctorsOpen(true);
      else if (page === 'careNotes') setNotesOpen(true);
      else if (page === 'health') setHealthOpen(true);
      else if (page === 'pharmacy') setPharmacyOpen(true);
      else if (page === 'insights') setAiState({ insightsOpen: true });
      else {
        const tab = page as MainTab;
        // A hidden module's page never opens (Alphi offers none; this catches any left)
        if (!tabShown(tab)) return;
        resetTabPages(tab);
        setActiveTab(tab);
      }
    };
  });
  useEffect(() => {
    const unsubscribe = subscribeAi(() => {
      if (getAiState().chatOpen) setAccountActive(false);
      const page = getAiState().navRequest;
      if (!page) return;
      setAiState({ navRequest: null });
      openPageRef.current(page);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  // Each main page plays its tour when opened while it is empty and this user has not seen it
  useEffect(() => {
    void initTours(user?.id);
  }, [user?.id]);
  // Tours and tour steps of hidden tabs are skipped
  useEffect(() => {
    setTourTabFilter((tab) => isTabVisible(profile, tab));
  }, [profile]);
  const chatOpen = useAiState((s) => s.chatOpen);
  useFirstVisitTour(accountActive ? 'settings' : pharmacyOpen || insightsOpen ? null : activeTab);
  /** Replays a tour from Get help: open its page first so the tour points at the right things. */
  const playTour = (id: TourId) => {
    if (id !== 'settings') closeOverlays();
    setAiState({ chatOpen: false, playgroundOpen: false });
    if (drawerOpen) closeDrawer();
    const tab = TOURS[id].tab;
    if (tab && !tabShown(tab)) return;
    setAccountActive(tab === 'settings');
    if (tab && tab !== 'settings') {
      resetTabPages(tab);
      setActiveTab(tab);
    }
    setTimeout(() => startTour(id), 500);
  };
  // The tour store opens pages through this when tours play one after another
  useEffect(() => {
    setTourPlayer(playTour);
    return () => setTourPlayer(null);
  });

  const [{ openNotif, confirmMarkAll }, { openNotif: setOpenNotif, confirmMarkAll: setConfirmMarkAll }] = useFields(() => ({ openNotif: field<any | null>(null), confirmMarkAll: false }));
  const openNotification = (n: any) => {
    setOpenNotif(n);
    if (n.status !== 'read') void markRead(n.id);
    if (liveAlert?.id === n.id) setLiveAlert(null);
  };
  const goToNotificationTarget = (target: NotificationTarget) => {
    setOpenNotif(null);
    if (!tabShown(target.tab)) return;
    if (drawerOpen) closeDrawer();
    closeOverlays();
    if (target.tab === 'medicines') {
      setMedSubTab(target.sub);
      setMedShortcutSeq((s) => s + 1);
    } else {
      // Land on the tab's main page, not on a sub page left open earlier
      resetTabPages(target.tab);
    }
    setActiveTab(target.tab);
  };

  // Taken / Snooze / Skip straight from a dose card in the bell
  const quickDoseAction = async (n: any, action: 'taken' | 'snooze' | 'skip') => {
    try {
      const dose = await findDose(String(n.meta?.doseId), [n.meta?.scheduledFor, n.created_at]);
      if (!dose || (dose.status !== 'pending' && dose.status !== 'snoozed')) {
        await refreshNotifications();
        return;
      }
      if (action === 'skip') {
        // The skip sheet asks for a reason and how long to skip
        setNotifSkipTarget(dose);
        return;
      }
      const snoozeMinutes = (await getNotificationPrefs()).snoozeMinutes;
      await apiRequest(`/medicines/doses/${dose.id}/action`, {
        method: 'POST',
        body: { action, snoozeMinutes },
      });
      await applyDoseActionToLocalNotification(dose, action, snoozeMinutes).catch(() => {});
      if (liveAlert?.id === n.id) setLiveAlert(null);
      await refreshNotifications();
    } catch {
      // The card stays as it was; opening it shows the full actions
    }
  };

  const markRead = async (id: string) => {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: 'POST' });
      await refreshNotifications();
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    const unread = shownNotifications.filter((n) => n.status !== 'read');
    for (const n of unread) {
      try {
        await apiRequest(`/notifications/${n.id}/read`, { method: 'POST' });
      } catch {
        // ignore
      }
    }
    setLiveAlert(null);
    await refreshNotifications();
  };

  const overlayOpen = pharmacyOpen || doctorsOpen || notesOpen || healthOpen || insightsOpen;
  // The alert strip shows on a tab's main page only: on a sub-page it would sit above that page's
  // own header and push its content down. The bell keeps every alert.
  const tabOnMainPage = useTabOnMainPage(activeTab);
  const alertStripOn =
    Boolean(liveAlertShown) &&
    !overlayOpen &&
    tabOnMainPage &&
    // Dose alerts belong to Home and Meds & Care
    (liveAlertShown.category !== 'medicine' || activeTab === 'home' || activeTab === 'medicines');

  // The nav floats over the page, so it steps aside while typing in a form
  const hideDock = useKeyboardHeight() > 0;

  return (
    <View style={[styles.container, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <StatusBar style="dark" />
      <AppHeader
        lang={lang}
        user={user}
        topInset={topInset}
        unreadCount={unreadCount}
        accountActive={accountActive}
        refreshNotifications={refreshNotifications}
        setDrawerOpen={setDrawerOpen}
        onAccountPress={() => { setAccountStart('account'); setAccountActive(true); }}
        onLogoPress={adminTools ? () => { setAccountStart('advanced'); setAccountActive(true); } : undefined}
      />
      <FakeClockMarker />
      <NetworkFaultsBanner />

      {alertStripOn ? (
        <LiveAlertBanner
          lang={lang}
          liveAlert={liveAlertShown}
          openNotification={openNotification}
          setLiveAlert={setLiveAlert}
        />
      ) : null}

      {/* Pages pad their end by NAV_CLEARANCE, which allows for a 16px bottom inset. Phones with a
          taller system bar (gesture or button bar) lift the floating nav higher, so the page area
          is raised by the extra amount and the last card (e.g. Get help) never sits under the nav. */}
      <View style={{ flex: 1, paddingBottom: Math.max(0, bottomInset - 16), backgroundColor: COLORS.appBg }}>
        {insightsOpen ? (
          <HealthInsightsScreen lang={lang} />
        ) : doctorsOpen ? (
          <DoctorContactsScreen
            lang={lang}
            parentBreadcrumb={
              activeTab === 'medicines'
                  ? t(lang, 'tab_medicines')
                  : t(lang, 'tab_home')
            }
            onBack={() => setDoctorsOpen(false)}
          />
        ) : notesOpen ? (
          <CareNotesScreen
            lang={lang}
            parentBreadcrumb={t(lang, 'tab_home')}
            onBack={() => setNotesOpen(false)}
          />
        ) : healthOpen ? (
          <GlobalHealthScreen
            lang={lang}
            parentBreadcrumb={t(lang, 'tab_home')}
            onBack={() => setHealthOpen(false)}
          />
        ) : pharmacyOpen ? (
          <PharmacyContactScreen
            lang={lang}
            parentBreadcrumb={
              activeTab === 'medicines'
                  ? t(lang, 'tab_medicines')
                  : t(lang, 'tab_home')
            }
            onBack={() => setPharmacyOpen(false)}
          />
        ) : activeTab === 'home' ? (
          <DashboardScreen
            lang={lang}
            user={user}
            onNavigateTab={(tab) => {
              if (tab === 'settings') return setAccountActive(true);
              if (!tabShown(tab)) return;
              closeOverlays();
              // Home's links open a tab's main page; Meds & Care pages come from their own shortcut
              if (tab !== 'medicines') resetTabPages(tab);
              setActiveTab(tab);
            }}
            onOpenMedicineSubTab={(sub) => {
              closeOverlays();
              setMedSubTab(sub);
              setMedShortcutSeq((s) => s + 1);
            }}
            onOpenPharmacy={() => {
              closeOverlays();
              setPharmacyOpen(true);
            }}
            onOpenDoctors={() => {
              closeOverlays();
              setDoctorsOpen(true);
            }}
            onOpenNotes={() => {
              closeOverlays();
              setNotesOpen(true);
            }}
            onOpenHealth={() => {
              closeOverlays();
              setHealthOpen(true);
            }}
            onJourneySynced={(journey) => {
              if (user && user.activeJourney !== journey) {
                setUser({ ...user, activeJourney: journey });
              }
            }}
          />
        ) : activeTab === 'fertility' ? (
          <FertilityScreen lang={lang} onManageMedicines={openAllMedicines} />
        ) : activeTab === 'pregnancy' ? (
          <PregnancyIvfScreen
            lang={lang}
            activeJourney={activeModeState.journey}
            onManageMedicines={openAllMedicines}
          />
        ) : activeTab === 'medicines' ? (
          <MedicineScreen
            lang={lang}
            initialSubTab={medSubTab}
            medShortcutSeq={medShortcutSeq}
            activeJourney={activeModeState.journey}
            onOpenPharmacy={() => {
              closeOverlays();
              setPharmacyOpen(true);
            }}
            onOpenDoctors={() => {
              closeOverlays();
              setDoctorsOpen(true);
            }}
          />
        ) : activeTab === 'children' ? (
          <ChildCareScreen lang={lang} />
        ) : null}
      </View>

      {accountActive && !chatOpen && !drawerOpen && (
        <SettingsScreen
          onClose={() => { setAccountActive(false); setAccountStart('account'); }}
          initialPage={accountStart}
          lang={lang}
          user={user}
          onChangeLang={handleChangeLang}
          onUserUpdated={setUser}
          onLoggedOut={() => {
            closeOverlays();
            void clearCareReminders();
            // Analytics caches hold the previous user's records.
            invalidateHealthSnapshot();
            clearInsightsCache();
            void clearChatHistory();
            setAiState({ chatOpen: false, insightsOpen: false, playgroundOpen: false, seedPrompt: null });
            resetTourSession();
            setUser(null);
          }}
          onStartTour={playTour}
          onReplayAllTours={() => {
            setAccountActive(false);
            playTours(TOUR_ORDER.filter((id) => !TOURS[id].tab || tabShown(TOURS[id].tab!)));
          }}
        />
      )}

      <CareChatSheet lang={lang} />
      <BotPlayground
        lang={lang}
        visible={playgroundOpen}
        onClose={() => setAiState({ playgroundOpen: false })}
      />

      {/* The nav floats over the page with no strip of background behind it; pages leave
          NAV_CLEARANCE of space at the bottom so their last item scrolls clear. */}
      <BottomNav
        lang={lang}
        activeTab={activeTab}
        overlayOpen={overlayOpen}
        insightsOpen={insightsOpen}
        openInsights={() => {
          closeOverlays();
          setAiState({ insightsOpen: true });
        }}
        hideDock={hideDock || accountActive}
        bottomInset={bottomInset}
        closeOverlays={closeOverlays}
        setActiveTab={setActiveTab}
      />

      {/* NOTIFICATION DRAWER (SLIDES FROM RIGHT) */}
      <NotificationDrawer
        lang={lang}
        drawerOpen={drawerOpen && !chatOpen}
        closeDrawer={closeDrawer}
        fadeAnim={fadeAnim}
        slideAnim={slideAnim}
        topInset={topInset}
        bottomInset={bottomInset}
        notifications={shownNotifications}
        unreadCount={unreadCount}
        openNotification={openNotification}
        setConfirmMarkAll={setConfirmMarkAll}
        onDoseAction={(n, action) => void quickDoseAction(n, action)}
      />

      {/* A plain Modal (not a Paper Portal) so it shows above the notification drawer's Modal. */}
      <MarkAllReadDialog
        lang={lang}
        confirmMarkAll={confirmMarkAll}
        setConfirmMarkAll={setConfirmMarkAll}
        markAllRead={markAllRead}
        unreadCount={unreadCount}
      />

      <NotificationDetailDialog
        lang={lang}
        notification={openNotif && isNotificationShown(openNotif, profile) ? openNotif : null}
        onClose={() => setOpenNotif(null)}
        onOpen={goToNotificationTarget}
        onChanged={refreshNotifications}
      />

      <DoseActionModals
        lang={lang}
        skipTarget={notifSkipTarget}
        snoozeTarget={null}
        onCloseSkip={() => setNotifSkipTarget(null)}
        onCloseSnooze={() => undefined}
        onConfirmSkip={async (dose, reason, opts) => {
          setNotifSkipTarget(null);
          if (!dose?.id) return;
          try {
            const res = await apiRequest<{ safetyGuidance?: string; skippedIds?: string[] }>(
              `/medicines/doses/${dose.id}/action`,
              {
                method: 'POST',
                body: {
                  action: 'skip',
                  ...(reason?.trim() ? { notes: reason.trim() } : {}),
                  ...(opts?.skipScope ? { skipScope: opts.skipScope } : {}),
                  ...(opts?.skipUntilDate ? { skipUntilDate: opts.skipUntilDate } : {}),
                  ...(opts?.skipUntilTime ? { skipUntilTime: opts.skipUntilTime } : {}),
                },
              }
            );
            if (res.safetyGuidance) {
              triggerWebOrFallbackToast('AlphaMom Care Safety Notice', res.safetyGuidance);
            }
            await applyDoseActionToLocalNotification(dose, 'skip').catch(() => {});
            for (const extraId of res.skippedIds || []) {
              if (extraId !== dose.id) {
                await applyDoseActionToLocalNotification({ ...dose, id: extraId }, 'skip').catch(() => {});
              }
            }
          } catch {
            // handled cleanly
          }
        }}
        onConfirmSnooze={() => undefined}
      />

      {/* Last so it covers the header and the floating nav */}
      <TourOverlay lang={lang} />
    </View>
  );
}
