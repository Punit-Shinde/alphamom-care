import { StyleSheet, Text, View } from 'react-native';
import { Chip } from 'react-native-paper';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';
import type { AppIconName } from '../../utils/appIcons';
import { AppIcon } from './AppIcon';

export type PillTone =
  | 'teal' | 'peach' | 'pink' | 'blue' | 'cobalt' | 'purple' | 'slate' | 'success' | 'warning' | 'danger' | 'info' | 'muted';

export function PillBadge({
  label,
  tone = 'teal',
  size = 'md',
  icon,
}: {
  label: string;
  tone?: PillTone;
  /** sm: a quiet, small pill (e.g. "Coming soon") that does not compete with the card. */
  size?: 'sm' | 'md';
  /** An icon before the label, in the badge's text colour */
  icon?: AppIconName;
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
    muted: { bg: PALETTE.grey[100], fg: PALETTE.grey[600] },
  }[tone];

  if (size === 'sm') {
    return (
      <View style={[styles.smBadge, { backgroundColor: map.bg }, icon && styles.smRow]}>
        {icon ? <AppIcon name={icon} size={11} color={map.fg} /> : null}
        <Text style={[styles.smBadgeText, { color: map.fg }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    );
  }

  return (
    <Chip
      compact
      // A badge is a label, not a control: the default "button" role renders a <button> on web,
      // which is invalid inside a touchable card (also a <button>).
      accessibilityRole="text"
      style={[styles.badge, { backgroundColor: map.bg }]}
      textStyle={[styles.badgeText, { color: map.fg }]}
      icon={icon ? () => <AppIcon name={icon} size={14} color={map.fg} /> : undefined}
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
  smBadge: {
    borderRadius: RADII.pill,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  smRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  smBadgeText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 10.5,
  },
});
