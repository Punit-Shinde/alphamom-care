import { RequestState } from '../../components/RequestState';
import { useFields, field } from '../../stores/useFields';
import React, { useEffect } from 'react';
import { BackHandler, Image, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ai } from '../../ai/i18n';
import { insightsSeedPrompt, type InsightsRange } from '../../ai/insights';
import { openCareChat } from '../../ai/store';
import { useInsights } from '../../ai/useInsights';
import {
  Card,
  FadeInView,
  Footnote,
  ILLUSTRATIONS,
  InfoNotice,
  PrimaryButton,
  SegmentedTabs,
  SkeletonPage,
  SubPageHeader,
} from '../../components/CommonUI';
import { useSessionState } from '../../preferences/tabSessionState';
import { t, type Language } from '../../i18n/translations';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { COLORS } from '../../theme';
import {
  ChildVaccinesChart,
  CycleChart,
  DailyLogChart,
  GrowthChart,
  MedsChart,
  MoodChart,
  PregnancyChart,
  TimingChart,
  TreatmentsChart,
  UpcomingChart,
  VitalsChart,
  type InsightDetail,
} from './components/ChartCards';
import { DetailPage, detailTitle } from './components/DetailPages';
import { buildDoctorSummary } from './doctorSummary';
import { styles } from './styles';
import { usePhaseProfile } from '../../state/useActiveMode';
import { isModuleVisible } from '@shared/phaseProfile';

export function HealthInsightsScreen({ lang }: { lang: Language }) {
  // Remembered while moving around the app, like other page state
  const [range, setRange] = useSessionState<InsightsRange>('insights:range', '30');
  const { data, loading, error, reload } = useInsights(0, true, range);
  const { formatDate } = useDateTimePrefs();
  // A list behind one chart, shown as its own page; back returns to the charts
  const [{ detail }, { detail: setDetail }] = useFields(() => ({ detail: field<InsightDetail | null>(null) }));
  useEffect(() => {
    if (!detail) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setDetail(null);
      return true;
    });
    return () => sub.remove();
  }, [detail, setDetail]);
  // Her phase: Avg cycle on the Periods stages only; logged periods also in IVF / IUI; no cycle
  // card in pregnancy or child-only; children only with the Child module on
  const profile = usePhaseProfile();
  const showCycleStats = profile.middleView === 'periods';
  const showCycleCard = profile.middleView === 'periods' || profile.middleView === 'treatment';
  const showChildren = isModuleVisible(profile, 'children');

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
    if (!data.hasAnyData) return null;

    const open = (d: InsightDetail) => setDetail(d);
    return (
      <>
        <UpcomingChart lang={lang} data={data} onDetails={() => open('upcoming')} />
        {showCycleCard ? (
          <CycleChart lang={lang} data={data} showStats={showCycleStats} onDetails={() => open('cycle')} ask={<AskLink section="cycle" />} />
        ) : null}
        <PregnancyChart lang={lang} data={data} onDetails={() => open('pregnancy')} />
        <VitalsChart lang={lang} data={data} onDetails={() => open('vitals')} />
        <MedsChart lang={lang} data={data} onDetails={() => open('meds')} ask={<AskLink section="medicines" />} />
        <TimingChart lang={lang} data={data} />
        <DailyLogChart lang={lang} data={data} />
        <MoodChart lang={lang} data={data} />
        <TreatmentsChart lang={lang} data={data} onDetails={() => open('treatments')} />
        {showChildren ? (
          <ChildVaccinesChart lang={lang} data={data} onDetails={() => open('children')} ask={<AskLink section="children" />} />
        ) : null}
        {showChildren ? <GrowthChart lang={lang} data={data} /> : null}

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
      {data && error && <RequestState status="error" retry={reload} />}
      {!data && loading ? (
        // Chart cards in their places until the numbers arrive
        <SkeletonPage hero={144} cards={3} chart={140} />
      ) : (
        <FadeInView style={{ flex: 1 }}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <Card style={styles.heroCard}>
            <View style={[styles.heroRow, data?.hasAnyData && styles.heroDivider]}>
              <Image source={ILLUSTRATIONS.healthInsights} style={styles.heroIllus} resizeMode="cover" />
              <View style={{ flex: 1 }}>
                <Text accessibilityRole="header" style={styles.heroTitle}>{ai(lang, 'insightsTitle')}</Text>
                <Text style={styles.heroSubtitle}>{ai(lang, data && !data.hasAnyData ? 'emptyInsights' : 'insightsSub')}</Text>
              </View>
            </View>
            {data?.hasAnyData ? (
              <Text style={styles.rangeLabel}>{t(lang, 'insRangeLabel')}</Text>
            ) : null}
            {data?.hasAnyData ? (
              <SegmentedTabs
                scrollable
                centered
                value={range}
                onChange={(v) => setRange(v as InsightsRange)}
                options={[
                  { value: '7', label: ai(lang, 'range7') },
                  { value: '30', label: ai(lang, 'range30') },
                  { value: '90', label: ai(lang, 'range90') },
                  ...(data.pregnancyActive ? [{ value: 'pregnancy', label: ai(lang, 'rangePregnancy') }] : []),
                ]}
                style={{ marginTop: 6 }}
              />
            ) : null}
          </Card>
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
        </FadeInView>
      )}
      {detail && data ? (
        // Over the charts (not instead of them), so going back keeps the charts' scroll position
        <View style={[StyleSheet.absoluteFill, styles.shell]}>
          <SubPageHeader
            onBack={() => setDetail(null)}
            breadcrumbs={[{ label: t(lang, 'tab_insights'), onPress: () => setDetail(null) }, { label: detailTitle(lang, detail) }]}
          />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            <DetailPage lang={lang} data={data} detail={detail} showCycleStats={showCycleStats} />
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
