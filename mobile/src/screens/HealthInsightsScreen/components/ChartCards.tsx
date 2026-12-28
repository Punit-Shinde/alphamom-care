import { useFields, field } from '../../../stores/useFields';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ai } from '../../../ai/i18n';
import type { Insights } from '../../../ai/insights';
import { CHART_COLORS, ColumnChart, DonutChart, HBarChart, RadialBars, SemiGauge } from '../../../components/ai/ChartKit';
import { DoseHeatmap, Legend, LineChart } from '../../../components/ai/charts';
import { dayNumber, isoFromDay, shortDate } from '../../../components/ai/chartScale';
import { Card, PillBadge, SegmentedTabs } from '../../../components/CommonUI';
import { gestationalAgeOf, t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS, PALETTE } from '../../../theme';
import { styles } from '../styles';

export type InsightDetail = 'upcoming' | 'cycle' | 'pregnancy' | 'vitals' | 'meds' | 'treatments' | 'children';

const STATUS = { taken: PALETTE.success.main, skipped: PALETTE.warning.main, missed: PALETTE.error.main };

/** Date readings as chart points at their real day. */
const byDay = (points: { date: string; value: number }[]) => points.map((p) => ({ x: dayNumber(p.date), y: p.value }));

function useDateAxis(lang: Language) {
  const { formatDate } = useDateTimePrefs();
  return {
    xKind: 'date' as const,
    xTitle: ai(lang, 'axisDate'),
    formatX: (x: number) => formatDate(isoFromDay(x)),
    formatXTick: (x: number) => shortDate(isoFromDay(x), lang),
    hint: ai(lang, 'chartHint'),
  };
}

/**
 * One card per topic. Header: title, then its actions (Ask Alphi, Details) on the right; a badge
 * and the card's own filter tabs under it, centred. Charts below, split by dividers.
 */
function ChartCard({
  title,
  subtitle,
  badge,
  ask,
  tabs,
  onDetails,
  lang,
  testID,
  children,
  range,
}: {
  title: string;
  subtitle: string;
  badge?: React.ReactNode;
  /** The card follows the page's 7 / 30 / 90 day filter: show which range it is drawn for */
  range?: Insights;
  /** "Ask Alphi" button for this topic */
  ask?: React.ReactNode;
  tabs?: React.ReactNode;
  onDetails?: () => void;
  lang: Language;
  testID?: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <View style={styles.cardHead}>
        <View style={styles.cardHeadRow}>
          <Text style={styles.cardTitle}>{title}</Text>
          <View style={styles.cardActions}>
            {ask}
            {onDetails ? (
              <Pressable onPress={onDetails} style={styles.detailsBtn} accessibilityRole="button" testID={testID ? `${testID}-details` : undefined}>
                <Ionicons name="list-outline" size={15} color={COLORS.deepTeal} />
                <Text style={styles.detailsBtnTxt}>{ai(lang, 'detailsShort')}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        {subtitle || badge || range ? (
          <View style={styles.cardSubRow}>
            {range ? (
              <PillBadge
                label={range.range === 'pregnancy' ? ai(lang, 'rangePregnancy') : ai(lang, 'lastNDays', { n: range.rangeDays })}
                tone="slate"
              />
            ) : null}
            {badge}
            {subtitle ? <Text style={styles.cardSub}>{subtitle}</Text> : null}
          </View>
        ) : null}
        {tabs ? <View style={{ marginTop: 10 }}>{tabs}</View> : null}
      </View>
      <View testID={testID}>{children}</View>
    </Card>
  );
}

/** A second (or third) chart in the same card, under a divider. */
function ChartSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.chartSection}>
      <Text style={[styles.caption, { marginBottom: 10 }]}>{title}</Text>
      {children}
    </View>
  );
}

/** Tabs inside a card when it holds more than one chart (weight / BP / sugar). */
function useChartTabs<K extends string>(keys: { value: K; label: string }[]) {
  const [{ tab }, { tab: setTab }] = useFields(() => ({ tab: field<K | null>(null) }));
  const active = keys.find((k) => k.value === tab)?.value ?? keys[0]?.value ?? null;
  const tabs =
    keys.length > 1 ? <SegmentedTabs wrap value={active ?? ''} onChange={(v) => setTab(v as K)} options={keys} /> : null;
  return { active, tabs };
}

// Coming up: stacked columns per week ----------------------------------------------------------

export function UpcomingChart({ lang, data, onDetails }: { lang: Language; data: Insights; onDetails: () => void }) {
  const start = dayNumber(data.today);
  const weeks = [0, 1, 2, 3, 4];
  const kinds = ['appointment', 'vaccine', 'courseEnd'] as const;
  const counts = kinds.map((k) =>
    weeks.map((w) => data.next30.filter((it) => it.kind === k && Math.floor((dayNumber(it.date) - start) / 7) === w).length)
  );
  const total = data.next30.length;
  return (
    <ChartCard lang={lang} title={ai(lang, 'next30Title')} subtitle={t(lang, 'upcomingInfoSub')} badge={<PillBadge label={`${total} ${ai(lang, 'itemsWord')}`} tone="info" />} onDetails={onDetails} testID="ins-upcoming">
      {total === 0 ? (
        <Text style={styles.muted}>{ai(lang, 'nothingNext30')}</Text>
      ) : (
        <>
          <ColumnChart
            stacked
            categories={weeks.map((w) => shortDate(isoFromDay(start + w * 7), lang))}
            series={kinds.map((k, i) => ({ name: ai(lang, `kind_${k}`), color: CHART_COLORS[i], values: counts[i] }))}
            describe={(w) => ai(lang, 'weekOf', { d: shortDate(isoFromDay(start + w * 7), lang) })}
          />
          <Legend items={kinds.map((k, i) => ({ color: CHART_COLORS[i], label: ai(lang, `kind_${k}`) }))} />
        </>
      )}
    </ChartCard>
  );
}

// Cycle lengths: columns with the average line --------------------------------------------------

export function CycleChart({
  lang,
  data,
  showStats,
  onDetails,
  ask,
}: {
  lang: Language;
  data: Insights;
  showStats: boolean;
  onDetails: () => void;
  ask?: React.ReactNode;
}) {
  const { formatDate } = useDateTimePrefs();
  const c = data.cycle;
  const series = data.cycleSeries;
  return (
    <ChartCard
      lang={lang}
      title={ai(lang, 'cycleCardTitle')} subtitle={t(lang, 'cycleSummarySub')}
      ask={ask}
      badge={
        showStats && c.cycleLengthDays ? (
          <PillBadge label={ai(lang, c.regularity === 'regular' ? 'regular' : 'irregular')} tone={c.regularity === 'regular' ? 'success' : 'warning'} />
        ) : undefined
      }
      onDetails={onDetails}
      testID="ins-cycle"
    >
      {showStats && c.cycleLengthDays && series.length > 0 ? (
        <ColumnChart
          categories={series.map((p) => shortDate(p.start, lang))}
          series={[{ name: ai(lang, 'cyclesWord'), color: CHART_COLORS[3], values: series.map((p) => p.length) }]}
          refLine={{ y: c.cycleLengthDays.avg, label: ai(lang, 'avgWord', { v: `${c.cycleLengthDays.avg} ${ai(lang, 'daysUnit')}` }) }}
          yUnit={ai(lang, 'daysUnit')}
          describe={(i) => formatDate(series[i].start)}
        />
      ) : (
        <Text style={styles.muted}>{ai(lang, 'notEnoughCycles')}</Text>
      )}
    </ChartCard>
  );
}

// Pregnancy: half gauge ------------------------------------------------------------------------

export function PregnancyChart({ lang, data, onDetails }: { lang: Language; data: Insights; onDetails: () => void }) {
  const preg: any = data.pregnancy;
  if (!preg.hasActivePregnancy) return null;
  const pct = Math.max(0, Math.min(100, Math.round(((preg.gestationalWeek - 1) * 7 + preg.gestationalDay) / 2.8)));
  return (
    <ChartCard
      lang={lang}
      title={ai(lang, 'pregnancyCardTitle')} subtitle={t(lang, 'activatePregSub')}
      badge={<PillBadge label={ai(lang, 'trimester', { n: preg.trimester })} tone="pink" />}
      onDetails={onDetails}
      testID="ins-pregnancy"
    >
      <SemiGauge percent={pct} color={COLORS.pinkDeep} value={gestationalAgeOf(lang, preg)} sub={ai(lang, 'pregDoneOf40', { p: pct })} />
    </ChartCard>
  );
}

// Weight, BP, sugar: one line chart at a time ----------------------------------------------------

export function VitalsChart({ lang, data, onDetails }: { lang: Language; data: Insights; onDetails: () => void }) {
  const { formatDate } = useDateTimePrefs();
  const dateAxis = useDateAxis(lang);
  const v = data.vitals;
  const g = v.pregnancyGain;
  const keys = [
    ...(g ? [{ value: 'gain' as const, label: ai(lang, 'pregGainTitle') }] : []),
    ...(v.weight.length ? [{ value: 'weight' as const, label: ai(lang, 'weightWord') }] : []),
    ...(v.systolic.length ? [{ value: 'bp' as const, label: ai(lang, 'bpLabel') }] : []),
    ...(v.sugar.length ? [{ value: 'sugar' as const, label: ai(lang, 'sugarWord') }] : []),
  ];
  const { active, tabs } = useChartTabs(keys);
  return (
    <ChartCard lang={lang} title={ai(lang, 'vitalsCardTitle')} subtitle={t(lang, 'vitalsInfoSub')} range={data} tabs={tabs} onDetails={keys.length ? onDetails : undefined} testID="ins-vitals">
      {!active ? <Text style={styles.muted}>{ai(lang, 'noVitals')}</Text> : null}
      {active === 'gain' && g ? (
        <>
          <LineChart
            series={[{ name: ai(lang, 'gainedWord'), color: COLORS.pinkDeep, area: true, points: g.points.map((p) => ({ x: p.day / 7, y: p.gain })) }]}
            band={{ name: ai(lang, 'expectedBand'), points: g.points.map((p) => ({ x: p.day / 7, low: p.low, high: p.high })) }}
            yUnit="kg"
            xKind="number"
            xTitle={ai(lang, 'axisPregWeek')}
            height={170}
            formatX={(x) => {
              const p = g.points.find((q) => q.day / 7 === x);
              return `${ai(lang, 'weekN', { n: Math.floor(x) + 1 })}${p ? ` • ${formatDate(p.date)}` : ''}`;
            }}
            formatXTick={(x) => ai(lang, 'weekN', { n: Math.round(x) + 1 })}
            hint={ai(lang, 'chartHint')}
          />
          <Legend
            items={[
              { color: COLORS.pinkDeep, label: ai(lang, 'pregGainTitle') },
              { color: PALETTE.success.lighter, label: ai(lang, 'expectedBand') },
            ]}
          />
        </>
      ) : null}
      {active === 'weight' ? (
        <LineChart height={170} series={[{ name: ai(lang, 'weightWord'), color: CHART_COLORS[0], area: true, points: byDay(v.weight) }]} yUnit="kg" {...dateAxis} />
      ) : null}
      {active === 'bp' ? (
        <>
          <LineChart
            height={170}
            series={[
              { name: ai(lang, 'systolic'), color: CHART_COLORS[3], points: byDay(v.systolic) },
              { name: ai(lang, 'diastolic'), color: CHART_COLORS[0], points: byDay(v.diastolic) },
            ]}
            refLines={[
              { y: 140, color: PALETTE.error.dark, label: ai(lang, 'highRef', { n: 140 }) },
              { y: 90, color: PALETTE.warning.dark, label: ai(lang, 'highRef', { n: 90 }) },
            ]}
            yUnit="mmHg"
            decimals={0}
            {...dateAxis}
          />
          <Legend
            items={[
              { color: CHART_COLORS[3], label: ai(lang, 'systolic') },
              { color: CHART_COLORS[0], label: ai(lang, 'diastolic') },
            ]}
          />
        </>
      ) : null}
      {active === 'sugar' ? (
        <LineChart
          height={170}
          series={[{ name: ai(lang, 'sugarWord'), color: CHART_COLORS[1], area: true, points: byDay(v.sugar) }]}
          yUnit="mg/dL"
          decimals={0}
          {...dateAxis}
        />
      ) : null}
    </ChartCard>
  );
}

// Medicines: donut of outcomes, bars per medicine, 4-week heatmap --------------------------------

export function MedsChart({
  lang,
  data,
  onDetails,
  ask,
}: {
  lang: Language;
  data: Insights;
  onDetails: () => void;
  ask?: React.ReactNode;
}) {
  const { formatDate } = useDateTimePrefs();
  const o = data.adherence30.overall;
  const meds = [...data.adherence30.medications]
    .sort((a, b) => (a.adherencePercent ?? 101) - (b.adherencePercent ?? 101))
    .slice(0, 5);
  return (
    <ChartCard
      lang={lang}
      title={ai(lang, 'medsCardTitle')}
      subtitle={t(lang, 'insMedsSub')}
      range={data}
      ask={ask}
      onDetails={o.adherencePercent == null ? undefined : onDetails}
      testID="ins-meds"
    >
      {o.adherencePercent == null ? (
        <Text style={styles.muted}>{ai(lang, 'noDoses')}</Text>
      ) : (
        <>
          <DonutChart
            slices={[
              { label: ai(lang, 'taken'), value: o.taken, color: STATUS.taken },
              { label: ai(lang, 'skipped'), value: o.skipped, color: STATUS.skipped },
              { label: ai(lang, 'missed'), value: o.missed, color: STATUS.missed },
            ]}
            centerLabel={ai(lang, 'dosesTakenLbl')}
            centerValue={`${o.adherencePercent}%`}
          />
          {meds.length > 1 ? (
            <ChartSection title={ai(lang, 'perMedicine')}>
              <HBarChart
                max={100}
                items={meds.map((m) => ({ label: m.name, value: m.adherencePercent }))}
                format={(v) => `${v}%`}
              />
            </ChartSection>
          ) : null}
          <ChartSection
            title={
              data.doseGrid.length
                ? `${ai(lang, 'heatmapTitle')} • ${shortDate(data.doseGrid[0].date, lang)} – ${shortDate(data.doseGrid[data.doseGrid.length - 1].date, lang)}`
                : ai(lang, 'heatmapTitle')
            }
          >
            <DoseHeatmap
              cells={data.doseGrid}
              lang={lang}
              describe={(c) =>
                c.taken + c.skipped + c.missed === 0
                  ? `${formatDate(c.date)}: ${t(lang, 'insHeatNone')}`
                  : `${formatDate(c.date)}: ${ai(lang, 'taken')} ${c.taken} • ${ai(lang, 'skipped')} ${c.skipped} • ${ai(lang, 'missed')} ${c.missed}`
              }
            />
            <Legend
              items={[
                { color: PALETTE.success.main, label: t(lang, 'insHeatAll') },
                { color: PALETTE.warning.light, label: t(lang, 'insHeatSome') },
                { color: PALETTE.error.light, label: t(lang, 'insHeatMost') },
                { color: PALETTE.grey[300], label: t(lang, 'insHeatNone') },
              ]}
            />
          </ChartSection>
        </>
      )}
    </ChartCard>
  );
}

// Dose timing: stacked columns by time of day -------------------------------------------------

export function TimingChart({ lang, data }: { lang: Language; data: Insights }) {
  const d = data.doseTiming;
  if (!d.hasAny) return null;
  const rows = d.rows.filter((r) => r.total > 0);
  return (
    <ChartCard lang={lang} title={ai(lang, 'timingCardTitle')} subtitle={t(lang, 'timingInfoSub')} range={data} testID="ins-timing">
      <ColumnChart
        stacked
        categories={rows.map((r) => ai(lang, `slot_${r.slot}`))}
        series={[
          { name: ai(lang, 'taken'), color: STATUS.taken, values: rows.map((r) => r.taken) },
          { name: ai(lang, 'skipped'), color: STATUS.skipped, values: rows.map((r) => r.skipped) },
          { name: ai(lang, 'missed'), color: STATUS.missed, values: rows.map((r) => r.missed) },
        ]}
        describe={(i) => `${ai(lang, `slot_${rows[i].slot}`)} • ${rows[i].takenPercent ?? '—'}% ${ai(lang, 'taken')}`}
      />
      <Legend
        items={[
          { color: STATUS.taken, label: ai(lang, 'taken') },
          { color: STATUS.skipped, label: ai(lang, 'skipped') },
          { color: STATUS.missed, label: ai(lang, 'missed') },
        ]}
      />
      {d.worstSlot ? <Text style={[styles.tipTxt, { marginTop: 10 }]}>{ai(lang, 'worstSlotTip', { slot: ai(lang, `slot_${d.worstSlot}`) })}</Text> : null}
    </ChartCard>
  );
}

// Daily log: sleep and water columns against the target, kicks as a line ---------------------------

export function DailyLogChart({ lang, data }: { lang: Language; data: Insights }) {
  const { formatDate } = useDateTimePrefs();
  const dateAxis = useDateAxis(lang);
  const d = data.dailyLog;
  const showKicks = data.pregnancyActive;
  const keys = [
    ...(d.sleep.length ? [{ value: 'sleep' as const, label: ai(lang, 'sleepWord') }] : []),
    ...(d.water.length ? [{ value: 'water' as const, label: ai(lang, 'waterWord') }] : []),
    ...(showKicks && d.kicks.length ? [{ value: 'kicks' as const, label: ai(lang, 'kicksWord') }] : []),
  ];
  const { active, tabs } = useChartTabs(keys);
  const cols = (points: { date: string; value: number }[], color: string, target: string, unit: string) => {
    const last = points.slice(-14);
    return (
      <ColumnChart
        categories={last.map((p) => shortDate(p.date, lang))}
        series={[{ name: '', color, values: last.map((p) => p.value) }]}
        refLine={{ y: 8, label: target }}
        yUnit={unit}
        // Half hours of sleep stay as logged (6.5 h, not 7 h)
        decimals={1}
        describe={(i) => formatDate(last[i].date)}
      />
    );
  };
  const avg = active === 'sleep' ? d.avgSleep : active === 'water' ? d.avgWater : d.avgKicks;
  return (
    <ChartCard
      lang={lang}
      title={ai(lang, 'dailyCardTitle')} subtitle={ai(lang, 'dailySub')}
      range={data}
      badge={avg != null && active ? <PillBadge label={ai(lang, 'avgWord', { v: avg })} tone="info" /> : undefined}
      tabs={tabs}
      testID="ins-daily"
    >
      {!active ? <Text style={styles.muted}>{ai(lang, 'dailyEmpty')}</Text> : null}
      {active === 'sleep' ? cols(d.sleep, CHART_COLORS[2], ai(lang, 'sleepTarget'), 'h') : null}
      {active === 'water' ? cols(d.water, CHART_COLORS[0], ai(lang, 'waterTarget'), '') : null}
      {active === 'kicks' ? (
        <LineChart height={160} series={[{ name: ai(lang, 'kicksShort'), color: CHART_COLORS[3], area: true, points: byDay(d.kicks) }]} yUnit="" decimals={0} {...dateAxis} />
      ) : null}
    </ChartCard>
  );
}

// Mood donut and period symptoms bars ------------------------------------------------------------

export function MoodChart({ lang, data }: { lang: Language; data: Insights }) {
  const m = data.mood;
  if (m.moodTotal === 0 && m.symptoms.length === 0) return null;
  // Top 3 moods keep their own colour; the rest fold into "Other" (never a 5th hue)
  const sorted = [...m.moods].sort((a, b) => b.count - a.count);
  const top = sorted.slice(0, 3);
  const rest = sorted.slice(3).reduce((a, x) => a + x.count, 0);
  const slices = [
    ...top.map((x, i) => ({ label: t(lang, `mood_${x.key}` as any) || x.key, value: x.count, color: CHART_COLORS[i] })),
    ...(rest ? [{ label: ai(lang, 'resultOther'), value: rest, color: PALETTE.grey[500] }] : []),
  ];
  return (
    <ChartCard lang={lang} title={ai(lang, 'moodCardTitle')} subtitle={ai(lang, 'moodFromNotes')} range={data} testID="ins-mood">
      {slices.length ? (
        <DonutChart slices={slices} centerLabel={ai(lang, 'notesWord')} centerValue={String(m.moodTotal)} />
      ) : (
        <Text style={styles.muted}>{ai(lang, 'noMoods')}</Text>
      )}
      {m.symptoms.length > 0 ? (
        <ChartSection title={m.cyclesCounted === 1 ? t(lang, 'insSymptomsOneCycle') : ai(lang, 'periodSymptomsTitle', { n: m.cyclesCounted })}>
          <HBarChart color={CHART_COLORS[3]} items={m.symptoms.map((x) => ({ label: t(lang, `symp_${x.key}` as any) || x.key, value: x.count }))} />
        </ChartSection>
      ) : null}
    </ChartCard>
  );
}

// IVF / IUI results donut --------------------------------------------------------------------------

export function resultKind(result: string): 'positive' | 'negative' | 'pending' | 'other' {
  const r = result.trim().toLowerCase();
  if (!r) return 'pending';
  if (/pos|पॉज़|पॉझ/.test(r)) return 'positive';
  if (/neg|नेग|निग/.test(r)) return 'negative';
  return 'other';
}

export function TreatmentsChart({ lang, data, onDetails }: { lang: Language; data: Insights; onDetails: () => void }) {
  if (data.treatments.length === 0) return null;
  const count = (k: ReturnType<typeof resultKind>) => data.treatments.filter((c) => resultKind(c.result) === k).length;
  return (
    <ChartCard lang={lang} title={ai(lang, 'treatCardTitle')} subtitle={t(lang, 'treatmentInfoSub')} onDetails={onDetails} testID="ins-treatments">
      <DonutChart
        slices={[
          { label: ai(lang, 'resultPositive'), value: count('positive'), color: CHART_COLORS[0] },
          { label: ai(lang, 'resultNegative'), value: count('negative'), color: CHART_COLORS[3] },
          { label: ai(lang, 'resultPending'), value: count('pending'), color: CHART_COLORS[1] },
          { label: ai(lang, 'resultOther'), value: count('other'), color: PALETTE.grey[500] },
        ]}
        centerLabel={ai(lang, 'cyclesWord')}
        centerValue={String(data.treatments.length)}
      />
    </ChartCard>
  );
}

// Child vaccines: one ring per child -----------------------------------------------------------------

export function ChildVaccinesChart({
  lang,
  data,
  onDetails,
  ask,
}: {
  lang: Language;
  data: Insights;
  onDetails: () => void;
  ask?: React.ReactNode;
}) {
  const kids = data.children.children.slice(0, 4);
  if (data.children.childCount === 0) return null;
  const overdue = data.children.children.reduce((a, c) => a + c.vaccines.overdueCount, 0);
  const withPct = kids.filter((c) => c.vaccines.completionPercent != null);
  const avg = withPct.length ? Math.round(withPct.reduce((a, c) => a + (c.vaccines.completionPercent ?? 0), 0) / withPct.length) : null;
  return (
    <ChartCard
      lang={lang}
      title={ai(lang, 'childrenCardTitle')} subtitle={t(lang, 'childVaccinesSub')}
      ask={ask}
      badge={<PillBadge label={overdue ? ai(lang, 'overdueN', { n: overdue }) : ai(lang, 'upToDate')} tone={overdue ? 'danger' : 'success'} />}
      onDetails={onDetails}
      testID="ins-children"
    >
      <RadialBars
        rings={kids.map((c, i) => ({ label: c.name, percent: c.vaccines.completionPercent ?? 0, color: CHART_COLORS[i] }))}
        centerLabel={ai(lang, 'vaccinesDoneLbl')}
        centerValue={avg == null ? '—' : `${avg}%`}
      />
    </ChartCard>
  );
}

// Child growth: one child and one measure at a time ----------------------------------------------------

export function GrowthChart({ lang, data }: { lang: Language; data: Insights }) {
  const { formatDate } = useDateTimePrefs();
  const kids = data.growth.filter((c) => c.weight.length + c.height.length > 0);
  const kidTabs = useChartTabs(kids.map((c) => ({ value: c.id, label: c.name })));
  const kid = kids.find((c) => c.id === kidTabs.active) ?? kids[0];
  const measures = useChartTabs([
    ...(kid?.weight.length ? [{ value: 'weight' as const, label: `${ai(lang, 'weightWord')} (kg)` }] : []),
    ...(kid?.height.length ? [{ value: 'height' as const, label: `${ai(lang, 'heightWord')} (cm)` }] : []),
  ]);
  if (!kid) return null;
  const points = (measures.active === 'height' ? kid.height : kid.weight).filter((p) => p.age != null);
  const unit = measures.active === 'height' ? 'cm' : 'kg';
  return (
    <ChartCard
      lang={lang}
      title={ai(lang, 'growthCardTitle')} subtitle={t(lang, 'growthShortSub')}
      tabs={
        kidTabs.tabs || measures.tabs ? (
          <View style={{ gap: 8 }}>
            {kidTabs.tabs}
            {measures.tabs}
          </View>
        ) : undefined
      }
      testID="ins-growth"
    >
      <LineChart
        height={160}
        series={[
          {
            name: measures.active === 'height' ? ai(lang, 'heightWord') : ai(lang, 'weightWord'),
            color: measures.active === 'height' ? CHART_COLORS[3] : CHART_COLORS[0],
            area: true,
            points: points.map((p) => ({ x: p.age as number, y: p.value })),
          },
        ]}
        yUnit={unit}
        xKind="number"
        xTitle={ai(lang, 'axisAgeMonths')}
        formatX={(x) => {
          const p = points.find((q) => q.age === x);
          const months = Math.round(x * 10) / 10;
          return `${months === 1 ? t(lang, 'insOneMonth') : ai(lang, 'ageMonthsLong', { n: months })}${p ? ` • ${formatDate(p.date)}` : ''}`;
        }}
        formatXTick={(x) => ai(lang, 'ageMonthsShort', { n: x })}
        hint={ai(lang, 'chartHint')}
      />
    </ChartCard>
  );
}
