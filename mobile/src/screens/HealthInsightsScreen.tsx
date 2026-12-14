import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ai } from '../ai/i18n';
import { insightsSeedPrompt } from '../ai/insights';
import { openCareChat } from '../ai/store';
import { useInsights } from '../ai/useInsights';
import { BarSparkline, DoseHeatmap, Legend, OutcomeBar, PercentBar } from '../components/ai/charts';
import {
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
import { t, type Language } from '../i18n/translations';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS, NAV_CLEARANCE } from '../theme';

export function HealthInsightsScreen({ lang, onBack }: { lang: Language; onBack: () => void }) {
  const { data, loading, error, reload } = useInsights(0, true);
  const { formatDate } = useDateTimePrefs();
  const days = ai(lang, 'daysUnit');

  const Stat = ({ label, value }: { label: string; value: string }) => (
    <View style={styles.stat}>
      <Text style={styles.statVal}>{value}</Text>
      <Text style={styles.statLbl}>{label}</Text>
    </View>
  );

  const AskLink = ({ section }: { section: 'cycle' | 'medicines' | 'children' }) => (
    <TouchableOpacity
      onPress={() => openCareChat(insightsSeedPrompt(lang, section))}
      accessibilityRole="button"
      style={styles.askLink}
    >
      <Ionicons name="sparkles-outline" size={14} color={COLORS.deepTeal} />
      <Text style={styles.askLinkTxt}>{ai(lang, 'askCareAi')}</Text>
    </TouchableOpacity>
  );

  const body = () => {
    if (!data && loading) return <AlphaMomLoader />;
    if (!data && error) {
      return (
        <Card>
          <InfoNotice text={ai(lang, 'loadFailed')} tone="warning" />
          <PrimaryButton label={ai(lang, 'retry')} onPress={() => reload(true)} />
        </Card>
      );
    }
    if (!data) return null;
    if (!data.hasAnyData) {
      return (
        <Card>
          <EmptyState imageSource={ILLUSTRATIONS.medicine} title={ai(lang, 'emptyInsights')} compact />
        </Card>
      );
    }

    const { cycle, pregnancy, adherence30, adherence7, children, appointments } = data;
    const preg: any = pregnancy;
    return (
      <>
        <InfoNotice text={ai(lang, 'estimatesNote')} tone="info" />

        {/* Cycle */}
        <Card>
          <SectionTitle title={ai(lang, 'cycleCardTitle')} right={<AskLink section="cycle" />} />
          {cycle.cycleLengthDays ? (
            <>
              <View style={styles.statRow}>
                <Stat label={ai(lang, 'avgCycle')} value={`${cycle.cycleLengthDays.avg} ${days}`} />
                <Stat label={ai(lang, 'shortest')} value={`${cycle.cycleLengthDays.min}`} />
                <Stat label={ai(lang, 'longest')} value={`${cycle.cycleLengthDays.max}`} />
              </View>
              <View style={styles.rowBetween}>
                <Text style={styles.caption}>{ai(lang, 'cycleLengthTrend')}</Text>
                <PillBadge
                  label={ai(lang, cycle.regularity === 'regular' ? 'regular' : 'irregular')}
                  tone={cycle.regularity === 'regular' ? 'success' : 'warning'}
                />
              </View>
              <BarSparkline values={data.cycleSeries.map((c) => c.length)} />
            </>
          ) : (
            <Text style={styles.muted}>{ai(lang, 'notEnoughCycles')}</Text>
          )}
          <View style={styles.kvList}>
            {cycle.lastPeriodStart ? <KV k={ai(lang, 'lastPeriod')} v={formatDate(cycle.lastPeriodStart)} /> : null}
            {cycle.predictedNextStart ? <KV k={ai(lang, 'nextPeriodEst')} v={formatDate(cycle.predictedNextStart)} /> : null}
            {cycle.avgPeriodDurationDays ? <KV k={ai(lang, 'avgPeriodLength')} v={`${cycle.avgPeriodDurationDays} ${days}`} /> : null}
          </View>
        </Card>

        {/* Pregnancy */}
        {preg.hasActivePregnancy ? (
          <Card>
            <SectionTitle
              title={ai(lang, 'pregnancyCardTitle')}
              right={<PillBadge label={ai(lang, 'trimester', { n: preg.trimester })} tone="pink" />}
            />
            <Text style={styles.big}>{ai(lang, 'weekDay', { w: preg.gestationalWeek, d: preg.gestationalDay })}</Text>
            <PercentBar percent={Math.round(((preg.gestationalWeek - 1) * 7 + preg.gestationalDay) / 2.8)} color={COLORS.pinkDeep} />
            <View style={styles.kvList}>
              <KV k={ai(lang, 'dueIn', { n: preg.daysUntilDueDate })} v={formatDate(preg.estimatedDueDate)} />
              {preg.weight ? (
                <KV k={ai(lang, 'weightChange')} v={`${preg.weight.changeKg > 0 ? '+' : ''}${preg.weight.changeKg} kg`} />
              ) : null}
              {preg.latestVitals?.bloodPressure ? <KV k={ai(lang, 'latestBp')} v={preg.latestVitals.bloodPressure} /> : null}
              <KV k={ai(lang, 'scansLogged')} v={String(preg.scansLogged)} />
            </View>
          </Card>
        ) : null}

        {/* Medicines */}
        <Card>
          <SectionTitle title={ai(lang, 'medsCardTitle')} right={<AskLink section="medicines" />} />
          {adherence30.overall.adherencePercent == null ? (
            <Text style={styles.muted}>{ai(lang, 'noDoses')}</Text>
          ) : (
            <>
              <View style={styles.statRow}>
                <Stat label={ai(lang, 'last30')} value={`${adherence30.overall.adherencePercent}%`} />
                <Stat label={ai(lang, 'last7')} value={adherence7.overall.adherencePercent == null ? '—' : `${adherence7.overall.adherencePercent}%`} />
                <Stat label={ai(lang, 'missed')} value={String(adherence30.overall.missed)} />
              </View>
              <OutcomeBar {...adherence30.overall} />
              <Legend
                items={[
                  { color: PALETTE.success.main, label: `${ai(lang, 'taken')} ${adherence30.overall.taken}` },
                  { color: PALETTE.warning.main, label: `${ai(lang, 'skipped')} ${adherence30.overall.skipped}` },
                  { color: PALETTE.error.main, label: `${ai(lang, 'missed')} ${adherence30.overall.missed}` },
                ]}
              />
              <Text style={[styles.caption, { marginTop: 14, marginBottom: 6 }]}>{ai(lang, 'heatmapTitle')}</Text>
              <DoseHeatmap cells={data.doseGrid} />
              <Text style={[styles.caption, { marginTop: 14 }]}>{ai(lang, 'perMedicine')}</Text>
              {adherence30.medications.slice(0, 6).map((m) => (
                <View key={m.name} style={styles.medRow}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.medName} numberOfLines={1}>{m.name}</Text>
                    <Text style={styles.medPct}>{m.adherencePercent ?? '—'}%</Text>
                  </View>
                  <PercentBar percent={m.adherencePercent} />
                  {m.currentTakenStreak > 1 ? (
                    <Text style={styles.small}>{ai(lang, 'streak', { n: m.currentTakenStreak })}</Text>
                  ) : null}
                </View>
              ))}
            </>
          )}
        </Card>

        {/* Appointments */}
        <Card>
          <SectionTitle title={ai(lang, 'apptCardTitle')} />
          {appointments.appointments.length === 0 ? (
            <Text style={styles.muted}>{ai(lang, 'noAppts')}</Text>
          ) : (
            appointments.appointments.map((a, i) => (
              <View key={i} style={styles.apptRow}>
                <View style={styles.apptWhen}>
                  <Text style={styles.apptWhenTxt}>
                    {a.daysFromToday === 0 ? ai(lang, 'today') : ai(lang, 'inDays', { n: a.daysFromToday })}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.medName}>Dr. {a.doctor}</Text>
                  <Text style={styles.small}>
                    {formatDate(a.date)}
                    {a.purpose ? ` • ${a.purpose}` : ''}
                  </Text>
                </View>
              </View>
            ))
          )}
        </Card>

        {/* Children */}
        {children.childCount > 0 ? (
          <Card>
            <SectionTitle title={ai(lang, 'childrenCardTitle')} right={<AskLink section="children" />} />
            {children.children.map((c) => (
              <View key={c.name} style={styles.medRow}>
                <View style={styles.rowBetween}>
                  <Text style={styles.medName}>{c.name}</Text>
                  <PillBadge
                    label={c.vaccines.overdueCount ? ai(lang, 'overdueN', { n: c.vaccines.overdueCount }) : ai(lang, 'upToDate')}
                    tone={c.vaccines.overdueCount ? 'danger' : 'success'}
                  />
                </View>
                <PercentBar percent={c.vaccines.completionPercent} />
                {c.vaccines.next ? (
                  <Text style={styles.small}>
                    {ai(lang, 'nextDue')}: {c.vaccines.next.vaccine} • {formatDate(c.vaccines.next.dueDate)}
                  </Text>
                ) : null}
              </View>
            ))}
          </Card>
        ) : null}
      </>
    );
  };

  return (
    <View style={styles.shell}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[{ label: t(lang, 'tab_home'), onPress: onBack }, { label: ai(lang, 'insightsTitle') }]}
        subtitle={ai(lang, 'insightsSub')}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {body()}
      </ScrollView>
      <View style={styles.stickyWrap} pointerEvents="box-none">
        <TouchableOpacity
          onPress={() => openCareChat(insightsSeedPrompt(lang, 'all'))}
          accessibilityRole="button"
          style={styles.stickyPill}
        >
          <Ionicons name="sparkles" size={16} color="#FFFFFF" />
          <Text style={styles.stickyTxt}>{ai(lang, 'askAboutCharts')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.kv}>
      <Text style={styles.kvK}>{k}</Text>
      <Text style={styles.kvV}>{v}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: COLORS.appBg },
  scroll: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: NAV_CLEARANCE + 70 },
  statRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  stat: { flex: 1, backgroundColor: COLORS.softAqua, borderRadius: RADII.sm, paddingVertical: 10, alignItems: 'center' },
  statVal: { fontFamily: FONT_FAMILY.extraBold, fontSize: 17, color: COLORS.deepTeal },
  statLbl: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: PALETTE.grey[700], marginTop: 2, textAlign: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 },
  caption: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: PALETTE.grey[700] },
  muted: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: PALETTE.grey[700] },
  small: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: PALETTE.grey[700], marginTop: 4 },
  big: { fontFamily: FONT_FAMILY.extraBold, fontSize: 22, color: COLORS.pinkDeep, marginBottom: 8 },
  kvList: { marginTop: 12, gap: 6 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  kvK: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: PALETTE.grey[700], flexShrink: 1 },
  kvV: { fontFamily: FONT_FAMILY.bold, fontSize: 13, color: COLORS.ink },
  medRow: { marginTop: 10 },
  medName: { fontFamily: FONT_FAMILY.bold, fontSize: 13.5, color: COLORS.ink, flexShrink: 1 },
  medPct: { fontFamily: FONT_FAMILY.bold, fontSize: 13, color: COLORS.deepTeal },
  apptRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: PALETTE.grey[200] },
  apptWhen: { backgroundColor: COLORS.softAqua, borderRadius: RADII.sm, paddingHorizontal: 8, paddingVertical: 6, minWidth: 72, alignItems: 'center' },
  apptWhenTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 11.5, color: COLORS.deepTeal },
  askLink: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 10, borderRadius: RADII.pill, backgroundColor: COLORS.softAqua },
  askLinkTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  // Sits just above the floating bottom navigation
  stickyWrap: { position: 'absolute', left: 0, right: 0, bottom: NAV_CLEARANCE - 8, alignItems: 'center' },
  stickyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.deepTeal,
    paddingHorizontal: 18,
    minHeight: 46,
    borderRadius: RADII.pill,
    ...SHADOWS.primary,
  },
  stickyTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: '#FFFFFF' },
});
