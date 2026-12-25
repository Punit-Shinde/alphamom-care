import { useFields, field } from '../../stores/useFields';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { DayDoseCell } from '../../ai/tools/healthTools';
import { COLORS, FONT_FAMILY, PALETTE } from '../../theme';

/** Readout line above a bar chart: the tapped bar, or the latest one. */
function BarReadout({ text }: { text: string }) {
  return <Text style={styles.barReadout}>{text}</Text>;
}

/**
 * Vertical bars with the value on top. Used for cycle lengths. Tapping a bar shows what it is
 * (`describe`, e.g. "Cycle from 12 Dec: 29 days").
 */
export function BarSparkline({
  values,
  height = 56,
  color = COLORS.pinkDeep,
  showValues = true,
  describe,
}: {
  values: number[];
  height?: number;
  color?: string;
  showValues?: boolean;
  describe?: (index: number) => string;
}) {
  const [{ selected }, { selected: setSelected }] = useFields(() => ({ selected: field<number | null>(null) }));
  if (values.length === 0) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  // Start bars a bit below the minimum so differences are visible.
  const floor = Math.max(0, min - (max - min || 4) * 1.2);
  const active = selected != null && selected < values.length ? selected : values.length - 1;
  return (
    <View>
      {describe ? <BarReadout text={describe(active)} /> : null}
      <View style={[styles.sparkRow, { height: height + (showValues ? 16 : 0) }]}>
        {values.map((v, i) => {
          const h = Math.max(4, ((v - floor) / (max - floor || 1)) * height);
          return (
            <Pressable
              key={i}
              style={styles.sparkCol}
              onPress={() => setSelected(i)}
              accessibilityRole="button"
              accessibilityLabel={describe ? describe(i) : String(v)}
            >
              {showValues ? <Text style={styles.sparkVal}>{v}</Text> : null}
              <View style={{ height: h, width: '70%', borderRadius: 4, backgroundColor: color, opacity: i === active ? 1 : 0.45 }} />
            </Pressable>
          );
        })}
      </View>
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
 * Tapping a bar shows its day and value (`describe`).
 */
export function TargetBars({
  values,
  target,
  targetLabel,
  color = COLORS.deepTeal,
  height = 72,
  labels,
  describe,
  xTitle,
}: {
  values: number[];
  target: number;
  targetLabel: string;
  color?: string;
  height?: number;
  labels?: [string, string];
  describe?: (index: number) => string;
  xTitle?: string;
}) {
  const [{ selected }, { selected: setSelected }] = useFields(() => ({ selected: field<number | null>(null) }));
  if (values.length === 0) return null;
  const top = Math.max(target * 1.2, ...values);
  const targetY = (target / top) * height;
  const active = selected != null && selected < values.length ? selected : values.length - 1;
  return (
    <View>
      {describe ? <BarReadout text={describe(active)} /> : null}
      <View style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap: 3 }}>
        {values.map((v, i) => (
          <Pressable
            key={i}
            onPress={() => setSelected(i)}
            accessibilityRole="button"
            accessibilityLabel={describe ? describe(i) : String(v)}
            style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}
          >
            <View
              style={{
                height: Math.max(2, (v / top) * height),
                borderTopLeftRadius: 3,
                borderTopRightRadius: 3,
                backgroundColor: color,
                opacity: i === active ? 1 : v >= target ? 0.75 : 0.35,
              }}
            />
          </Pressable>
        ))}
        <View pointerEvents="none" style={[styles.targetLine, { bottom: targetY }]} />
        <Text pointerEvents="none" style={[styles.targetTxt, { bottom: targetY + 2 }]}>{targetLabel}</Text>
      </View>
      {labels ? (
        <View style={styles.axisRow}>
          <Text style={styles.axisTxt}>{labels[0]}</Text>
          {xTitle ? <Text style={styles.axisTitle}>{xTitle}</Text> : null}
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
  if (!total) return PALETTE.grey[300];
  const ratio = c.taken / total;
  if (ratio === 1) return PALETTE.success.main;
  if (ratio >= 0.75) return PALETTE.success.light;
  if (ratio >= 0.5) return PALETTE.warning.light;
  return PALETTE.error.light;
}

/** Weekday name for a yyyy-mm-dd date ("Mon", "सोम"). */
function weekdayShort(iso: string, lang: 'en' | 'hi' | 'mr') {
  const [y, m, d] = iso.split('-').map(Number);
  try {
    const loc = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-GB';
    return new Intl.DateTimeFormat(loc, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
  } catch {
    return '';
  }
}

/**
 * 4 rows x 7 days heatmap of dose outcomes, oldest top-left. Each day shows its date number (the
 * date range is in the title above), weekdays on top; tapping a day says what happened.
 */
export function DoseHeatmap({
  cells,
  lang,
  describe,
}: {
  cells: DayDoseCell[];
  lang: 'en' | 'hi' | 'mr';
  /** Line under the grid for a tapped day ("24 Dec: Taken 3 • Missed 1") */
  describe: (c: DayDoseCell) => string;
}) {
  const [{ selected }, { selected: setSelected }] = useFields(() => ({ selected: field<string | null>(null) }));
  const weeks: DayDoseCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const picked = cells.find((c) => c.date === selected) ?? null;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {(weeks[0] ?? []).map((c) => (
          <Text key={c.date} style={styles.heatDay}>
            {weekdayShort(c.date, lang)}
          </Text>
        ))}
      </View>
      {weeks.map((w, wi) => (
        <View key={wi} style={{ flexDirection: 'row', gap: 4 }}>
          {w.map((c) => {
            const label = String(Number(c.date.slice(8, 10)));
            const on = selected === c.date;
            return (
              <Pressable
                key={c.date}
                onPress={() => setSelected(on ? null : c.date)}
                accessibilityRole="button"
                accessibilityLabel={describe(c)}
                style={[styles.heatCell, { backgroundColor: cellColor(c) }, on && styles.heatCellOn]}
              >
                <Text style={styles.heatTxt} numberOfLines={1}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
      {picked ? <Text style={styles.heatReadout}>{describe(picked)}</Text> : null}
    </View>
  );
}

export { LineChart, type ChartSeries, type ChartBand } from './LineChart';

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
  heatCell: { flex: 1, height: 34, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  heatCellOn: { borderWidth: 2, borderColor: COLORS.ink },
  heatTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.ink },
  heatDay: { flex: 1, textAlign: 'center', fontFamily: FONT_FAMILY.semiBold, fontSize: 10.5, color: PALETTE.grey[600] },
  heatReadout: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: COLORS.ink, marginTop: 4 },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 9, height: 9, borderRadius: 3 },
  legendTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: PALETTE.grey[700] },
  axisRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  axisTitle: { fontFamily: FONT_FAMILY.semiBold, fontSize: 10.5, color: PALETTE.grey[600] },
  barReadout: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.ink, marginBottom: 4 },
  axisTxt: { fontFamily: FONT_FAMILY.regular, fontSize: 10.5, color: PALETTE.grey[600] },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  countLbl: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: COLORS.ink, width: 96 },
  countVal: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: PALETTE.grey[700], minWidth: 18, textAlign: 'right' },
});
