import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONT_FAMILY, RADII } from '../../theme';

/**
 * Shared single-expand accordion header bar used in sub-page lists
 * (renders cleanly with stickyHeaderIndices when expanded).
 */
export function AccordionHeaderBar({
  title,
  count,
  indicator,
  expanded,
  onPress,
}: {
  title: string;
  count: number;
  indicator?: React.ReactNode;
  expanded: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      style={[styles.accordionHeaderBar, expanded && styles.accordionHeaderBarOpen]}
    >
      {indicator}
      <Text style={styles.accordionHeaderTitle} numberOfLines={2}>
        {title}
      </Text>
      <View style={styles.accordionCountPill}>
        <Text style={styles.accordionCountTxt}>{count}</Text>
      </View>
      <Ionicons
        name={expanded ? 'chevron-up' : 'chevron-down'}
        size={16}
        color={COLORS.deepTeal}
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  accordionHeaderBar: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    marginBottom: 8,
    zIndex: 2,
  },
  accordionHeaderBarOpen: {
    backgroundColor: COLORS.softAqua,
    borderColor: COLORS.deepTeal,
  },
  accordionHeaderTitle: {
    flex: 1,
    fontFamily: FONT_FAMILY.extraBold,
    fontSize: 13.5,
    color: COLORS.deepTeal,
  },
  accordionCountPill: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    paddingHorizontal: 8,
    paddingVertical: 2,
    minWidth: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accordionCountTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 11,
    color: COLORS.deepTeal,
  },
});
