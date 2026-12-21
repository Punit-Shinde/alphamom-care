import React from 'react';
import { diffDays, getTodayIstDate } from '@shared/dateUtils';
import { View } from 'react-native';
import { ai } from '../../../ai/i18n';
import { LineChart, Legend } from '../../../components/ai/charts';
import { useLanguage } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS, PALETTE } from '../../../theme';

/**
 * The child's weight or height against the WHO median and ±2 SD lines, by age in months.
 * Touch or slide to read each measurement next to the WHO values at that age.
 */
export function WhoGrowthChart({
  mode,
  growthData,
  selectedChild,
}: {
  mode: 'weight' | 'height';
  growthData: any;
  selectedChild: any;
  chartWidth?: number;
  setChartWidth?: (w: number) => void;
}) {
  const lang = useLanguage();
  const { formatDate } = useDateTimePrefs();
  const ref: any[] = growthData?.whoReference || [];
  const recs: any[] = growthData?.records || [];
  if (!ref.length || !selectedChild) return null;

  const isGirl = selectedChild.gender === 'female';
  const getVal = (p: any, band: 'median' | 'm2' | 'p2'): number => {
    if (mode === 'weight') {
      if (band === 'median') return isGirl ? p.weightMedianGirls : p.weightMedianBoys;
      if (band === 'm2') return isGirl ? p.weightMinus2Girls : p.weightMinus2Boys;
      return isGirl ? p.weightPlus2Girls : p.weightPlus2Boys;
    }
    if (band === 'median') return isGirl ? p.heightMedianGirls : p.heightMedianBoys;
    if (band === 'm2') return isGirl ? p.heightMinus2Girls : p.heightMinus2Boys;
    return isGirl ? p.heightPlus2Girls : p.heightPlus2Boys;
  };

  const dobMs = new Date(`${selectedChild.dob}T00:00:00Z`).getTime();
  const child = recs
    .filter((r) => (mode === 'weight' ? r.weightKg : r.heightCm))
    .map((r) => ({
      x: Math.round(Math.max(0, (new Date(`${r.recordedDate}T00:00:00Z`).getTime() - dobMs) / (30.4375 * 86_400_000)) * 10) / 10,
      y: Number(mode === 'weight' ? r.weightKg : r.heightCm),
      date: String(r.recordedDate),
    }))
    .sort((a, b) => a.x - b.x);

  // Show the ages that matter: up to 6 months past the latest measurement (12 to 60 months)
  const ageNow = Math.max(0, diffDays(selectedChild.dob, getTodayIstDate()) / 30.4375);
  const lastAge = Math.max(ageNow, child.length ? child[child.length - 1].x : 0);
  const xMax = Math.min(60, Math.max(12, Math.ceil((lastAge + 6) / 6) * 6));
  const refIn = ref.filter((p) => p.month <= xMax).sort((a, b) => a.month - b.month);
  const line = (band: 'median' | 'm2' | 'p2') => refIn.map((p) => ({ x: p.month, y: getVal(p, band) }));

  const unit = mode === 'weight' ? 'kg' : 'cm';
  const name = mode === 'weight' ? ai(lang, 'weightWord') : ai(lang, 'heightWord');

  return (
    <View style={{ marginVertical: 10 }}>
      <LineChart
        height={190}
        series={[
          { name: ai(lang, 'whoPlus2'), color: COLORS.peachDeep, points: line('p2'), reference: true, dashed: true },
          { name: ai(lang, 'whoMedian'), color: PALETTE.grey[500], points: line('median'), reference: true },
          { name: ai(lang, 'whoMinus2'), color: COLORS.pinkDeep, points: line('m2'), reference: true, dashed: true },
          { name: `${selectedChild.name} (${name})`, color: COLORS.deepTeal, points: child.map(({ x, y }) => ({ x, y })) },
        ]}
        yUnit={unit}
        xKind="number"
        xDomain={[0, xMax]}
        xTitle={ai(lang, 'axisAgeMonths')}
        formatX={(x) => {
          const p = child.find((c) => c.x === x);
          return `${ai(lang, 'ageMonthsLong', { n: x })}${p ? ` • ${formatDate(p.date)}` : ''}`;
        }}
        formatXTick={(x) => ai(lang, 'ageMonthsShort', { n: x })}
        hint={ai(lang, 'chartHint')}
      />
      <Legend
        items={[
          { color: COLORS.deepTeal, label: selectedChild.name },
          { color: PALETTE.grey[500], label: ai(lang, 'whoMedian') },
          { color: COLORS.peachDeep, label: ai(lang, 'whoPlus2') },
          { color: COLORS.pinkDeep, label: ai(lang, 'whoMinus2') },
        ]}
      />
    </View>
  );
}
