import { useFields } from '../../../stores/useFields';
import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ai } from '../../../ai/i18n';
import type { Insights } from '../../../ai/insights';
import { PercentBar } from '../../../components/ai/charts';
import { Card, InfoNotice, PillBadge, PrimaryButton, SectionTitle, SegmentedTabs } from '../../../components/CommonUI';
import { isHighBloodPressure } from '@shared/vitals';
import { gestationalAgeOf, t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS } from '../../../theme';
import { styles } from '../styles';
import type { InsightDetail } from './ChartCards';
import { resultKind } from './ChartCards';
import { KV } from './KV';
import { openChildVaccines, openPregnancyTab } from '../openPages';

const KIND_ICON = { appointment: 'calendar-outline', vaccine: 'shield-checkmark-outline', courseEnd: 'medkit-outline' } as const;

/** Page title for each detail page (also the last breadcrumb). */
export function detailTitle(lang: Language, d: InsightDetail): string {
  const key = {
    upcoming: 'next30Title',
    cycle: 'cycleCardTitle',
    pregnancy: 'pregnancyCardTitle',
    vitals: 'vitalsCardTitle',
    meds: 'medsCardTitle',
    treatments: 'treatCardTitle',
    children: 'childrenCardTitle',
  } as const;
  return ai(lang, key[d]);
}

/** The lists behind each chart card, one page each. */
export function DetailPage({
  lang,
  data,
  detail,
  showCycleStats,
}: {
  lang: Language;
  data: Insights;
  detail: InsightDetail;
  showCycleStats: boolean;
}) {
  switch (detail) {
    case 'upcoming':
      return <UpcomingList lang={lang} data={data} />;
    case 'cycle':
      return <CycleDetail lang={lang} data={data} showStats={showCycleStats} />;
    case 'pregnancy':
      return <PregnancyDetail lang={lang} data={data} />;
    case 'vitals':
      return <VitalsDetail lang={lang} data={data} />;
    case 'meds':
      return <MedsDetail lang={lang} data={data} />;
    case 'treatments':
      return <TreatmentsDetail lang={lang} data={data} />;
    case 'children':
      return <ChildrenDetail lang={lang} data={data} />;
  }
}

function UpcomingList({ lang, data }: { lang: Language; data: Insights }) {
  const { formatDate } = useDateTimePrefs();
  const [{ owner }, { owner: setOwner }] = useFields(() => ({ owner: 'all' }));
  const owners = new Set(data.next30.map((it) => it.owner));
  const kids = new Map<string, string>();
  for (const it of data.next30) if (it.ownerName) kids.set(it.owner, it.ownerName);
  const chips = [
    ...(owners.has('mom') ? [{ value: 'mom', label: ai(lang, 'ownerMom') }] : []),
    ...[...kids].map(([value, label]) => ({ value, label })),
    ...(owners.has('meds') ? [{ value: 'meds', label: ai(lang, 'ownerMeds') }] : []),
  ];
  const active = owner !== 'all' && owners.has(owner) ? owner : 'all';
  const items = active === 'all' ? data.next30 : data.next30.filter((it) => it.owner === active);
  const visits = data.appointments.appointments;
  return (
    <>
    <Card>
      <SectionTitle title={ai(lang, 'next30Title')} subtitle={t(lang, 'upcomingInfoSub')} />
      {chips.length > 1 ? (
        <SegmentedTabs
          scrollable
          centered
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
              <Text style={styles.medName}>{it.kind === 'appointment' && it.title ? `Dr. ${it.title}` : it.title}</Text>
              <Text style={styles.small}>
                {ai(lang, `kind_${it.kind}`)}
                {it.sub ? ` • ${it.sub}` : ''}
              </Text>
            </View>
          </View>
        ))
      )}
    </Card>
    {/* Next visits, also those more than 30 days away */}
    {visits.length > 0 ? (
      <Card>
        <SectionTitle title={ai(lang, 'apptCardTitle')} subtitle={t(lang, 'appointmentsSub')} />
        {visits.map((a, i) => (
          <View key={i} style={styles.apptRow}>
            <View style={styles.apptWhen}>
              <Text style={styles.apptWhenTxt}>
                {a.daysFromToday === 0 ? ai(lang, 'today') : a.daysFromToday === 1 ? t(lang, 'insInOneDay') : ai(lang, 'inDays', { n: a.daysFromToday })}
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
        ))}
      </Card>
    ) : null}
    </>
  );
}

function CycleDetail({ lang, data, showStats }: { lang: Language; data: Insights; showStats: boolean }) {
  const { formatDate } = useDateTimePrefs();
  const c = data.cycle;
  const days = ai(lang, 'daysUnit');
  return (
    <Card>
      <SectionTitle title={ai(lang, 'cycleCardTitle')} subtitle={t(lang, 'cycleSummarySub')} />
      {c.cycleLengthDays && showStats ? (
        <View style={styles.statRow}>
          <View style={styles.stat}>
            <Text style={styles.statVal}>{`${c.cycleLengthDays.avg} ${days}`}</Text>
            <Text style={styles.statLbl}>{ai(lang, 'avgCycle')}</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statVal}>{`${c.cycleLengthDays.min} ${days}`}</Text>
            <Text style={styles.statLbl}>{ai(lang, 'shortest')}</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statVal}>{`${c.cycleLengthDays.max} ${days}`}</Text>
            <Text style={styles.statLbl}>{ai(lang, 'longest')}</Text>
          </View>
        </View>
      ) : null}
      <View style={styles.kvList}>
        {c.lastPeriodStart ? <KV k={ai(lang, 'lastPeriod')} v={formatDate(c.lastPeriodStart)} /> : null}
        {/* Paused during a pregnancy, IVF, Transfer and IUI */}
        {c.predictedNextStart && data.activeMode === 'period' ? <KV k={ai(lang, 'nextPeriodEst')} v={formatDate(c.predictedNextStart)} /> : null}
        {c.avgPeriodDurationDays ? <KV k={ai(lang, 'avgPeriodLength')} v={`${c.avgPeriodDurationDays} ${days}`} /> : null}
      </View>
      {data.cycleSeries.length > 0 ? (
        <View style={styles.block}>
          <SectionTitle title={ai(lang, 'cycleLengthTrend')} subtitle={t(lang, 'periodHistorySub')} />
          {[...data.cycleSeries].reverse().map((p) => (
            <KV key={p.start} k={formatDate(p.start)} v={`${p.length} ${days}`} />
          ))}
        </View>
      ) : null}
    </Card>
  );
}

function PregnancyDetail({ lang, data }: { lang: Language; data: Insights }) {
  const { formatDate } = useDateTimePrefs();
  const preg: any = data.pregnancy;
  if (!preg.hasActivePregnancy) return null;
  const pct = Math.max(0, Math.min(100, Math.round(((preg.gestationalWeek - 1) * 7 + preg.gestationalDay) / 2.8)));
  const bp = preg.latestVitals?.bloodPressure;
  return (
    <>
    <Card>
      <SectionTitle title={ai(lang, 'pregnancyCardTitle')} subtitle={gestationalAgeOf(lang, preg)} />
      <PercentBar percent={pct} />
      <Text style={styles.small}>{ai(lang, 'pregDoneOf40', { p: pct })}</Text>
      <View style={styles.kvList}>
        <KV k={ai(lang, 'trimester', { n: preg.trimester })} v="" />
        <KV k={preg.daysUntilDueDate === 1 ? t(lang, 'insDueInOne') : ai(lang, 'dueIn', { n: preg.daysUntilDueDate })} v={formatDate(preg.estimatedDueDate)} />
        {preg.weight ? <KV k={ai(lang, 'weightChange')} v={`${preg.weight.changeKg > 0 ? '+' : ''}${preg.weight.changeKg} kg`} /> : null}
        {bp ? (
          <KV
            k={`${ai(lang, 'latestBp')} (${formatDate(preg.latestVitals.date)})`}
            v={bp}
            flag={isHighBloodPressure(bp) ? t(lang, 'insBpHighTag') : undefined}
          />
        ) : null}
        <KV k={ai(lang, 'scansLogged')} v={String(preg.scansLogged)} />
        {preg.lastScan ? (
          <KV k={`${t(lang, 'insLastScan')}${preg.lastScan.type ? `: ${preg.lastScan.type}` : ''}`} v={formatDate(preg.lastScan.date)} />
        ) : null}
      </View>
    </Card>
    {/* The scans, kicks, vitals and visits behind these numbers live on the Pregnancy tab */}
    <PrimaryButton label={t(lang, 'insOpenPregnancy')} tone="outline" onPress={openPregnancyTab} />
    </>
  );
}

function VitalsDetail({ lang, data }: { lang: Language; data: Insights }) {
  const { formatDate } = useDateTimePrefs();
  const v = data.vitals;
  const section = (title: string, rows: { date: string; text: string; high?: boolean }[]) =>
    rows.length ? (
      <Card key={title}>
        <SectionTitle title={title} subtitle={t(lang, 'recentReadingsSub')} />
        {rows
          .slice(-30)
          .reverse()
          .map((r, i) => (
            <KV key={`${r.date}-${i}`} k={formatDate(r.date)} v={r.text} flag={r.high ? t(lang, 'insBpHighTag') : undefined} />
          ))}
      </Card>
    ) : null;
  const bp = v.systolic.map((s, i) => {
    // Pushed together for each reading, so the same index is the same reading
    const reading = `${s.value}/${v.diastolic[i]?.value ?? '—'}`;
    return { date: s.date, text: `${reading} mmHg`, high: isHighBloodPressure(reading) };
  });
  return (
    <>
      {v.highBpReadings > 0 ? (
        <InfoNotice
          tone="error"
          text={v.highBpReadings === 1 ? t(lang, 'insBpHighOne') : ai(lang, 'bpHighN', { n: v.highBpReadings })}
        />
      ) : null}
      {section(ai(lang, 'weightKg'), v.weight.map((p) => ({ date: p.date, text: `${p.value} kg` })))}
      {section(ai(lang, 'bpLabel'), bp)}
      {section(ai(lang, 'sugarLabel'), v.sugar.map((p) => ({ date: p.date, text: `${p.value} mg/dL` })))}
    </>
  );
}

function MedsDetail({ lang, data }: { lang: Language; data: Insights }) {
  const o = data.adherence30.overall;
  return (
    <>
      <Card>
        <SectionTitle title={ai(lang, 'medsCardTitle')} subtitle={t(lang, 'medHeaderSub')} />
        <View style={styles.statRow}>
          <View style={styles.stat}>
            <Text style={styles.statVal}>{o.adherencePercent == null ? '—' : `${o.adherencePercent}%`}</Text>
            <Text style={styles.statLbl}>{ai(lang, 'lastNDays', { n: data.rangeDays })}</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statVal}>
              {data.adherence7.overall.adherencePercent == null ? '—' : `${data.adherence7.overall.adherencePercent}%`}
            </Text>
            <Text style={styles.statLbl}>{ai(lang, 'last7')}</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statVal}>{String(o.missed)}</Text>
            <Text style={styles.statLbl}>{ai(lang, 'missed')}</Text>
          </View>
        </View>
        {data.doseTiming.medianDelayMin != null ? (
          <Text style={styles.small}>
            {data.doseTiming.medianDelayMin <= 10 ? ai(lang, 'onTimeUsually') : ai(lang, 'medianDelay', { n: data.doseTiming.medianDelayMin })}
          </Text>
        ) : null}
      </Card>
      <Card>
        <SectionTitle title={ai(lang, 'perMedicine')} subtitle={ai(lang, 'lastNDays', { n: data.rangeDays })} />
        {data.adherence30.medications.map((m) => (
          <View key={m.name} style={styles.medRow}>
            <View style={styles.rowBetween}>
              <Text style={styles.medName}>{m.name}</Text>
              <Text style={styles.medPct}>{m.adherencePercent ?? '—'}%</Text>
            </View>
            <PercentBar percent={m.adherencePercent} emptyLabel={ai(lang, 'zeroDosesTaken')} />
            <Text style={styles.small}>
              {ai(lang, 'taken')} {m.taken} • {ai(lang, 'skipped')} {m.skipped} • {ai(lang, 'missed')} {m.missed}
            </Text>
            {m.currentTakenStreak > 1 ? <Text style={[styles.small, styles.streakTxt]}>{ai(lang, 'streak', { n: m.currentTakenStreak })}</Text> : null}
          </View>
        ))}
      </Card>
    </>
  );
}

function TreatmentsDetail({ lang, data }: { lang: Language; data: Insights }) {
  const { formatDate } = useDateTimePrefs();
  const tone = { positive: 'success', negative: 'danger', pending: 'warning', other: 'info' } as const;
  const label = { positive: 'resultPositive', negative: 'resultNegative', pending: 'resultPending', other: 'resultOther' } as const;
  return (
    <Card>
      <SectionTitle title={ai(lang, 'treatCardTitle')} subtitle={t(lang, 'treatmentInfoSub')} />
      {data.treatments.map((c) => {
        const k = resultKind(c.result);
        return (
          <View key={`${c.kind}-${c.id}`} style={styles.apptRow}>
            <View style={styles.apptWhen}>
              <Text style={styles.apptWhenTxt}>{c.kind.toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.medName}>
                {c.start ? formatDate(c.start) : '—'}
                {c.clinic ? ` • ${c.clinic}` : ''}
              </Text>
              {c.keyDate ? (
                <Text style={styles.small}>
                  {ai(lang, c.kind === 'ivf' ? 'transferOn' : 'procedureOn')}: {formatDate(c.keyDate)}
                </Text>
              ) : null}
              {c.result && k === 'other' ? <Text style={styles.small}>{`${ai(lang, 'resultWord')}: ${c.result}`}</Text> : null}
              {!c.result && c.resultDate ? (
                <Text style={styles.small}>
                  {t(lang, c.kind === 'ivf' ? 'insIvfTestDate' : 'insIuiTestDate')}: {formatDate(c.resultDate)}
                </Text>
              ) : null}
            </View>
            <PillBadge label={ai(lang, label[k])} tone={tone[k]} />
          </View>
        );
      })}
    </Card>
  );
}

function ChildrenDetail({ lang, data }: { lang: Language; data: Insights }) {
  const { formatDate } = useDateTimePrefs();
  return (
    <>
      {data.children.children.map((c) => (
        <Card key={c.name}>
          <SectionTitle
            title={c.name}
            subtitle={ai(lang, 'childrenCardTitle')}
            right={
              <PillBadge
                label={c.vaccines.overdueCount ? ai(lang, 'overdueN', { n: c.vaccines.overdueCount }) : ai(lang, 'upToDate')}
                tone={c.vaccines.overdueCount ? 'danger' : 'success'}
              />
            }
          />
          <PercentBar percent={c.vaccines.completionPercent} />
          <View style={styles.kvList}>
            <KV k={ai(lang, 'vaccinesDoneLbl')} v={`${c.vaccines.given}`} />
            {c.vaccines.next ? <KV k={`${ai(lang, 'nextDue')}: ${c.vaccines.next.vaccine}`} v={formatDate(c.vaccines.next.dueDate)} /> : null}
            {c.vaccines.overdue.map((v) => (
              <KV key={v.vaccine} k={v.vaccine} v={formatDate(v.dueDate)} flag={t(lang, 'insOverdueTag')} />
            ))}
          </View>
          {/* Mark them given on the child's own vaccine list */}
          <PrimaryButton
            label={t(lang, 'insOpenVaccines')}
            tone={c.vaccines.overdueCount ? 'teal' : 'outline'}
            onPress={() => void openChildVaccines(c.name)}
            style={{ marginTop: 12 }}
          />
        </Card>
      ))}
    </>
  );
}
