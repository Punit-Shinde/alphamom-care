import React from 'react';
import { Image, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { COLORS, PALETTE } from '../theme';

const BABY_SIZE_IMAGES: Record<string, any> = {
  poppy: require('../../assets/illustrations/baby-size/poppy-seed.jpg'),
  sesame: require('../../assets/illustrations/baby-size/sesame-seed.jpg'),
  lentil: require('../../assets/illustrations/baby-size/lentil.jpg'),
  kidney: require('../../assets/illustrations/baby-size/kidney-bean.jpg'),
  strawberry: require('../../assets/illustrations/baby-size/strawberry.jpg'),
  lime: require('../../assets/illustrations/baby-size/lime.jpg'),
  lemon: require('../../assets/illustrations/baby-size/lemon.jpg'),
  avocado: require('../../assets/illustrations/baby-size/avocado.jpg'),
  banana: require('../../assets/illustrations/baby-size/banana.jpg'),
  corn: require('../../assets/illustrations/baby-size/ear-of-corn.jpg'),
  eggplant: require('../../assets/illustrations/baby-size/eggplant.jpg'),
  coconut: require('../../assets/illustrations/baby-size/coconut.jpg'),
  papaya: require('../../assets/illustrations/baby-size/papaya.jpg'),
  winter: require('../../assets/illustrations/baby-size/winter-melon.jpg'),
  watermelon: require('../../assets/illustrations/baby-size/watermelon.jpg'),
};

/**
 * Detailed botanical illustrations for weekly baby size comparisons:
 * editorial artwork for all 15 weekly size milestones (plus fallback vector sprout).
 */
export function BabySizeIllustration({
  comparison,
  size = 56,
  bgColor = '#FFF8F5',
  banner = false,
  bannerRadius = 0,
}: {
  comparison?: string;
  size?: number;
  bgColor?: string;
  /** Fill the parent's width at height `size`, rounded on top only (card cover image). */
  banner?: boolean;
  bannerRadius?: number;
}) {
  const boxStyle = banner
    ? {
        width: '100%' as const,
        height: size,
        borderTopLeftRadius: bannerRadius,
        borderTopRightRadius: bannerRadius,
        overflow: 'hidden' as const,
        backgroundColor: bgColor,
      }
    : {
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.26),
        overflow: 'hidden' as const,
        backgroundColor: bgColor,
        borderWidth: 1,
        borderColor: PALETTE.grey[200],
      };
  const key = String(comparison || '').trim().toLowerCase();

  const matchedKey = Object.keys(BABY_SIZE_IMAGES).find((k) => key.includes(k));
  if (matchedKey) {
    return (
      <View style={boxStyle}>
        <Image
          source={BABY_SIZE_IMAGES[matchedKey]}
          style={{ width: banner ? '100%' : size, height: size }}
          // Banner is wider than the square art: show it whole on its matching cream background
          resizeMode={banner ? 'contain' : 'cover'}
        />
      </View>
    );
  }

  return (
    <View style={[boxStyle, { alignItems: 'center', justifyContent: 'center' }]}>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Circle cx="24" cy="28" r="8" fill={COLORS.pastelTeal} />
        <Path d="M24 20 Q28 13 34 15 Q31 21 24 20 Z" fill={COLORS.deepTeal} />
        <Line x1="24" y1="20" x2="24" y2="28" stroke={COLORS.deepTeal} strokeWidth="2" />
      </Svg>
    </View>
  );
}
