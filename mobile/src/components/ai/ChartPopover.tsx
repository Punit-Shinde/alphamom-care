import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';

/**
 * Floating box next to the touched point: the x label on top, then one row per series with its
 * colour dot. It sits right of the point, or left of it past the middle, so it never leaves the
 * chart, and lets touches through to the chart under it.
 */
export function ChartPopover({
  x,
  containerWidth,
  top,
  title,
  rows,
}: {
  x: number;
  containerWidth: number;
  top: number;
  title: string;
  rows: { color: string; text: string }[];
}) {
  const side = x > containerWidth / 2 ? { right: containerWidth - x + 10 } : { left: x + 10 };
  return (
    <View pointerEvents="none" style={[styles.box, { top }, side]}>
      <Text style={styles.title}>{title}</Text>
      {rows.map((r) => (
        <View key={r.text} style={styles.row}>
          <View style={[styles.dot, { backgroundColor: r.color }]} />
          <Text style={styles.txt}>{r.text}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    maxWidth: 190,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: PALETTE.grey[300],
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 11.5,
    color: PALETTE.grey[700],
    paddingBottom: 4,
    marginBottom: 2,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  txt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: COLORS.ink, flexShrink: 1 },
});
