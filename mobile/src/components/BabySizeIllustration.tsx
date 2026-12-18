import React from 'react';
import { Image, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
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
  papaya: require('../../assets/illustrations/baby-size/papaya.jpg'),
  watermelon: require('../../assets/illustrations/baby-size/watermelon.jpg'),
};

/**
 * Detailed botanical illustrations for weekly baby size comparisons:
 * uses generated editorial artwork for 13 stages and gradient-shaded vector art
 * for Coconut and Winter melon (plus fallback sprout).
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

  const renderDetailedSvg = () => {
    if (key.includes('coconut')) {
      return (
        <G>
          <Defs>
            <RadialGradient id="cocoShell" cx="38%" cy="32%" r="65%">
              <Stop offset="0%" stopColor="#9C6644" />
              <Stop offset="55%" stopColor="#7F4F24" />
              <Stop offset="100%" stopColor="#4A2511" />
            </RadialGradient>
            <RadialGradient id="cocoMeat" cx="45%" cy="40%" r="60%">
              <Stop offset="0%" stopColor="#FFFFFF" />
              <Stop offset="75%" stopColor="#F5EFE6" />
              <Stop offset="100%" stopColor="#E6DCCF" />
            </RadialGradient>
          </Defs>
          {/* Ground shadow */}
          <Ellipse cx="24" cy="40" rx="16" ry="3" fill="#E8DDD3" />
          {/* Whole fibrous brown coconut in back-left */}
          <Circle cx="18" cy="23" r="11" fill="url(#cocoShell)" stroke="#4A2511" strokeWidth="1" />
          <Path d="M11 18 Q16 14 23 16" stroke="#B08968" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity={0.7} />
          <Path d="M10 24 Q14 28 19 29" stroke="#582F0E" strokeWidth="1" strokeLinecap="round" fill="none" opacity={0.6} />
          <Circle cx="14" cy="18" r="1.2" fill="#3D1E0D" />
          <Circle cx="17.5" cy="16.5" r="1.2" fill="#3D1E0D" />
          <Circle cx="16.5" cy="20" r="1.1" fill="#3D1E0D" />
          {/* Halved coconut in front-right */}
          <Circle cx="29" cy="27" r="10.5" fill="#6F4518" stroke="#4A2511" strokeWidth="1" />
          <Circle cx="29" cy="27" r="8.8" fill="url(#cocoMeat)" />
          <Circle cx="29" cy="27" r="5.6" fill="#EDF4F4" stroke="#DCE7E7" strokeWidth="0.8" />
          <Path d="M25 23 Q29 21 33 24" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </G>
      );
    }

    if (key.includes('winter')) {
      return (
        <G>
          <Defs>
            <LinearGradient id="melonBody" x1="0%" y1="15%" x2="85%" y2="85%">
              <Stop offset="0%" stopColor="#A9CBA8" />
              <Stop offset="45%" stopColor="#77A97C" />
              <Stop offset="100%" stopColor="#4A7A53" />
            </LinearGradient>
            <RadialGradient id="melonCut" cx="45%" cy="45%" r="60%">
              <Stop offset="0%" stopColor="#F5FAF3" />
              <Stop offset="75%" stopColor="#E4F0DF" />
              <Stop offset="100%" stopColor="#CBE0C4" />
            </RadialGradient>
          </Defs>
          {/* Ground shadow */}
          <Ellipse cx="24" cy="39" rx="16" ry="3" fill="#E4ECE2" />
          {/* Whole oblong waxy winter melon / ash gourd */}
          <Ellipse cx="21" cy="25" rx="12.5" ry="11.5" fill="url(#melonBody)" stroke="#3D6B46" strokeWidth="1" />
          {/* Subtle powdery wax bloom & ribs */}
          <Path d="M15 16 Q13 25 16 34" stroke="#CDE2CA" strokeWidth="1.4" fill="none" opacity={0.75} />
          <Path d="M21 14 Q19 25 21 36" stroke="#CDE2CA" strokeWidth="1.4" fill="none" opacity={0.6} />
          <Path d="M26 16 Q28 25 26 34" stroke="#5B8C63" strokeWidth="1" fill="none" opacity={0.5} />
          {/* Short vine stem & leaf */}
          <Path d="M21 13.5 C21 10, 23 8.5, 25 8" stroke="#4D774E" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <Path d="M22 11 C18 8, 13 9, 14 13 C17 14, 21 13, 22 11 Z" fill="#639A67" stroke="#3D6B46" strokeWidth="0.8" />
          {/* Cross-section slice in front */}
          <Circle cx="31" cy="29" r="8" fill="#5D8F63" stroke="#3D6B46" strokeWidth="0.9" />
          <Circle cx="31" cy="29" r="6.7" fill="url(#melonCut)" />
          <Ellipse cx="29" cy="27.5" rx="1" ry="0.6" transform="rotate(-30 29 27.5)" fill="#C2B280" />
          <Ellipse cx="33" cy="28" rx="1" ry="0.6" transform="rotate(25 33 28)" fill="#C2B280" />
          <Ellipse cx="31" cy="31.5" rx="1" ry="0.6" fill="#C2B280" />
        </G>
      );
    }

    // Fallback sprout
    return (
      <G>
        <Circle cx="24" cy="28" r="8" fill={COLORS.pastelTeal} />
        <Path d="M24 20 Q28 13 34 15 Q31 21 24 20 Z" fill={COLORS.deepTeal} />
        <Line x1="24" y1="20" x2="24" y2="28" stroke={COLORS.deepTeal} strokeWidth="2" />
      </G>
    );
  };

  return (
    <View style={[boxStyle, { alignItems: 'center', justifyContent: 'center' }]}>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        {renderDetailedSvg()}
      </Svg>
    </View>
  );
}
