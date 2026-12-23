import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ai } from '../../ai/i18n';
import { openCareChat, setAiState } from '../../ai/store';
import { useInsights } from '../../ai/useInsights';
import type { Language } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';
import { Card, IconLabel } from '../CommonUI';
import type { AppIconName } from '../../utils/appIcons';
import { DailyLogInline } from '../DailyLog';
import { BarSparkline, PercentBar } from './charts';

/**
 * Home summary: the stats that fit her stage (cycle on the Periods stages; daily-log averages
 * otherwise), 30-day adherence, and today's daily log to fill in right here.
 */
export function InsightsHomeCard({
  lang,
  refreshKey,
  showCycle = true,
  showKicks = false,
}: {
  lang: Language;
  refreshKey?: unknown;
  /** Avg cycle shows only on the Periods stages (period, trying naturally). */
  showCycle?: boolean;
  /** Baby kicks in the daily log: pregnancy only. */
  showKicks?: boolean;
}) {
  const { data, reload } = useInsights(refreshKey);
  const log = data?.dailyLog;
  const avgBox = (icon: AppIconName, label: string, avg: number | null | undefined, values: number[] | undefined) => (
    <View style={styles.statBox} key={label}>
      <IconLabel icon={icon} size={16} label={label} textStyle={styles.statLbl} />
      <Text style={styles.statVal}>{avg == null ? '—' : ai(lang, 'avgWord', { v: avg })}</Text>
      {values && values.length >= 2 ? <BarSparkline values={values.slice(-14)} height={26} showValues={false} /> : null}
    </View>
  );
  const cycleValues = (data?.cycleSeries ?? []).map((c) => c.length);
  const adherence = data?.adherence30.overall.adherencePercent ?? null;

  return (
    <Card>
      <View style={styles.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{ai(lang, 'insightsTitle')}</Text>
          <Text style={styles.sub}>{ai(lang, 'insightsSub')}</Text>
        </View>
        <TouchableOpacity
          onPress={() => openCareChat()}
          accessibilityRole="button"
          style={styles.askPill}
        >
          <Ionicons name="sparkles" size={14} color="#FFFFFF" />
          <Text style={styles.askTxt}>{ai(lang, 'askCareAi')}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.statsRow}>
        {showCycle ? (
          <View style={styles.statBox}>
            <IconLabel icon="period" size={16} label={ai(lang, 'avgCycle')} textStyle={styles.statLbl} />
            <Text style={styles.statVal}>
              {data?.cycle.cycleLengthDays ? `${Math.round(data.cycle.cycleLengthDays.avg)} ${ai(lang, 'daysUnit')}` : '—'}
            </Text>
            {cycleValues.length >= 2 ? <BarSparkline values={cycleValues} height={26} showValues={false} /> : null}
          </View>
        ) : (
          // No cycle to show: her daily log instead (water, sleep, and kicks in pregnancy)
          <>
            {avgBox('water', ai(lang, 'waterWord'), log?.avgWater, log?.water.map((p) => p.value))}
            {avgBox('sleep', ai(lang, 'sleepWord'), log?.avgSleep, log?.sleep.map((p) => p.value))}
            {showKicks ? avgBox('kicks', ai(lang, 'kicksWord'), log?.avgKicks, log?.kicks.map((p) => p.value)) : null}
          </>
        )}
        <View style={styles.statBox}>
          <IconLabel icon="medicine" size={16} label={`${ai(lang, 'medsCardTitle')} · ${ai(lang, 'last30')}`} textStyle={styles.statLbl} />
          <Text style={styles.statVal}>{adherence == null ? '—' : `${adherence}%`}</Text>
          {adherence != null ? <PercentBar percent={adherence} /> : null}
        </View>
      </View>

      <DailyLogInline lang={lang} showKicks={showKicks} onSaved={reload} />

      <TouchableOpacity
        onPress={() => setAiState({ insightsOpen: true })}
        accessibilityRole="button"
        style={styles.linkRow}
      >
        <Text style={styles.linkTxt}>{ai(lang, 'viewFullAnalytics')}</Text>
        <Ionicons name="chevron-forward" size={16} color={COLORS.deepTeal} />
      </TouchableOpacity>
    </Card>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontFamily: FONT_FAMILY.extraBold, fontSize: 16.5, color: COLORS.ink },
  sub: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: PALETTE.grey[700], marginTop: 2 },
  askPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.deepTeal,
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: RADII.pill,
  },
  askTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: '#FFFFFF' },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  statBox: {
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: COLORS.softAqua,
    borderRadius: RADII.sm,
    padding: 10,
    gap: 6,
  },
  statLbl: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: PALETTE.grey[700] },
  statVal: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.deepTeal },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 12,
    minHeight: 40,
    borderRadius: RADII.sm,
    borderWidth: 1.5,
    borderColor: COLORS.deepTeal,
  },
  linkTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 13.5, color: COLORS.deepTeal },
});
