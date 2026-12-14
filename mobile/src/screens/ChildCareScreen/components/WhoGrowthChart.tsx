import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { COLORS, PALETTE } from '../../../theme';
import { styles } from '../styles';

export function WhoGrowthChart({
  mode,
  growthData,
  selectedChild,
  chartWidth,
  setChartWidth,
}: {
  mode: 'weight' | 'height';
  growthData: any;
  selectedChild: any;
  chartWidth: number;
  setChartWidth: (w: number) => void;
}) {
  const ref: any[] = growthData?.whoReference || [];
  const recs: any[] = growthData?.records || [];
  if (!ref.length || !selectedChild) return null;

  const W = Math.min(460, Math.max(260, chartWidth));
  const H = 180;
  const padL = 40;
  const padB = 24;
  const padT = 14;
  const padR = 14;
  const isGirl = selectedChild.gender === 'female';

  const maxMonth = 60;
  const minVal = mode === 'weight' ? 0 : 40;
  const maxVal = mode === 'weight' ? 26 : 125;
  const toX = (m: number) => padL + (Math.min(maxMonth, Math.max(0, m)) / maxMonth) * (W - padL - padR);
  const toY = (v: number) =>
    H - padB - ((Math.min(maxVal, Math.max(minVal, v)) - minVal) / (maxVal - minVal)) * (H - padT - padB);

  const getVal = (p: any, band: 'median' | 'm2' | 'p2') => {
    if (mode === 'weight') {
      if (band === 'median') return isGirl ? p.weightMedianGirls : p.weightMedianBoys;
      if (band === 'm2') return isGirl ? p.weightMinus2Girls : p.weightMinus2Boys;
      return isGirl ? p.weightPlus2Girls : p.weightPlus2Boys;
    }
    if (band === 'median') return isGirl ? p.heightMedianGirls : p.heightMedianBoys;
    if (band === 'm2') return isGirl ? p.heightMinus2Girls : p.heightMinus2Boys;
    return isGirl ? p.heightPlus2Girls : p.heightPlus2Boys;
  };

  const medianPts = ref.map((p) => `${toX(p.month)},${toY(getVal(p, 'median'))}`).join(' ');
  const min2Pts = ref.map((p) => `${toX(p.month)},${toY(getVal(p, 'm2'))}`).join(' ');
  const plus2Pts = ref.map((p) => `${toX(p.month)},${toY(getVal(p, 'p2'))}`).join(' ');

  const dobMs = new Date(`${selectedChild.dob}T00:00:00Z`).getTime();
  const childPoints = recs
    .filter((r) => (mode === 'weight' ? r.weightKg : r.heightCm))
    .map((r) => {
      const recMs = new Date(`${r.recordedDate}T00:00:00Z`).getTime();
      const months = Math.max(0, (recMs - dobMs) / (30.4375 * 86_400_000));
      const val = mode === 'weight' ? r.weightKg : r.heightCm;
      return { x: toX(months), y: toY(val) };
    });

  return (
    <View
      onLayout={(e) => {
        const nextW = Math.floor(e.nativeEvent.layout.width);
        if (nextW > 200 && Math.abs(nextW - chartWidth) > 8) setChartWidth(nextW);
      }}
      style={{ alignItems: 'center', marginVertical: 10, width: '100%' }}
    >
      <Svg width={W} height={H}>
        <Line x1={padL} y1={padT} x2={padL} y2={H - padB} stroke={COLORS.aquaBorder} strokeWidth="1.2" />
        <Line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke={COLORS.aquaBorder} strokeWidth="1.2" />
        <Polyline points={plus2Pts} fill="none" stroke={COLORS.peachDeep} strokeWidth="1.8" strokeDasharray="4 3" />
        <Polyline points={medianPts} fill="none" stroke={COLORS.deepTeal} strokeWidth="2.2" />
        <Polyline points={min2Pts} fill="none" stroke={COLORS.pinkDeep} strokeWidth="1.8" strokeDasharray="4 3" />
        {childPoints.map((pt, idx) => (
          <Circle key={idx} cx={pt.x} cy={pt.y} r="4.5" fill={COLORS.deepTeal} />
        ))}
        <SvgText x={padL} y={H - 6} fontSize="10" fill={PALETTE.grey[700]}>0m</SvgText>
        <SvgText x={toX(24) - 8} y={H - 6} fontSize="10" fill={PALETTE.grey[700]}>24m</SvgText>
        <SvgText x={W - 30} y={H - 6} fontSize="10" fill={PALETTE.grey[700]}>60m</SvgText>
        <SvgText x={2} y={padT + 6} fontSize="10" fill={PALETTE.grey[700]}>{mode === 'weight' ? '26kg' : '125cm'}</SvgText>
        <SvgText x={2} y={H - padB} fontSize="10" fill={PALETTE.grey[700]}>{mode === 'weight' ? '0kg' : '40cm'}</SvgText>
      </Svg>
      <Text style={styles.meta}>Teal line: WHO Median • Dashed: ±2SD • Dots: {selectedChild.name}</Text>
    </View>
  );
}
