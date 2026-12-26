import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '../CommonUI';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';
import type { AppIconName } from '../../utils/appIcons';

export type DoseButtonTone = 'primary' | 'secondary' | 'warning' | 'cancel' | 'danger';

const TONES: Record<DoseButtonTone, { bg: string; fg: string; border: string }> = {
  primary: { bg: COLORS.deepTeal, fg: '#FFFFFF', border: COLORS.deepTeal },
  secondary: { bg: '#FFFFFF', fg: COLORS.deepTeal, border: COLORS.deepTeal },
  warning: { bg: PALETTE.warning.lighter, fg: PALETTE.warning.darker, border: PALETTE.warning.lighter },
  cancel: { bg: PALETTE.grey[100], fg: PALETTE.grey[700], border: PALETTE.grey[300] },
  danger: { bg: PALETTE.error.lighter, fg: PALETTE.error.darker, border: PALETTE.error.lighter },
};

/**
 * One dose action (Taken, Snooze, Skip, Missed): icon over a one-line label, so four of them fit
 * side by side on a 360px phone. Each button shares the row equally and is at least 48px tall.
 */
export function DoseActionButton({
  icon,
  label,
  tone,
  onPress,
  disabled = false,
  compact = false,
}: {
  icon: AppIconName;
  label: string;
  tone: DoseButtonTone;
  onPress: () => void;
  disabled?: boolean;
  /** A fixed-width button for a compact row (earlier missed doses), not a share of the row */
  compact?: boolean;
}) {
  const c = TONES[tone];
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        styles.btn,
        compact ? styles.compact : styles.flex,
        { backgroundColor: c.bg, borderColor: c.border },
        disabled && { opacity: 0.5 },
      ]}
    >
      <AppIcon name={icon} size={compact ? 16 : 18} color={c.fg} />
      <Text style={[styles.txt, compact && styles.txtCompact, { color: c.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

/** The row holding the dose buttons: one line, never wrapping. */
export function DoseActionRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, marginTop: 10 },
  btn: {
    minHeight: 48,
    paddingHorizontal: 4,
    paddingVertical: 5,
    borderRadius: RADII.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  flex: { flex: 1, minWidth: 0 },
  compact: { width: 60, minHeight: 44, paddingVertical: 3 },
  txt: { fontFamily: FONT_FAMILY.bold, fontSize: 11.5, textAlign: 'center' },
  txtCompact: { fontSize: 10.5 },
});
