import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HEADER_DIVIDER, COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../../theme';
import { PillBadge, type PillTone } from './PillBadge';

/**
 * Pharmacy-style compact summary navigation card that links to a dedicated sub-page.
 */
export function SummaryLinkCard({
  title,
  subtitle,
  imageSource,
  icon = 'list-outline',
  count,
  badgeText,
  badgeTone = 'teal',
  badgeSmall = false,
  onPress,
}: {
  title: string;
  subtitle: string;
  imageSource?: ImageSourcePropType;
  icon?: keyof typeof Ionicons.glyphMap;
  count?: number;
  badgeText?: string;
  badgeTone?: PillTone;
  /** Small, quiet badge (Coming soon). */
  badgeSmall?: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      accessibilityRole="button"
      style={styles.summaryLinkCard}
    >
      {imageSource ? (
        <Image source={imageSource} style={styles.summaryLinkThumb} resizeMode="cover" />
      ) : (
        <View style={styles.summaryLinkIconBox}>
          <Ionicons name={icon} size={20} color={COLORS.deepTeal} />
        </View>
      )}
      <View style={[HEADER_DIVIDER, { flex: 1 }]}>
        <Text style={styles.summaryLinkTitle} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.summaryLinkSub} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {typeof count === 'number' ? (
        <View style={styles.accordionCountPill}>
          <Text style={styles.accordionCountTxt}>{count}</Text>
        </View>
      ) : badgeText ? (
        <PillBadge label={badgeText} tone={badgeTone} size={badgeSmall ? 'sm' : 'md'} />
      ) : null}
      <Ionicons name="chevron-forward" size={16} color={COLORS.deepTeal} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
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
  summaryLinkCard: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    borderRadius: RADII.lg,
    padding: 13,
    marginBottom: 12,
    ...SHADOWS.z1,
  },
  summaryLinkThumb: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.softAqua,
  },
  summaryLinkIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.softAqua,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryLinkTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 14.5,
    color: COLORS.ink,
  },
  summaryLinkSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    color: PALETTE.grey[700],
    marginTop: 2,
  },
});
