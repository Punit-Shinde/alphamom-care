import { useFields, field } from '../../stores/useFields';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { PanResponder, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Polygon, Stop, Text as SvgText } from 'react-native-svg';
import { FONT_FAMILY, PALETTE } from '../../theme';
import { ChartPopover } from './ChartPopover';
import { dayTicks, fmtNum, integerTicks, interpolate, nearestIndex, niceTicks } from './chartScale';

export type ChartPoint = { x: number; y: number };

export type ChartSeries = {
  /** Shown in the readout next to the value ("Upper", "WHO median") */
  name: string;
  color: string;
  points: ChartPoint[];
  /** A guide line (WHO median, ±2 SD): dashed, no dots, read by interpolation */
  reference?: boolean;
  dashed?: boolean;
  /** Soft fill under the line, fading to the bottom */
  area?: boolean;
};

/** Smooth curve through the points that never overshoots them (monotone cubic). */
function smoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length < 3) return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  const n = pts.length;
  const d: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1].y - pts[i].y) / (pts[i + 1].x - pts[i].x || 1));
  m.push(d[0]);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  let out = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < n - 1; i++) {
    const dx = (pts[i + 1].x - pts[i].x) / 3;
    out += ` C${pts[i].x + dx},${pts[i].y + m[i] * dx} ${pts[i + 1].x - dx},${pts[i + 1].y - m[i + 1] * dx} ${pts[i + 1].x},${pts[i + 1].y}`;
  }
  return out;
}

export type ChartBand = { name: string; color?: string; points: { x: number; low: number; high: number }[] };

/**
 * Line chart with real x positions (dates, weeks or ages), labelled axes, and a readout:
 * touch the chart to see the nearest reading, slide sideways to move through them (like stock
 * apps). A mostly vertical drag still scrolls the page.
 */
export function LineChart({
  series,
  band,
  refLines = [],
  height = 140,
  yUnit,
  xTitle,
  xKind,
  formatX,
  formatXTick,
  xDomain,
  decimals = 1,
  hint,
}: {
  series: ChartSeries[];
  band?: ChartBand;
  refLines?: { y: number; color: string; label: string }[];
  height?: number;
  /** Unit on the y-axis and after values: "kg", "mmHg", "mg/dL" */
  yUnit: string;
  /** What the x-axis is: "Date", "Week of pregnancy", "Age (months)" */
  xTitle: string;
  xKind: 'date' | 'number';
  /** Full x label for the readout ("12-12-2026", "Week 14", "8 months") */
  formatX: (x: number) => string;
  /** Short x label under the axis ("12 Dec", "W14", "8m"); defaults to formatX */
  formatXTick?: (x: number) => string;
  /** Fixed x range; otherwise the data's range */
  xDomain?: [number, number];
  decimals?: number;
  /** One line under the chart telling how to use it */
  hint?: string;
}) {
  const [{ width, selected }, { width: setWidth, selected: setSelected }] = useFields(() => ({ width: 0, selected: field<number | null>(null) }));

  const dataSeries = series.filter((s) => !s.reference && s.points.length > 0);
  // The readout snaps to real readings; with none, to the guide lines' points
  // Only points inside a fixed x range: one drawn off the chart can't be selected
  const domMin = xDomain?.[0] ?? -Infinity;
  const domMax = xDomain?.[1] ?? Infinity;
  const snapXs = useMemo(() => {
    const xsOf = (list: ChartSeries[]) =>
      [...new Set(list.flatMap((s) => s.points.map((p) => p.x)))].filter((x) => x >= domMin && x <= domMax).sort((a, b) => a - b);
    const real = xsOf(dataSeries);
    return real.length ? real : xsOf(series);
  }, [series, domMin, domMax]); // eslint-disable-line react-hooks/exhaustive-deps

  const scale = useMemo(() => {
    const xsAll = [...series.flatMap((s) => s.points.map((p) => p.x)), ...(band?.points.map((p) => p.x) ?? [])];
    let xMin = xDomain ? xDomain[0] : Math.min(...xsAll);
    let xMax = xDomain ? xDomain[1] : Math.max(...xsAll);
    if (!Number.isFinite(xMin) || !Number.isFinite(xMax)) return null;
    if (xMax === xMin) {
      xMin -= 1;
      xMax += 1;
    }
    const inX = (x: number) => x >= xMin && x <= xMax;
    const ys = [
      ...series.flatMap((s) => s.points.filter((p) => inX(p.x)).map((p) => p.y)),
      ...(band?.points.filter((p) => inX(p.x)).flatMap((p) => [p.low, p.high]) ?? []),
      ...refLines.map((r) => r.y),
    ].filter((v) => Number.isFinite(v));
    if (ys.length === 0) return null;
    const yTicks = niceTicks(Math.min(...ys), Math.max(...ys), 4);
    const xTicks = xKind === 'date' ? dayTicks(xMin, xMax, 3) : integerTicks(xMin, xMax, 4).filter(inX);
    return { xMin, xMax, yMin: yTicks[0], yMax: yTicks[yTicks.length - 1], yTicks, xTicks };
  }, [series, band, refLines, xDomain, xKind]);

  // Plot area inside the SVG: room on the left for y labels, below for x labels
  const padL = 38;
  const padR = 10;
  const padT = 10;
  const padB = 20;
  const plotW = Math.max(1, width - padL - padR);
  const plotH = height - padT - padB;
  const sx = (x: number) => (scale ? padL + ((x - scale.xMin) / (scale.xMax - scale.xMin)) * plotW : 0);
  const sy = (y: number) => (scale ? padT + plotH - ((y - scale.yMin) / (scale.yMax - scale.yMin)) * plotH : 0);

  // The responder is created once and reads the current points and scale through this ref
  const live = useRef({ snapXs, sx });
  useEffect(() => {
    live.current = { snapXs, sx };
  });
  // The handlers read the ref only while a finger is down, never during render
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => {
    let horizontal = false;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    const pickAt = (locX: number) => {
      const { snapXs: xs, sx: toPx } = live.current;
      if (!xs.length) return;
      setSelected(xs[nearestIndex(xs.map(toPx), locX)]);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: (e) => {
        horizontal = false;
        if (hideTimer) clearTimeout(hideTimer);
        pickAt(e.nativeEvent.locationX);
      },
      onPanResponderMove: (e, g) => {
        if (!horizontal && Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy)) horizontal = true;
        if (horizontal) pickAt(e.nativeEvent.locationX);
      },
      // Until the drag is clearly sideways, the page may take it over and scroll
      onPanResponderTerminationRequest: () => !horizontal,
      // The popover stays a moment after the finger lifts, then the chart is clean again
      onPanResponderRelease: () => {
        hideTimer = setTimeout(() => setSelected(null), 3500);
      },
      onPanResponderTerminate: () => {
        hideTimer = setTimeout(() => setSelected(null), 3500);
      },
    });
  });

  if (!scale || snapXs.length === 0) return null;

  const activeX = selected != null && snapXs.includes(selected) ? selected : snapXs[snapXs.length - 1];
  const fmt = (v: number) => fmtNum(v, decimals);
  const readout: { color: string; text: string }[] = [
    ...series
      .map((s) => {
        const exact = s.points.find((p) => p.x === activeX);
        const v = exact ? exact.y : s.reference ? interpolate(s.points, activeX) : null;
        return v == null ? null : { color: s.color, text: `${s.name}: ${fmt(v)} ${yUnit}` };
      })
      .filter((r): r is { color: string; text: string } => r != null),
    ...(band
      ? (() => {
          const b = band.points.find((p) => p.x === activeX);
          return b ? [{ color: band.color ?? PALETTE.success.lighter, text: `${band.name}: ${fmt(b.low)} – ${fmt(b.high)} ${yUnit}` }] : [];
        })()
      : []),
  ];
  const tickLabel = formatXTick ?? formatX;
  const first = dataSeries[0]?.points;
  const summary = first?.length
    ? `${xTitle}. ${first.length} • ${fmt(first[0].y)} → ${fmt(first[first.length - 1].y)} ${yUnit}`
    : xTitle;

  return (
    // No text selection while dragging across the chart (web selects the SVG labels otherwise)
    <View accessible accessibilityLabel={summary} style={NO_SELECT}>
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} {...responder.panHandlers}>
        {width > 0 ? (
          <Svg width={width} height={height} pointerEvents="none">
            {/* Y grid and labels */}
            {scale.yTicks.map((v) => (
              <G key={`y${v}`}>
                <Line x1={padL} x2={width - padR} y1={sy(v)} y2={sy(v)} stroke={PALETTE.grey[200]} strokeWidth={1} />
                <SvgText x={padL - 5} y={sy(v) + 3.5} fontFamily={FONT_FAMILY.regular} fontSize={10} fill={PALETTE.grey[600]} textAnchor="end">
                  {fmtNum(v, 2)}
                </SvgText>
              </G>
            ))}
            <SvgText x={2} y={padT - 2} fontFamily={FONT_FAMILY.bold} fontSize={9.5} fill={PALETTE.grey[700]}>
              {yUnit}
            </SvgText>
            {/* X axis and labels */}
            <Line x1={padL} x2={width - padR} y1={padT + plotH} y2={padT + plotH} stroke={PALETTE.grey[400]} strokeWidth={1} />
            {scale.xTicks.map((v, i) => (
              <G key={`x${v}`}>
                <Line x1={sx(v)} x2={sx(v)} y1={padT + plotH} y2={padT + plotH + 3} stroke={PALETTE.grey[400]} strokeWidth={1} />
                <SvgText
                  x={sx(v)}
                  y={height - 4}
                  fontFamily={FONT_FAMILY.regular}
                  fontSize={10}
                  fill={PALETTE.grey[600]}
                  textAnchor={i === 0 && sx(v) < padL + 20 ? 'start' : i === scale.xTicks.length - 1 && sx(v) > width - padR - 20 ? 'end' : 'middle'}
                >
                  {tickLabel(v)}
                </SvgText>
              </G>
            ))}
            {band && band.points.length > 1 ? (
              <Polygon
                points={[
                  ...band.points.map((p) => `${sx(p.x)},${sy(p.high)}`),
                  ...band.points.map((p) => `${sx(p.x)},${sy(p.low)}`).reverse(),
                ].join(' ')}
                fill={band.color ?? PALETTE.success.lighter}
                opacity={0.6}
              />
            ) : null}
            {refLines.map((r) => (
              <G key={`r${r.y}`}>
                <Line x1={padL} x2={width - padR} y1={sy(r.y)} y2={sy(r.y)} stroke={r.color} strokeWidth={1} strokeDasharray="4 4" />
                <SvgText x={width - padR} y={sy(r.y) - 3} fontFamily={FONT_FAMILY.semiBold} fontSize={9.5} fill={r.color} textAnchor="end">
                  {r.label}
                </SvgText>
              </G>
            ))}
            {series.map((s) => {
              const pts = s.points.filter((p) => p.x >= scale.xMin && p.x <= scale.xMax);
              const px = pts.map((p) => ({ x: sx(p.x), y: sy(p.y) }));
              // Readings are curved; guide lines (WHO median, bands) stay straight
              const d = s.reference ? px.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ') : smoothPath(px);
              const gid = `fill-${s.name.replace(/[^a-zA-Z0-9]/g, '')}-${s.color.replace('#', '')}`;
              return (
                <G key={s.name}>
                  {s.area && px.length > 1 ? (
                    <>
                      <Defs>
                        <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                          <Stop offset="0" stopColor={s.color} stopOpacity={0.22} />
                          <Stop offset="1" stopColor={s.color} stopOpacity={0.02} />
                        </LinearGradient>
                      </Defs>
                      <Path d={`${d} L${px[px.length - 1].x},${padT + plotH} L${px[0].x},${padT + plotH} Z`} fill={`url(#${gid})`} />
                    </>
                  ) : null}
                  {pts.length > 1 ? (
                    <Path
                      d={d}
                      stroke={s.color}
                      strokeWidth={s.reference ? 1.6 : 2}
                      strokeDasharray={s.dashed ? '5 4' : undefined}
                      fill="none"
                    />
                  ) : null}
                  {s.reference ? null : pts.map((p) => <Circle key={p.x} cx={sx(p.x)} cy={sy(p.y)} r={2.8} fill={s.color} />)}
                </G>
              );
            })}
            {/* Crosshair on the touched reading */}
            {selected != null ? (
              <Line x1={sx(activeX)} x2={sx(activeX)} y1={padT} y2={padT + plotH} stroke={PALETTE.grey[500]} strokeWidth={1} strokeDasharray="3 3" />
            ) : null}
            {series.map((s) => {
              const p = s.points.find((q) => q.x === activeX);
              return p && !s.reference && selected != null ? (
                <Circle key={`sel-${s.name}`} cx={sx(p.x)} cy={sy(p.y)} r={5} fill="#fff" stroke={s.color} strokeWidth={2.5} />
              ) : null;
            })}
          </Svg>
        ) : null}
        {width > 0 && selected != null ? (
          <ChartPopover x={sx(activeX)} containerWidth={width} top={padT} title={formatX(activeX)} rows={readout} />
        ) : null}
      </View>
      <View style={styles.footRow}>
        <Text style={styles.axisTitle}>{xTitle}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
    </View>
  );
}

/** Web only (react-native-web): RN's View style type has no userSelect, native text is not selectable anyway */
const NO_SELECT = { userSelect: 'none' } as unknown as ViewStyle;

const styles = StyleSheet.create({
  footRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2, gap: 8 },
  axisTitle: { fontFamily: FONT_FAMILY.semiBold, fontSize: 10.5, color: PALETTE.grey[600] },
  hint: { fontFamily: FONT_FAMILY.regular, fontSize: 10, color: PALETTE.grey[500], flexShrink: 1, textAlign: 'right' },
});
