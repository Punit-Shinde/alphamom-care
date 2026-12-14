import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDoseChangeRefresh } from '../services/doseRefresh';
import { apiRequest } from '../api/client';
import { ProfileAvatar } from '../components/AvatarMedia';
import {
  AccordionHeaderBar,
  AlphaMomLoader,
  Card,
  EmptyState,
  ILLUSTRATIONS,
  InfoNotice,
  PillBadge,
  PrimaryButton,
  SectionTitle,
  SubPageHeader,
} from '../components/CommonUI';
import { DoseActionModals, TimeOfDayHeader } from '../components/DoseActionModals';
import {
  CalendarDaySubPage,
  HomeCalendarCard,
  HomeCalendarModals,
  useHomeCareCalendar,
} from '../components/HomeCareCalendar';
import { t, translateFoodInstruction, translateStatusLabel, type Language } from '../i18n/translations';
import { getNotificationPrefs } from '../preferences/notificationPrefs';
import { useSessionState } from '../preferences/tabSessionState';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import {
  applyDoseActionToLocalNotification,
  scheduleMedicineLocalNotification,
  triggerWebOrFallbackToast,
} from '../services/localNotifications';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS, NAV_CLEARANCE } from '../theme';
import { InsightsHomeCard } from '../components/ai/InsightsHomeCard';
import { setAiState } from '../ai/store';
import { botFlagsFromDashboard } from '../ai/botFlags';
import { actionableDosesFirst, groupDosesByTimeOfDay } from '../utils/listOrder';

let sessionDashCache: any = null;

export type MainTab = 'home' | 'fertility' | 'pregnancy' | 'medicines' | 'children' | 'settings';

export function DashboardScreen({
  lang,
  user,
  homeResetKey,
  onNavigateTab,
  onOpenMedicineSubTab,
  onOpenPharmacy,
  onJourneySynced,
}: {
  lang: Language;
  user: any;
  homeResetKey?: number;
  onNavigateTab: (tab: MainTab) => void;
  onOpenMedicineSubTab: (sub: 'today' | 'list' | 'history' | 'family') => void;
  onOpenPharmacy: () => void;
  onJourneySynced?: (journey: string) => void;
}) {
  const [data, setData] = useState<any>(() => sessionDashCache);
  const [loading, setLoading] = useState(() => !sessionDashCache);
  const [refreshing, setRefreshing] = useState(false);
  const [safetyMsg, setSafetyMsg] = useState<string | null>(null);
  const [calendarRefresh, setCalendarRefresh] = useState(0);
  const [subPage, setSubPage] = useSessionState<'home' | 'attention' | 'calendarDay'>('home_sub_page', 'home');
  const [expandedAttention, setExpandedAttention] = useSessionState<'pending' | 'missed' | 'vaccines' | null>(
    'home_attention_section',
    null
  );
  const [skipTarget, setSkipTarget] = useState<any>(null);
  const [snoozeTarget, setSnoozeTarget] = useState<any>(null);
  const attentionScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { formatDate, formatTime } = useDateTimePrefs();
  const userJourneyRef = useRef<string | undefined>(user?.activeJourney);
  userJourneyRef.current = user?.activeJourney;
  const onJourneySyncedRef = useRef(onJourneySynced);
  onJourneySyncedRef.current = onJourneySynced;

  useEffect(() => {
    if (homeResetKey) setSubPage('home');
  }, [homeResetKey]);

  useEffect(() => {
    if (subPage === 'home') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSubPage('home');
      return true;
    });
    return () => sub.remove();
  }, [subPage]);

  const loadDashboard = useCallback(async () => {
    try {
      const dash = await apiRequest('/dashboard');
      sessionDashCache = dash;
      setData(dash);

      if (dash?.activeJourney && dash.activeJourney !== userJourneyRef.current) {
        onJourneySyncedRef.current?.(dash.activeJourney);
      }

      for (const dose of dash.pendingMedicineDoses || []) {
        scheduleMedicineLocalNotification(dose).catch(() => {});
      }
    } catch {
      // handled cleanly
    } finally {
      setLoading(false);
    }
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
    setRefreshing(true);
    await loadDashboard();
    setCalendarRefresh((n) => n + 1);
    setRefreshing(false);
  };

  const handleDoseAction = async (
    dose: any,
    action: 'taken' | 'snooze' | 'skip' | 'missed',
    opts?: { snoozeMinutes?: number; notes?: string }
  ) => {
    setSafetyMsg(null);
    try {
      const snoozeMins =
        action === 'snooze'
          ? (opts?.snoozeMinutes ?? (await getNotificationPrefs()).snoozeMinutes)
          : 15;
      const body: Record<string, any> = { action, snoozeMinutes: snoozeMins };
      if (opts?.notes) body.notes = opts.notes;
      const res = await apiRequest<{ safetyGuidance?: string }>(`/medicines/doses/${dose.id}/action`, {
        method: 'POST',
        body,
      });
      if (res.safetyGuidance) {
        setSafetyMsg(res.safetyGuidance);
        triggerWebOrFallbackToast('AlphaMom Care Safety Notice', res.safetyGuidance);
      }
      await applyDoseActionToLocalNotification(dose, action, snoozeMins).catch(() => {});
      await loadDashboard();
      setCalendarRefresh((n) => n + 1);
    } catch (err: any) {
      Alert.alert(t(lang, 'actionFailed'), err?.message || '');
    }
  };

  const journeyLabel = t(lang, (`journey_${data?.activeJourney || user?.activeJourney || 'planning'}`) as any);
  const pendingDoses: any[] = data?.pendingMedicineDoses || [];
  const missedDoses: any[] = data?.missedMedicineDoses || [];
  const missedCount: number = missedDoses.length;
  const upcomingVaccinations: any[] = data?.upcomingVaccinations || [];
  const dueVaxCount: number = upcomingVaccinations.filter(
    (v: any) => v.status === 'due' || v.status === 'missed'
  ).length;
  const allCaughtUp = pendingDoses.length === 0 && missedCount === 0 && dueVaxCount === 0;
  const overdueVaxCount = upcomingVaccinations.filter((v: any) => v.status === 'missed').length;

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

  const renderJourneyStrip = () => {
    if (data?.pregnancySummary) {
      return (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => onNavigateTab('pregnancy')}
          accessibilityRole="button"
          style={[styles.journeyStrip, { backgroundColor: '#FFF5F7', borderColor: COLORS.lightPink }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.journeyTitle}>
              {t(lang, 'weekLabel')} {data.pregnancySummary.gestationalWeek}, {t(lang, 'dayLabel')} {data.pregnancySummary.gestationalDay} • {t(lang, 'eddLabel')}: {formatDate(data.pregnancySummary.eddDate)}
            </Text>
            <Text style={styles.journeySub} numberOfLines={2}>
              {data.pregnancySummary.weeklyInfo.babySizeComparison} — {data.pregnancySummary.weeklyInfo.summary}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.pinkDeep} />
        </TouchableOpacity>
      );
    }

    if (data?.ivfSummary) {
      return (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => onNavigateTab('pregnancy')}
          accessibilityRole="button"
          style={[styles.journeyStrip, { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.journeyTitle}>
              {t(lang, 'sub_ivf')} • {data.ivfSummary.clinic_name || t(lang, 'pendingLabel')}
            </Text>
            <Text style={styles.journeySub}>
              {t(lang, 'startDate')}: {formatDate(data.ivfSummary.start_date)}
              {data.ivfSummary.beta_hcg_date
                ? ` • ${t(lang, 'betaHcgReminder')}: ${formatDate(data.ivfSummary.beta_hcg_date)}`
                : ''}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
        </TouchableOpacity>
      );
    }

    if (data?.iuiSummary) {
      return (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => onNavigateTab('pregnancy')}
          accessibilityRole="button"
          style={[styles.journeyStrip, { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.journeyTitle}>
              {t(lang, 'sub_iui')} • {t(lang, 'startDate')}: {formatDate(data.iuiSummary.start_date)}
            </Text>
            <Text style={styles.journeySub}>
              {t(lang, 'iuiProcedureDate')}: {data.iuiSummary.iui_procedure_date ? formatDate(data.iuiSummary.iui_procedure_date) : t(lang, 'pendingLabel')}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
        </TouchableOpacity>
      );
    }

    if (data?.childSummary) {
      const cs = data.childSummary;
      const hasChildren = Number(cs.childrenCount || 0) > 0;
      const titleText = hasChildren
        ? `${cs.childName}${cs.childrenCount > 1 ? ` (+${cs.childrenCount - 1})` : ''}`
        : t(lang, 'journey_child_care');
      const subText = !hasChildren
        ? t(lang, 'addChildStripHint')
        : cs.nextVaccineName && cs.nextVaccineDate
          ? `${t(lang, 'nextVaccineLabel')}: ${cs.nextVaccineName} (${formatDate(cs.nextVaccineDate)})`
          : t(lang, 'childCareStripSub');
      return (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => onNavigateTab('children')}
          accessibilityRole="button"
          style={[styles.journeyStrip, { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.journeyTitle}>{titleText}</Text>
            <Text style={styles.journeySub}>{subText}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
        </TouchableOpacity>
      );
    }

    if (data?.fertilitySummary) {
      return (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => onNavigateTab('fertility')}
          accessibilityRole="button"
          style={[styles.journeyStrip, { backgroundColor: COLORS.cream, borderColor: COLORS.peach }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.journeyTitle}>
              {t(lang, 'estimatedFertileWindow')}: {formatDate(data.fertilitySummary.estimatedFertileWindowStart)} → {formatDate(data.fertilitySummary.estimatedFertileWindowEnd)}
            </Text>
            <Text style={styles.journeySub}>
              {t(lang, 'estimatedOvulation')}: {formatDate(data.fertilitySummary.estimatedOvulationDate)}
              {data.fertilitySummary.expectedNextPeriodDate
                ? ` • ${t(lang, 'expectedNextPeriod')}: ${formatDate(data.fertilitySummary.expectedNextPeriodDate)}`
                : ''}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
        </TouchableOpacity>
      );
    }

    if (data) {
      const stage = data.activeJourney || user?.activeJourney || 'planning';
      const emptyPromptMap: Record<string, { titleKey: any; subKey: any; tab: MainTab }> = {
        ivf: { titleKey: 'sub_ivf', subKey: 'addIvfStripHint', tab: 'pregnancy' },
        embryo_transfer: { titleKey: 'sub_transfer', subKey: 'addIvfStripHint', tab: 'pregnancy' },
        iui: { titleKey: 'sub_iui', subKey: 'addIuiStripHint', tab: 'pregnancy' },
        pregnancy: { titleKey: 'sub_pregnancy', subKey: 'addPregStripHint', tab: 'pregnancy' },
        planning: { titleKey: 'sub_fertility', subKey: 'addPeriodStripHint', tab: 'fertility' },
      };
      const promptCfg = emptyPromptMap[stage];
      if (promptCfg) {
        return (
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => onNavigateTab(promptCfg.tab)}
            accessibilityRole="button"
            style={[styles.journeyStrip, { backgroundColor: COLORS.cream, borderColor: COLORS.peach }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.journeyTitle}>{t(lang, promptCfg.titleKey)}</Text>
              <Text style={styles.journeySub}>{t(lang, promptCfg.subKey)}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
          </TouchableOpacity>
        );
      }
    }

    return null;
  };

  if ((loading && !data) || !cal.loaded) {
    return (
      <View style={styles.loaderCenter}>
        <AlphaMomLoader label="AlphaMom Care" subtitle={t(lang, 'loading')} />
      </View>
    );
  }

  if (subPage === 'attention') {
    const nodes: React.ReactNode[] = [];
    const stickyIndices: number[] = [];

    const pushAttentionSection = (
      key: 'pending' | 'missed' | 'vaccines',
      title: string,
      count: number,
      dotColor: string,
      items: React.ReactNode[]
    ) => {
      const isExpanded = expandedAttention === key;
      if (isExpanded) stickyIndices.push(nodes.length);
      nodes.push(
        <AccordionHeaderBar
          key={`att-hdr-${key}`}
          title={title}
          count={count}
          indicator={<View style={[styles.attDot, { backgroundColor: dotColor }]} />}
          expanded={isExpanded}
          onPress={() => toggleAttentionSection(key)}
        />
      );
      if (isExpanded) {
        nodes.push(...items);
      }
    };

    // 1. Pending Doses
    const pendingNodes: React.ReactNode[] = [];
    if (pendingDoses.length === 0) {
      pendingNodes.push(
        <Card key="att-pend-empty" style={styles.subPageEmptyCard}>
          <EmptyState imageSource={ILLUSTRATIONS.medicine} title={t(lang, 'allCaughtUpToday')} compact />
        </Card>
      );
    } else {
      for (const group of groupDosesByTimeOfDay(actionableDosesFirst(pendingDoses))) {
        pendingNodes.push(
          <TimeOfDayHeader
            key={`att-pend-slot-${group.slot}`}
            slot={group.slot}
            lang={lang}
            count={group.items.length}
          />
        );
        for (const d of group.items) {
          pendingNodes.push(
            <View key={`att-pend-${d.id}`} style={styles.subPageItemCard}>
              <View style={styles.subPageCardTop}>
                <Text style={styles.subPageTime}>{formatTime(d.scheduledTime)}</Text>
                {d.status === 'snoozed' ? (
                  <PillBadge label={translateStatusLabel(lang, d.status)} tone="warning" />
                ) : null}
              </View>
              <Text style={styles.doseTitle}>
                {d.medicineName} • {d.quantity} ({d.form})
              </Text>
              <Text style={styles.doseMeta}>
                {translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel)}
              </Text>
              {d.notes ? <Text style={styles.doseNote}>{d.notes}</Text> : null}
              <View style={styles.doseActions}>
                <TouchableOpacity
                  onPress={() => handleDoseAction(d, 'taken')}
                  accessibilityRole="button"
                  style={[styles.actBtn, styles.actPrimaryBtn]}
                >
                  <Text style={[styles.actTxt, { color: '#FFFFFF' }]}>✓ {t(lang, 'taken')}</Text>
                </TouchableOpacity>
                {d.status !== 'snoozed' ? (
                  <TouchableOpacity
                    onPress={() => setSnoozeTarget(d)}
                    accessibilityRole="button"
                    style={[styles.actBtn, styles.actSecondaryBtn]}
                  >
                    <Text style={[styles.actTxt, { color: COLORS.deepTeal }]}>{t(lang, 'snooze')}</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  onPress={() => setSkipTarget(d)}
                  accessibilityRole="button"
                  style={[styles.actBtn, styles.actCancelBtn]}
                >
                  <Text style={[styles.actTxt, { color: PALETTE.grey[700] }]}>{t(lang, 'skip')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        }
      }
    }
    pushAttentionSection(
      'pending',
      t(lang, 'pendingDoses'),
      pendingDoses.length,
      PALETTE.warning.dark,
      pendingNodes
    );

    // 2. Missed Doses
    const missedNodes: React.ReactNode[] = [
      <InfoNotice key="att-miss-warn" text={t(lang, 'neverDoubleDose')} tone="warning" />,
    ];
    if (missedDoses.length === 0) {
      missedNodes.push(
        <Card key="att-miss-empty" style={styles.subPageEmptyCard}>
          <EmptyState imageSource={ILLUSTRATIONS.medicine} title={t(lang, 'noItemsYet')} compact />
        </Card>
      );
    } else {
      for (const d of missedDoses) {
        missedNodes.push(
          <View key={`att-miss-${d.id}`} style={styles.subPageItemCard}>
            <View style={styles.subPageCardTop}>
              <Text style={styles.subPageTime}>
                {d.scheduledDate ? `${formatDate(d.scheduledDate)} • ` : ''}
                {formatTime(d.scheduledTime)}
              </Text>
              <PillBadge label={translateStatusLabel(lang, d.status)} tone="danger" />
            </View>
            <Text style={styles.doseTitle}>
              {d.medicineName} • {d.quantity} ({d.form})
            </Text>
            <Text style={styles.doseMeta}>
              {translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel)}
            </Text>
            {d.notes ? <Text style={styles.doseNote}>{d.notes}</Text> : null}
          </View>
        );
      }
    }
    pushAttentionSection(
      'missed',
      t(lang, 'missedDoses'),
      missedCount,
      PALETTE.error.dark,
      missedNodes
    );

    // 3. Vaccines Due
    const vaxNodes: React.ReactNode[] = [];
    if (upcomingVaccinations.length === 0) {
      vaxNodes.push(
        <Card key="att-vax-empty" style={styles.subPageEmptyCard}>
          <EmptyState imageSource={ILLUSTRATIONS.childCare} title={t(lang, 'noItemsYet')} compact />
        </Card>
      );
    } else {
      for (const v of upcomingVaccinations) {
        vaxNodes.push(
          <TouchableOpacity
            key={`att-vax-${v.id}`}
            activeOpacity={0.8}
            onPress={() => {
              setSubPage('home');
              onNavigateTab('children');
            }}
            accessibilityRole="button"
            style={styles.subPageItemCard}
          >
            <View style={styles.vaxRowTop}>
              <Text style={[styles.doseTitle, { flex: 1 }]}>
                {v.vaccineName} ({v.childName})
              </Text>
              <PillBadge
                label={translateStatusLabel(lang, v.status)}
                tone={v.status === 'missed' ? 'danger' : v.status === 'due' ? 'warning' : 'teal'}
              />
            </View>
            <Text style={styles.doseMeta}>
              {t(lang, 'dueWord')}: {formatDate(v.recommendedDate)} ({v.recommendedAgeLabel}) •{' '}
              {v.sourceType === 'government' ? t(lang, 'badgeGovNis') : t(lang, 'badgeCustom')}
            </Text>
          </TouchableOpacity>
        );
      }
    }
    pushAttentionSection(
      'vaccines',
      t(lang, 'vaccineDueLabel'),
      upcomingVaccinations.length,
      COLORS.deepTeal,
      vaxNodes
    );

    return (
      <View style={styles.container}>
        <SubPageHeader
          onBack={() => setSubPage('home')}
          breadcrumbs={[
            { label: t(lang, 'tab_home'), onPress: () => setSubPage('home') },
            { label: t(lang, 'needsAttentionToday') },
          ]}
        />

        <ScrollView
          ref={attentionScrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={styles.subPageScrollContent}
          showsVerticalScrollIndicator={false}
          stickyHeaderIndices={stickyIndices.length > 0 ? stickyIndices : undefined}
        >
          {nodes}
          <View style={styles.attentionBottomActions}>
            <PrimaryButton
              tone="outline"
              label={t(lang, 'openMedicinesTab')}
              onPress={() => {
                setSubPage('home');
                onOpenMedicineSubTab('today');
                onNavigateTab('medicines');
              }}
            />
            <PrimaryButton
              tone="outline"
              label={t(lang, 'openChildCareTab')}
              onPress={() => {
                setSubPage('home');
                onNavigateTab('children');
              }}
            />
          </View>
        </ScrollView>
        <HomeCalendarModals cal={cal} />
        <DoseActionModals
          lang={lang}
          skipTarget={skipTarget}
          snoozeTarget={snoozeTarget}
          onCloseSkip={() => setSkipTarget(null)}
          onCloseSnooze={() => setSnoozeTarget(null)}
          onConfirmSkip={async (dose, reason) => {
            setSkipTarget(null);
            if (dose) await handleDoseAction(dose, 'skip', { notes: reason });
          }}
          onConfirmSnooze={async (dose, minutes) => {
            setSnoozeTarget(null);
            if (dose) await handleDoseAction(dose, 'snooze', { snoozeMinutes: minutes });
          }}
        />
      </View>
    );
  }

  if (subPage === 'calendarDay') {
    return (
      <View style={styles.container}>
        <CalendarDaySubPage cal={cal} onBack={() => setSubPage('home')} />
        <HomeCalendarModals cal={cal} />
      </View>
    );
  }

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
      {/* 1. UNIFIED HERO + ACTIVE JOURNEY CARD */}
      <Card style={styles.heroCard}>
        <View style={styles.heroTop}>
          <ProfileAvatar
            value={user?.avatarUrl}
            size={60}
            borderRadius={16}
            fallback={ILLUSTRATIONS.heroMotherBaby}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting} numberOfLines={2}>
              {t(lang, 'goodMorning')}, {user?.fullName || 'Mom'}
            </Text>
            <View style={styles.heroMetaRow}>
              <PillBadge label={journeyLabel} tone="peach" />
              {data?.date ? (
                <View style={styles.dateBadge}>
                  <Ionicons name="calendar-outline" size={13} color={COLORS.deepTeal} />
                  <Text style={styles.datePill}>{formatDate(data.date)}</Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>
        {renderJourneyStrip()}
      </Card>

      {safetyMsg ? (
        <View style={styles.shellSection}>
          <InfoNotice text={safetyMsg} tone="warning" />
        </View>
      ) : null}

      {/* 2. NEEDS ATTENTION TODAY (Compact summary chips; tap any card to open dialog) */}
      <Card style={styles.attentionCard}>
        <SectionTitle
          title={t(lang, 'needsAttentionToday')}
          subtitle={t(lang, 'tapChipForDetails')}
          right={allCaughtUp ? <PillBadge label={t(lang, 'allCaughtUpToday')} tone="success" /> : undefined}
        />

        <View style={styles.statusChipsRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => openAttentionSubPage('pending')}
            accessibilityRole="button"
            style={[styles.statusChip, { backgroundColor: PALETTE.warning.lightest, borderColor: PALETTE.warning.lighter }]}
          >
            <Ionicons name="hourglass-outline" size={16} color={PALETTE.warning.darker} />
            <Text style={[styles.statusNum, { color: PALETTE.warning.darker }]}>{pendingDoses.length}</Text>
            <Text style={styles.statusLbl} numberOfLines={1}>{t(lang, 'pendingDoses')}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => openAttentionSubPage('missed')}
            accessibilityRole="button"
            style={[styles.statusChip, { backgroundColor: PALETTE.error.lightest, borderColor: PALETTE.error.lighter }]}
          >
            <Ionicons name="alert-circle-outline" size={16} color={PALETTE.error.darker} />
            <Text style={[styles.statusNum, { color: PALETTE.error.darker }]}>{missedCount}</Text>
            <Text style={styles.statusLbl} numberOfLines={1}>{t(lang, 'missedDoses')}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => openAttentionSubPage('vaccines')}
            accessibilityRole="button"
            style={[styles.statusChip, { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }]}
          >
            <Ionicons name="shield-checkmark-outline" size={16} color={COLORS.deepTeal} />
            <Text style={[styles.statusNum, { color: COLORS.deepTeal }]}>{dueVaxCount}</Text>
            <Text style={styles.statusLbl} numberOfLines={1}>{t(lang, 'vaccineDueLabel')}</Text>
          </TouchableOpacity>
        </View>
      </Card>

      {/* 3. CARE CALENDAR HUB */}
      <HomeCalendarCard cal={cal} onOpenDaySubPage={() => setSubPage('calendarDay')} />

      {/* 4. HEALTH INSIGHTS & AI ENTRY */}
      <View style={styles.shellSection}>
        <InsightsHomeCard lang={lang} refreshKey={data} />
      </View>

      {/* 4. SUPPORT & UTILITIES FOOTER */}
      <View style={[styles.shellSection, styles.utilityRow]}>
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={onOpenPharmacy}
          accessibilityRole="button"
          style={styles.utilityCard}
        >
          <Image source={ILLUSTRATIONS.pharmacy} style={styles.utilityThumb} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.utilityTitle} numberOfLines={2}>{t(lang, 'yourPharmacyTitle')}</Text>
            <Text style={styles.utilitySub} numberOfLines={1}>{t(lang, 'contactPageTitle')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={COLORS.deepTeal} />
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.82}
          onPress={() => {
            onOpenMedicineSubTab('family');
            onNavigateTab('medicines');
          }}
          accessibilityRole="button"
          style={styles.utilityCard}
        >
          <Image source={ILLUSTRATIONS.familyCare} style={styles.utilityThumb} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.utilityTitle} numberOfLines={2}>{t(lang, 'familyAlertsShort')}</Text>
            <Text style={styles.utilitySub} numberOfLines={1}>{t(lang, 'quickMedicineHistory')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={COLORS.deepTeal} />
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        activeOpacity={0.75}
        style={[styles.shellSection, styles.privacyLink]}
        onPress={() => onNavigateTab('settings')}
        accessibilityRole="button"
      >
        <Ionicons name="shield-checkmark" size={16} color={PALETTE.success.dark} />
        <Text style={styles.privacyLinkTxt}>{t(lang, 'dpdpShortSub')}</Text>
        <Ionicons name="chevron-forward" size={15} color={PALETTE.grey[600]} />
      </TouchableOpacity>
      </ScrollView>
      <HomeCalendarModals cal={cal} />
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  content: { padding: 16, paddingBottom: NAV_CLEARANCE },
  subPageScrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: NAV_CLEARANCE,
  },
  subPageItemCard: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    padding: 14,
    marginBottom: 10,
    ...SHADOWS.z1,
  },
  subPageEmptyCard: {
    marginBottom: 10,
  },
  subPageCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
  subPageTime: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
    color: COLORS.deepTeal,
  },
  subPageFooterBtn: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    marginTop: 2,
    marginBottom: 12,
  },
  attDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    flexShrink: 0,
  },
  shellSection: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  heroCard: {
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: COLORS.aquaBorder,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIllus: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: COLORS.softAqua,
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  greeting: { fontFamily: FONT_FAMILY.extraBold, fontSize: 19, lineHeight: 25, color: COLORS.ink },
  dateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.softAqua,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  datePill: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  journeyStrip: {
    marginTop: 12,
    padding: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  journeyTitle: { fontFamily: FONT_FAMILY.bold, fontSize: 13.5, color: COLORS.ink },
  journeySub: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: PALETTE.grey[700], marginTop: 2 },
  attentionCard: {
    marginBottom: 12,
  },
  attentionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  sectionTitle: { fontFamily: FONT_FAMILY.bold, fontSize: 16, color: COLORS.ink },
  sectionSub: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: COLORS.inkMuted, marginTop: 2 },
  statusChipsRow: { flexDirection: 'row', gap: 8 },
  statusChip: {
    flex: 1,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 2,
  },
  statusNum: { fontFamily: FONT_FAMILY.extraBold, fontSize: 17 },
  statusLbl: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: PALETTE.grey[700], textAlign: 'center' },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  modalTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.deepTeal },
  emptyModalTxt: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: PALETTE.grey[700], paddingVertical: 12 },
  vaxRowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  doseRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: PALETTE.grey[200] },
  doseTitle: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink },
  doseMeta: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: PALETTE.grey[700], marginTop: 2 },
  doseNote: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: COLORS.deepTeal, marginTop: 4 },
  attentionBottomActions: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    gap: 10,
    marginTop: 8,
    marginBottom: 16,
  },
  doseActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  actBtn: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: RADII.sm,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actPrimaryBtn: {
    backgroundColor: COLORS.deepTeal,
  },
  actSecondaryBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: COLORS.deepTeal,
  },
  actCancelBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: PALETTE.grey[300],
  },
  actTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5 },
  utilityRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  utilityCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    borderRadius: RADII.lg,
    padding: 12,
    minHeight: 60,
    ...SHADOWS.z1,
  },
  utilityThumb: { width: 34, height: 34, borderRadius: 10, backgroundColor: COLORS.softAqua },
  utilityTitle: { fontFamily: FONT_FAMILY.bold, fontSize: 13, color: COLORS.ink },
  utilitySub: { fontFamily: FONT_FAMILY.regular, fontSize: 11.5, color: PALETTE.grey[700], marginTop: 1 },
  privacyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  privacyLinkTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: PALETTE.grey[700] },
  loaderCenter: {
    flex: 1,
    backgroundColor: COLORS.appBg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
});
