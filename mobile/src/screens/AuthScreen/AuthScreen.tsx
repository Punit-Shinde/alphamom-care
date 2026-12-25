import { useMutation } from '../../stores/useMutation';
import { useFields, field } from '../../stores/useFields';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getDisclaimerText } from '@shared/content/disclaimerI18n';
import { INPUT_LIMITS, normalizeIndianMobileOrNull } from '@shared/inputRules';
import { TextInput as PaperTextInput } from 'react-native-paper';
import { apiRequest, setAuthToken } from '../../api/client';
import { InfoNotice, LabeledInput, useKeyboardHeight } from '../../components/CommonUI';
import { DatePickerField } from '../../components/DateTimePickers';
import { t, type Language } from '../../i18n/translations';
import { COLORS } from '../../theme';
import { AuthHeroHeader, TealHeroBackdrop } from './components/AuthHeroHeader';
import { LanguagePickerModal } from './components/LanguagePickerModal';
import { TermsConsentModal } from './components/TermsConsentModal';
import { WelcomeView } from './components/WelcomeView';
import { styles } from './styles';
import { latestUserDob } from './utils';

type AuthViewMode = 'welcome' | 'login' | 'register';

export function AuthScreen({
  lang,
  onChangeLang,
  onAuthenticated,
}: {
  lang: Language;
  onChangeLang: (l: Language) => void;
  onAuthenticated: (user: any) => void;
}) {
  const [{
    screen,
    mobile,
    fullName,
    dateOfBirth,
    rememberMe,
    dpdpConsent,
    disclaimerAccepted,
    termsOpen,
    error,
    langMenuOpen,
  }, {
    screen: setScreen,
    mobile: setMobile,
    fullName: setFullName,
    dateOfBirth: setDateOfBirth,
    rememberMe: setRememberMe,
    dpdpConsent: setDpdpConsent,
    disclaimerAccepted: setDisclaimerAccepted,
    termsOpen: setTermsOpen,
    error: setError,
    langMenuOpen: setLangMenuOpen,
  }] = useFields(() => ({
    screen: field<AuthViewMode>('welcome'),
    mobile: '',
    fullName: '',
    dateOfBirth: '',
    rememberMe: true,
    dpdpConsent: false,
    disclaimerAccepted: false,
    termsOpen: false,
    error: '',
    langMenuOpen: false,
  }));

  const { busy, submit } = useMutation();
  const insets = useSafeAreaInsets();
  const topInset = insets.top > 0 ? insets.top : Platform.OS === 'android' ? 28 : 0;
  const bottomInset = insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 16 : 0;
  const kbHeight = useKeyboardHeight();
  const disclaimerText = getDisclaimerText(lang);

  // Android hardware back returns from Login/Sign up to Welcome
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (busy) return true;
      if (screen === 'welcome') return false;
      setError('');
      setScreen('welcome');
      return true;
    });
    return () => sub.remove();
  }, [screen, busy, setError, setScreen]);

  const switchTo = (next: AuthViewMode) => {
    if (busy) return;
    setError('');
    setScreen(next);
  };

  /** Validates existing mobile and signs back into the local account on this device. */
  const handleLoginPress = async () => {
    setError('');
    if (!normalizeIndianMobileOrNull(mobile)) {
      setError(t(lang, 'errMobileInvalid'));
      return;
    }
    await submit(async () => {
      const res = await apiRequest<{ token: string; user: any }>('/auth/local-login', {
        method: 'POST',
        skipAuth: true,
        body: { mobile: mobile.trim() },
      });
      await setAuthToken(res.token);
      onAuthenticated(res.user);
    }, message => setError(message || t(lang, 'errNoLocalAccount')));
  };

  /** Validates name and mobile, then opens Terms & DPDP consent before creating the account. */
  const handleRegisterContinuePress = () => {
    setError('');
    if (!fullName.trim()) {
      setError(t(lang, 'nameRequired'));
      return;
    }
    if (!normalizeIndianMobileOrNull(mobile)) {
      setError(t(lang, 'errMobileInvalid'));
      return;
    }
    setTermsOpen(true);
  };

  /** Creates the account on this phone (no OTP) and opens the app. */
  const handleAcceptTerms = async () => {
    setTermsOpen(false);
    setError('');
    await submit(async () => {
      const res = await apiRequest<{ token: string; user: any }>('/auth/local-register', {
        method: 'POST',
        skipAuth: true,
        body: {
          mobile: mobile.trim(),
          fullName: fullName.trim(),
          dateOfBirth,
          language: lang,
          activeJourney: 'planning',
          acceptDpdpConsent: dpdpConsent,
          acceptDisclaimer: disclaimerAccepted,
        },
      });
      await setAuthToken(res.token);
      onAuthenticated(res.user);
    }, message => setError(message || t(lang, 'errRegistrationFailed')));
  };

  return (
    <View style={styles.container}>
      <TealHeroBackdrop />

      {screen === 'welcome' ? (
        <WelcomeView
          lang={lang}
          topInset={topInset}
          bottomInset={bottomInset}
          onOpenLang={() => setLangMenuOpen(true)}
          onGetStarted={() => switchTo('register')}
          onGoLogin={() => switchTo('login')}
        />
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1, zIndex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          enabled={Platform.OS === 'ios'}
        >
          <ScrollView
            contentContainerStyle={[styles.authScroll, kbHeight > 0 ? { paddingBottom: 140 } : null]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            bounces={false}
          >
            <AuthHeroHeader
              lang={lang}
              title={screen === 'login' ? t(lang, 'loginHeroTitle') : t(lang, 'registerHeroTitle')}
              onOpenLang={() => setLangMenuOpen(true)}
              onBack={() => switchTo('welcome')}
              topInset={topInset}
            />

            <View style={[styles.authSheet, { paddingBottom: Math.max(bottomInset, 16) + 20 }]}>
              <View style={styles.sheetInner}>
                <View style={styles.sheetHeaderBlock}>
                  <Text style={styles.sheetHeading}>
                    {screen === 'login' ? t(lang, 'loginTab') : t(lang, 'signUpHeading')}
                  </Text>
                  <TouchableOpacity
                    onPress={() => switchTo(screen === 'login' ? 'register' : 'login')}
                    accessibilityRole="button"
                    style={styles.switchRow}
                  >
                    <Text style={styles.switchFooterMuted}>
                      {screen === 'login' ? `${t(lang, 'dontHaveAccount')} ` : `${t(lang, 'alreadyHaveAccount')} `}
                      <Text style={styles.switchFooterLink}>
                        {screen === 'login' ? t(lang, 'signUpHeading') : t(lang, 'loginTab')}
                      </Text>
                    </Text>
                  </TouchableOpacity>
                </View>

                {error ? <InfoNotice text={error} tone="error" /> : null}

                {screen === 'register' ? (
                  <LabeledInput
                    label={`${t(lang, 'fullName')} *`}
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder={t(lang, 'phFullName')}
                    maxLength={INPUT_LIMITS.nameMaxLength}
                    {...({
                      left: <PaperTextInput.Icon icon="person-outline" color={COLORS.deepTeal} />,
                    } as any)}
                  />
                ) : null}

                <LabeledInput
                  label={`${t(lang, 'mobileNumber')} *`}
                  value={mobile}
                  onChangeText={setMobile}
                  keyboardType="phone-pad"
                  placeholder="9876543210"
                  maxLength={10}
                  {...({
                    left: <PaperTextInput.Icon icon="call-outline" color={COLORS.deepTeal} />,
                  } as any)}
                />

                {screen === 'register' ? (
                  <DatePickerField
                    label={t(lang, 'yourDob')}
                    value={dateOfBirth}
                    onChange={setDateOfBirth}
                    maxDate={latestUserDob()}
                    initialFocusDate="1995-01-01"
                    yearsBack={70}
                    optional
                  />
                ) : null}

                <View style={styles.optionsRow}>
                  <TouchableOpacity
                    onPress={() => setRememberMe((v) => !v)}
                    style={styles.rememberRow}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: rememberMe }}
                  >
                    <View style={[styles.smallCheckbox, rememberMe && styles.smallCheckboxChecked]}>
                      {rememberMe ? <Ionicons name="checkmark" size={12} color="#FFFFFF" /> : null}
                    </View>
                    <Text style={styles.smallCheckText}>{t(lang, 'rememberMe')}</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  activeOpacity={0.88}
                  disabled={busy}
                  onPress={screen === 'login' ? handleLoginPress : handleRegisterContinuePress}
                  accessibilityRole="button"
                  style={[styles.pillPrimaryBtn, busy && styles.pillPrimaryBtnDisabled]}
                >
                  {busy ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.pillPrimaryBtnText}>
                      {screen === 'login' ? t(lang, 'loginTab') : t(lang, 'localRegisterBtn')}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      {/* Terms & Consent Modal */}
      <TermsConsentModal
        lang={lang}
        termsOpen={termsOpen}
        setTermsOpen={setTermsOpen}
        disclaimerText={disclaimerText}
        dpdpConsent={dpdpConsent}
        setDpdpConsent={setDpdpConsent}
        disclaimerAccepted={disclaimerAccepted}
        setDisclaimerAccepted={setDisclaimerAccepted}
        handleAcceptTerms={handleAcceptTerms}
        acceptLabel={t(lang, 'acceptAndContinue')}
      />

      {/* Language Picker Popover */}
      <LanguagePickerModal
        lang={lang}
        onChangeLang={onChangeLang}
        langMenuOpen={langMenuOpen}
        setLangMenuOpen={setLangMenuOpen}
        topInset={topInset}
      />
    </View>
  );
}
