import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Polygon } from 'react-native-svg';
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

/** Horizontal percentage bar. An empty bar can say why it is empty ("0 doses taken"). */
export function PercentBar({ percent, color, emptyLabel }: { percent: number | null; color?: string; emptyLabel?: string }) {
  const p = Math.max(0, Math.min(100, percent ?? 0));
  const tone = color ?? (p >= 85 ? PALETTE.success.main : p >= 60 ? PALETTE.warning.main : PALETTE.error.main);
  if (percent === 0 && emptyLabel) {
    return (
      <View style={styles.emptyTrack}>
        <Text style={styles.emptyTrackTxt}>{emptyLabel}</Text>
      </View>
    );
  }
  return (
    <View style={styles.barTrack}>
      <View style={[styles.barFill, { width: `${p}%`, backgroundColor: tone }]} />
    </View>
  );
}

/**
 * Soft daily bars against a dashed target line (sleep 8 h, water 8 glasses). Bars that reach the
 * target are full colour, the rest lighter, so short days stand out without a jagged line.
 */
export function TargetBars({
  values,
  target,
  targetLabel,
  color = COLORS.deepTeal,
  height = 72,
  labels,
}: {
  values: number[];
  target: number;
  targetLabel: string;
  color?: string;
  height?: number;
  labels?: [string, string];
}) {
  if (values.length === 0) return null;
  const top = Math.max(target * 1.2, ...values);
  const targetY = (target / top) * height;
  return (
    <View accessibilityElementsHidden>
      <View style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap: 3 }}>
        {values.map((v, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: Math.max(2, (v / top) * height),
              borderTopLeftRadius: 3,
              borderTopRightRadius: 3,
              backgroundColor: color,
              opacity: v >= target ? 0.9 : 0.4,
            }}
          />
        ))}
        <View style={[styles.targetLine, { bottom: targetY }]} />
        <Text style={[styles.targetTxt, { bottom: targetY + 2 }]}>{targetLabel}</Text>
      </View>
      {labels ? (
        <View style={styles.axisRow}>
          <Text style={styles.axisTxt}>{labels[0]}</Text>
          <Text style={styles.axisTxt}>{labels[1]}</Text>
        </View>
      ) : null}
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

/**
 * Small line chart for trends (weight, BP, sugar, growth, sleep). Several series share one scale.
 * `band` shades an expected range under the lines; `refLines` draws dashed limits (e.g. BP 140).
 */
export function LineChart({
  series,
  band,
  refLines = [],
  height = 120,
  labels,
}: {
  series: { values: number[]; color: string }[];
  band?: { low: number[]; high: number[]; color?: string };
  refLines?: { y: number; color: string }[];
  height?: number;
  /** First and last x labels, shown under the chart. */
  labels?: [string, string];
}) {
  const [width, setWidth] = useState(0);
  const count = Math.max(0, ...series.map((s) => s.values.length), band ? band.low.length : 0);
  if (count === 0) return null;
  const all = [
    ...series.flatMap((s) => s.values),
    ...(band ? [...band.low, ...band.high] : []),
    ...refLines.map((r) => r.y),
  ].filter((v) => Number.isFinite(v));
  let min = Math.min(...all);
  let max = Math.max(...all);
  if (max === min) {
    max += 1;
    min -= 1;
  }
  const pad = (max - min) * 0.12;
  min -= pad;
  max += pad;
  const padX = 8;
  const x = (i: number) => (count === 1 ? width / 2 : padX + (i / (count - 1)) * (width - padX * 2));
  const y = (v: number) => height - ((v - min) / (max - min)) * height;

  return (
    <View accessibilityElementsHidden>
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={height}>
            {band && band.low.length > 1 ? (
              <Polygon
                points={[
                  ...band.high.map((v, i) => `${x(i)},${y(v)}`),
                  ...band.low.map((v, i) => `${x(i)},${y(v)}`).reverse(),
                ].join(' ')}
                fill={band.color ?? PALETTE.success.lighter}
                opacity={0.6}
              />
            ) : null}
            {refLines.map((r) => (
              <Line key={r.y} x1={0} x2={width} y1={y(r.y)} y2={y(r.y)} stroke={r.color} strokeWidth={1} strokeDasharray="4 4" />
            ))}
            {series.map((s, si) => {
              const d = s.values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(v)}`).join(' ');
              return (
                <React.Fragment key={si}>
                  {s.values.length > 1 ? <Path d={d} stroke={s.color} strokeWidth={2} fill="none" /> : null}
                  {s.values.map((v, i) => (
                    <Circle key={i} cx={x(i)} cy={y(v)} r={i === s.values.length - 1 ? 4 : 2.5} fill={s.color} />
                  ))}
                </React.Fragment>
              );
            })}
          </Svg>
        ) : null}
      </View>
      {labels ? (
        <View style={styles.axisRow}>
          <Text style={styles.axisTxt}>{labels[0]}</Text>
          <Text style={styles.axisTxt}>{labels[1]}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Horizontal count bars with a label on the left: mood tags, symptoms. */
export function CountBars({ items, color = COLORS.deepTeal }: { items: { label: string; count: number }[]; color?: string }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <View style={{ gap: 8 }}>
      {items.map((it) => (
        <View key={it.label} style={styles.countRow}>
          <Text style={styles.countLbl} numberOfLines={1}>{it.label}</Text>
          <View style={[styles.barTrack, { flex: 1 }]}>
            <View style={[styles.barFill, { width: `${(it.count / max) * 100}%`, backgroundColor: color }]} />
          </View>
          <Text style={styles.countVal}>{it.count}</Text>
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
  emptyTrack: { height: 16, borderRadius: 8, backgroundColor: PALETTE.grey[200], justifyContent: 'center', paddingHorizontal: 8 },
  emptyTrackTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 10.5, color: PALETTE.grey[600] },
  targetLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: PALETTE.grey[500],
  },
  targetTxt: { position: 'absolute', right: 0, fontFamily: FONT_FAMILY.semiBold, fontSize: 10, color: PALETTE.grey[600] },
  heatCell: { flex: 1, aspectRatio: 1, borderRadius: 4, maxHeight: 30 },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 9, height: 9, borderRadius: 3 },
  legendTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: PALETTE.grey[700] },
  axisRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  axisTxt: { fontFamily: FONT_FAMILY.regular, fontSize: 10.5, color: PALETTE.grey[600] },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  countLbl: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: COLORS.ink, width: 96 },
  countVal: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: PALETTE.grey[700], minWidth: 18, textAlign: 'right' },
});
