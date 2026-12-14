import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import type { BabyIllustrationVariant } from './utils';

export function BabyAvatarSvg({
  variant,
  size = 56,
}: {
  variant: BabyIllustrationVariant;
  size?: number;
}) {
  if (variant === 'girl') {
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect width="100" height="100" fill="#FAF1EC" />
        <Circle cx="18" cy="22" r="3" fill="#F5B889" />
        <Circle cx="82" cy="24" r="2.5" fill="#72C4BE" />
        {/* Hair & Buns */}
        <Circle cx="24" cy="34" r="10" fill="#1F6366" />
        <Circle cx="76" cy="34" r="10" fill="#1F6366" />
        <Circle cx="50" cy="48" r="26" fill="#1F6366" />
        {/* Pink Bow */}
        <Circle cx="27" cy="26" r="6" fill="#F29CA8" />
        <Circle cx="21" cy="29" r="5" fill="#F29CA8" />
        <Circle cx="25" cy="28" r="2.5" fill="#FDFBF8" />
        {/* Face */}
        <Circle cx="24" cy="54" r="5" fill="#F6C8AE" />
        <Circle cx="76" cy="54" r="5" fill="#F6C8AE" />
        <Circle cx="50" cy="53" r="24" fill="#FBD5BE" />
        {/* Bangs */}
        <Path d="M26 44 Q42 29 52 38 Q63 29 74 44 Q64 26 50 26 Q35 26 26 44 Z" fill="#1F6366" />
        {/* Cheeks */}
        <Ellipse cx="36" cy="59" rx="5.2" ry="3.2" fill="#F29CA8" opacity={0.85} />
        <Ellipse cx="64" cy="59" rx="5.2" ry="3.2" fill="#F29CA8" opacity={0.85} />
        {/* Eyes & Smile */}
        <Circle cx="40" cy="51" r="3" fill="#1F6366" />
        <Circle cx="60" cy="51" r="3" fill="#1F6366" />
        <Circle cx="41" cy="50" r="1" fill="#FFFFFF" />
        <Circle cx="61" cy="50" r="1" fill="#FFFFFF" />
        <Path d="M44 61 Q50 67 56 61" stroke="#1F6366" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        {/* Collar / Shirt */}
        <Path d="M27 88 Q29 75 50 75 Q71 75 73 88 Z" fill="#F29CA8" />
        <Path d="M41 75 Q50 82 59 75 Z" fill="#FDFBF8" />
      </Svg>
    );
  }

  if (variant === 'boy') {
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect width="100" height="100" fill="#CCEDE6" />
        <Circle cx="20" cy="24" r="3" fill="#F29CA8" />
        <Circle cx="81" cy="28" r="3" fill="#F5B889" />
        {/* Shoulders / Bib */}
        <Path d="M26 90 Q28 74 50 74 Q72 74 74 90 Z" fill="#1F6366" />
        <Path d="M38 74 Q50 87 62 74 Z" fill="#FDFBF8" />
        {/* Ears */}
        <Circle cx="24" cy="53" r="5.2" fill="#F6C8AE" />
        <Circle cx="76" cy="53" r="5.2" fill="#F6C8AE" />
        {/* Face */}
        <Circle cx="50" cy="52" r="24.5" fill="#FBD5BE" />
        {/* Hair & Curl */}
        <Path d="M26 45 Q29 24 52 24 Q72 25 74 44 Q64 31 50 32 Q35 32 26 45 Z" fill="#1F6366" />
        <Path d="M48 25 Q54 15 62 21 Q55 25 53 28 Z" fill="#1F6366" />
        {/* Cheeks */}
        <Ellipse cx="36" cy="58" rx="5.2" ry="3.2" fill="#F29CA8" opacity={0.85} />
        <Ellipse cx="64" cy="58" rx="5.2" ry="3.2" fill="#F29CA8" opacity={0.85} />
        {/* Eyes & Smile */}
        <Circle cx="40" cy="50" r="3" fill="#1F6366" />
        <Circle cx="60" cy="50" r="3" fill="#1F6366" />
        <Circle cx="41" cy="49" r="1" fill="#FFFFFF" />
        <Circle cx="61" cy="49" r="1" fill="#FFFFFF" />
        <Path d="M44 60 Q50 66 56 60" stroke="#1F6366" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      </Svg>
    );
  }

  if (variant === 'newborn') {
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect width="100" height="100" fill="#FBF1E5" />
        <Circle cx="22" cy="23" r="2.8" fill="#F29CA8" />
        <Circle cx="78" cy="24" r="3" fill="#72C4BE" />
        {/* Swaddle body */}
        <Ellipse cx="50" cy="70" rx="22" ry="18" fill="#FDFBF8" />
        <Path d="M31 66 Q50 78 69 66" stroke="#F29CA8" strokeWidth="4" fill="none" strokeLinecap="round" />
        <Path d="M34 75 Q50 85 66 75" stroke="#CBECE8" strokeWidth="4" fill="none" strokeLinecap="round" />
        {/* Hood / Bonnet */}
        <Circle cx="50" cy="42" r="23" fill="#CBECE8" />
        <Circle cx="50" cy="44" r="18" fill="#FBD5BE" />
        <Path d="M45 30 Q51 24 55 31" stroke="#1F6366" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        {/* Closed happy sleeping eyes */}
        <Path d="M39 44 Q42.5 47 46 44" stroke="#1F6366" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        <Path d="M54 44 Q57.5 47 61 44" stroke="#1F6366" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        <Ellipse cx="38" cy="49" rx="4" ry="2.5" fill="#F29CA8" opacity={0.85} />
        <Ellipse cx="62" cy="49" rx="4" ry="2.5" fill="#F29CA8" opacity={0.85} />
        <Path d="M47 53 Q50 56 53 53" stroke="#1F6366" strokeWidth="2" strokeLinecap="round" fill="none" />
      </Svg>
    );
  }

  if (variant === 'bear') {
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect width="100" height="100" fill="#FBF1E5" />
        <Circle cx="24" cy="20" r="2.8" fill="#72C4BE" />
        <Circle cx="80" cy="24" r="2.5" fill="#F29CA8" />
        {/* Ears */}
        <Circle cx="29" cy="33" r="11" fill="#F5B889" />
        <Circle cx="29" cy="33" r="6" fill="#FDFBF8" />
        <Circle cx="71" cy="33" r="11" fill="#F5B889" />
        <Circle cx="71" cy="33" r="6" fill="#FDFBF8" />
        {/* Head */}
        <Circle cx="50" cy="54" r="27" fill="#F5B889" />
        {/* Snout */}
        <Ellipse cx="50" cy="61" rx="12" ry="9.5" fill="#FDFBF8" />
        {/* Nose & Smile */}
        <Ellipse cx="50" cy="57" rx="4.2" ry="3" fill="#1F6366" />
        <Path d="M46 64 Q50 67.5 54 64" stroke="#1F6366" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        {/* Eyes & Blush */}
        <Circle cx="39" cy="49" r="3" fill="#1F6366" />
        <Circle cx="61" cy="49" r="3" fill="#1F6366" />
        <Ellipse cx="32" cy="56" rx="4.5" ry="2.8" fill="#F29CA8" opacity={0.8} />
        <Ellipse cx="68" cy="56" rx="4.5" ry="2.8" fill="#F29CA8" opacity={0.8} />
      </Svg>
    );
  }

  if (variant === 'bunny') {
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect width="100" height="100" fill="#FAF1EC" />
        {/* Ears */}
        <Ellipse cx="38" cy="28" rx="7.5" ry="18" transform="rotate(-10 38 28)" fill="#FDFBF8" />
        <Ellipse cx="38" cy="28" rx="4" ry="12" transform="rotate(-10 38 28)" fill="#F29CA8" />
        <Ellipse cx="62" cy="28" rx="7.5" ry="18" transform="rotate(10 62 28)" fill="#FDFBF8" />
        <Ellipse cx="62" cy="28" rx="4" ry="12" transform="rotate(10 62 28)" fill="#F29CA8" />
        {/* Face */}
        <Ellipse cx="50" cy="60" rx="25" ry="22" fill="#FDFBF8" />
        <Ellipse cx="35" cy="63" rx="4.8" ry="3" fill="#F29CA8" opacity={0.75} />
        <Ellipse cx="65" cy="63" rx="4.8" ry="3" fill="#F29CA8" opacity={0.75} />
        <Circle cx="40" cy="57" r="2.8" fill="#1F6366" />
        <Circle cx="60" cy="57" r="2.8" fill="#1F6366" />
        <Path d="M47 63 L53 63 L50 66 Z" fill="#F29CA8" />
        <Path d="M45 69 Q50 73 55 69" stroke="#1F6366" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      </Svg>
    );
  }

  if (variant === 'star') {
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect width="100" height="100" fill="#EFEFF9" />
        <Circle cx="22" cy="24" r="3" fill="#72C4BE" />
        <Circle cx="80" cy="76" r="3" fill="#F29CA8" />
        {/* Star */}
        <Path
          d="M50 16 L60 36 L82 39 L66 55 L70 77 L50 66 L30 77 L34 55 L18 39 L40 36 Z"
          fill="#F5B889"
          stroke="#F5B889"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <Ellipse cx="40" cy="53" rx="4" ry="2.5" fill="#F29CA8" opacity={0.85} />
        <Ellipse cx="60" cy="53" rx="4" ry="2.5" fill="#F29CA8" opacity={0.85} />
        <Circle cx="43" cy="48" r="2.6" fill="#1F6366" />
        <Circle cx="57" cy="48" r="2.6" fill="#1F6366" />
        <Path d="M46 56 Q50 60 54 56" stroke="#1F6366" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      </Svg>
    );
  }

  // variant === 'cradle'
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect width="100" height="100" fill="#CCEDE6" />
      {/* Crescent moon */}
      <Path
        d="M58 21 A27 27 0 1 0 79 64 A21 21 0 1 1 58 21 Z"
        fill="#F5B889"
      />
      {/* Twinkling star & heart */}
      <Path
        d="M65 36 L68 43 L75 45 L69 50 L71 57 L65 53 L59 57 L61 50 L55 45 L62 43 Z"
        fill="#FDFBF8"
      />
      <Circle cx="76" cy="27" r="3" fill="#F29CA8" />
      <Circle cx="24" cy="29" r="2.5" fill="#FDFBF8" />
    </Svg>
  );
}
