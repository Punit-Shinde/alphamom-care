import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONT_FAMILY, PALETTE } from '../../theme';

/** Centered empty-state display paired with an existing module illustration or Ionicon. */
export function EmptyState({
  imageSource,
  icon = 'sparkles-outline',
  title,
  subtitle,
  compact = false,
}: {
  imageSource?: ImageSourcePropType;
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  compact?: boolean;
}) {
  const iconSize = compact ? 64 : 84;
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
      <Text style={styles.emptyStateTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptyStateSub}>{subtitle}</Text> : null}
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
  emptyStateSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    color: COLORS.inkMuted,
    textAlign: 'center',
    lineHeight: 17,
  },
});
