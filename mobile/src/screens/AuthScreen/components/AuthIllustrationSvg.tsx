import React, { useId } from 'react';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import { ALPHAMOM_EMBLEM_PATH } from '../../../components/AlphaMomBrandSvg';

/**
 * Hero illustration for the Welcome screen: layered floating care-cards,
 * maternal-baby emblem, cycle/growth indicators, and soft decorative rings
 * on a teal canvas — inspired by modern clean product onboarding art.
 */
export function WelcomeHeroIllustration({ width = 320, height = 250 }: { width?: number; height?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  return (
    <Svg width={width} height={height} viewBox="0 0 360 270">
      <Defs>
        <LinearGradient id={`${uid}-card`} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.96} />
          <Stop offset="100%" stopColor="#E6FAF8" stopOpacity={0.92} />
        </LinearGradient>
        <LinearGradient id={`${uid}-glass`} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.34} />
          <Stop offset="100%" stopColor="#BDF4F2" stopOpacity={0.18} />
        </LinearGradient>
        <LinearGradient id={`${uid}-emblem`} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#0EA5B0" />
          <Stop offset="60%" stopColor="#2B6E70" />
          <Stop offset="100%" stopColor="#DE7D59" />
        </LinearGradient>
        <LinearGradient id={`${uid}-bar`} x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0%" stopColor="#14B8C4" />
          <Stop offset="100%" stopColor="#5BB5B5" />
        </LinearGradient>
      </Defs>

      {/* Subtle decorative backdrop rings & botanical curves */}
      <Circle cx="180" cy="134" r="108" fill="#FFFFFF" opacity={0.07} />
      <Circle cx="180" cy="134" r="82" fill="none" stroke="#FFFFFF" strokeWidth={1.2} strokeDasharray="5 5" opacity={0.22} />
      <Circle cx="58" cy="76" r="16" fill="#FFFFFF" opacity={0.12} />
      <Circle cx="308" cy="84" r="10" fill="#FFD8BE" opacity={0.36} />
      <Circle cx="318" cy="186" r="18" fill="#FFFFFF" opacity={0.1} />
      <Path
        d="M 28 192 Q 52 162 72 184 T 106 164"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={1.5}
        opacity={0.24}
      />

      {/* Main centered care dashboard card */}
      <Rect x="100" y="54" width="168" height="176" rx="20" fill="#0B5F66" opacity={0.18} />
      <Rect x="96" y="48" width="168" height="176" rx="20" fill={`url(#${uid}-card)`} />

      {/* Header dot & progress pills inside main card */}
      <Circle cx="120" cy="74" r="10" fill="#D5F6F4" />
      <Circle cx="120" cy="74" r="4.5" fill="#149BA6" />
      <Rect x="138" y="68" width="76" height="6" rx="3" fill="#B7E4DF" />
      <Rect x="138" y="79" width="48" height="5" rx="2.5" fill="#DCEFEF" />

      {/* AlphaMom emblem badge centered inside card */}
      <Circle cx="144" cy="128" r="24" fill="#EEF8F6" stroke="#B7E4DF" strokeWidth={1.5} />
      <G transform="translate(115, 99) scale(0.056)">
        <Path d={ALPHAMOM_EMBLEM_PATH} fill={`url(#${uid}-emblem)`} fillRule="evenodd" />
      </G>

      {/* Checklist lines beside emblem */}
      <Rect x="180" y="112" width="64" height="6" rx="3" fill="#2B6E70" opacity={0.75} />
      <Rect x="180" y="125" width="52" height="5" rx="2.5" fill="#919EAB" opacity={0.55} />
      <Rect x="180" y="137" width="60" height="5" rx="2.5" fill="#919EAB" opacity={0.4} />

      {/* Bottom progress bar & milestone pill inside main card */}
      <Rect x="114" y="168" width="132" height="10" rx="5" fill="#E6F4F3" />
      <Rect x="114" y="168" width="94" height="10" rx="5" fill={`url(#${uid}-bar)`} />
      <Rect x="114" y="188" width="56" height="16" rx="8" fill="#FFF0E6" />
      <Circle cx="124" cy="196" r="3.5" fill="#DE7D59" />
      <Rect x="132" y="193.5" width="28" height="5" rx="2.5" fill="#C96A3B" opacity={0.7} />
      <Rect x="178" y="188" width="68" height="16" rx="8" fill="#E3F8F7" />
      <Rect x="188" y="193.5" width="48" height="5" rx="2.5" fill="#149BA6" opacity={0.75} />

      {/* Floating top-left glassmorphic vitals/wave tile */}
      <Rect
        x="40"
        y="34"
        width="104"
        height="58"
        rx="14"
        fill={`url(#${uid}-glass)`}
        stroke="#FFFFFF"
        strokeWidth={1.2}
        strokeOpacity={0.55}
      />
      <Circle cx="60" cy="54" r="9" fill="#FFFFFF" opacity={0.9} />
      <Path
        d="M 56 54 C 56 51.5 59.5 51 60 53.3 C 60.5 51 64 51.5 64 54 C 64 57 60 59.5 60 59.5 C 60 59.5 56 57 56 54 Z"
        fill="#DE7D59"
      />
      <Path
        d="M 50 78 Q 66 64 82 74 T 114 68 T 132 76"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={2.2}
        strokeLinecap="round"
      />

      {/* Floating bottom-right mini calendar/milestone tile */}
      <Rect x="228" y="156" width="92" height="72" rx="15" fill="#0B5F66" opacity={0.18} />
      <Rect x="224" y="152" width="92" height="72" rx="15" fill="#FFFFFF" opacity={0.96} />
      <Rect x="236" y="164" width="68" height="12" rx="6" fill="#E3F8F7" />
      <Circle cx="246" cy="170" r="3" fill="#149BA6" />
      <Rect x="254" y="167.5" width="40" height="5" rx="2.5" fill="#2B6E70" opacity={0.7} />
      {/* Mini chart bars */}
      <Rect x="240" y="198" width="10" height="14" rx="4" fill="#B7E4DF" />
      <Rect x="256" y="190" width="10" height="22" rx="4" fill="#5BB5B5" />
      <Rect x="272" y="184" width="10" height="28" rx="4" fill="#149BA6" />
      <Rect x="288" y="193" width="10" height="19" rx="4" fill="#FFD8BE" />

      {/* Small floating check badge top-right */}
      <Circle cx="276" cy="68" r="14" fill="#FFFFFF" opacity={0.92} />
      <Path
        d="M 270 68 L 274.2 72.2 L 282.5 63.8"
        fill="none"
        stroke="#149BA6"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Subtle decorative motif for Login & Sign up hero headers:
 * delicate concentric circles, floating care-ring shapes, and a soft peeking phone-card outline.
 */
export function AuthHeaderMotifSvg({ width = 180, height = 135 }: { width?: number; height?: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 180 135">
      {/* Swirling outline loops */}
      <Path
        d="M 85 10 C 125 -5, 168 20, 150 56 C 138 78, 108 66, 122 44 C 134 26, 170 36, 176 74"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={1.5}
        opacity={0.22}
      />
      {/* Soft floating lotus/circle accents */}
      <Circle cx="36" cy="94" r="22" fill="#FFFFFF" opacity={0.1} />
      <Circle cx="36" cy="94" r="13" fill="none" stroke="#FFFFFF" strokeWidth={1.5} opacity={0.22} />
      <Circle cx="68" cy="110" r="12" fill="#FFFFFF" opacity={0.12} />

      {/* Peeking rounded mini-phone / care card on the bottom-right */}
      <Rect x="78" y="42" width="96" height="106" rx="18" fill="#0B4F55" opacity={0.4} />
      <Rect x="82" y="46" width="88" height="100" rx="15" fill="#FFFFFF" opacity={0.95} />
      <Rect x="114" y="52" width="24" height="5" rx="2.5" fill="#1C252E" opacity={0.8} />
      <Rect x="94" y="68" width="64" height="28" rx="8" fill="#E9FBF9" />
      <Circle cx="106" cy="82" r="6" fill="#149BA6" opacity={0.85} />
      <Rect x="118" y="77" width="32" height="4.5" rx="2.2" fill="#2B6E70" opacity={0.65} />
      <Rect x="118" y="85" width="22" height="4" rx="2" fill="#919EAB" opacity={0.5} />
      <Rect x="94" y="102" width="44" height="6" rx="3" fill="#DDE8E8" />
    </Svg>
  );
}
