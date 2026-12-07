import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { AppointmentsManager } from '../components/AppointmentsModal';
import {
  Card,
  CollapsibleList,
  ILLUSTRATIONS,
  InfoNotice,
  PillBadge,
  SectionTitle,
} from '../components/CommonUI';
import { t, translateFoodInstruction, translateStatusLabel, type Language } from '../i18n/translations';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { scheduleMedicineLocalNotification, triggerWebOrFallbackToast } from '../services/localNotifications';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../theme';

export type MainTab = 'home' | 'fertility' | 'pregnancy' | 'medicines' | 'children' | 'settings';

export function DashboardScreen({
  lang,
  user,
  onNavigateTab,
  onOpenMedicineSubTab,
  onOpenPharmacy,
}: {
  lang: Language;
  user: any;
  onNavigateTab: (tab: MainTab) => void;
  onOpenMedicineSubTab: (sub: 'today' | 'list' | 'history' | 'family') => void;
  onOpenPharmacy: () => void;
}) {
  const [data, setData] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [safetyMsg, setSafetyMsg] = useState<string | null>(null);
  const { formatDate, formatTime } = useDateTimePrefs();

  const loadDashboard = useCallback(async () => {
    try {
      const dash = await apiRequest('/dashboard');
      setData(dash);

      for (const dose of dash.pendingMedicineDoses || []) {
        scheduleMedicineLocalNotification(dose).catch(() => {});
      }
    } catch {
      // handled cleanly
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadDashboard();
    setRefreshing(false);
  };

  const handleDoseAction = async (doseId: string, action: 'taken' | 'snooze' | 'skip' | 'missed') => {
    setSafetyMsg(null);
    try {
      const res = await apiRequest<{ safetyGuidance?: string }>(`/medicines/doses/${doseId}/action`, {
        method: 'POST',
        body: { action, snoozeMinutes: 15 },
      });
      if (res.safetyGuidance) {
        setSafetyMsg(res.safetyGuidance);
        triggerWebOrFallbackToast('AlphaMom Care Safety Notice', res.safetyGuidance);
      }
      await loadDashboard();
    } catch {
      // ignore
    }
  };

  const journeyLabel = t(lang, (`journey_${data?.activeJourney || user?.activeJourney || 'planning'}`) as any);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      showsVerticalScrollIndicator={false}
    >
      {/* Top Illustrated Greeting Hero */}
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <Image source={ILLUSTRATIONS.heroMotherBaby} style={styles.heroIllus} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>
              {t(lang, 'goodMorning')}, {user?.fullName || 'Mom'}
            </Text>
            <Text style={styles.tagline}>{t(lang, 'tagline')}</Text>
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
      </View>

      {safetyMsg ? <InfoNotice text={safetyMsg} tone="warning" /> : null}

      {/* Journey-Relevant Active Progress Card */}
      {data?.pregnancySummary ? (
        <Card style={{ backgroundColor: '#FFF5F7', borderColor: COLORS.lightPink }}>
          <View style={styles.summaryRow}>
            <Image source={ILLUSTRATIONS.pregnancy} style={styles.summaryThumb} resizeMode="cover" />
            <View style={{ flex: 1 }}>
              <View style={styles.rowBetween}>
                <PillBadge label={t(lang, 'journey_pregnancy')} tone="pink" />
                <Text style={styles.muted}>{t(lang, 'eddLabel')}: {formatDate(data.pregnancySummary.eddDate)}</Text>
              </View>
              <Text style={styles.bigMetric}>
                Week {data.pregnancySummary.gestationalWeek}, Day {data.pregnancySummary.gestationalDay} • Trimester {data.pregnancySummary.trimester}
              </Text>
              <Text style={styles.muted}>
                {data.pregnancySummary.weeklyInfo.babySizeComparison} — {data.pregnancySummary.weeklyInfo.summary}
              </Text>
            </View>
          </View>
          <Text style={styles.estNote}>{t(lang, 'estimateBadge')}</Text>
        </Card>
      ) : null}

      {data?.ivfSummary ? (
        <Card style={{ backgroundColor: '#F3FBFA' }}>
          <PillBadge label={t(lang, 'sub_ivf')} tone="info" />
          <Text style={styles.bigMetric}>
            {t(lang, 'clinicName')}: {data.ivfSummary.clinic_name || t(lang, 'pendingLabel')} • {t(lang, 'startDate')}: {formatDate(data.ivfSummary.start_date)}
          </Text>
          {data.ivfSummary.embryo_transfer_date ? (
            <Text style={styles.muted}>
              {t(lang, 'sub_transfer')}: {formatDate(data.ivfSummary.embryo_transfer_date)} ({data.ivfSummary.embryo_age}) • {t(lang, 'betaHcgReminder')}: {data.ivfSummary.beta_hcg_date ? formatDate(data.ivfSummary.beta_hcg_date) : t(lang, 'pendingLabel')}
            </Text>
          ) : null}
        </Card>
      ) : null}

      {data?.iuiSummary ? (
        <Card style={{ backgroundColor: '#F3FBFA' }}>
          <PillBadge label={t(lang, 'sub_iui')} tone="info" />
          <Text style={styles.bigMetric}>
            {t(lang, 'startDate')}: {formatDate(data.iuiSummary.start_date)} • {t(lang, 'iuiProcedureDate')}: {data.iuiSummary.iui_procedure_date ? formatDate(data.iuiSummary.iui_procedure_date) : t(lang, 'pendingLabel')}
          </Text>
        </Card>
      ) : null}

      {data?.fertilitySummary ? (
        <TouchableOpacity activeOpacity={0.85} onPress={() => onNavigateTab('fertility')}>
          <Card style={{ backgroundColor: '#FFF9F4', borderColor: COLORS.aquaBorder }}>
            <View style={styles.summaryRow}>
              <Image source={ILLUSTRATIONS.period} style={styles.summaryThumb} resizeMode="cover" />
              <View style={{ flex: 1 }}>
                <PillBadge label={t(lang, 'estimateBadge')} tone="peach" />
                <Text style={[styles.bigMetric, { marginTop: 6 }]}>
                  {t(lang, 'estimatedFertileWindow')}: {formatDate(data.fertilitySummary.estimatedFertileWindowStart)} → {formatDate(data.fertilitySummary.estimatedFertileWindowEnd)}
                </Text>
                <Text style={styles.muted}>
                  {t(lang, 'estimatedOvulation')}: {formatDate(data.fertilitySummary.estimatedOvulationDate)}
                  {data.fertilitySummary.expectedNextPeriodDate
                    ? ` • ${t(lang, 'expectedNextPeriod')}: ${formatDate(data.fertilitySummary.expectedNextPeriodDate)}`
                    : ''}
                </Text>
              </View>
            </View>
          </Card>
        </TouchableOpacity>
      ) : null}

      {/* ILLUSTRATED CARE MODULES */}
      <SectionTitle title={t(lang, 'primaryModules')} />

      {/* Featured Period & Fertility Banner */}
      <TouchableOpacity
        activeOpacity={0.86}
        style={[styles.featuredModule, { backgroundColor: COLORS.lavender, borderColor: COLORS.lavenderBorder }]}
        onPress={() => onNavigateTab('fertility')}
      >
        <Image source={ILLUSTRATIONS.period} style={styles.featuredIllus} resizeMode="cover" />
        <View style={{ flex: 1 }}>
          <Text style={styles.moduleTitle}>{t(lang, 'mod_fertility')}</Text>
          <Text style={styles.moduleDesc}>{t(lang, 'mod_fertility_desc')}</Text>
        </View>
        <View style={[styles.openPill, { backgroundColor: COLORS.lavenderDeep }]}>
          <Text style={styles.openPillTxt}>{t(lang, 'openBtn')} →</Text>
        </View>
      </TouchableOpacity>

      {/* Three Illustrated Core Module Tiles */}
      <View style={styles.moduleRow}>
        <TouchableOpacity
          activeOpacity={0.86}
          style={[styles.moduleTile, { backgroundColor: '#FEF4F6', borderColor: '#F5C7D0' }]}
          onPress={() => onNavigateTab('pregnancy')}
        >
          <Image source={ILLUSTRATIONS.pregnancy} style={styles.tileIllus} resizeMode="cover" />
          <Text style={styles.tileTitle} numberOfLines={2}>{t(lang, 'mod_pregnancy')}</Text>
          <View style={[styles.openPillSmall, { backgroundColor: COLORS.pinkDeep }]}>
            <Text style={styles.openPillTxt}>{t(lang, 'openBtn')} →</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.86}
          style={[styles.moduleTile, { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }]}
          onPress={() => onNavigateTab('medicines')}
        >
          <Image source={ILLUSTRATIONS.medicine} style={styles.tileIllus} resizeMode="cover" />
          <Text style={styles.tileTitle} numberOfLines={2}>{t(lang, 'mod_medicines')}</Text>
          <View style={[styles.openPillSmall, { backgroundColor: COLORS.deepTeal }]}>
            <Text style={styles.openPillTxt}>{t(lang, 'openBtn')} →</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.86}
          style={[styles.moduleTile, { backgroundColor: '#FFF7F0', borderColor: COLORS.peach }]}
          onPress={() => onNavigateTab('children')}
        >
          <Image source={ILLUSTRATIONS.childCare} style={styles.tileIllus} resizeMode="cover" />
          <Text style={styles.tileTitle} numberOfLines={2}>{t(lang, 'mod_children')}</Text>
          <View style={[styles.openPillSmall, { backgroundColor: COLORS.peachDeep }]}>
            <Text style={styles.openPillTxt}>{t(lang, 'openBtn')} →</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Pharmacy Partner Banner inside Core Modules */}
      <TouchableOpacity
        activeOpacity={0.86}
        style={[styles.featuredModule, { backgroundColor: '#F2FBF9', borderColor: COLORS.aquaBorder }]}
        onPress={onOpenPharmacy}
      >
        <Image source={ILLUSTRATIONS.pharmacy} style={styles.featuredIllus} resizeMode="cover" />
        <View style={{ flex: 1 }}>
          <Text style={styles.moduleTitle}>{t(lang, 'yourPharmacyTitle')} • S.K. Pharma</Text>
          <Text style={styles.moduleDesc}>{t(lang, 'yourPharmacySub')}</Text>
        </View>
        <View style={[styles.openPill, { backgroundColor: COLORS.deepTeal }]}>
          <Text style={styles.openPillTxt}>{t(lang, 'openBtn')} →</Text>
        </View>
      </TouchableOpacity>

      {/* Visual Medicine Status Counters */}
      <View style={styles.statsRow}>
        <View style={[styles.statBox, { backgroundColor: PALETTE.success.lighter }]}>
          <View style={[styles.statIcon, { backgroundColor: PALETTE.success.main }]}>
            <Ionicons name="checkmark" size={14} color="#FFFFFF" />
          </View>
          <Text style={[styles.statNum, { color: PALETTE.success.darker }]}>
            {data?.todaysMedicines?.length ?? 0}
          </Text>
          <Text style={styles.statLbl}>{t(lang, 'todaysMedicines')}</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: PALETTE.warning.lighter }]}>
          <View style={[styles.statIcon, { backgroundColor: PALETTE.warning.main }]}>
            <Ionicons name="hourglass-outline" size={14} color="#FFFFFF" />
          </View>
          <Text style={[styles.statNum, { color: PALETTE.warning.darker }]}>
            {data?.pendingMedicineDoses?.length ?? 0}
          </Text>
          <Text style={styles.statLbl}>{t(lang, 'pendingDoses')}</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: PALETTE.error.lighter }]}>
          <View style={[styles.statIcon, { backgroundColor: PALETTE.error.main }]}>
            <Ionicons name="alert" size={14} color="#FFFFFF" />
          </View>
          <Text style={[styles.statNum, { color: PALETTE.error.darker }]}>
            {data?.missedMedicineDoses?.length ?? 0}
          </Text>
          <Text style={styles.statLbl}>{t(lang, 'missedDoses')}</Text>
        </View>
      </View>

      {/* Quick Action Cards */}
      <View style={styles.quickLinksRow}>
        <TouchableOpacity
          style={styles.quickLinkBtn}
          onPress={() => {
            onOpenMedicineSubTab('history');
            onNavigateTab('medicines');
          }}
        >
          <View style={[styles.quickIconCircle, { backgroundColor: PALETTE.info.lighter }]}>
            <Ionicons name="time-outline" size={17} color={PALETTE.info.dark} />
          </View>
          <Text style={styles.quickLinkText}>{t(lang, 'quickMedicineHistory')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.quickLinkBtn}
          onPress={() => {
            onOpenMedicineSubTab('family');
            onNavigateTab('medicines');
          }}
        >
          <Image source={ILLUSTRATIONS.familyCare} style={styles.quickThumb} resizeMode="cover" />
          <Text style={styles.quickLinkText}>{t(lang, 'familyReminderSettings')}</Text>
        </TouchableOpacity>
      </View>

      {/* Today's Medicines Actionable List */}
      <Card>
        <View style={styles.cardIconHeader}>
          <Image source={ILLUSTRATIONS.medicine} style={styles.smallThumb} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{t(lang, 'todaysMedicines')}</Text>
            <Text style={styles.muted}>{t(lang, 'tapTakenSnoozeSkip')}</Text>
          </View>
        </View>
        {(data?.todaysMedicines || []).length === 0 ? (
          <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
        ) : (
          <CollapsibleList items={data.todaysMedicines} limit={3} renderItem={(d: any) => (
            <View key={d.id} style={styles.doseRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.doseTitle}>
                  {d.medicineName} • {d.quantity} ({d.form})
                </Text>
                <Text style={styles.doseMeta}>
                  {formatTime(d.scheduledTime)} • {translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel)} • {t(lang, 'status')}: {translateStatusLabel(lang, d.status)}
                </Text>
              </View>
              {d.status === 'pending' || d.status === 'snoozed' ? (
                <View style={styles.doseActions}>
                  <TouchableOpacity onPress={() => handleDoseAction(d.id, 'taken')} style={[styles.actBtn, { backgroundColor: PALETTE.success.lighter }]}>
                    <Text style={[styles.actTxt, { color: PALETTE.success.dark }]}>{t(lang, 'taken')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDoseAction(d.id, 'snooze')} style={[styles.actBtn, { backgroundColor: PALETTE.warning.lighter }]}>
                    <Text style={[styles.actTxt, { color: PALETTE.warning.dark }]}>{t(lang, 'snooze')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDoseAction(d.id, 'skip')} style={[styles.actBtn, { backgroundColor: PALETTE.grey[200] }]}>
                    <Text style={[styles.actTxt, { color: COLORS.inkMuted }]}>{t(lang, 'skip')}</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          )} />
        )}
      </Card>

      {/* Upcoming Vaccinations */}
      <Card>
        <View style={styles.cardIconHeader}>
          <Image source={ILLUSTRATIONS.childCare} style={styles.smallThumb} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{t(lang, 'upcomingVaccinations')}</Text>
            <Text style={styles.muted}>{t(lang, 'mohfwScheduleSub')}</Text>
          </View>
        </View>
        {(data?.upcomingVaccinations || []).length === 0 ? (
          <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
        ) : (
          <CollapsibleList items={data.upcomingVaccinations} limit={3} renderItem={(v: any) => (
            <View key={v.id} style={styles.vaxItem}>
              <View style={{ flex: 1 }}>
                <Text style={styles.doseTitle}>{v.vaccineName} ({v.childName})</Text>
                <Text style={styles.doseMeta}>
                  {t(lang, 'dueWord')}: {formatDate(v.recommendedDate)} ({v.recommendedAgeLabel}) • {v.sourceType === 'government' ? t(lang, 'badgeGovNis') : t(lang, 'badgeCustom')}
                </Text>
              </View>
              <PillBadge
                label={translateStatusLabel(lang, v.status)}
                tone={v.status === 'missed' ? 'danger' : v.status === 'due' ? 'warning' : 'teal'}
              />
            </View>
          )} />
        )}
      </Card>

      {/* Integrated Doctor Appointments */}
      <AppointmentsManager lang={lang} onChanged={loadDashboard} />

      {/* On-Device Data Privacy Strip */}
      <TouchableOpacity
        activeOpacity={0.85}
        style={styles.privacyBanner}
        onPress={() => onNavigateTab('settings')}
      >
        <View style={styles.privacyIconBox}>
          <Ionicons name="shield-checkmark" size={20} color={PALETTE.success.dark} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.privacyTitle}>{t(lang, 'yourDataSafe')}</Text>
          <Text style={styles.muted}>{t(lang, 'onDeviceSafeSub')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={PALETTE.grey[500]} />
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.cream },
  content: { padding: 16, paddingBottom: 32 },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.lg,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.z12,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIllus: {
    width: 72,
    height: 72,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  greeting: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18.5, color: COLORS.ink },
  tagline: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted, marginTop: 2 },
  dateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  datePill: { fontFamily: FONT_FAMILY.bold, fontSize: 11.5, color: COLORS.deepTeal },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryThumb: { width: 52, height: 52, borderRadius: 14, backgroundColor: '#FFFFFF' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  bigMetric: { fontFamily: FONT_FAMILY.bold, fontSize: 15, color: COLORS.ink, marginTop: 4, marginBottom: 2 },
  estNote: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: COLORS.pinkDeep, marginTop: 6 },
  featuredModule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: RADII.lg,
    padding: 13,
    borderWidth: 1,
    marginBottom: 10,
    ...SHADOWS.z12,
  },
  featuredIllus: { width: 54, height: 54, borderRadius: 15, backgroundColor: '#FFFFFF' },
  moduleTitle: { fontFamily: FONT_FAMILY.bold, fontSize: 15, color: COLORS.ink },
  moduleDesc: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted, marginTop: 2 },
  openPill: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: RADII.pill },
  openPillSmall: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADII.pill, marginTop: 8 },
  openPillTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 11.5, color: '#FFFFFF' },
  moduleRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  moduleTile: {
    flex: 1,
    borderRadius: RADII.lg,
    padding: 10,
    borderWidth: 1,
    alignItems: 'center',
    ...SHADOWS.z12,
  },
  tileIllus: { width: 54, height: 54, borderRadius: 15, backgroundColor: '#FFFFFF', marginBottom: 8 },
  tileTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
    color: COLORS.ink,
    textAlign: 'center',
    minHeight: 34,
  },
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  statBox: { flex: 1, borderRadius: RADII.md, padding: 11, alignItems: 'center', ...SHADOWS.z1 },
  statIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  statNum: { fontFamily: FONT_FAMILY.extraBold, fontSize: 20 },
  statLbl: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11, color: COLORS.ink, textAlign: 'center', marginTop: 2 },
  quickLinksRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  quickLinkBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    borderRadius: RADII.md,
    paddingVertical: 10,
    paddingHorizontal: 10,
    ...SHADOWS.z1,
  },
  quickIconCircle: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  quickThumb: { width: 30, height: 30, borderRadius: 10, backgroundColor: COLORS.softAqua },
  quickLinkText: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal, flex: 1 },
  cardIconHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  smallThumb: { width: 38, height: 38, borderRadius: 12, backgroundColor: COLORS.softAqua },
  cardTitle: { fontFamily: FONT_FAMILY.bold, fontSize: 16.5, color: COLORS.ink },
  doseRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: PALETTE.grey[200] },
  doseTitle: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink },
  doseMeta: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted, marginTop: 2 },
  doseActions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  actBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADII.sm },
  actTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12 },
  vaxItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  privacyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.lg,
    padding: 13,
    borderWidth: 1,
    borderColor: PALETTE.success.lighter,
    ...SHADOWS.z12,
  },
  privacyIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: PALETTE.success.lighter,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyTitle: { fontFamily: FONT_FAMILY.bold, fontSize: 13.5, color: PALETTE.success.darker },
  muted: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: COLORS.inkMuted },
});
