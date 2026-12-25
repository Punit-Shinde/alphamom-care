import { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { AlphaMomBrandSvg } from '../AlphaMomBrandSvg';
import { COLORS, PALETTE, SHADOWS, TYPOGRAPHY } from '../../theme';

/**
 * AlphaMom Care Brand Logo rendered via crisp vector SVG.
 */
export function AlphaMomLogo({
  size = 54,
  variant = 'badge',
}: {
  size?: number;
  variant?: 'badge' | 'mark';
}) {
  if (variant === 'mark') {
    return (
      <View
        style={{
          width: size,
          height: size,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <AlphaMomBrandSvg size={size} withBackground={false} zoomed={false} />
      </View>
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.26),
        overflow: 'hidden',
      }}
    >
      <AlphaMomBrandSvg size={size} withBackground zoomed />
    </View>
  );
}

/**
 * Animated logo loading indicator replacing generic ActivityIndicator spinners.
 */
export function AlphaMomLoader({
  label = 'AlphaMom Care',
  subtitle,
  size = 78,
  showText = false,
}: {
  label?: string;
  subtitle?: string;
  size?: number;
  /** Page loading shows only the animated logo (the default); `label` is still read out by screen readers */
  showText?: boolean;
}) {
  const [pulse] = useState(() => new Animated.Value(0));
  // Optical centre: a little above the true middle, where a centred mark looks centred to the eye
  const { height: screenH } = useWindowDimensions();
  const opticalLift = Math.round(screenH * 0.03);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 950,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 950,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const logoScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.06] });
  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.24] });
  const ringOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.65, 0.16] });

  return (
    <View
      style={[styles.loaderWrap, { transform: [{ translateY: -opticalLift }] }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
    >
      <View style={styles.loaderStage}>
        <Animated.View
          style={[
            styles.loaderHalo,
            {
              width: size + 28,
              height: size + 28,
              borderRadius: Math.round((size + 28) * 0.34),
              transform: [{ scale: ringScale }],
              opacity: ringOpacity,
            },
          ]}
        />
        <Animated.View style={[styles.loaderLogoBox, { transform: [{ scale: logoScale }] }]}>
          <AlphaMomLogo size={size} variant="mark" />
        </Animated.View>
      </View>
      {showText ? <Text style={styles.loaderTitle}>{label}</Text> : null}
      {showText && subtitle ? <Text style={styles.loaderSub}>{subtitle}</Text> : null}
    </View>
  );
}

/**
 * AlphaMom Care Brand Emblem (transparent teal lotus cradle & mother-baby heart mark).
 */
export function AlphaMomEmblem({ size = 48 }: { size?: number }) {
  return <AlphaMomBrandSvg size={size} withBackground={false} zoomed />;
}

const styles = StyleSheet.create({
  loaderWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loaderStage: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  loaderHalo: {
    position: 'absolute',
    backgroundColor: COLORS.softAqua,
    borderWidth: 2,
    borderColor: PALETTE.info.light,
  },
  loaderLogoBox: {
    padding: 4,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    ...SHADOWS.card,
  },
  loaderTitle: {
    ...TYPOGRAPHY.h5,
    color: COLORS.deepTeal,
    marginTop: 6,
  },
  loaderSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.inkMuted,
    marginTop: 3,
  },
});
