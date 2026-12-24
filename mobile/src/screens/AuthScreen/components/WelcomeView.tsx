import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { AlphaMomBrandSvg } from '../../../components/AlphaMomBrandSvg';
import { t, type Language } from '../../../i18n/translations';
import { WelcomeHeroHeader } from './AuthHeroHeader';
import { styles } from '../styles';

/**
 * Welcome screen (left screen in reference): teal illustration hero on top,
 * overlapping rounded white bottom sheet with brand wordmark, headline,
 * short description, pill "Get Started" CTA, and quick Login link.
 */
export function WelcomeView({
  lang,
  topInset,
  bottomInset,
  onOpenLang,
  onGetStarted,
  onGoLogin,
}: {
  lang: Language;
  topInset: number;
  bottomInset: number;
  onOpenLang: () => void;
  onGetStarted: () => void;
  onGoLogin: () => void;
}) {
  return (
    <ScrollView
      contentContainerStyle={styles.welcomeScroll}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <WelcomeHeroHeader lang={lang} onOpenLang={onOpenLang} topInset={topInset} />

      <View style={[styles.welcomeSheet, { paddingBottom: Math.max(bottomInset, 16) + 18 }]}>
        <View style={styles.sheetInner}>
          {/* Brand wordmark matching screenshot's prominent centered brand block */}
          <View style={styles.welcomeBrandRow}>
            <AlphaMomBrandSvg size={30} withBackground={false} zoomed={false} />
            <Text style={styles.welcomeBrandWordmark}>{t(lang, 'appName')}</Text>
          </View>

          <Text style={styles.welcomeHeadline}>{t(lang, 'welcomeHeadline')}</Text>
          <Text style={styles.welcomeBody}>{t(lang, 'welcomeBody')}</Text>

          <TouchableOpacity
            activeOpacity={0.88}
            onPress={onGetStarted}
            accessibilityRole="button"
            style={styles.pillPrimaryBtn}
          >
            <Text style={styles.pillPrimaryBtnText}>{t(lang, 'getStartedBtn')}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onGoLogin}
            accessibilityRole="button"
            style={styles.welcomeSecondaryLink}
          >
            <Text style={styles.switchFooterMuted}>
              {`${t(lang, 'alreadyHaveAccount')} `}
              <Text style={styles.switchFooterLink}>{t(lang, 'loginTab')}</Text>
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}
