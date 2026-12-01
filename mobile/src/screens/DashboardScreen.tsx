import React, { useCallback, useEffect, useState } from 'react';
import {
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
  AlphaMomEmblem,
  Card,
  InfoNotice,
  PillBadge,
  SectionTitle,
} from '../components/CommonUI';
import { t, type Language } from '../i18n/translations';
import { scheduleMedicineLocalNotification, triggerWebOrFallbackToast } from '../services/localNotifications';
import { COLORS, RADII } from '../theme';

export type MainTab = 'home' | 'pregnancy' | 'medicines' | 'children' | 'settings';

export function DashboardScreen({
  lang,
  user,
  onNavigateTab,
  onOpenMedicineSubTab,
}: {
  lang: Language;
  user: any;
  onNavigateTab: (tab: MainTab) => void;
  onOpenMedicineSubTab: (sub: 'today' | 'list' | 'history' | 'family') => void;
}) {
  const [data, setData] = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [safetyMsg, setSafetyMsg] = useState<string | null>(null);
  const [showNotifs, setShowNotifs] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const [dash, notifs] = await Promise.all([
        apiRequest('/dashboard'),
        apiRequest<{ notifications: any[] }>('/notifications'),
      ]);
      setData(dash);
      setNotifications(notifs.notifications || []);

      // Schedule local native notifications for today's pending doses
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
      {/* Top Hero Header */}
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
            <AlphaMomEmblem size={48} />
            <View style={{ flex: 1 }}>
              <Text style={styles.greeting}>
                {t(lang, 'goodMorning')}, {user?.fullName || 'Mom'}
              </Text>
              <Text style={styles.tagline}>{t(lang, 'tagline')}</Text>
            </View>
          </View>
          <TouchableOpacity onPress={() => setShowNotifs(!showNotifs)} style={styles.bellBtn}>
            <Ionicons name="notifications-outline" size={22} color={COLORS.deepTeal} />
            {(data?.unreadNotificationsCount || 0) > 0 ? (
              <View style={styles.badgeDot}>
                <Text style={styles.badgeDotText}>{data.unreadNotificationsCount}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>
        <View style={{ marginTop: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <PillBadge label={journeyLabel} tone="peach" />
          <Text style={styles.datePill}>{data?.date || ''}</Text>
        </View>
      </View>

      {showNotifs ? (
        <Card>
          <SectionTitle title="Recent Alerts & Reminders" />
          {notifications.length === 0 ? (
            <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
          ) : (
            notifications.slice(0, 6).map((n) => (
              <TouchableOpacity
                key={n.id}
                onPress={async () => {
                  await apiRequest(`/notifications/${n.id}/read`, { method: 'POST' });
                  loadDashboard();
                }}
                style={styles.notifItem}
              >
                <Text style={styles.notifTitle}>{n.title}</Text>
                <Text style={styles.notifBody}>{n.body}</Text>
              </TouchableOpacity>
            ))
          )}
        </Card>
      ) : null}

      {safetyMsg ? <InfoNotice text={safetyMsg} tone="warning" /> : null}

      {/* Journey-Relevant Active Progress Card */}
      {data?.pregnancySummary ? (
        <Card style={{ backgroundColor: '#FFF5F7', borderColor: COLORS.lightPink }}>
          <View style={styles.rowBetween}>
            <PillBadge label={t(lang, 'journey_pregnancy')} tone="pink" />
            <Text style={styles.muted}>{t(lang, 'eddLabel')}: {data.pregnancySummary.eddDate}</Text>
          </View>
          <Text style={styles.bigMetric}>
            Week {data.pregnancySummary.gestationalWeek}, Day {data.pregnancySummary.gestationalDay} • Trimester {data.pregnancySummary.trimester}
          </Text>
          <Text style={styles.muted}>
            {data.pregnancySummary.weeklyInfo.babySizeComparison} — {data.pregnancySummary.weeklyInfo.summary}
          </Text>
          <Text style={styles.estNote}>{t(lang, 'estimateBadge')}</Text>
        </Card>
      ) : null}

      {data?.ivfSummary ? (
        <Card style={{ backgroundColor: '#F3FBFA' }}>
          <PillBadge label="Active IVF / Transfer Cycle" tone="teal" />
          <Text style={styles.bigMetric}>
            Clinic: {data.ivfSummary.clinic_name || 'Not set'} • Start: {data.ivfSummary.start_date}
          </Text>
          {data.ivfSummary.embryo_transfer_date ? (
            <Text style={styles.muted}>
              Transfer: {data.ivfSummary.embryo_transfer_date} ({data.ivfSummary.embryo_age}) • Beta-hCG: {data.ivfSummary.beta_hcg_date || 'TBD'}
            </Text>
          ) : null}
        </Card>
      ) : null}

      {data?.iuiSummary ? (
        <Card style={{ backgroundColor: '#F3FBFA' }}>
          <PillBadge label="Active IUI Cycle" tone="teal" />
          <Text style={styles.bigMetric}>
            Start: {data.iuiSummary.start_date} • Procedure: {data.iuiSummary.iui_procedure_date || 'Planned'}
          </Text>
        </Card>
      ) : null}

      {data?.fertilitySummary ? (
        <Card style={{ backgroundColor: '#FFF8F1' }}>
          <View style={styles.rowBetween}>
            <PillBadge label={t(lang, 'estimateBadge')} tone="peach" />
          </View>
          <Text style={[styles.bigMetric, { marginTop: 6 }]}>
            {t(lang, 'estimatedFertileWindow')}: {data.fertilitySummary.estimatedFertileWindowStart} → {data.fertilitySummary.estimatedFertileWindowEnd}
          </Text>
          <Text style={styles.muted}>
            {t(lang, 'estimatedOvulation')}: {data.fertilitySummary.estimatedOvulationDate}
          </Text>
        </Card>
      ) : null}

      {/* ONLY THE THREE PRIMARY MODULES */}
      <SectionTitle title={t(lang, 'primaryModules')} />
      <View style={styles.moduleGrid}>
        <TouchableOpacity
          style={[styles.moduleCard, { backgroundColor: '#FDECEF', borderColor: '#F5C7D0' }]}
          onPress={() => onNavigateTab('pregnancy')}
        >
          <Ionicons name="heart-circle-outline" size={30} color={COLORS.pinkDeep} />
          <Text style={styles.moduleTitle}>{t(lang, 'mod_pregnancy')}</Text>
          <Text style={styles.moduleDesc}>{t(lang, 'mod_pregnancy_desc')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.moduleCard, { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }]}
          onPress={() => onNavigateTab('medicines')}
        >
          <Ionicons name="medkit-outline" size={30} color={COLORS.deepTeal} />
          <Text style={styles.moduleTitle}>{t(lang, 'mod_medicines')}</Text>
          <Text style={styles.moduleDesc}>{t(lang, 'mod_medicines_desc')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.moduleCard, { backgroundColor: '#FFF1E6', borderColor: COLORS.peach }]}
          onPress={() => onNavigateTab('children')}
        >
          <Ionicons name="happy-outline" size={30} color={COLORS.peachDeep} />
          <Text style={styles.moduleTitle}>{t(lang, 'mod_children')}</Text>
          <Text style={styles.moduleDesc}>{t(lang, 'mod_children_desc')}</Text>
        </TouchableOpacity>
      </View>

      {/* Quick Medicine Status Counters + Quick Access Links */}
      <View style={styles.statsRow}>
        <View style={[styles.statBox, { backgroundColor: COLORS.softAqua }]}>
          <Text style={styles.statNum}>{data?.todaysMedicines?.length ?? 0}</Text>
          <Text style={styles.statLbl}>{t(lang, 'todaysMedicines')}</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: COLORS.warningBg }]}>
          <Text style={[styles.statNum, { color: COLORS.warning }]}>{data?.pendingMedicineDoses?.length ?? 0}</Text>
          <Text style={styles.statLbl}>{t(lang, 'pendingDoses')}</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: COLORS.dangerBg }]}>
          <Text style={[styles.statNum, { color: COLORS.danger }]}>{data?.missedMedicineDoses?.length ?? 0}</Text>
          <Text style={styles.statLbl}>{t(lang, 'missedDoses')}</Text>
        </View>
      </View>

      <View style={styles.quickLinksRow}>
        <TouchableOpacity
          style={styles.quickLinkBtn}
          onPress={() => {
            onOpenMedicineSubTab('history');
            onNavigateTab('medicines');
          }}
        >
          <Ionicons name="time-outline" size={16} color={COLORS.deepTeal} />
          <Text style={styles.quickLinkText}>{t(lang, 'quickMedicineHistory')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.quickLinkBtn}
          onPress={() => {
            onOpenMedicineSubTab('family');
            onNavigateTab('medicines');
          }}
        >
          <Ionicons name="people-outline" size={16} color={COLORS.deepTeal} />
          <Text style={styles.quickLinkText}>{t(lang, 'familyReminderSettings')}</Text>
        </TouchableOpacity>
      </View>

      {/* Today's Medicines Actionable List */}
      <Card>
        <SectionTitle title={t(lang, 'todaysMedicines')} />
        {(data?.todaysMedicines || []).length === 0 ? (
          <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
        ) : (
          data.todaysMedicines.map((d: any) => (
            <View key={d.id} style={styles.doseRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.doseTitle}>
                  {d.medicineName} • {d.quantity} ({d.form})
                </Text>
                <Text style={styles.doseMeta}>
                  {d.scheduledTime} • {d.foodInstructionLabel} • Status: {d.status.toUpperCase()}
                </Text>
              </View>
              {d.status === 'pending' || d.status === 'snoozed' ? (
                <View style={styles.doseActions}>
                  <TouchableOpacity onPress={() => handleDoseAction(d.id, 'taken')} style={[styles.actBtn, { backgroundColor: COLORS.successBg }]}>
                    <Text style={[styles.actTxt, { color: COLORS.success }]}>{t(lang, 'taken')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDoseAction(d.id, 'snooze')} style={[styles.actBtn, { backgroundColor: COLORS.warningBg }]}>
                    <Text style={[styles.actTxt, { color: COLORS.warning }]}>{t(lang, 'snooze')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDoseAction(d.id, 'skip')} style={[styles.actBtn, { backgroundColor: COLORS.cream }]}>
                    <Text style={[styles.actTxt, { color: COLORS.inkMuted }]}>{t(lang, 'skip')}</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          ))
        )}
      </Card>

      {/* Upcoming Vaccinations */}
      <Card>
        <SectionTitle title={t(lang, 'upcomingVaccinations')} />
        {(data?.upcomingVaccinations || []).length === 0 ? (
          <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
        ) : (
          data.upcomingVaccinations.map((v: any) => (
            <View key={v.id} style={styles.vaxItem}>
              <View style={{ flex: 1 }}>
                <Text style={styles.doseTitle}>{v.vaccineName} ({v.childName})</Text>
                <Text style={styles.doseMeta}>
                  Due: {v.recommendedDate} ({v.recommendedAgeLabel}) • {v.sourceType === 'government' ? 'Gov NIS' : 'Custom'}
                </Text>
              </View>
              <PillBadge
                label={v.status.toUpperCase()}
                tone={v.status === 'missed' ? 'danger' : v.status === 'due' ? 'warning' : 'teal'}
              />
            </View>
          ))
        )}
      </Card>

      {/* Integrated Doctor Appointments */}
      <AppointmentsManager lang={lang} onChanged={loadDashboard} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.cream },
  content: { padding: 16, paddingBottom: 32 },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.lg,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  greeting: { fontSize: 19, fontWeight: '800', color: COLORS.ink },
  tagline: { fontSize: 12.5, color: COLORS.inkMuted, marginTop: 2 },
  bellBtn: { padding: 8, backgroundColor: COLORS.softAqua, borderRadius: RADII.pill, position: 'relative' },
  badgeDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: COLORS.danger,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeDotText: { color: '#FFF', fontSize: 10, fontWeight: '800' },
  datePill: { fontSize: 12, fontWeight: '700', color: COLORS.deepTeal },
  notifItem: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  notifTitle: { fontSize: 13.5, fontWeight: '700', color: COLORS.ink },
  notifBody: { fontSize: 12, color: COLORS.inkMuted, marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  bigMetric: { fontSize: 16, fontWeight: '800', color: COLORS.ink, marginTop: 6, marginBottom: 4 },
  estNote: { fontSize: 11.5, color: COLORS.pinkDeep, marginTop: 6, fontWeight: '600' },
  moduleGrid: { gap: 10, marginBottom: 14 },
  moduleCard: {
    borderRadius: RADII.lg,
    padding: 15,
    borderWidth: 1.2,
  },
  moduleTitle: { fontSize: 16.5, fontWeight: '800', color: COLORS.ink, marginTop: 8 },
  moduleDesc: { fontSize: 12.5, color: COLORS.inkMuted, marginTop: 3 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  statBox: { flex: 1, borderRadius: RADII.md, padding: 12, alignItems: 'center' },
  statNum: { fontSize: 22, fontWeight: '800', color: COLORS.deepTeal },
  statLbl: { fontSize: 11.5, fontWeight: '600', color: COLORS.ink, textAlign: 'center', marginTop: 2 },
  quickLinksRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  quickLinkBtn: {
    flexGrow: 1,
    minWidth: 145,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    borderRadius: RADII.md,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  quickLinkText: { fontSize: 12.5, fontWeight: '700', color: COLORS.deepTeal, flexShrink: 1, textAlign: 'center' },
  doseRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  doseTitle: { fontSize: 14, fontWeight: '700', color: COLORS.ink },
  doseMeta: { fontSize: 12, color: COLORS.inkMuted, marginTop: 2 },
  doseActions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  actBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADII.sm },
  actTxt: { fontSize: 12, fontWeight: '700' },
  vaxItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  muted: { fontSize: 13, color: COLORS.inkMuted },
});
