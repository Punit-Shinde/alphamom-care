import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { DayDoseCell } from '../../ai/tools/healthTools';
import { COLORS, FONT_FAMILY, PALETTE } from '../../theme';

/** Vertical bars with the value on top. Used for cycle lengths. */
export function BarSparkline({
  values,
  height = 56,
  color = COLORS.pinkDeep,
  showValues = true,
}: {
  values: number[];
  height?: number;
  color?: string;
  showValues?: boolean;
}) {
  if (values.length === 0) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  // Start bars a bit below the minimum so differences are visible.
  const floor = Math.max(0, min - (max - min || 4) * 1.2);
  return (
    <View style={[styles.sparkRow, { height: height + (showValues ? 16 : 0) }]} accessibilityElementsHidden>
      {values.map((v, i) => {
        const h = Math.max(4, ((v - floor) / (max - floor || 1)) * height);
        const last = i === values.length - 1;
        return (
          <View key={i} style={styles.sparkCol}>
            {showValues ? <Text style={styles.sparkVal}>{v}</Text> : null}
            <View style={{ height: h, width: '70%', borderRadius: 4, backgroundColor: color, opacity: last ? 1 : 0.45 }} />
          </View>
        );
      })}
    </View>
  );
}

/** Horizontal percentage bar. */
export function PercentBar({ percent, color }: { percent: number | null; color?: string }) {
  const p = Math.max(0, Math.min(100, percent ?? 0));
  const tone = color ?? (p >= 85 ? PALETTE.success.main : p >= 60 ? PALETTE.warning.main : PALETTE.error.main);
  return (
    <View style={styles.barTrack}>
      <View style={[styles.barFill, { width: `${p}%`, backgroundColor: tone }]} />
    </View>
  );
}

/** Stacked taken/skipped/missed bar. */
export function OutcomeBar({ taken, skipped, missed }: { taken: number; skipped: number; missed: number }) {
  const total = taken + skipped + missed;
  if (!total) return <View style={styles.barTrack} />;
  return (
    <View style={[styles.barTrack, { flexDirection: 'row' }]}>
      <View style={{ flex: taken, backgroundColor: PALETTE.success.main }} />
      <View style={{ flex: skipped, backgroundColor: PALETTE.warning.main }} />
      <View style={{ flex: missed, backgroundColor: PALETTE.error.main }} />
    </View>
  );
}

function cellColor(c: DayDoseCell) {
  const total = c.taken + c.skipped + c.missed;
  if (!total) return PALETTE.grey[200];
  const ratio = c.taken / total;
  if (ratio === 1) return PALETTE.success.main;
  if (ratio >= 0.75) return PALETTE.success.light;
  if (ratio >= 0.5) return PALETTE.warning.light;
  return PALETTE.error.light;
}

/** 4 rows x 7 days heatmap of dose outcomes, oldest top-left. */
export function DoseHeatmap({ cells }: { cells: DayDoseCell[] }) {
  const weeks: DayDoseCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return (
    <View style={{ gap: 4 }} accessibilityElementsHidden>
      {weeks.map((w, wi) => (
        <View key={wi} style={{ flexDirection: 'row', gap: 4 }}>
          {w.map((c) => (
            <View key={c.date} style={[styles.heatCell, { backgroundColor: cellColor(c) }]} />
          ))}
        </View>
      ))}
    </View>
  );
}

export function Legend({ items }: { items: Array<{ color: string; label: string }> }) {
  return (
    <View style={styles.legendRow}>
      {items.map((it) => (
        <View key={it.label} style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: it.color }]} />
          <Text style={styles.legendTxt}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  sparkRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  sparkCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  sparkVal: { fontFamily: FONT_FAMILY.bold, fontSize: 10, color: PALETTE.grey[700], marginBottom: 2 },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: PALETTE.grey[200], overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  heatCell: { flex: 1, aspectRatio: 1, borderRadius: 4, maxHeight: 30 },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 9, height: 9, borderRadius: 3 },
  legendTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: PALETTE.grey[700] },
});
