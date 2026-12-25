import { useFields, field } from '../../stores/useFields';
import React from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';
import { COLORS, FONT_FAMILY, PALETTE } from '../../theme';
import { ChartPopover } from './ChartPopover';
import { fmtNum, niceTicks } from './chartScale';

/**
 * Series colours for the analytics charts, always used in this order (never cycled). Checked
 * with the dataviz palette validator on white: lightness, chroma, colour-blind separation and
 * 3:1 contrast all pass. Status charts (taken / skipped / missed) use the status palette instead.
 */
export const CHART_COLORS = ['#00938F', '#C77700', '#6A5BD1', '#B54860'] as const;

/** Web only: no text selection while tapping through a chart */
const NO_SELECT = { userSelect: 'none' } as unknown as ViewStyle;
/** Rings start at 12 o'clock */
const ROTATE = { transform: [{ rotate: '-90deg' }] };

/** Rectangle with only the top corners rounded (bars stand on the baseline). */
function topRounded(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h));
  return `M${x},${y + h} L${x},${y + rr} Q${x},${y} ${x + rr},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h} Z`;
}

export type ColumnSeries = { name: string; color: string; values: (number | null)[] };

/**
 * Column chart: one bar per category, several series side by side or stacked. Tap a column to
 * read it; the latest column is read until then. A dashed line can mark a target or average.
 */
export function ColumnChart({
  categories,
  series,
  stacked = false,
  refLine,
  yUnit = '',
  height = 170,
  decimals = 0,
  describe,
  yMax,
}: {
  categories: string[];
  series: ColumnSeries[];
  stacked?: boolean;
  refLine?: { y: number; label: string };
  yUnit?: string;
  height?: number;
  decimals?: number;
  /** Popover title for a column; defaults to the category */
  describe?: (index: number) => string;
  /** Fixed top of the scale (100 for percentages) */
  yMax?: number;
}) {
  const [{ width, selected }, { width: setWidth, selected: setSelected }] = useFields(() => ({ width: 0, selected: field<number | null>(null) }));
  const n = categories.length;
  if (n === 0 || series.length === 0) return null;

  const totals = categories.map((_, i) =>
    stacked ? series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0) : Math.max(0, ...series.map((s) => s.values[i] ?? 0))
  );
  const top = yMax ?? Math.max(1, ...totals, refLine?.y ?? 0);
  const ticks = yMax ? niceTicks(0, yMax, 4) : niceTicks(0, top, 4);
  const max = ticks[ticks.length - 1] || 1;

  const padL = 34;
  const padR = 6;
  const padT = 18;
  const padB = 22;
  const plotW = Math.max(1, width - padL - padR);
  const plotH = height - padT - padB;
  const slot = plotW / n;
  const groupW = Math.min(slot * 0.62, stacked ? 30 : 18 * series.length + 2 * (series.length - 1));
  const barW = stacked ? groupW : (groupW - 2 * (series.length - 1)) / series.length;
  const sy = (v: number) => padT + plotH - (v / max) * plotH;
  const active = selected != null && selected < n ? selected : n - 1;
  // Long category lists: label every other column so labels never collide
  const labelEvery = slot < 34 ? Math.ceil(34 / slot) : 1;

  // Popover: what the column is, then one row per series with its colour
  const titleFor = (i: number) => describe?.(i) ?? categories[i];
  const rowsFor = (i: number) =>
    series
      .filter((s) => s.values[i] != null)
      .map((s) => ({
        color: s.color,
        text: `${s.name ? `${s.name}: ` : ''}${fmtNum(s.values[i] as number, decimals)}${yUnit ? ` ${yUnit}` : ''}`,
      }));

  return (
    <View style={NO_SELECT}>
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={height} pointerEvents="none">
            {yUnit ? (
              <SvgText x={2} y={10} fontFamily={FONT_FAMILY.bold} fontSize={10} fill={PALETTE.grey[700]}>
                {yUnit}
              </SvgText>
            ) : null}
            {ticks.map((v) => (
              <G key={`y${v}`}>
                <Line x1={padL} x2={width - padR} y1={sy(v)} y2={sy(v)} stroke={PALETTE.grey[200]} strokeWidth={1} strokeDasharray="3 4" />
                <SvgText x={padL - 6} y={sy(v) + 3.5} fontFamily={FONT_FAMILY.regular} fontSize={10} fill={PALETTE.grey[600]} textAnchor="end">
                  {fmtNum(v, 1)}
                </SvgText>
              </G>
            ))}
            {categories.map((c, i) => {
              const cx = padL + slot * i + slot / 2;
              let base = 0;
              const bars = series.map((s, si) => {
                const v = s.values[i];
                if (v == null || v <= 0) return null;
                const x = stacked ? cx - barW / 2 : cx - groupW / 2 + si * (barW + 2);
                const y0 = stacked ? base : 0;
                base += stacked ? v : 0;
                const yTop = sy(y0 + v);
                // 2px surface gap between stacked parts; only the top part has round corners
                const h = Math.max(1, sy(y0) - yTop - (stacked && y0 > 0 ? 2 : 0));
                const isTop = !stacked || series.slice(si + 1).every((q) => !(q.values[i] ?? 0));
                return (
                  <Path
                    key={s.name}
                    d={isTop ? topRounded(x, yTop, barW, h, 4) : `M${x},${yTop} h${barW} v${h} h${-barW} Z`}
                    fill={s.color}
                    opacity={selected == null || i === active ? 1 : 0.45}
                  />
                );
              });
              return (
                <G key={`c${i}`}>
                  {bars}
                  {(n - 1 - i) % labelEvery === 0 ? (
                    <SvgText x={cx} y={height - 6} fontFamily={selected === i ? FONT_FAMILY.bold : FONT_FAMILY.regular} fontSize={10} fill={selected === i ? COLORS.ink : PALETTE.grey[600]} textAnchor="middle">
                      {c}
                    </SvgText>
                  ) : null}
                </G>
              );
            })}
            <Line x1={padL} x2={width - padR} y1={sy(0)} y2={sy(0)} stroke={PALETTE.grey[400]} strokeWidth={1} />
            {refLine ? (
              <G>
                <Line x1={padL} x2={width - padR} y1={sy(refLine.y)} y2={sy(refLine.y)} stroke={PALETTE.grey[700]} strokeWidth={1} strokeDasharray="5 4" />
                <SvgText x={width - padR} y={sy(refLine.y) - 4} fontFamily={FONT_FAMILY.bold} fontSize={10} fill={PALETTE.grey[700]} textAnchor="end">
                  {refLine.label}
                </SvgText>
              </G>
            ) : null}
          </Svg>
        ) : null}
        {/* Tap targets: the whole column slot, wider than the bar */}
        <View style={[StyleSheet.absoluteFill, { flexDirection: 'row', left: padL, right: padR }]}>
          {categories.map((c, i) => (
            <Pressable
              key={`t${i}`}
              style={{ flex: 1 }}
              onPress={() => setSelected(selected === i ? null : i)}
              accessibilityRole="button"
              accessibilityLabel={`${titleFor(i)}: ${rowsFor(i).map((r) => r.text).join(', ')}`}
            />
          ))}
        </View>
        {width > 0 && selected != null ? (
          <ChartPopover x={padL + slot * active + slot / 2} containerWidth={width} top={padT} title={titleFor(active)} rows={rowsFor(active)} />
        ) : null}
      </View>
    </View>
  );
}

export type Slice = { label: string; value: number; color: string };

/**
 * Donut: parts of one whole, with the total in the middle. Tap a legend row to show that part
 * in the middle. Legend rows carry the numbers, so colour is never the only key.
 */
export function DonutChart({
  slices,
  centerLabel,
  centerValue,
  size = 168,
  formatValue = (v: number) => String(v),
}: {
  slices: Slice[];
  centerLabel: string;
  centerValue: string;
  size?: number;
  formatValue?: (v: number, total: number) => string;
}) {
  const [{ selected }, { selected: setSelected }] = useFields(() => ({ selected: field<number | null>(null) }));
  const shown = slices.filter((s) => s.value > 0);
  const total = shown.reduce((a, s) => a + s.value, 0);
  const stroke = 22;
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const gap = shown.length > 1 ? 3 : 0;
  let offset = 0;
  const sel = selected != null && selected < shown.length ? shown[selected] : null;
  return (
    <View style={[styles.center, NO_SELECT]}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} style={ROTATE}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={PALETTE.grey[200]} strokeWidth={stroke} fill="none" />
          <G>
            {total > 0
              ? shown.map((s, i) => {
                  const len = (s.value / total) * C;
                  const el = (
                    <Circle
                      key={s.label}
                      cx={size / 2}
                      cy={size / 2}
                      r={r}
                      stroke={s.color}
                      strokeWidth={sel && sel !== s ? stroke - 6 : stroke}
                      strokeDasharray={`${Math.max(0.5, len - gap)} ${C}`}
                      strokeDashoffset={-offset}
                      fill="none"
                      opacity={sel && sel !== s ? 0.5 : 1}
                    />
                  );
                  offset += len;
                  return el;
                })
              : null}
          </G>
        </Svg>
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          <Text style={styles.donutLbl} numberOfLines={2}>{sel ? sel.label : centerLabel}</Text>
          <Text style={styles.donutVal}>{sel ? formatValue(sel.value, total) : centerValue}</Text>
        </View>
      </View>
      <View style={styles.legendWrap}>
        {shown.map((s, i) => (
          <Pressable
            key={s.label}
            onPress={() => setSelected(selected === i ? null : i)}
            style={[styles.legendItem, selected === i && styles.legendItemOn]}
            accessibilityRole="button"
            accessibilityLabel={`${s.label} ${formatValue(s.value, total)}`}
          >
            <View style={[styles.legendDot, { backgroundColor: s.color }]} />
            <Text style={styles.legendTxt}>{s.label}</Text>
            <Text style={styles.legendNum}>{formatValue(s.value, total)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Concentric progress rings, one per person (vaccines done per child), 0 to 100. */
export function RadialBars({
  rings,
  centerLabel,
  centerValue,
  size = 180,
}: {
  rings: { label: string; percent: number; color: string }[];
  centerLabel: string;
  centerValue: string;
  size?: number;
}) {
  const stroke = 12;
  const step = stroke + 6;
  return (
    <View style={[styles.center, NO_SELECT]}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} style={ROTATE}>
          <G>
            {rings.map((ring, i) => {
              const r = size / 2 - stroke / 2 - i * step;
              if (r <= stroke) return null;
              const C = 2 * Math.PI * r;
              const p = Math.max(0, Math.min(100, ring.percent));
              return (
                <G key={ring.label}>
                  <Circle cx={size / 2} cy={size / 2} r={r} stroke={PALETTE.grey[200]} strokeWidth={stroke} fill="none" />
                  {p > 0 ? (
                    <Circle
                      cx={size / 2}
                      cy={size / 2}
                      r={r}
                      stroke={ring.color}
                      strokeWidth={stroke}
                      strokeLinecap="round"
                      strokeDasharray={`${(p / 100) * C} ${C}`}
                      fill="none"
                    />
                  ) : null}
                </G>
              );
            })}
          </G>
        </Svg>
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          <Text style={styles.donutLbl}>{centerLabel}</Text>
          <Text style={styles.donutVal}>{centerValue}</Text>
        </View>
      </View>
      <View style={styles.legendWrap}>
        {rings.map((ring) => (
          <View key={ring.label} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: ring.color }]} />
            <Text style={styles.legendTxt}>{ring.label}</Text>
            <Text style={styles.legendNum}>{Math.round(ring.percent)}%</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Half-circle gauge with a big number in the middle (pregnancy progress). */
export function SemiGauge({
  percent,
  color,
  value,
  sub,
  width = 220,
}: {
  percent: number;
  color: string;
  value: string;
  sub?: string;
  width?: number;
}) {
  const stroke = 18;
  const r = (width - stroke) / 2;
  const cx = width / 2;
  const cy = r + stroke / 2;
  const p = Math.max(0, Math.min(100, percent));
  // Arc from the left end (180°) clockwise over the top to the point at p%
  const ang = Math.PI * (1 - p / 100);
  const ex = cx + r * Math.cos(ang);
  const ey = cy - r * Math.sin(ang);
  const track = `M${cx - r},${cy} A${r},${r} 0 0 1 ${cx + r},${cy}`;
  const arc = `M${cx - r},${cy} A${r},${r} 0 0 1 ${ex},${ey}`;
  return (
    <View style={[styles.center, NO_SELECT]} accessible accessibilityLabel={`${value}${sub ? `, ${sub}` : ''}, ${Math.round(p)}%`}>
      <View style={{ width, height: cy + stroke / 2 }}>
        <Svg width={width} height={cy + stroke / 2}>
          <Path d={track} stroke={PALETTE.grey[200]} strokeWidth={stroke} strokeLinecap="round" fill="none" />
          {p > 0 ? <Path d={arc} stroke={color} strokeWidth={stroke} strokeLinecap="round" fill="none" /> : null}
        </Svg>
        <View style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 2 }]} pointerEvents="none">
          <Text style={styles.gaugeVal}>{value}</Text>
          {sub ? <Text style={styles.donutLbl}>{sub}</Text> : null}
        </View>
      </View>
    </View>
  );
}

/** Horizontal bars with the label on the left and the value on the right (medicines, symptoms). */
export function HBarChart({
  items,
  max,
  color = CHART_COLORS[0],
  format = (v: number) => String(v),
}: {
  items: { label: string; value: number | null; color?: string }[];
  max?: number;
  color?: string;
  format?: (v: number) => string;
}) {
  const top = max ?? Math.max(1, ...items.map((i) => i.value ?? 0));
  return (
    <View style={{ gap: 10 }}>
      {items.map((it) => (
        <View key={it.label} style={styles.hRow} accessible accessibilityLabel={`${it.label} ${it.value == null ? '—' : format(it.value)}`}>
          <Text style={styles.hLbl} numberOfLines={2}>{it.label}</Text>
          <View style={styles.hTrack}>
            <View style={[styles.hFill, { width: `${((it.value ?? 0) / top) * 100}%`, backgroundColor: it.color ?? color }]} />
          </View>
          <Text style={styles.hVal}>{it.value == null ? '—' : format(it.value)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  donutLbl: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: PALETTE.grey[600], textAlign: 'center', maxWidth: 110 },
  donutVal: { fontFamily: FONT_FAMILY.extraBold, fontSize: 24, color: COLORS.ink, marginTop: 2 },
  gaugeVal: { fontFamily: FONT_FAMILY.extraBold, fontSize: 20, color: COLORS.ink, textAlign: 'center' },
  legendWrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 12 },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    minHeight: 32,
    borderRadius: 16,
    backgroundColor: PALETTE.grey[200],
  },
  legendItemOn: { backgroundColor: PALETTE.grey[300] },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: PALETTE.grey[700] },
  legendNum: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.ink },
  hRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hLbl: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12.5, color: COLORS.ink, width: 104 },
  hTrack: { flex: 1, height: 12, borderRadius: 6, backgroundColor: PALETTE.grey[200], overflow: 'hidden' },
  hFill: { height: 12, borderRadius: 6 },
  hVal: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: COLORS.ink, minWidth: 38, textAlign: 'right' },
});
