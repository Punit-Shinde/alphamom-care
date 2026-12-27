import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HEADER_DIVIDER, COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../../../theme';

/**
 * One choice in a list (a stage, Yes / No): icon, title and a short line, with a tick when
 * picked. `compact` draws a smaller row (the "Just my child" stage). Text wraps, never cut off.
 */
export function ChoiceCard({
  icon,
  title,
  subtitle,
  selected,
  onPress,
  compact = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  selected: boolean;
  onPress: () => void;
  compact?: boolean;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={title}
      style={[styles.card, compact && styles.cardCompact, selected && styles.cardSelected]}
    >
      <View style={[styles.iconBox, compact && styles.iconBoxCompact, selected && styles.iconBoxSelected]}>
        <Ionicons name={icon} size={compact ? 18 : 22} color={selected ? '#FFFFFF' : COLORS.deepTeal} />
      </View>
      <View style={styles.textCol}>
        <Text style={[styles.title, compact && styles.titleCompact]}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      <Ionicons
        name={selected ? 'checkmark-circle' : 'ellipse-outline'}
        size={22}
        color={selected ? COLORS.deepTeal : PALETTE.grey[400]}
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginBottom: 11,
    borderRadius: RADII.lg,
    borderWidth: 1.5,
    borderColor: PALETTE.grey[200],
    backgroundColor: PALETTE.grey[50],
    ...SHADOWS.z1,
  },
  cardCompact: { paddingVertical: 11, marginTop: 2 },
  cardSelected: { borderColor: COLORS.deepTeal, backgroundColor: COLORS.softAqua },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconBoxCompact: { width: 36, height: 36, borderRadius: 11 },
  iconBoxSelected: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
  textCol: { ...HEADER_DIVIDER, flex: 1, flexShrink: 1 },
  title: { fontFamily: FONT_FAMILY.bold, fontSize: 15.5, lineHeight: 22, color: COLORS.ink },
  titleCompact: { fontSize: 14, lineHeight: 20 },
  subtitle: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, lineHeight: 18, color: PALETTE.grey[600], marginTop: 2 },
});
