import { StyleSheet } from 'react-native';
import { Chip } from 'react-native-paper';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';

export function PillBadge({
  label,
  tone = 'teal',
}: {
  label: string;
  tone?: 'teal' | 'peach' | 'pink' | 'blue' | 'cobalt' | 'purple' | 'slate' | 'success' | 'warning' | 'danger' | 'info';
}) {
  const map = {
    teal: { bg: COLORS.softAqua, fg: COLORS.deepTeal },
    peach: { bg: '#FFEEE2', fg: '#9A3F18' },
    pink: { bg: COLORS.lightPink, fg: COLORS.pinkDeep },
    blue: { bg: '#DBEAFE', fg: '#1E40AF' },
    cobalt: { bg: '#1D4ED8', fg: '#FFFFFF' },
    purple: { bg: '#F3E8FF', fg: '#6B21A8' },
    slate: { bg: '#E2E8F0', fg: '#1E293B' },
    info: { bg: PALETTE.info.lighter, fg: PALETTE.info.darker },
    success: { bg: PALETTE.success.lighter, fg: PALETTE.success.darker },
    warning: { bg: PALETTE.warning.lighter, fg: PALETTE.warning.darker },
    danger: { bg: PALETTE.error.lighter, fg: PALETTE.error.darker },
  }[tone];

  return (
    <Chip
      compact
      style={[styles.badge, { backgroundColor: map.bg }]}
      textStyle={[styles.badgeText, { color: map.fg }]}
    >
      {label}
    </Chip>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: RADII.pill,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
    marginVertical: 2,
    marginHorizontal: 6,
  },
});
