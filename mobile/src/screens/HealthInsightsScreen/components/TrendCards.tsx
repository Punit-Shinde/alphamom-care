import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ai } from '../../../ai/i18n';
import type { Insights } from '../../../ai/insights';
import { CountBars, Legend, LineChart, PercentBar, TargetBars } from '../../../components/ai/charts';
import { dayNumber, isoFromDay, shortDate } from '../../../components/ai/chartScale';
import { Card, PillBadge, SectionTitle, SegmentedTabs } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS, PALETTE } from '../../../theme';
import { styles } from '../styles';

/** Date readings as chart points at their real day. */
const byDay = (points: { date: string; value: number }[]) => points.map((p) => ({ x: dayNumber(p.date), y: p.value }));

/** x-axis helpers for charts over dates: full date in the readout, "12 Dec" under the axis. */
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

// 1. Weight, BP, sugar --------------------------------------------------------------------

export function VitalsCard({ lang, data }: { lang: Language; data: Insights }) {
  const { formatDate } = useDateTimePrefs();
  const dateAxis = useDateAxis(lang);
  const v = data.vitals;
  const g = v.pregnancyGain;
  return (
    <Card>
      <SectionTitle title={ai(lang, 'vitalsCardTitle')} />
      {!v.hasAny && !g ? <Text style={styles.muted}>{ai(lang, 'noVitals')}</Text> : null}

      {g ? (
        <View style={styles.block}>
          <View style={styles.rowBetween}>
            <Text style={styles.caption}>{ai(lang, 'pregGainTitle')}</Text>
            <PillBadge
              label={ai(lang, g.status === 'within' ? 'gainWithin' : g.status === 'below' ? 'gainBelow' : 'gainAbove')}
              tone={g.status === 'within' ? 'success' : 'warning'}
            />
          </View>
          <Text style={styles.small}>
            {ai(lang, 'gainDetail', { g: `${g.gainKg > 0 ? '+' : ''}${g.gainKg}`, w: g.week, lo: g.low, hi: g.high })}
          </Text>
          <LineChart
            series={[{ name: ai(lang, 'gainedWord'), color: COLORS.pinkDeep, points: g.points.map((p) => ({ x: p.day / 7, y: p.gain })) }]}
            band={{ name: ai(lang, 'expectedBand'), points: g.points.map((p) => ({ x: p.day / 7, low: p.low, high: p.high })) }}
            yUnit="kg"
            xKind="number"
            xTitle={ai(lang, 'axisPregWeek')}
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
        </View>
      ) : null}

      {v.weight.length > 0 ? (
        <View style={styles.block}>
          <View style={styles.rowBetween}>
            <Text style={styles.caption}>{ai(lang, 'weightKg')}</Text>
            <Text style={styles.medPct}>
              {ai(lang, 'latestWord')}: {v.weight[v.weight.length - 1].value}
            </Text>
          </View>
          <LineChart
            series={[{ name: ai(lang, 'weightWord'), color: COLORS.deepTeal, points: byDay(v.weight) }]}
            yUnit="kg"
            {...dateAxis}
          />
        </View>
      ) : null}

      {v.systolic.length > 0 ? (
        <View style={styles.block}>
          <View style={styles.rowBetween}>
            <Text style={styles.caption}>{ai(lang, 'bpLabel')}</Text>
            {v.latestBp ? (
              <Text style={styles.medPct}>
                {ai(lang, 'latestWord')}: {v.latestBp.sys}/{v.latestBp.dia}
              </Text>
            ) : null}
          </View>
          <LineChart
            series={[
              { name: ai(lang, 'systolic'), color: COLORS.pinkDeep, points: byDay(v.systolic) },
              { name: ai(lang, 'diastolic'), color: COLORS.deepTeal, points: byDay(v.diastolic) },
            ]}
            refLines={[
              { y: 140, color: PALETTE.error.main, label: ai(lang, 'highRef', { n: 140 }) },
              { y: 90, color: PALETTE.warning.main, label: ai(lang, 'highRef', { n: 90 }) },
            ]}
            yUnit="mmHg"
            decimals={0}
            {...dateAxis}
          />
          <Legend
            items={[
              { color: COLORS.pinkDeep, label: ai(lang, 'systolic') },
              { color: COLORS.deepTeal, label: ai(lang, 'diastolic') },
            ]}
          />
          <Text style={styles.small}>
            {v.highBpReadings === 1
              ? t(lang, 'insBpHighOne')
              : v.highBpReadings > 0
                ? ai(lang, 'bpHighN', { n: v.highBpReadings })
                : ai(lang, 'bpLineNote')}
          </Text>
        </View>
      ) : null}

      {v.sugar.length > 0 ? (
        <View style={styles.block}>
          <View style={styles.rowBetween}>
            <Text style={styles.caption}>{ai(lang, 'sugarLabel')}</Text>
            <Text style={styles.medPct}>
              {ai(lang, 'latestWord')}: {v.sugar[v.sugar.length - 1].value}
            </Text>
          </View>
          <LineChart
            series={[{ name: ai(lang, 'sugarWord'), color: PALETTE.warning.main, points: byDay(v.sugar) }]}
            yUnit="mg/dL"
            decimals={0}
            {...dateAxis}
          />
        </View>
      ) : null}
    </Card>
  );
}

// 2. Child growth ---------------------------------------------------------------------------

export function GrowthCard({ lang, data }: { lang: Language; data: Insights }) {
  const { formatDate } = useDateTimePrefs();
  if (data.growth.length === 0) return null;
  // x = age in months; the readout adds the date the reading was taken
  const growthChart = (points: { date: string; value: number; age: number | null }[], unit: string, name: string, color: string) => {
    const pts = points.filter((p) => p.age != null);
    return (
      <LineChart
        height={120}
        series={[{ name, color, points: pts.map((p) => ({ x: p.age as number, y: p.value })) }]}
        yUnit={unit}
        xKind="number"
        xTitle={ai(lang, 'axisAgeMonths')}
        formatX={(x) => {
          const p = pts.find((q) => q.age === x);
          const months = Math.round(x * 10) / 10;
          return `${months === 1 ? t(lang, 'insOneMonth') : ai(lang, 'ageMonthsLong', { n: months })}${p ? ` • ${formatDate(p.date)}` : ''}`;
        }}
        formatXTick={(x) => ai(lang, 'ageMonthsShort', { n: x })}
        hint={ai(lang, 'chartHint')}
      />
    );
  };
  return (
    <Card>
      <SectionTitle title={ai(lang, 'growthCardTitle')} />
      {data.growth.map((c) => (
        <View key={c.id} style={styles.block}>
          <Text style={styles.medName}>{c.name}</Text>
          {c.weight.length > 0 ? (
            <>
              <View style={styles.rowBetween}>
                <Text style={styles.caption}>{ai(lang, 'weightWord')} (kg)</Text>
                <Text style={styles.medPct}>{c.weight[c.weight.length - 1].value}</Text>
              </View>
              {growthChart(c.weight, 'kg', ai(lang, 'weightWord'), COLORS.deepTeal)}
            </>
          ) : null}
          {c.height.length > 0 ? (
            <>
              <View style={[styles.rowBetween, { marginTop: 10 }]}>
                <Text style={styles.caption}>{ai(lang, 'heightWord')} (cm)</Text>
                <Text style={styles.medPct}>{c.height[c.height.length - 1].value}</Text>
              </View>
              {growthChart(c.height, 'cm', ai(lang, 'heightWord'), COLORS.pinkDeep)}
            </>
          ) : null}
        </View>
      ))}
    </Card>
  );
}

// 3. Dose timing ------------------------------------------------------------------------------

export function DoseTimingCard({ lang, data }: { lang: Language; data: Insights }) {
  const d = data.doseTiming;
  if (!d.hasAny) return null;
  return (
    <Card>
      <SectionTitle title={ai(lang, 'timingCardTitle')} />
      {d.rows
        .filter((r) => r.total > 0)
        .map((r) => (
          <View key={r.slot} style={styles.medRow}>
            <View style={styles.rowBetween}>
              <Text style={styles.medName}>{ai(lang, `slot_${r.slot}`)}</Text>
              <Text style={styles.medPct}>{r.takenPercent ?? '—'}%</Text>
            </View>
            <PercentBar percent={r.takenPercent} emptyLabel={ai(lang, 'zeroDosesTaken')} />
            {r.missed + r.skipped > 0 ? (
              <Text style={styles.small}>
                {ai(lang, 'missed')} {r.missed} • {ai(lang, 'skipped')} {r.skipped}
              </Text>
            ) : null}
          </View>
        ))}
      <View style={styles.kvList}>
        {d.worstSlot ? (
          <Text style={styles.tipTxt}>{ai(lang, 'worstSlotTip', { slot: ai(lang, `slot_${d.worstSlot}`) })}</Text>
        ) : null}
        {/* "Usually on time" would contradict the missed-dose tip above, so it shows only when none are missed */}
        {d.medianDelayMin != null && (d.medianDelayMin > 10 || !d.worstSlot) ? (
          <Text style={styles.small}>
            {d.medianDelayMin <= 10 ? ai(lang, 'onTimeUsually') : ai(lang, 'medianDelay', { n: d.medianDelayMin })}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

// 4. Mood and symptoms --------------------------------------------------------------------------

export function MoodCard({ lang, data }: { lang: Language; data: Insights }) {
  const m = data.mood;
  if (m.moodTotal === 0 && m.symptoms.length === 0) return null;
  return (
    <Card>
      <SectionTitle title={ai(lang, 'moodCardTitle')} />
      <Text style={[styles.caption, { marginBottom: 8 }]}>{ai(lang, 'moodFromNotes')}</Text>
      {m.moods.length > 0 ? (
        <CountBars items={m.moods.map((x) => ({ label: t(lang, (`mood_${x.key}`) as any) || x.key, count: x.count }))} />
      ) : (
        <Text style={styles.muted}>{ai(lang, 'noMoods')}</Text>
      )}
      {m.symptoms.length > 0 ? (
        <View style={styles.block}>
          <Text style={[styles.caption, { marginBottom: 8 }]}>{m.cyclesCounted === 1 ? t(lang, 'insSymptomsOneCycle') : ai(lang, 'periodSymptomsTitle', { n: m.cyclesCounted })}</Text>
          <CountBars
            color={COLORS.pinkDeep}
            items={m.symptoms.map((x) => ({ label: t(lang, (`symp_${x.key}`) as any) || x.key, count: x.count }))}
          />
        </View>
      ) : null}
    </Card>
  );
}

// 5. IVF / IUI ----------------------------------------------------------------------------------

export function TreatmentsCard({ lang, data }: { lang: Language; data: Insights }) {
  const { formatDate } = useDateTimePrefs();
  if (data.treatments.length === 0) return null;
  return (
    <Card>
      <SectionTitle title={ai(lang, 'treatCardTitle')} />
      {data.treatments.map((c) => (
        <View key={`${c.kind}-${c.id}`} style={styles.apptRow}>
          <View style={styles.apptWhen}>
            <Text style={styles.apptWhenTxt}>{c.kind.toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.medName} numberOfLines={1}>
              {c.start ? formatDate(c.start) : '—'}
              {c.clinic ? ` • ${c.clinic}` : ''}
            </Text>
            {c.keyDate ? (
              <Text style={styles.small}>
                {ai(lang, c.kind === 'ivf' ? 'transferOn' : 'procedureOn')}: {formatDate(c.keyDate)}
              </Text>
            ) : null}
            <Text style={styles.small} numberOfLines={2}>
              {c.result
                ? `${ai(lang, 'resultWord')}: ${c.result}`
                : `${ai(lang, 'resultPending')}${c.resultDate ? ` • ${formatDate(c.resultDate)}` : ''}`}
            </Text>
          </View>
        </View>
      ))}
    </Card>
  );
}

// 6. Next 30 days ---------------------------------------------------------------------------------

const KIND_ICON = { appointment: 'calendar-outline', vaccine: 'shield-checkmark-outline', courseEnd: 'medkit-outline' } as const;

export function Next30Card({ lang, data }: { lang: Language; data: Insights }) {
  const { formatDate } = useDateTimePrefs();
  const [owner, setOwner] = useState('all');
  // Chips only for people who have something coming up: Mom, each child, Meds
  const owners = new Set(data.next30.map((it) => it.owner));
  const kids = new Map<string, string>();
  for (const it of data.next30) if (it.ownerName) kids.set(it.owner, it.ownerName);
  const chips = [
    ...(owners.has('mom') ? [{ value: 'mom', label: ai(lang, 'ownerMom') }] : []),
    ...[...kids].map(([value, label]) => ({ value, label })),
    ...(owners.has('meds') ? [{ value: 'meds', label: ai(lang, 'ownerMeds') }] : []),
  ];
  const active = owner !== 'all' && owners.has(owner) ? owner : 'all';
  const items = (active === 'all' ? data.next30 : data.next30.filter((it) => it.owner === active)).slice(0, 12);
  return (
    <Card>
      <SectionTitle title={ai(lang, 'next30Title')} />
      {chips.length > 1 ? (
        <SegmentedTabs
          scrollable
          value={active}
          onChange={setOwner}
          options={[{ value: 'all', label: ai(lang, 'ownerAll') }, ...chips]}
          style={{ marginBottom: 10 }}
        />
      ) : null}
      {items.length === 0 ? (
        <Text style={styles.muted}>{ai(lang, 'nothingNext30')}</Text>
      ) : (
        items.map((it, i) => (
          <View key={`${it.kind}-${it.date}-${i}`} style={styles.apptRow}>
            <View style={styles.apptWhen}>
              <Text style={styles.apptWhenTxt}>{formatDate(it.date)}</Text>
            </View>
            <Ionicons name={KIND_ICON[it.kind]} size={18} color={COLORS.deepTeal} />
            <View style={{ flex: 1 }}>
              <Text style={styles.medName} numberOfLines={1}>
                {it.kind === 'appointment' && it.title ? `Dr. ${it.title}` : it.title}
              </Text>
              <Text style={styles.small} numberOfLines={1}>
                {ai(lang, `kind_${it.kind}`)}
                {it.sub ? ` • ${it.sub}` : ''}
              </Text>
            </View>
          </View>
        ))
      )}
    </Card>
  );
}

// 7. Daily log (logged from the calendar; this card only shows the trends) --------------------------

export function DailyLogCard({ lang, data }: { lang: Language; data: Insights }) {
  const { formatDate } = useDateTimePrefs();
  const dateAxis = useDateAxis(lang);
  const d = data.dailyLog;
  const showKicks = data.pregnancyActive;
  const hasAny = d.sleep.length + d.water.length + (showKicks ? d.kicks.length : 0) > 0;

  const trend = (points: { date: string; value: number }[], color: string, avg: number | null, title: string, name: string) =>
    points.length > 0 ? (
      <View style={styles.block}>
        <View style={styles.rowBetween}>
          <Text style={styles.caption}>{title}</Text>
          {avg != null ? <Text style={styles.medPct}>{ai(lang, 'avgWord', { v: avg })}</Text> : null}
        </View>
        <LineChart height={110} series={[{ name, color, points: byDay(points) }]} yUnit="" decimals={0} {...dateAxis} />
      </View>
    ) : null;

  // Sleep and water: soft bars against the 8 h / 8 glass target instead of a jagged line
  const bars = (
    points: { date: string; value: number }[],
    color: string,
    avg: number | null,
    title: string,
    targetLabel: string,
    unit: string
  ) =>
    points.length > 0 ? (
      <View style={styles.block}>
        <View style={styles.rowBetween}>
          <Text style={styles.caption}>{title}</Text>
          {avg != null ? <Text style={styles.medPct}>{ai(lang, 'avgWord', { v: avg })}</Text> : null}
        </View>
        <TargetBars
          values={points.map((p) => p.value)}
          target={8}
          targetLabel={targetLabel}
          color={color}
          labels={points.length > 1 ? [formatDate(points[0].date), formatDate(points[points.length - 1].date)] : undefined}
          xTitle={ai(lang, 'axisLoggedDays')}
          describe={(i) => ai(lang, 'dayValue', { d: formatDate(points[i].date), v: `${points[i].value} ${unit}` })}
        />
      </View>
    ) : null;

  return (
    <Card>
      <SectionTitle title={ai(lang, 'dailyCardTitle')} subtitle={ai(lang, 'dailySub')} />
      {!hasAny ? <Text style={styles.muted}>{ai(lang, 'dailyEmpty')}</Text> : null}
      {bars(d.sleep, COLORS.deepTeal, d.avgSleep, ai(lang, 'sleepWord'), ai(lang, 'sleepTarget'), 'h')}
      {bars(d.water, PALETTE.info.main, d.avgWater, ai(lang, 'waterWord'), ai(lang, 'waterTarget'), '')}
      {showKicks ? trend(d.kicks, COLORS.pinkDeep, d.avgKicks, ai(lang, 'kicksWord'), ai(lang, 'kicksShort')) : null}
    </Card>
  );
}
