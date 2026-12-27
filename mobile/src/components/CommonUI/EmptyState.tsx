import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HEADER_DIVIDER, COLORS, FONT_FAMILY, PALETTE } from '../../theme';
import { PrimaryButton } from './PrimaryButton';

/**
 * Centered empty-state display paired with an existing module illustration or Ionicon.
 * Best used with a title that says what is missing, a one-line `description` of why it is
 * worth adding, and an `action` (for example "+ Add Note") so the page offers the next step.
 * Title alone still works (the old "No records added yet." pages).
 */
export function EmptyState({
  imageSource,
  icon = 'sparkles-outline',
  title,
  subtitle,
  description,
  action,
  compact = false,
}: {
  imageSource?: ImageSourcePropType;
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  /** Older name for `description` */
  subtitle?: string;
  /** One line under the title: what this list is for */
  description?: string;
  /** A button under the text, usually the page's Add */
  action?: { label: string; onPress: () => void | Promise<unknown>; testID?: string };
  compact?: boolean;
}) {
  const iconSize = compact ? 64 : 84;
  const line = description ?? subtitle;
  // With a description the title is a heading (darker, bolder), as on a fresh page
  const isHeading = Boolean(line || action);
  return (
    <View style={[styles.emptyStateBox, compact && styles.emptyStateBoxCompact]}>
      {imageSource ? (
        <Image
          source={imageSource}
          style={{ width: iconSize, height: iconSize, borderRadius: compact ? 18 : 22 }}
          resizeMode="cover"
        />
      ) : (
        <View
          style={[
            styles.emptyIconCircle,
            {
              width: compact ? 52 : 64,
              height: compact ? 52 : 64,
              borderRadius: compact ? 16 : 20,
            },
          ]}
        >
          <Ionicons name={icon} size={compact ? 24 : 30} color={COLORS.deepTeal} />
        </View>
      )}
      <Text style={[styles.emptyStateTitle, isHeading && styles.emptyStateHeading]}>{title}</Text>
      {line ? (
        <View style={styles.emptyHeader}>
          <Text style={styles.emptyStateSub}>{line}</Text>
        </View>
      ) : null}
      {action ? (
        <View testID={action.testID} style={styles.emptyAction}>
          <PrimaryButton label={action.label} onPress={action.onPress} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  emptyStateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    paddingHorizontal: 14,
    gap: 8,
  },
  emptyStateBoxCompact: {
    paddingVertical: 12,
    gap: 6,
  },
  emptyIconCircle: {
    backgroundColor: COLORS.softAqua,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyStateTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13.5,
    color: PALETTE.grey[700],
    textAlign: 'center',
    lineHeight: 19,
  },
  emptyStateHeading: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 15,
    lineHeight: 21,
    color: COLORS.ink,
  },
  emptyHeader: { ...HEADER_DIVIDER, alignSelf: 'stretch' },
  emptyStateSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    color: COLORS.inkMuted,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 340,
  },
  emptyAction: {
    marginTop: 4,
    minWidth: 180,
  },
});
