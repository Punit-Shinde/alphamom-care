import { isPending } from '../../stores/operations';
import { useFields, field } from '../../stores/useFields';
import { RequestState } from '../../components/RequestState';
import { useStore } from 'zustand';
import { sessionResource } from '../../stores/resource';
import React, { useCallback, useEffect, useRef } from 'react';
import {
  BackHandler,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { journeyStatusLabel } from '../../hooks/useJourneyStatus';
import { useDoseChangeRefresh } from '../../services/doseRefresh';
import { apiRequest } from '../../api/client';
import { Card, InfoNotice, useRememberedScroll, showAppAlert, FadeInView, SkeletonPage } from '../../components/CommonUI';
import {
  CalendarDaySubPage,
  HomeCalendarCard,
  HomeCalendarModals,
  useHomeCareCalendar,
} from '../../components/HomeCareCalendar';
import { t, type Language } from '../../i18n/translations';
import { getNotificationPrefs } from '../../preferences/notificationPrefs';
import { setTabSessionValue, useSessionState } from '../../preferences/tabSessionState';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import {
  applyDoseActionToLocalNotification,
  scheduleMedicineLocalNotification,
  dismissStaleDoseNotifications,
  ensureExactAlarmPermission,
  triggerWebOrFallbackToast,
} from '../../services/localNotifications';
import { DailyLogInline } from '../../components/DailyLog';
import { setAiState } from '../../ai/store';
import { botFlagsFromDashboard } from '../../ai/botFlags';
import { styles } from './styles';
import { AttentionSubPage } from './components/AttentionSubPage';
import { AttentionSummaryCard } from './components/AttentionSummaryCard';
import { DoseActionModals } from '../../components/DoseActionModals';
import { HeroCard } from './components/HeroCard';
import { UtilitiesFooter } from './components/UtilitiesFooter';
import { usePhaseProfile } from '../../state/useActiveMode';
import { isModuleVisible } from '@shared/phaseProfile';
import { skipDosesInTurn, useHasMedicines } from './attentionHelpers';

const dashboard = sessionResource<any>();

export type MainTab = 'home' | 'fertility' | 'pregnancy' | 'medicines' | 'children' | 'settings';

export function DashboardScreen({
  lang,
  user,
  onNavigateTab,
  onOpenMedicineSubTab,
  onOpenPharmacy,
  onOpenDoctors,
  onOpenNotes,
  onOpenHealth,
  onJourneySynced,
}: {
  lang: Language;
  user: any;
  onNavigateTab: (tab: MainTab) => void;
  onOpenMedicineSubTab: (sub: 'today' | 'list' | 'history' | 'family') => void;
  onOpenPharmacy: () => void;
  onOpenDoctors?: () => void;
  onOpenNotes?: () => void;
  onOpenHealth?: () => void;
  onJourneySynced?: (journey: string) => void;
}) {
  const { data, status } = useStore(dashboard);
  const loading = status === 'loading' || status === 'idle';
  const refreshing = status === 'refreshing';
  const [{ safetyMsg, calendarRefresh }, { safetyMsg: setSafetyMsg, calendarRefresh: setCalendarRefresh }] = useFields(() => ({ safetyMsg: field<string | null>(null), calendarRefresh: 0 }));
  const [subPage, setSubPage] = useSessionState<'home' | 'attention' | 'calendarDay'>('home_sub_page', 'home');
  const [expandedAttention, setExpandedAttention] = useSessionState<'pending' | 'missed' | 'vaccines' | null>(
    'home_attention_section',
    null
  );
  const [{ skipTarget, snoozeTarget, lateTakenTarget }, {
    skipTarget: setSkipTarget,
    snoozeTarget: setSnoozeTarget,
    lateTakenTarget: setLateTakenTarget,
  }] = useFields(() => ({
    skipTarget: field<any>(null),
    snoozeTarget: field<any>(null),
    lateTakenTarget: field<any>(null),
  }));
  const attentionScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  /** Back from a sub page or another tab, Home opens where it was left. */
  const { scrollRef: homeScrollRef, ...homeScroll } = useRememberedScroll('tab:home');
  const { formatDate, formatTime } = useDateTimePrefs();
  const userJourneyRef = useRef<string | undefined>(user?.activeJourney);
  useEffect(() => { userJourneyRef.current = user?.activeJourney; }, [user?.activeJourney]);
  // Her phase: Vaccines Due only with a child, Avg cycle only on the Periods stages
  const profile = usePhaseProfile();
  const showVaccines = isModuleVisible(profile, 'children');
  const onJourneySyncedRef = useRef(onJourneySynced);
  useEffect(() => { onJourneySyncedRef.current = onJourneySynced; }, [onJourneySynced]);

  useEffect(() => {
    if (subPage === 'home') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSubPage('home');
      return true;
    });
    return () => sub.remove();
  }, [subPage, setSubPage]);

  const loadDashboard = useCallback(async () => {
    if (!await dashboard.run(() => apiRequest('/dashboard'))) return;
    const dash = dashboard.getState().data;
    if (!dash) return;

    // Keep the app's copy of the journey she picked in step with the stored one. The mode
    // (pregnancy, IVF...) is shown from dash.activeJourney and never saved as her pick.
    const stored = dash?.storedJourney ?? dash?.activeJourney;
    if (stored && stored !== userJourneyRef.current) {
      onJourneySyncedRef.current?.(stored);
    }

    for (const dose of dash.pendingMedicineDoses || []) {
      scheduleMedicineLocalNotification(dose).catch(() => {});
    }
    // Has medicine alarms: make sure they may ring on the exact minute (asks once)
    if ((dash.pendingMedicineDoses || []).length) void ensureExactAlarmPermission();
    // Reminders still in the tray for doses already taken, skipped or marked missed go away
    dismissStaleDoseNotifications((dash.pendingMedicineDoses || []).map((d: any) => d.id)).catch(() => {});
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // A dose marked from the alarm notification (or anywhere else) must leave the pending list here too.
  useDoseChangeRefresh(() => {
    void loadDashboard();
    setCalendarRefresh((n) => n + 1);
  });

  const onRefresh = async () => {
    await loadDashboard();
    setCalendarRefresh((n) => n + 1);
  };

  const handleDoseAction = async (
    dose: any,
    action: 'taken' | 'snooze' | 'skip' | 'missed',
    opts?: { snoozeMinutes?: number; notes?: string; skipScope?: 'single' | 'today' | 'until_date'; skipUntilDate?: string; skipUntilTime?: string; takenAt?: string }
  ) => {
    setSafetyMsg(null);
    try {
      const snoozeMins =
        action === 'snooze'
          ? (opts?.snoozeMinutes ?? (await getNotificationPrefs()).snoozeMinutes)
          : 15;
      const body: Record<string, any> = { action, snoozeMinutes: snoozeMins };
      if (opts?.notes) body.notes = opts.notes;
      if (opts?.skipScope) body.skipScope = opts.skipScope;
      if (opts?.skipUntilDate) body.skipUntilDate = opts.skipUntilDate;
      if (opts?.skipUntilTime) body.skipUntilTime = opts.skipUntilTime;
      if (opts?.takenAt) body.takenAt = opts.takenAt;
      if (isPending('POST', `/medicines/doses/${dose.id}/action`)) return;
      const res = await apiRequest<{ safetyGuidance?: string; skippedIds?: string[] }>(`/medicines/doses/${dose.id}/action`, {
        method: 'POST',
        body,
      });
      if (res.safetyGuidance) {
        setSafetyMsg(res.safetyGuidance);
        triggerWebOrFallbackToast('AlphaMom Care Safety Notice', res.safetyGuidance);
      }
      await applyDoseActionToLocalNotification(dose, action, snoozeMins).catch(() => {});
      for (const extraId of res.skippedIds || []) {
        if (extraId !== dose.id) {
          await applyDoseActionToLocalNotification({ ...dose, id: extraId }, 'skip', snoozeMins).catch(() => {});
        }
      }
      await loadDashboard();
      setCalendarRefresh((n) => n + 1);
    } catch (err: any) {
      showAppAlert({ title: t(lang, 'actionFailed'), message: err?.message || '' });
    }
  };

  // An active pregnancy decides the status, whatever journey was picked earlier (planning, child care)
  const journeyLabel = journeyStatusLabel(
    lang,
    data?.activeJourney || user?.activeJourney,
    data?.pregnancySummary?.gestationalWeek
  );
  const pendingDoses: any[] = data?.pendingMedicineDoses || [];
  const missedDoses: any[] = data?.missedMedicineDoses || [];
  // True totals from the dashboard (the lists are sorted most urgent first)
  const missedCount: number = data?.missedDosesCount ?? missedDoses.length;
  const upcomingVaccinations: any[] = showVaccines ? data?.upcomingVaccinations || [] : [];
  const dueVaxCount: number = showVaccines
    ? (data?.vaccinesDueCount ?? upcomingVaccinations.filter((v: any) => v.status === 'due' || v.status === 'missed').length)
    : 0;
  const allCaughtUp = pendingDoses.length === 0 && missedCount === 0 && dueVaxCount === 0;
  const hasMedicines = useHasMedicines(data);

  // Missed doses from earlier days, cleared together (one confirm, then one reload)
  const clearEarlierMissed = async (doses: any[]) => {
    try {
      await skipDosesInTurn(doses, t(lang, 'attClearedNote'));
    } catch (err: any) {
      showAppAlert({ title: t(lang, 'actionFailed'), message: err?.message || '' });
    }
    await loadDashboard();
    setCalendarRefresh((n) => n + 1);
  };

  // "Add medicine" from an empty Needs Attention: the Medicines tab opens its add form
  const openAddMedicine = () => {
    setTabSessionValue('med:openAdd', true);
    setSubPage('home');
    onOpenMedicineSubTab('list');
    onNavigateTab('medicines');
  };

  // Feed the header bot: missed/overdue -> alert, dose due soon -> reminder, new pregnancy week -> milestone.
  useEffect(() => {
    if (data) setAiState({ flags: botFlagsFromDashboard(data) });
  }, [data]);

  const openAttentionSubPage = (section: 'pending' | 'missed' | 'vaccines') => {
    setExpandedAttention(section);
    setSubPage('attention');
  };

  const toggleAttentionSection = (section: 'pending' | 'missed' | 'vaccines') => {
    setExpandedAttention((prev) => (prev === section ? null : section));
    attentionScrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const cal = useHomeCareCalendar({
    lang,
    activeJourney: data?.activeJourney || user?.activeJourney,
    refreshTrigger: calendarRefresh,
    onNavigateTab,
    onDataChanged: loadDashboard,
    onCloseDaySubPage: () => setSubPage('home'),
  });

  if (!data && status === "error") return <RequestState status={status} retry={loadDashboard} />;
  if ((loading && !data) || !cal.loaded) {
    return <SkeletonPage hero={170} cards={2} chart={150} />;
  }

  if (subPage === 'attention') {
    return (
      <AttentionSubPage
        lang={lang}
        cal={cal}
        pendingDoses={pendingDoses}
        missedDoses={missedDoses}
        missedCount={missedCount}
        upcomingVaccinations={upcomingVaccinations}
        showVaccines={showVaccines}
        expandedAttention={expandedAttention}
        attentionScrollRef={attentionScrollRef}
        skipTarget={skipTarget}
        snoozeTarget={snoozeTarget}
        formatDate={formatDate}
        formatTime={formatTime}
        toggleAttentionSection={toggleAttentionSection}
        handleDoseAction={handleDoseAction}
        setSkipTarget={setSkipTarget}
        setSnoozeTarget={setSnoozeTarget}
        setSubPage={setSubPage}
        onNavigateTab={onNavigateTab}
        onOpenMedicineSubTab={onOpenMedicineSubTab}
        hasMedicines={hasMedicines}
        onAddMedicine={openAddMedicine}
        onClearEarlierMissed={clearEarlierMissed}
      />
    );
  }

  if (subPage === 'calendarDay') {
    return (
      <View style={styles.container}>
        <RequestState status={cal.calendarStatus} retry={onRefresh} />
        <CalendarDaySubPage cal={cal} onBack={() => setSubPage('home')} />
        <HomeCalendarModals cal={cal} />
      </View>
    );
  }

  return (
    <FadeInView style={{ flex: 1 }}>
      {status === "error" && <RequestState status={status} retry={loadDashboard} />}
      {['partial', 'error'].includes(cal.calendarStatus) && <RequestState status={cal.calendarStatus} retry={onRefresh} />}
      <ScrollView
        ref={homeScrollRef}
        {...homeScroll}
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
      {/* 1. UNIFIED HERO + ACTIVE JOURNEY CARD */}
      <HeroCard
        lang={lang}
        data={data}
        user={user}
        journeyLabel={journeyLabel}
        profile={profile}
        formatDate={formatDate}
        onNavigateTab={onNavigateTab}
      />

      {safetyMsg ? (
        <View style={styles.shellSection}>
          <InfoNotice text={safetyMsg} tone="warning" />
        </View>
      ) : null}

      {/* 2. NEEDS ATTENTION TODAY (Swipeable Carousel) */}
      <AttentionSummaryCard
        lang={lang}
        allCaughtUp={allCaughtUp}
        pendingDoses={pendingDoses}
        missedDoses={missedDoses}
        upcomingVaccinations={upcomingVaccinations}
        openAttentionSubPage={openAttentionSubPage}
        onTaken={(d) => handleDoseAction(d, 'taken')}
        onLateTaken={setLateTakenTarget}
        onSnooze={setSnoozeTarget}
        onSkip={setSkipTarget}
        hasMedicines={hasMedicines}
        onAddMedicine={openAddMedicine}
      />

      {/* 3. CARE CALENDAR HUB */}
      <HomeCalendarCard cal={cal} onOpenDaySubPage={() => setSubPage('calendarDay')} />

      {/* 4. TODAY'S LOG (charts and trends are on their own Insights page in the bottom bar) */}
      <View style={styles.shellSection}>
        <Card>
          <DailyLogInline lang={lang} showKicks={profile.middleView === 'pregnancy'} standalone />
        </Card>
      </View>

      {/* 5. SUPPORT & UTILITIES FOOTER */}
      <UtilitiesFooter
        lang={lang}
        onNavigateTab={onNavigateTab}
        onOpenMedicineSubTab={onOpenMedicineSubTab}
        onOpenPharmacy={onOpenPharmacy}
        onOpenDoctors={onOpenDoctors}
        onOpenNotes={onOpenNotes}
        onOpenHealth={onOpenHealth}
      />
      </ScrollView>
      <HomeCalendarModals cal={cal} />
      {/* Snooze, skip and late "taken" from the Needs attention cards */}
      <DoseActionModals
        lang={lang}
        skipTarget={skipTarget}
        snoozeTarget={snoozeTarget}
        lateTakenTarget={lateTakenTarget}
        onCloseSkip={() => setSkipTarget(null)}
        onCloseSnooze={() => setSnoozeTarget(null)}
        onCloseLateTaken={() => setLateTakenTarget(null)}
        onConfirmSkip={async (dose, reason, opts) => {
          setSkipTarget(null);
          if (dose) await handleDoseAction(dose, 'skip', { notes: reason, ...opts });
        }}
        onConfirmSnooze={async (dose, minutes) => {
          setSnoozeTarget(null);
          if (dose) await handleDoseAction(dose, 'snooze', { snoozeMinutes: minutes });
        }}
        onConfirmLateTaken={async (dose, takenAt) => {
          setLateTakenTarget(null);
          if (dose) await handleDoseAction(dose, 'taken', { takenAt });
        }}
      />
    </FadeInView>
  );
}
