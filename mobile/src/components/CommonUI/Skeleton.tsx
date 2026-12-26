import React, { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { t, useLanguage } from '../../i18n/translations';
import { COLORS, PALETTE, RADII } from '../../theme';

/**
 * Grey shapes in the layout of what is loading, pulsing gently, so the page has its shape before
 * the data arrives (on a slow network as well as on the phone). One pulse drives the whole group.
 */
export function SkeletonGroup({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const lang = useLanguage();
  const reduce = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (reduce) return undefined;
    opacity.set(withRepeat(withTiming(0.45, { duration: 800, easing: Easing.inOut(Easing.ease) }), -1, true));
    return () => cancelAnimation(opacity);
  }, [reduce, opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t(lang, 'loading')}
      style={[style, pulse]}
      testID="skeleton"
    >
      {children}
    </Animated.View>
  );
}

/** One grey shape: a line of text, a title, a picture or a button. */
export function Bone({
  width = '100%',
  height = 12,
  radius = 6,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[{ width, height, borderRadius: radius, backgroundColor: PALETTE.grey[300] }, style]} />;
}

/** A card-shaped placeholder: optional round picture, a title and a few lines. */
export function SkeletonCard({
  lines = 2,
  avatar = false,
  tall,
  style,
}: {
  lines?: number;
  avatar?: boolean;
  /** A chart, calendar or picture area under the title */
  tall?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.card, style]}>
      <View style={styles.row}>
        {avatar ? <Bone width={40} height={40} radius={20} /> : null}
        <View style={{ flex: 1, gap: 8 }}>
          <Bone width="55%" height={14} />
          {lines > 0 ? <Bone width="35%" height={10} /> : null}
        </View>
      </View>
      {tall ? <Bone height={tall} radius={RADII.sm} style={{ marginTop: 14 }} /> : null}
      {Array.from({ length: Math.max(0, lines - 1) }, (_, i) => (
        <Bone key={i} width={i % 2 ? '70%' : '90%'} height={10} style={{ marginTop: 10 }} />
      ))}
    </View>
  );
}

/** A list of cards, for lists and sub pages. */
export function SkeletonList({ count = 3, avatar = false, style }: { count?: number; avatar?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <SkeletonGroup style={[styles.page, style]}>
      {Array.from({ length: count }, (_, i) => (
        <SkeletonCard key={i} avatar={avatar} lines={i === 0 ? 3 : 2} />
      ))}
    </SkeletonGroup>
  );
}

/** A whole tab: a summary block at the top, then cards. */
export function SkeletonPage({
  hero = 140,
  cards = 3,
  chart,
  style,
}: {
  /** Height of the summary block at the top (0 for none) */
  hero?: number;
  cards?: number;
  /** Cards hold a chart or calendar of this height */
  chart?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <SkeletonGroup style={[styles.page, { flex: 1 }, style]}>
      {hero ? <Bone height={hero} radius={RADII.lg} style={{ marginBottom: 14 }} /> : null}
      {Array.from({ length: cards }, (_, i) => (
        <SkeletonCard key={i} lines={2} tall={chart} />
      ))}
    </SkeletonGroup>
  );
}

/** Content that has just loaded fades in instead of appearing all at once. */
export function FadeInView({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  return (
    <Animated.View entering={reduce ? undefined : FadeIn.duration(220)} style={style}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingHorizontal: 16,
    paddingTop: 16,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: RADII.lg,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
