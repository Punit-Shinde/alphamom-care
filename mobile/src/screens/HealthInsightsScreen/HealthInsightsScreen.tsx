import React from 'react';
import { ScrollView, Share, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ai } from '../../ai/i18n';
import { insightsSeedPrompt, type InsightsRange } from '../../ai/insights';
import { openCareChat } from '../../ai/store';
import { useInsights } from '../../ai/useInsights';
import { BarSparkline, DoseHeatmap, Legend, OutcomeBar, PercentBar } from '../../components/ai/charts';
import {
  AlphaMomLoader,
  Card,
  EmptyState,
  Footnote,
  ILLUSTRATIONS,
  InfoNotice,
  PillBadge,
  PrimaryButton,
  SectionTitle,
  SegmentedTabs,
  SubPageHeader,
} from '../../components/CommonUI';
import { useSessionState } from '../../preferences/tabSessionState';
import { t, type Language } from '../../i18n/translations';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { COLORS, PALETTE } from '../../theme';
import { KV } from './components/KV';
import {
  DailyLogCard,
  DoseTimingCard,
  GrowthCard,
  MoodCard,
  Next30Card,
  TreatmentsCard,
  VitalsCard,
} from './components/TrendCards';
import { buildDoctorSummary } from './doctorSummary';
import { styles } from './styles';
import { usePhaseProfile } from '../../state/useActiveMode';
import { isModuleVisible } from '@shared/phaseProfile';

export function HealthInsightsScreen({ lang, onBack }: { lang: Language; onBack: () => void }) {
  // Remembered while moving around the app, like other page state
  const [range, setRange] = useSessionState<InsightsRange>('insights:range', '30');
  const { data, loading, error, reload } = useInsights(0, true, range);
  const { formatDate } = useDateTimePrefs();
  const days = ai(lang, 'daysUnit');
  // Her phase: Avg cycle on the Periods stages only; logged periods also in IVF / IUI; no cycle
  // card in pregnancy or child-only; children only with the Child module on
  const profile = usePhaseProfile();
  const showCycleStats = profile.middleView === 'periods';
  const showCycleCard = profile.middleView === 'periods' || profile.middleView === 'treatment';
  const showChildren = isModuleVisible(profile, 'children');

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
        <SegmentedTabs
          scrollable
          value={range}
          onChange={(v) => setRange(v as InsightsRange)}
          options={[
            { value: '7', label: ai(lang, 'range7') },
            { value: '30', label: ai(lang, 'range30') },
            { value: '90', label: ai(lang, 'range90') },
            ...(data.pregnancyActive ? [{ value: 'pregnancy', label: ai(lang, 'rangePregnancy') }] : []),
          ]}
          style={{ marginBottom: 12 }}
        />

        <Next30Card lang={lang} data={data} />

        {/* Cycle */}
        {showCycleCard ? (
          <Card>
            <SectionTitle title={ai(lang, 'cycleCardTitle')} right={<AskLink section="cycle" />} />
            {!showCycleStats ? null : cycle.cycleLengthDays ? (
              <>
                <View style={styles.statRow}>
                  <Stat label={ai(lang, 'avgCycle')} value={`${cycle.cycleLengthDays.avg} ${days}`} />
                  <Stat label={ai(lang, 'shortest')} value={`${cycle.cycleLengthDays.min} ${days}`} />
                  <Stat label={ai(lang, 'longest')} value={`${cycle.cycleLengthDays.max} ${days}`} />
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.caption}>{ai(lang, 'cycleLengthTrend')}</Text>
                  <PillBadge
                    label={ai(lang, cycle.regularity === 'regular' ? 'regular' : 'irregular')}
                    tone={cycle.regularity === 'regular' ? 'success' : 'warning'}
                  />
                </View>
                <BarSparkline
                  values={data.cycleSeries.map((c) => c.length)}
                  describe={(i) => ai(lang, 'cycleBarDetail', { d: formatDate(data.cycleSeries[i].start), n: data.cycleSeries[i].length })}
                />
              </>
            ) : (
              <Text style={styles.muted}>{ai(lang, 'notEnoughCycles')}</Text>
            )}
            <View style={styles.kvList}>
              {cycle.lastPeriodStart ? <KV k={ai(lang, 'lastPeriod')} v={formatDate(cycle.lastPeriodStart)} /> : null}
              {/* Paused during a pregnancy, IVF, Transfer and IUI (the cycle summary has no date then) */}
              {cycle.predictedNextStart && data.activeMode === 'period' ? (
                <KV k={ai(lang, 'nextPeriodEst')} v={formatDate(cycle.predictedNextStart)} />
            ) : null}
            {cycle.avgPeriodDurationDays ? <KV k={ai(lang, 'avgPeriodLength')} v={`${cycle.avgPeriodDurationDays} ${days}`} /> : null}
          </View>
        </Card>
        ) : null}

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
              <KV k={preg.daysUntilDueDate === 1 ? t(lang, 'insDueInOne') : ai(lang, 'dueIn', { n: preg.daysUntilDueDate })} v={formatDate(preg.estimatedDueDate)} />
              {preg.weight ? (
                <KV k={ai(lang, 'weightChange')} v={`${preg.weight.changeKg > 0 ? '+' : ''}${preg.weight.changeKg} kg`} />
              ) : null}
              {preg.latestVitals?.bloodPressure ? <KV k={ai(lang, 'latestBp')} v={preg.latestVitals.bloodPressure} /> : null}
              <KV k={ai(lang, 'scansLogged')} v={String(preg.scansLogged)} />
            </View>
          </Card>
        ) : null}

        <VitalsCard lang={lang} data={data} />

        {/* Medicines */}
        <Card>
          <SectionTitle title={ai(lang, 'medsCardTitle')} right={<AskLink section="medicines" />} />
          {adherence30.overall.adherencePercent == null ? (
            <Text style={styles.muted}>{ai(lang, 'noDoses')}</Text>
          ) : (
            <>
              <View style={styles.statRow}>
                <Stat label={ai(lang, 'lastNDays', { n: data.rangeDays })} value={`${adherence30.overall.adherencePercent}%`} />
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
                  <PercentBar percent={m.adherencePercent} emptyLabel={ai(lang, 'zeroDosesTaken')} />
                  {m.currentTakenStreak > 1 ? (
                    <Text style={[styles.small, styles.streakTxt]}>{ai(lang, 'streak', { n: m.currentTakenStreak })}</Text>
                  ) : null}
                </View>
              ))}
            </>
          )}
        </Card>

        <DoseTimingCard lang={lang} data={data} />

        <DailyLogCard lang={lang} data={data} />

        <MoodCard lang={lang} data={data} />

        <TreatmentsCard lang={lang} data={data} />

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
                    {a.daysFromToday === 0
                      ? ai(lang, 'today')
                      : a.daysFromToday === 1
                        ? t(lang, 'insInOneDay')
                        : ai(lang, 'inDays', { n: a.daysFromToday })}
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
        {showChildren && children.childCount > 0 ? (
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

        {showChildren ? <GrowthCard lang={lang} data={data} /> : null}

        <PrimaryButton
          label={ai(lang, 'summaryBtn')}
          tone="outline"
          onPress={() => {
            void Share.share({ message: buildDoctorSummary(lang, data, formatDate) }).catch(() => {});
          }}
        />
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
      {!data && loading ? (
        // Centred in the page like the other pages' loaders, not at the top of the scroll
        <View style={styles.loaderCenter}>
          <AlphaMomLoader />
        </View>
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {body()}
          {/* At the end of the page, not floating, so it never covers a card */}
          {data ? (
            <View style={styles.stickyWrap}>
              <TouchableOpacity
                onPress={() => openCareChat(insightsSeedPrompt(lang, 'all'))}
                accessibilityRole="button"
                style={styles.stickyPill}
              >
                <Ionicons name="sparkles" size={16} color="#FFFFFF" />
                <Text style={styles.stickyTxt}>{ai(lang, 'askAboutCharts')}</Text>
              </TouchableOpacity>
              <Footnote text={ai(lang, 'estimatesNote')} style={{ marginTop: 12, alignSelf: 'stretch' }} />
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}
