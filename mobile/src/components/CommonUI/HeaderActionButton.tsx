import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';

/**
 * Consistent compact action pill placed top-right inside card headers
 * (e.g. "+ Add", "Edit", "Hide") so every card places its action identically.
 */
export function HeaderActionButton({
  label,
  onPress,
  tone = 'teal',
}: {
  label: string;
  onPress: () => void;
  tone?: 'teal' | 'soft' | 'outline' | 'cancel' | 'peach' | 'pink';
}) {
  const palette =
    tone === 'peach'
      ? { bg: COLORS.peachDeep, fg: '#FFFFFF', border: COLORS.peachDeep }
      : tone === 'pink'
      ? { bg: COLORS.pinkDeep, fg: '#FFFFFF', border: COLORS.pinkDeep }
      : tone === 'outline'
      ? { bg: 'transparent', fg: COLORS.deepTeal, border: COLORS.deepTeal }
      : tone === 'cancel'
      ? { bg: 'transparent', fg: COLORS.ink, border: PALETTE.grey[400] }
      : tone === 'soft'
      ? { bg: 'transparent', fg: COLORS.deepTeal, border: COLORS.deepTeal }
      : { bg: COLORS.deepTeal, fg: '#FFFFFF', border: COLORS.deepTeal };

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={onPress}
      accessibilityRole="button"
      style={[
        styles.headerActionBtn,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <Text style={[styles.headerActionTxt, { color: palette.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  headerActionBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    minHeight: 36,
    borderRadius: RADII.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerActionTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
  },
});
