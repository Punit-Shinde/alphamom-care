import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { HEADER_DIVIDER, COLORS, FONT_FAMILY, PALETTE } from '../../theme';

export function SectionTitle({
  title,
  subtitle,
  left,
  right,
  alone = false,
}: {
  title: string;
  subtitle: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  /** Nothing below it in the card (a link card or a closed card): no divider and no space under it. */
  alone?: boolean;
}) {
  return (
    <View style={[styles.sectionHeaderWrap, alone && styles.alone]}>
      {left}
      <View style={{ flex: 1, flexShrink: 1 }}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
        {subtitle ? (
          <Text style={styles.sectionSubtitle} numberOfLines={2} ellipsizeMode="tail">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  alone: { marginBottom: 0, borderBottomWidth: 0, paddingBottom: 0 },
  sectionHeaderWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    ...HEADER_DIVIDER,
    marginBottom: 12,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 17.5,
    lineHeight: 24,
    color: COLORS.ink,
    flexShrink: 1,
  },
  sectionSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 19,
    color: PALETTE.grey[700],
    marginTop: 2,
    flexShrink: 1,
  },
});
