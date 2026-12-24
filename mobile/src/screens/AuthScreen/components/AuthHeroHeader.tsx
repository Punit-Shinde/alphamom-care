import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { t, type Language } from '../../../i18n/translations';
import { COLORS, PALETTE } from '../../../theme';
import { AuthHeaderMotifSvg, WelcomeHeroIllustration } from './AuthIllustrationSvg';
import { styles } from '../styles';

/**
 * Full-bleed teal gradient hero background rendered with react-native-svg
 * (works natively across Android, iOS, and Web without extra native modules).
 */
export function TealHeroBackdrop() {
  return (
    <View pointerEvents="none" style={styles.heroBgWrap}>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 400 420">
        <Defs>
          <LinearGradient id="alphaHeroGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={COLORS.pastelTeal} />
            <Stop offset="55%" stopColor={COLORS.deepTeal} />
            <Stop offset="100%" stopColor={PALETTE.info.darker} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="400" height="420" fill="url(#alphaHeroGrad)" />
        <Circle cx="360" cy="40" r="110" fill="#FFFFFF" opacity={0.07} />
        <Circle cx="30" cy="290" r="90" fill="#FFFFFF" opacity={0.05} />
      </Svg>
    </View>
  );
}

/**
 * Top bar shared across Welcome, Login, and Sign up: optional back button on the left
 * and floating language selector pill on the right.
 */
export function HeroTopBar({
  lang,
  onOpenLang,
  onBack,
  topInset,
}: {
  lang: Language;
  onOpenLang: () => void;
  onBack?: () => void;
  topInset: number;
}) {
  return (
    <View style={[styles.heroTopBar, { paddingTop: topInset + 10 }]}>
      {onBack ? (
        <TouchableOpacity
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t(lang, 'back')}
          style={styles.heroBackBtn}
        >
          <Ionicons name="arrow-back" size={19} color="#FFFFFF" />
        </TouchableOpacity>
      ) : (
        <View />
      )}

      <TouchableOpacity
        onPress={onOpenLang}
        accessibilityRole="button"
        style={styles.langFabHero}
        accessibilityLabel={t(lang, 'selectLanguage')}
      >
        <Ionicons name="language-outline" size={18} color="#FFFFFF" />
        <Text style={styles.langFabHeroText}>
          {lang === 'en' ? 'EN' : lang === 'hi' ? 'हिं' : 'मर'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

/**
 * Teal hero header for Login & Sign up screens (bold white headline + subtle motif).
 */
export function AuthHeroHeader({
  lang,
  title,
  onOpenLang,
  onBack,
  topInset,
}: {
  lang: Language;
  title: string;
  onOpenLang: () => void;
  onBack: () => void;
  topInset: number;
}) {
  return (
    <View style={styles.authHeroSection}>
      <HeroTopBar lang={lang} onOpenLang={onOpenLang} onBack={onBack} topInset={topInset} />
      <View style={styles.authHeroContent}>
        <Text style={styles.authHeroTitle}>{title}</Text>
        <View pointerEvents="none" style={styles.authHeroMotif}>
          <AuthHeaderMotifSvg width={165} height={122} />
        </View>
      </View>
    </View>
  );
}

/**
 * Teal hero illustration container for the Welcome screen.
 */
export function WelcomeHeroHeader({
  lang,
  onOpenLang,
  topInset,
}: {
  lang: Language;
  onOpenLang: () => void;
  topInset: number;
}) {
  return (
    <View style={styles.welcomeHeroSection}>
      <HeroTopBar lang={lang} onOpenLang={onOpenLang} topInset={topInset} />
      <View style={styles.welcomeIllustrationWrap}>
        <WelcomeHeroIllustration width={310} height={224} />
      </View>
    </View>
  );
}
