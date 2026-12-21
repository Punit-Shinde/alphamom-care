import React, { useState } from 'react';
import {
  // Image, // gradient background hidden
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
import { apiRequest, setAuthToken } from '../../api/client';
import { DatePickerField } from '../../components/DateTimePickers';
// LOCAL-ONLY: server mode is off, see LOCAL_ONLY in api/client.ts
// import { getApiBaseUrl, getAppMode, type AppMode } from '../../api/client';
import {
  AlphaMomLogo,
  Card,
  InfoNotice,
  LabeledInput,
  PrimaryButton,
  SectionTitle,
  useKeyboardHeight,
} from '../../components/CommonUI';
import { t, type Language } from '../../i18n/translations';
import { COLORS } from '../../theme';
import { LanguagePickerModal } from './components/LanguagePickerModal';
// LOCAL-ONLY: no server to configure
// import { ServerConfigModal } from './components/ServerConfigModal';
import { TermsConsentModal } from './components/TermsConsentModal';
import { styles } from './styles';
import { latestUserDob } from './utils';

// const AUTH_BG_ASSET = require('../../../assets/auth-bg.png');

export function AuthScreen({
  lang,
  onChangeLang,
  onAuthenticated,
}: {
  lang: Language;
  onChangeLang: (l: Language) => void;
  onAuthenticated: (user: any) => void;
}) {
  // LOCAL-ONLY: registration only, no login and no OTP. The commented code below is the
  // server login/OTP flow, kept to switch back on later.
  // const [mode, setMode] = useState<'login' | 'register'>('login');
  const [mobile, setMobile] = useState('');
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  // const [sessionId, setSessionId] = useState<string | null>(null);
  // const [otp, setOtp] = useState('');
  // const [devOtp, setDevOtp] = useState<string | null>(null);
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // LOCAL-ONLY: server settings
  // const [showServerCfg, setShowServerCfg] = useState(false);
  // const [serverUrl, setServerUrl] = useState('');
  // const [appMode, setModeState] = useState<AppMode>('offline');
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const topInset = insets.top > 0 ? insets.top : Platform.OS === 'android' ? 28 : 0;
  const bottomInset = insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 16 : 0;
  const kbHeight = useKeyboardHeight();

  // LOCAL-ONLY: server settings
  // useEffect(() => {
  //   getAppMode().then(setModeState).catch(() => {});
  //   getApiBaseUrl().then(setServerUrl).catch(() => {});
  // }, []);

  // Terms in the app language, from the shared text (the same the server serves in English)
  const disclaimerText = getDisclaimerText(lang);

  /** Checks name and mobile, then shows the terms; the account is made once they are accepted. */
  const handleContinuePress = () => {
    setError('');
    if (!fullName.trim()) {
      setError(t(lang, 'nameRequired'));
      return;
    }
    // Same rule as the account API, so a bad number is caught before the terms dialog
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
    setBusy(true);
    try {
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
    } catch (e) {
      setError(e instanceof Error ? e.message : t(lang, 'errRegistrationFailed'));
    } finally {
      setBusy(false);
    }
  };

  // LOCAL-ONLY: server login / OTP flow, kept for later
  // const handleSendOtpPress = () => {
  //   setError('');
  //   if (!mobile.trim()) {
  //     setError('Please enter your 10-digit Indian mobile number.');
  //     return;
  //   }
  //   if (mode === 'register') setTermsOpen(true);
  //   else void handleRequestOtp();
  // };
  //
  // const handleAcceptTerms = async () => {
  //   setTermsOpen(false);
  //   await handleRequestOtp();
  // };
  //
  // const handleRequestOtp = async () => {
  //   setError('');
  //   setBusy(true);
  //   try {
  //     const res = await apiRequest<{
  //       sessionId: string;
  //       devOtp?: string;
  //       isExistingUser: boolean;
  //     }>('/auth/request-otp', {
  //       method: 'POST',
  //       skipAuth: true,
  //       body: { mobile: mobile.trim(), purpose: mode },
  //     });
  //     if (mode === 'login' && !res.isExistingUser) {
  //       setMode('register');
  //       setError('This mobile number is not registered yet. Add your name and tap Send OTP to register.');
  //       return;
  //     }
  //     setSessionId(res.sessionId);
  //     setDevOtp(res.devOtp || null);
  //     if (res.devOtp) setOtp(res.devOtp);
  //   } catch (e) {
  //     setError(e instanceof Error ? e.message : 'Failed to request OTP');
  //   } finally {
  //     setBusy(false);
  //   }
  // };
  //
  // const handleVerifyOtp = async () => {
  //   setError('');
  //   if (!sessionId) return;
  //   if (mode === 'register' && (!dpdpConsent || !disclaimerAccepted)) {
  //     setError('Please accept the DPDP data consent and Terms and Conditions to register.');
  //     return;
  //   }
  //   setBusy(true);
  //   try {
  //     const res = await apiRequest<{ token: string; user: any }>('/auth/verify-otp', {
  //       method: 'POST',
  //       skipAuth: true,
  //       body: {
  //         sessionId,
  //         mobile: mobile.trim(),
  //         otp: otp.trim(),
  //         fullName: mode === 'register' ? fullName.trim() || 'AlphaMom Care User' : undefined,
  //         language: lang,
  //         activeJourney: mode === 'register' ? 'planning' : undefined,
  //         acceptDpdpConsent: dpdpConsent,
  //         acceptDisclaimer: disclaimerAccepted,
  //       },
  //     });
  //     await setAuthToken(res.token);
  //     onAuthenticated(res.user);
  //   } catch (e) {
  //     setError(e instanceof Error ? e.message : 'OTP verification failed');
  //   } finally {
  //     setBusy(false);
  //   }
  // };

  return (
    <View style={[styles.container, { paddingTop: topInset, paddingBottom: bottomInset }]}>
      {/* Gradient image background removed: page uses plain #F0F8FF.
      <View pointerEvents="none" style={styles.bgLayer}>
        <Image source={AUTH_BG_ASSET} style={styles.bgImage} resizeMode="cover" />
      </View>
      */}

      {/* Top-right floating language FAB */}
      <TouchableOpacity
        onPress={() => setLangMenuOpen(true)}
        accessibilityRole="button"
        style={[styles.langFab, { top: topInset + 12 }]}
        accessibilityLabel={t(lang, 'selectLanguage')}
      >
        <Ionicons name="language-outline" size={19} color={COLORS.deepTeal} />
        <Text style={styles.langFabText}>
          {lang === 'en' ? 'EN' : lang === 'hi' ? 'हिं' : 'मर'}
        </Text>
      </TouchableOpacity>

      <KeyboardAvoidingView
        style={{ flex: 1, zIndex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        enabled={Platform.OS === 'ios'}
      >
        <ScrollView
          contentContainerStyle={[styles.scrollContent, kbHeight > 0 ? { paddingBottom: 140 } : null]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <View style={styles.centerWrap}>
            <View style={styles.brandHeader}>
              <AlphaMomLogo size={88} variant="mark" />
              <Text style={styles.brandTitle}>{t(lang, 'appName')}</Text>
              <Text style={styles.brandTagline}>{t(lang, 'tagline')}</Text>
            </View>

            <Card>
          {/* LOCAL-ONLY: always the registration card (was: login or register by mode) */}
          <SectionTitle title={t(lang, 'registerTab')} subtitle={t(lang, 'registerSubtitle')} />

          {error ? <InfoNotice text={error} tone="error" /> : null}

          <LabeledInput
            label={t(lang, 'fullName')}
            value={fullName}
            onChangeText={setFullName}
            placeholder={t(lang, 'phFullName')}
            maxLength={INPUT_LIMITS.nameMaxLength}
          />

          <DatePickerField
            label={t(lang, 'yourDob')}
            value={dateOfBirth}
            onChange={setDateOfBirth}
            maxDate={latestUserDob()}
            initialFocusDate="1995-01-01"
            yearsBack={70}
            optional
          />
          <Text style={styles.mobileHint}>{t(lang, 'dobOptionalHint')}</Text>

          <LabeledInput
            label={t(lang, 'mobileNumber')}
            value={mobile}
            onChangeText={setMobile}
            keyboardType="phone-pad"
            placeholder="9876543210"
            maxLength={10}
          />
          {/* Honest about what the number is for while the app is phone-only (no OTP) */}
          <Text style={styles.mobileHint}>{t(lang, 'localMobileHint')}</Text>

          <PrimaryButton
            label={busy ? t(lang, 'loading') : t(lang, 'localRegisterBtn')}
            onPress={handleContinuePress}
            disabled={busy}
          />
          <View style={styles.localNoticeWrap}>
            <InfoNotice text={t(lang, 'localOnlyNotice')} tone="info" />
          </View>

          {/* LOCAL-ONLY: OTP entry and the login/register switch, kept for later
          {!sessionId ? (
            <PrimaryButton
              label={busy ? t(lang, 'loading') : t(lang, 'requestOtp')}
              onPress={handleSendOtpPress}
              disabled={busy}
            />
          ) : (
            <View style={{ marginTop: 6 }}>
              {devOtp ? (
                <InfoNotice text={`${t(lang, 'devOtpNotice')} ${devOtp}`} tone="info" />
              ) : null}
              <LabeledInput
                label={t(lang, 'enterOtp')}
                value={otp}
                onChangeText={setOtp}
                keyboardType="number-pad"
                maxLength={6}
                placeholder="123456"
              />
              <PrimaryButton
                label={busy ? t(lang, 'loading') : t(lang, 'verifyOtp')}
                onPress={handleVerifyOtp}
                disabled={busy}
              />
              <TouchableOpacity onPress={handleRequestOtp} style={{ marginTop: 10, alignItems: 'center' }}>
                <Text style={styles.linkText}>{t(lang, 'resendOtp')}</Text>
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity
            onPress={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setSessionId(null);
              setError('');
            }}
            style={styles.switchFooter}
          >
            <Text style={styles.switchFooterMuted}>
              {mode === 'login' ? `${t(lang, 'dontHaveAccount')} ` : `${t(lang, 'alreadyHaveAccount')} `}
              <Text style={styles.switchFooterLink}>
                {mode === 'login' ? t(lang, 'clickToCreate') : t(lang, 'clickToLogin')}
              </Text>
            </Text>
          </TouchableOpacity>
          */}
            </Card>

            {/* LOCAL-ONLY: storage mode button, kept for later
            <TouchableOpacity
              onPress={() => setShowServerCfg(true)}
              accessibilityRole="button"
              style={styles.storageFooterBtn}
            >
              <Ionicons name="settings-outline" size={15} color={COLORS.deepTeal} />
              <Text style={styles.storageFooterTxt}>
                {appMode === 'offline' ? t(lang, 'offlineModeTapCfg') : t(lang, 'serverModeTapCfg')}
              </Text>
            </TouchableOpacity>
            */}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* LOCAL-ONLY: server settings dialog, kept for later
      Connection & Storage Mode Modal (keeps main auth card uncluttered)
      <ServerConfigModal
        lang={lang}
        showServerCfg={showServerCfg}
        setShowServerCfg={setShowServerCfg}
        appMode={appMode}
        setModeState={setModeState}
        serverUrl={serverUrl}
        setServerUrl={setServerUrl}
        setError={setError}
      />
      */}

      {/* Terms & Consent Modal: the consent boxes sit at the end of the terms and scroll with
          them, so they are ticked after reading; only the hint and buttons stay pinned. */}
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
