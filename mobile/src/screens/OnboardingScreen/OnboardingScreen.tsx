import { RequestState } from '../../components/RequestState';
import React, { useEffect } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { InfoNotice, PrimaryButton, useKeyboardHeight } from '../../components/CommonUI';
import { t, type Language } from '../../i18n/translations';
import { RADII } from '../../theme';
import { TealHeroBackdrop } from '../AuthScreen/components/AuthHeroHeader';
import { AuthHeaderMotifSvg } from '../AuthScreen/components/AuthIllustrationSvg';
import { ChoiceCard } from './components/ChoiceCard';
import { SetupStep } from './components/SetupStep';
import { StagePicker } from './components/StagePicker';
import { useOnboarding } from './hooks/useOnboarding';
import { styles } from './styles';
import { STAGE_OPTIONS } from './utils';

const TOTAL_STEPS = 3;

/**
 * First run after registering (and for any account whose onboarding is not done): her stage,
 * a quick setup for it, and whether she has a child. Every step can be skipped.
 * Styled with the teal hero + overlapping rounded white sheet matching Welcome/Login/Sign up.
 */
export function OnboardingScreen({ lang, user, onDone }: { lang: Language; user: any; onDone: (user: any) => void }) {
  const ob = useOnboarding({ onDone });
  const insets = useSafeAreaInsets();
  const topInset = insets.top > 0 ? insets.top : Platform.OS === 'android' ? 28 : 0;
  const bottomInset = insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 16 : 0;
  const kbHeight = useKeyboardHeight();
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
  const stageOpt = STAGE_OPTIONS.find((o) => o.stage === (ob.stage ?? 'period')) ?? STAGE_OPTIONS[0];

  const heroTitle =
    step === 1
      ? t(lang, 'onbStageTitle')
      : step === 2
        ? t(lang, stageOpt.title)
        : t(lang, 'onbChildTitle');

  const heroSub =
    step === 1
      ? t(lang, 'onbStageSub')
      : step === 2
        ? t(lang, stageOpt.sub)
        : t(lang, 'onbChildSub');

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <TealHeroBackdrop />

      <KeyboardAvoidingView
        style={{ flex: 1, zIndex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        enabled={Platform.OS === 'ios'}
      >
        <ScrollView
          key={step}
          contentContainerStyle={[styles.scrollContent, kbHeight > 0 ? { paddingBottom: 120 } : null]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          bounces={false}
        >
          {/* Teal Hero Header */}
          <View style={[styles.heroSection, { paddingTop: topInset + 10 }]}>
            <View style={styles.heroInner}>
              <View>
                <View style={styles.heroTopBar}>
                  {step > 1 ? (
                    <TouchableOpacity
                      onPress={back}
                      accessibilityRole="button"
                      accessibilityLabel={t(lang, 'back')}
                      style={styles.heroBackBtn}
                    >
                      <Ionicons name="arrow-back" size={19} color="#FFFFFF" />
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.heroTopSpacer} />
                  )}
                  <View style={styles.stepBadge}>
                    <Text style={styles.stepText}>
                      {t(lang, 'onbStepOf').replace('{n}', String(step)).replace('{total}', String(TOTAL_STEPS))}
                    </Text>
                  </View>
                </View>

                <View style={styles.progressTrack}>
                  {Array.from({ length: TOTAL_STEPS }, (_, i) => (
                    <View key={i} style={[styles.progressSeg, i < step && styles.progressSegOn]} />
                  ))}
                </View>
              </View>

              <View style={styles.heroTextRow}>
                <View style={styles.heroCopy}>
                  {step === 1 && firstName ? (
                    <Text style={styles.welcome}>{t(lang, 'onbWelcome').replace('{name}', firstName)}</Text>
                  ) : null}
                  <Text style={styles.title}>{heroTitle}</Text>
                  <Text style={styles.subtitle}>{heroSub}</Text>
                </View>
                <View pointerEvents="none" style={styles.heroMotif}>
                  <AuthHeaderMotifSvg width={140} height={106} />
                </View>
              </View>
            </View>
          </View>

          {/* Overlapping White Bottom Sheet (hugs content cleanly at the bottom) */}
          <View style={[styles.sheet, { paddingBottom: Math.max(bottomInset, 14) + 12 }]}>
            <View style={styles.sheetInner}>
              {step === 1 ? (
                <StagePicker lang={lang} stage={ob.stage} onChange={ob.chooseStage} />
              ) : step === 2 ? (
                <SetupStep lang={lang} ob={ob} />
              ) : (
                <View accessibilityRole="radiogroup" style={styles.step3Group}>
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
              )}
              {step === 2 && ob.stage === 'pregnancy' && <RequestState status={ob.recordStatus} retry={ob.loadPreg} skeleton="card" />}
              {ob.error ? <InfoNotice text={ob.error} tone="error" /> : null}

              <View style={styles.footer}>
                <PrimaryButton
                  label={t(lang, 'skip')}
                  tone="cancel"
                  disabled={ob.busy}
                  onPress={ob.skip}
                  style={{ flex: 1, borderRadius: RADII.pill }}
                />
                <PrimaryButton
                  label={
                    step === TOTAL_STEPS || (step === 1 && ob.stage === 'child_only')
                      ? t(lang, 'onbFinish')
                      : t(lang, 'onbContinue')
                  }
                  disabled={ob.busy || (step === 2 && ob.stage === 'pregnancy' && ob.recordStatus !== 'success')}
                  onPress={ob.next}
                  style={{ flex: 1, borderRadius: RADII.pill }}
                />
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
