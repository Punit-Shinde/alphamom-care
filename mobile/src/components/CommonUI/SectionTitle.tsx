import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, FONT_FAMILY, PALETTE } from '../../theme';

export function SectionTitle({
  title,
  subtitle,
  left,
  right,
  divider = true,
}: {
  title: string;
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  divider?: boolean;
}) {
  return (
    <View style={[styles.sectionHeaderWrap, divider && styles.sectionHeaderDivider]}>
      {left}
      <View style={{ flex: 1, flexShrink: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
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
  sectionHeaderWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  sectionHeaderDivider: {
    paddingBottom: 10,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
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
