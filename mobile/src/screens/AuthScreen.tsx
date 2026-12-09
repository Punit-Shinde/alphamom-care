import React, { useEffect, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest, getApiBaseUrl, getAppMode, setApiBaseUrl, setAppMode, setAuthToken, type AppMode } from '../api/client';
import {
  AlphaMomLogo,
  Card,
  DialogHeader,
  FormModal,
  InfoNotice,
  LabeledInput,
  PrimaryButton,
  SelectDropdown,
  useKeyboardHeight,
} from '../components/CommonUI';
import { LANGUAGE_LABELS, t, type Language } from '../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../theme';

const AUTH_BG_ASSET = require('../../assets/auth-bg.png');

const JOURNEYS = [
  { key: 'planning', labelKey: 'journey_planning' as const },
  { key: 'ivf', labelKey: 'journey_ivf' as const },
  { key: 'iui', labelKey: 'journey_iui' as const },
  { key: 'embryo_transfer', labelKey: 'journey_embryo_transfer' as const },
  { key: 'pregnancy', labelKey: 'journey_pregnancy' as const },
  { key: 'child_care', labelKey: 'journey_child_care' as const },
];

export function AuthScreen({
  lang,
  onChangeLang,
  onAuthenticated,
}: {
  lang: Language;
  onChangeLang: (l: Language) => void;
  onAuthenticated: (user: any) => void;
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [mobile, setMobile] = useState('');
  const [fullName, setFullName] = useState('');
  const [activeJourney, setActiveJourney] = useState('planning');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [disclaimerText, setDisclaimerText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showServerCfg, setShowServerCfg] = useState(false);
  const [serverUrl, setServerUrl] = useState('');
  const [appMode, setModeState] = useState<AppMode>('offline');
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const topInset = insets.top > 0 ? insets.top : Platform.OS === 'android' ? 28 : 0;
  const bottomInset = insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 16 : 0;
  const kbHeight = useKeyboardHeight();

  useEffect(() => {
    getAppMode().then(setModeState).catch(() => {});
    getApiBaseUrl().then(setServerUrl).catch(() => {});
    apiRequest<{ title: string; text: string }>('/disclaimer', { skipAuth: true })
      .then((res) => setDisclaimerText(res.text))
      .catch(() => {
        setDisclaimerText(
          'AlphaMom Care is an informational and healthcare management application only. Always consult a Registered Medical Practitioner (RMP) for medical advice.'
        );
      });
  }, []);

  const handleSendOtpPress = () => {
    setError('');
    if (!mobile.trim()) {
      setError('Please enter your 10-digit Indian mobile number.');
      return;
    }
    if (mode === 'register') setTermsOpen(true);
    else void handleRequestOtp();
  };

  const handleAcceptTerms = async () => {
    setTermsOpen(false);
    await handleRequestOtp();
  };

  const handleRequestOtp = async () => {
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<{
        sessionId: string;
        devOtp?: string;
        isExistingUser: boolean;
      }>('/auth/request-otp', {
        method: 'POST',
        skipAuth: true,
        body: { mobile: mobile.trim(), purpose: mode },
      });
      if (mode === 'login' && !res.isExistingUser) {
        setMode('register');
        setError('This mobile number is not registered yet. Add your name and tap Send OTP to register.');
        return;
      }
      setSessionId(res.sessionId);
      setDevOtp(res.devOtp || null);
      if (res.devOtp) setOtp(res.devOtp);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to request OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError('');
    if (!sessionId) return;
    if (mode === 'register' && (!dpdpConsent || !disclaimerAccepted)) {
      setError('Please accept the DPDP data consent and Terms and Conditions to register.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: any }>('/auth/verify-otp', {
        method: 'POST',
        skipAuth: true,
        body: {
          sessionId,
          mobile: mobile.trim(),
          otp: otp.trim(),
          fullName: mode === 'register' ? fullName.trim() || 'AlphaMom Care User' : undefined,
          language: lang,
          activeJourney: mode === 'register' ? activeJourney : undefined,
          acceptDpdpConsent: dpdpConsent,
          acceptDisclaimer: disclaimerAccepted,
        },
      });
      await setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'OTP verification failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: topInset, paddingBottom: bottomInset }]}>
      {/* Soft Pastel Gradient Background matching the AlphaMom Care App Icon */}
      <View pointerEvents="none" style={styles.bgLayer}>
        <Image source={AUTH_BG_ASSET} style={styles.bgImage} resizeMode="cover" />
      </View>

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
          <View style={styles.authHeaderRow}>
            <Text style={styles.authHeading}>
              {mode === 'login' ? t(lang, 'loginTab') : t(lang, 'registerTab')}
            </Text>
            <Text style={styles.authSub}>
              {mode === 'login' ? t(lang, 'loginSubtitle') : t(lang, 'registerSubtitle')}
            </Text>
          </View>

          {error ? <InfoNotice text={error} tone="pink" /> : null}

          <LabeledInput
            label={t(lang, 'mobileNumber')}
            value={mobile}
            onChangeText={setMobile}
            keyboardType="phone-pad"
            placeholder="9876543210"
          />

          {mode === 'register' ? (
            <>
              <LabeledInput
                label={t(lang, 'fullName')}
                value={fullName}
                onChangeText={setFullName}
                placeholder="e.g., Priya Sharma"
              />
              <SelectDropdown
                label={t(lang, 'selectJourney')}
                value={activeJourney}
                options={JOURNEYS.map((j) => ({ value: j.key, label: t(lang, j.labelKey) }))}
                onChange={setActiveJourney}
              />
            </>
          ) : null}

          {!sessionId ? (
            <PrimaryButton
              label={busy ? t(lang, 'loading') : t(lang, 'requestOtp')}
              onPress={handleSendOtpPress}
              disabled={busy}
            />
          ) : (
            <View style={{ marginTop: 6 }}>
              {devOtp ? (
                <InfoNotice text={`${t(lang, 'devOtpNotice')} ${devOtp}`} tone="aqua" />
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

            </Card>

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
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Connection & Storage Mode Modal (keeps main auth card uncluttered) */}
      <FormModal
        visible={showServerCfg}
        onRequestClose={() => setShowServerCfg(false)}
        header={
          <DialogHeader
            title={t(lang, 'connectionStorageBtn')}
            subtitle={t(lang, 'advancedSetupSub')}
          />
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton
              label={appMode === 'server' ? t(lang, 'close') : t(lang, 'done')}
              tone={appMode === 'server' ? 'cancel' : 'teal'}
              onPress={() => setShowServerCfg(false)}
              style={{ flex: 1 }}
            />
            {appMode === 'server' ? (
              <PrimaryButton
                label={t(lang, 'saveServerUrl')}
                onPress={async () => {
                  if (serverUrl.trim()) {
                    await setApiBaseUrl(serverUrl.trim());
                    setError('');
                    setShowServerCfg(false);
                  }
                }}
                style={{ flex: 1 }}
              />
            ) : null}
          </View>
        }
      >
        <SelectDropdown
          label={t(lang, 'storageMode')}
          value={appMode}
          options={[
            { value: 'offline', label: t(lang, 'offlineModeShort') },
            { value: 'server', label: t(lang, 'serverModeLabel') },
          ]}
          onChange={async (val) => {
            const m = val as AppMode;
            await setAppMode(m);
            setModeState(m);
          }}
        />
        {appMode === 'server' ? (
          <LabeledInput
            label="Backend API URL"
            value={serverUrl}
            onChangeText={setServerUrl}
            placeholder="http://10.130.243.200:4500/api"
            autoCapitalize="none"
          />
        ) : null}
      </FormModal>

      {/* Terms & Consent Modal (Header & consent checkboxes pinned; only terms body scrolls) */}
      <FormModal
        visible={termsOpen}
        onRequestClose={() => setTermsOpen(false)}
        header={
          <DialogHeader
            title={t(lang, 'medicalDisclaimerTitle')}
            subtitle={t(lang, 'dpdpShortSub')}
          />
        }
        footer={
          <View style={styles.termsChecks}>
            <TouchableOpacity onPress={() => setDpdpConsent(!dpdpConsent)} style={styles.checkRow}>
              <View style={[styles.checkbox, dpdpConsent && styles.checkboxChecked]}>
                {dpdpConsent ? <Text style={styles.checkMark}>✓</Text> : null}
              </View>
              <Text style={styles.checkText}>{t(lang, 'dpdpConsentLabel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setDisclaimerAccepted(!disclaimerAccepted)} style={styles.checkRow}>
              <View style={[styles.checkbox, disclaimerAccepted && styles.checkboxChecked]}>
                {disclaimerAccepted ? <Text style={styles.checkMark}>✓</Text> : null}
              </View>
              <Text style={styles.checkText}>{t(lang, 'disclaimerAcceptLabel')}</Text>
            </TouchableOpacity>
            {!dpdpConsent || !disclaimerAccepted ? (
              <Text style={styles.termsHint}>{t(lang, 'scrollToAcceptTerms')}</Text>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
              <PrimaryButton
                label={t(lang, 'cancel')}
                tone="cancel"
                onPress={() => setTermsOpen(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label={t(lang, 'acceptAndSendOtp')}
                onPress={handleAcceptTerms}
                disabled={!dpdpConsent || !disclaimerAccepted}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        }
      >
        <Text style={styles.disclaimerBody}>{disclaimerText}</Text>
      </FormModal>

      {/* Language Picker Popover */}
      <Modal
        visible={langMenuOpen}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={() => setLangMenuOpen(false)}
      >
        <TouchableOpacity
          style={styles.langBackdrop}
          activeOpacity={1}
          onPress={() => setLangMenuOpen(false)}
        >
          <View style={[styles.langPopover, { top: topInset + 56 }]}>
            <Text style={styles.langPopoverTitle}>{t(lang, 'selectLanguage')}</Text>
            {(['en', 'hi', 'mr'] as Language[]).map((l) => (
              <TouchableOpacity
                key={l}
                onPress={() => {
                  onChangeLang(l);
                  setLangMenuOpen(false);
                }}
                style={[styles.langOption, lang === l && styles.langOptionActive]}
              >
                <Text style={[styles.langOptionText, lang === l && styles.langOptionTextActive]}>
                  {LANGUAGE_LABELS[l]}
                </Text>
                {lang === l ? <Ionicons name="checkmark" size={17} color={COLORS.deepTeal} /> : null}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1FAF8' },
  bgLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 0,
  },
  bgImage: {
    width: '100%',
    height: '100%',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 24,
  },
  centerWrap: { width: '100%', maxWidth: 460, alignSelf: 'center' },
  brandHeader: { alignItems: 'center', marginBottom: 18 },
  brandTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 26, color: COLORS.deepTeal, marginTop: 10 },
  brandTagline: { fontFamily: FONT_FAMILY.regular, fontSize: 14, color: COLORS.inkMuted, marginTop: 3 },
  authHeaderRow: { marginBottom: 14, alignItems: 'center' },
  authHeading: { fontFamily: FONT_FAMILY.bold, fontSize: 20, color: PALETTE.text.primary, textAlign: 'center' },
  authSub: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: PALETTE.text.secondary, marginTop: 2, textAlign: 'center' },
  switchFooter: { marginTop: 16, alignItems: 'center', paddingVertical: 4 },
  switchFooterMuted: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: PALETTE.text.secondary, textAlign: 'center' },
  switchFooterLink: { fontFamily: FONT_FAMILY.bold, color: COLORS.deepTeal, textDecorationLine: 'underline' },
  langFab: {
    position: 'absolute',
    right: 16,
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    shadowColor: '#2B6E70',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  langFabText: { fontSize: 12, fontWeight: '800', color: COLORS.deepTeal },
  langBackdrop: { flex: 1, backgroundColor: 'rgba(30,52,59,0.22)' },
  langPopover: {
    position: 'absolute',
    right: 16,
    width: 210,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.dropdown,
  },
  langPopoverTitle: { fontSize: 12, fontWeight: '700', color: COLORS.inkMuted, marginBottom: 6, paddingHorizontal: 6 },
  langOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: RADII.sm,
  },
  langOptionActive: { backgroundColor: COLORS.softAqua },
  langOptionText: { fontSize: 13.5, fontWeight: '600', color: COLORS.ink },
  langOptionTextActive: { color: COLORS.deepTeal, fontFamily: FONT_FAMILY.extraBold },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 10 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.pastelTeal,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
  checkMark: { color: '#FFF', fontWeight: '800', fontSize: 13 },
  checkText: { flex: 1, fontSize: 12.5, color: COLORS.ink, lineHeight: 18 },
  linkText: { color: COLORS.deepTeal, fontWeight: '700', fontSize: 13, textDecorationLine: 'underline' },
  storageFooterBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  storageFooterTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
    color: COLORS.deepTeal,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modalTitle: { flex: 1, fontFamily: FONT_FAMILY.extraBold, fontSize: 16.5, color: COLORS.deepTeal },
  termsChecks: { gap: 2 },
  termsHint: { fontSize: 12, color: PALETTE.grey[700], marginBottom: 6 },
  disclaimerBody: { fontSize: 13, lineHeight: 20, color: COLORS.ink },
});
