import React, { useEffect } from 'react';
import { BackHandler, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AlphaMomLogo, InfoNotice, PrimaryButton } from '../../components/CommonUI';
import { t, type Language } from '../../i18n/translations';
import { COLORS } from '../../theme';
import { ChoiceCard } from './components/ChoiceCard';
import { SetupStep } from './components/SetupStep';
import { StagePicker } from './components/StagePicker';
import { useOnboarding } from './hooks/useOnboarding';
import { styles } from './styles';

const TOTAL_STEPS = 3;

/**
 * First run after registering (and for any account whose onboarding is not done): her stage,
 * a quick setup for it, and whether she has a child. Every step can be skipped.
 */
export function OnboardingScreen({ lang, user, onDone }: { lang: Language; user: any; onDone: (user: any) => void }) {
  const ob = useOnboarding({ onDone });
  const insets = useSafeAreaInsets();
  const topInset = insets.top > 0 ? insets.top : Platform.OS === 'android' ? 28 : 0;
  const bottomInset = insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 16 : 0;
  // Android back goes to the previous step instead of leaving the app
  const { step, back } = ob;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 1) return false;
      back();
      return true;
    });
    return () => sub.remove();
  }, [step, back]);

  const firstName = String(user?.fullName || '').trim().split(/\s+/)[0];

  return (
    <View style={[styles.container, { paddingTop: topInset }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={styles.headerInner}>
          <View style={styles.headerRow}>
            {step > 1 ? (
              <TouchableOpacity
                onPress={back}
                accessibilityRole="button"
                accessibilityLabel={t(lang, 'back')}
                style={styles.backBtn}
              >
                <Ionicons name="arrow-back" size={17} color={COLORS.deepTeal} />
              </TouchableOpacity>
            ) : (
              <AlphaMomLogo size={34} variant="mark" />
            )}
            <Text style={styles.brandName} numberOfLines={1}>
              {t(lang, 'appName')}
            </Text>
            <Text style={styles.stepText}>
              {t(lang, 'onbStepOf').replace('{n}', String(step)).replace('{total}', String(TOTAL_STEPS))}
            </Text>
          </View>
          <View style={styles.progressTrack}>
            {Array.from({ length: TOTAL_STEPS }, (_, i) => (
              <View key={i} style={[styles.progressSeg, i < step && styles.progressSegOn]} />
            ))}
          </View>
        </View>
      </View>

      {/* Keyed by step: each step opens at its top */}
      <ScrollView
        key={step}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {step === 1 ? (
          <>
            {firstName ? <Text style={styles.welcome}>{t(lang, 'onbWelcome').replace('{name}', firstName)}</Text> : null}
            <Text style={styles.title}>{t(lang, 'onbStageTitle')}</Text>
            <Text style={styles.subtitle}>{t(lang, 'onbStageSub')}</Text>
            <StagePicker lang={lang} stage={ob.stage} onChange={ob.chooseStage} />
          </>
        ) : step === 2 ? (
          <SetupStep lang={lang} ob={ob} />
        ) : (
          <>
            <Text style={styles.title}>{t(lang, 'onbChildTitle')}</Text>
            <Text style={styles.subtitle}>{t(lang, 'onbChildSub')}</Text>
            <View accessibilityRole="radiogroup">
              <ChoiceCard
                icon="happy-outline"
                title={t(lang, 'yes')}
                subtitle={t(lang, 'onbChildYesSub')}
                selected={ob.hasChildren === true}
                onPress={() => ob.setHasChildren(true)}
              />
              <ChoiceCard
                icon="close-circle-outline"
                title={t(lang, 'no')}
                subtitle={t(lang, 'onbChildNoSub')}
                selected={ob.hasChildren === false}
                onPress={() => ob.setHasChildren(false)}
              />
            </View>
          </>
        )}
        {ob.error ? <InfoNotice text={ob.error} tone="error" /> : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: bottomInset + 12 }]}>
        <View style={styles.footerInner}>
          <PrimaryButton label={t(lang, 'skip')} tone="cancel" onPress={ob.skip} style={{ flex: 1 }} />
          <PrimaryButton
            label={step === TOTAL_STEPS || (step === 1 && ob.stage === 'child_only') ? t(lang, 'onbFinish') : t(lang, 'onbContinue')}
            onPress={ob.next}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    </View>
  );
}
