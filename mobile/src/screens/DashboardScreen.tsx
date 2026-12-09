import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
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
import {
  Card,
  DialogHeader,
  EmptyState,
  FormModal,
  ILLUSTRATIONS,
  InfoNotice,
  PillBadge,
  PrimaryButton,
  SegmentedTabs,
} from '../components/CommonUI';
import { HomeCareCalendar } from '../components/HomeCareCalendar';
import { t, translateFoodInstruction, translateStatusLabel, type Language } from '../i18n/translations';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import {
  applyDoseActionToLocalNotification,
  scheduleMedicineLocalNotification,
  triggerWebOrFallbackToast,
} from '../services/localNotifications';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../theme';
import { actionableDosesFirst } from '../utils/listOrder';

export type MainTab = 'home' | 'fertility' | 'pregnancy' | 'medicines' | 'children' | 'settings';

export function DashboardScreen({
  lang,
  user,
  onNavigateTab,
  onOpenMedicineSubTab,
  onOpenPharmacy,
  onJourneySynced,
}: {
  lang: Language;
  user: any;
  onNavigateTab: (tab: MainTab) => void;
  onOpenMedicineSubTab: (sub: 'today' | 'list' | 'history' | 'family') => void;
  onOpenPharmacy: () => void;
  onJourneySynced?: (journey: string) => void;
}) {
  const [data, setData] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [safetyMsg, setSafetyMsg] = useState<string | null>(null);
  const [calendarRefresh, setCalendarRefresh] = useState(0);
  const [attentionModalOpen, setAttentionModalOpen] = useState(false);
  const [attentionTab, setAttentionTab] = useState<'pending' | 'missed' | 'vaccines'>('pending');
  const { formatDate, formatTime } = useDateTimePrefs();
  const userJourneyRef = useRef<string | undefined>(user?.activeJourney);
  userJourneyRef.current = user?.activeJourney;
  const onJourneySyncedRef = useRef(onJourneySynced);
  onJourneySyncedRef.current = onJourneySynced;

  const loadDashboard = useCallback(async () => {
    try {
      const dash = await apiRequest('/dashboard');
      setData(dash);

      if (dash?.activeJourney && dash.activeJourney !== userJourneyRef.current) {
        onJourneySyncedRef.current?.(dash.activeJourney);
      }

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
    setCalendarRefresh((n) => n + 1);
    setRefreshing(false);
  };

  const handleDoseAction = async (dose: any, action: 'taken' | 'snooze' | 'skip' | 'missed') => {
    setSafetyMsg(null);
    try {
      const res = await apiRequest<{ safetyGuidance?: string }>(`/medicines/doses/${dose.id}/action`, {
        method: 'POST',
        body: { action, snoozeMinutes: 15 },
      });
      if (res.safetyGuidance) {
        setSafetyMsg(res.safetyGuidance);
        triggerWebOrFallbackToast('AlphaMom Care Safety Notice', res.safetyGuidance);
      }
      await applyDoseActionToLocalNotification(dose, action).catch(() => {});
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

  const openAttentionDialog = (tab: 'pending' | 'missed' | 'vaccines') => {
    setAttentionTab(tab);
    setAttentionModalOpen(true);
  };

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

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      showsVerticalScrollIndicator={false}
    >
      {/* 1. UNIFIED HERO + ACTIVE JOURNEY CARD */}
      <Card style={styles.heroCard}>
        <View style={styles.heroTop}>
          <Image source={ILLUSTRATIONS.heroMotherBaby} style={styles.heroIllus} resizeMode="cover" />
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
        <View style={styles.attentionHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>{t(lang, 'needsAttentionToday')}</Text>
            <Text style={styles.sectionSub}>{t(lang, 'tapChipForDetails')}</Text>
          </View>
          {allCaughtUp ? (
            <PillBadge label={t(lang, 'allCaughtUpToday')} tone="success" />
          ) : null}
        </View>

        <View style={styles.statusChipsRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => openAttentionDialog('pending')}
            accessibilityRole="button"
            style={[styles.statusChip, { backgroundColor: PALETTE.warning.lightest, borderColor: PALETTE.warning.lighter }]}
          >
            <Ionicons name="hourglass-outline" size={16} color={PALETTE.warning.darker} />
            <Text style={[styles.statusNum, { color: PALETTE.warning.darker }]}>{pendingDoses.length}</Text>
            <Text style={styles.statusLbl} numberOfLines={1}>{t(lang, 'pendingDoses')}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => openAttentionDialog('missed')}
            accessibilityRole="button"
            style={[styles.statusChip, { backgroundColor: PALETTE.error.lightest, borderColor: PALETTE.error.lighter }]}
          >
            <Ionicons name="alert-circle-outline" size={16} color={PALETTE.error.darker} />
            <Text style={[styles.statusNum, { color: PALETTE.error.darker }]}>{missedCount}</Text>
            <Text style={styles.statusLbl} numberOfLines={1}>{t(lang, 'missedDoses')}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => openAttentionDialog('vaccines')}
            accessibilityRole="button"
            style={[styles.statusChip, { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }]}
          >
            <Ionicons name="shield-checkmark-outline" size={16} color={COLORS.deepTeal} />
            <Text style={[styles.statusNum, { color: COLORS.deepTeal }]}>{dueVaxCount}</Text>
            <Text style={styles.statusLbl} numberOfLines={1}>{t(lang, 'vaccineDueLabel')}</Text>
          </TouchableOpacity>
        </View>
      </Card>

      {/* 3. CARE CALENDAR HUB (Week default + 1-tap Month expand; manages all dates) */}
      <HomeCareCalendar
        lang={lang}
        activeJourney={data?.activeJourney || user?.activeJourney}
        refreshTrigger={calendarRefresh}
        onNavigateTab={onNavigateTab}
        onDataChanged={loadDashboard}
      />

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
            <Text style={styles.utilityTitle} numberOfLines={1}>{t(lang, 'yourPharmacyTitle')}</Text>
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
            <Text style={styles.utilityTitle} numberOfLines={1}>{t(lang, 'familyAlertsShort')}</Text>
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

      {/* NEEDS ATTENTION DETAILS DIALOG */}
      <FormModal
        visible={attentionModalOpen}
        onRequestClose={() => setAttentionModalOpen(false)}
        header={
          <>
            <View style={styles.modalHeader}>
              <DialogHeader
                title={t(lang, 'needsAttentionToday')}
                subtitle={t(lang, 'attentionDialogSub')}
              />
            </View>
            <SegmentedTabs
              value={attentionTab}
              onChange={(v) => setAttentionTab(v as 'pending' | 'missed' | 'vaccines')}
              options={[
                { value: 'pending', label: `${t(lang, 'tab_pending')} (${pendingDoses.length})` },
                { value: 'missed', label: `${t(lang, 'tab_missed')} (${missedCount})` },
                { value: 'vaccines', label: `${t(lang, 'tab_vaccines')} (${upcomingVaccinations.length})` },
              ]}
            />
          </>
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton
              label={t(lang, 'close')}
              tone="cancel"
              onPress={() => setAttentionModalOpen(false)}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label={attentionTab === 'vaccines' ? t(lang, 'tab_children') : t(lang, 'tab_medicines')}
              onPress={() => {
                setAttentionModalOpen(false);
                if (attentionTab === 'vaccines') {
                  onNavigateTab('children');
                } else {
                  onOpenMedicineSubTab(attentionTab === 'missed' ? 'history' : 'today');
                  onNavigateTab('medicines');
                }
              }}
              style={{ flex: 1 }}
            />
          </View>
        }
      >

        {attentionTab === 'pending' ? (
          pendingDoses.length === 0 ? (
            <EmptyState imageSource={ILLUSTRATIONS.medicine} title={t(lang, 'allCaughtUpToday')} compact />
          ) : (
            actionableDosesFirst(pendingDoses).map((d: any) => (
              <View key={d.id} style={styles.doseRow}>
                <Text style={styles.doseTitle}>
                  {d.medicineName} • {d.quantity} ({d.form})
                </Text>
                <Text style={styles.doseMeta}>
                  {formatTime(d.scheduledTime)} • {translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel)} • {translateStatusLabel(lang, d.status)}
                </Text>
                <View style={styles.doseActions}>
                  <TouchableOpacity
                    onPress={() => handleDoseAction(d, 'taken')}
                    accessibilityRole="button"
                    style={[styles.actBtn, styles.actPrimaryBtn]}
                  >
                    <Text style={[styles.actTxt, { color: '#FFFFFF' }]}>✓ {t(lang, 'taken')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleDoseAction(d, 'snooze')}
                    accessibilityRole="button"
                    style={[styles.actBtn, { backgroundColor: PALETTE.warning.lighter }]}
                  >
                    <Text style={[styles.actTxt, { color: PALETTE.warning.darker }]}>{t(lang, 'snooze')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleDoseAction(d, 'skip')}
                    accessibilityRole="button"
                    style={[styles.actBtn, { backgroundColor: PALETTE.grey[200] }]}
                  >
                    <Text style={[styles.actTxt, { color: PALETTE.grey[700] }]}>{t(lang, 'skip')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )
        ) : attentionTab === 'missed' ? (
          <>
            <InfoNotice text={t(lang, 'neverDoubleDose')} tone="warning" />
            {missedDoses.length === 0 ? (
              <EmptyState imageSource={ILLUSTRATIONS.medicine} title={t(lang, 'noItemsYet')} compact />
            ) : (
              missedDoses.map((d: any) => (
                <View key={d.id} style={styles.doseRow}>
                  <View style={styles.vaxRowTop}>
                    <Text style={[styles.doseTitle, { flex: 1 }]}>
                      {d.medicineName} • {d.quantity} ({d.form})
                    </Text>
                    <PillBadge label={translateStatusLabel(lang, d.status)} tone="danger" />
                  </View>
                  <Text style={styles.doseMeta}>
                    {d.scheduledDate ? `${formatDate(d.scheduledDate)} • ` : ''}{formatTime(d.scheduledTime)} • {translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel)}
                  </Text>
                </View>
              ))
            )}
          </>
        ) : upcomingVaccinations.length === 0 ? (
          <EmptyState imageSource={ILLUSTRATIONS.childCare} title={t(lang, 'noItemsYet')} compact />
        ) : (
          upcomingVaccinations.map((v: any) => (
            <TouchableOpacity
              key={v.id}
              activeOpacity={0.8}
              onPress={() => {
                setAttentionModalOpen(false);
                onNavigateTab('children');
              }}
              accessibilityRole="button"
              style={styles.doseRow}
            >
              <View style={styles.vaxRowTop}>
                <Text style={[styles.doseTitle, { flex: 1 }]}>{v.vaccineName} ({v.childName})</Text>
                <PillBadge
                  label={translateStatusLabel(lang, v.status)}
                  tone={v.status === 'missed' ? 'danger' : v.status === 'due' ? 'warning' : 'teal'}
                />
              </View>
              <Text style={styles.doseMeta}>
                {t(lang, 'dueWord')}: {formatDate(v.recommendedDate)} ({v.recommendedAgeLabel}) • {v.sourceType === 'government' ? t(lang, 'badgeGovNis') : t(lang, 'badgeCustom')}
              </Text>
            </TouchableOpacity>
          ))
        )}
      </FormModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  content: { padding: 16, paddingBottom: 28 },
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
  doseActions: { flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  actBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.sm,
    minHeight: 38,
    justifyContent: 'center',
  },
  actPrimaryBtn: {
    backgroundColor: COLORS.deepTeal,
  },
  actTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12 },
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
});
