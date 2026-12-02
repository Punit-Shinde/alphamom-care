import React, { useEffect, useState } from 'react';
import {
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
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { apiRequest, getApiBaseUrl, getAppMode, setApiBaseUrl, setAppMode, setAuthToken, type AppMode } from '../api/client';
import {
  AlphaMomLogo,
  Card,
  InfoNotice,
  LabeledInput,
  PrimaryButton,
  useKeyboardHeight,
} from '../components/CommonUI';
import { LANGUAGE_LABELS, t, type Language } from '../i18n/translations';
import { COLORS, RADII } from '../theme';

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
  const [disclaimerModal, setDisclaimerModal] = useState(false);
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
          'AlfaMom Care is an informational and healthcare management application only. Always consult a Registered Medical Practitioner (RMP) for medical advice.'
        );
      });
  }, []);

  const handleRequestOtp = async () => {
    setError('');
    if (!mobile.trim()) {
      setError('Please enter your 10-digit Indian mobile number.');
      return;
    }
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
      setSessionId(res.sessionId);
      setDevOtp(res.devOtp || null);
      if (res.devOtp) setOtp(res.devOtp);
      if (mode === 'login' && !res.isExistingUser) {
        setMode('register');
        setError('This mobile number is not registered yet. Switched to Register — please accept DPDP consent & Medical Disclaimer below to complete registration.');
      }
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
      setError('Please accept the DPDP data consent and Important Medical Disclaimer to register.');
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
          fullName: mode === 'register' ? fullName.trim() || 'AlphaMom User' : undefined,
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
      <Svg
        style={StyleSheet.absoluteFill}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        pointerEvents="none"
      >
        <Defs>
          <LinearGradient id="authBgMain" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#B8E7E4" />
            <Stop offset="0.45" stopColor="#E6F6F4" />
            <Stop offset="0.75" stopColor="#FBE6EA" />
            <Stop offset="1" stopColor="#FFE4CE" />
          </LinearGradient>
          <RadialGradient id="authPinkGlow" cx="85%" cy="18%" r="55%">
            <Stop offset="0" stopColor="#FADADD" stopOpacity="0.85" />
            <Stop offset="1" stopColor="#FADADD" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="authCreamGlow" cx="18%" cy="82%" r="60%">
            <Stop offset="0" stopColor="#FFF9F4" stopOpacity="0.9" />
            <Stop offset="1" stopColor="#FFF9F4" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#authBgMain)" />
        <Rect x="0" y="0" width="100" height="100" fill="url(#authPinkGlow)" />
        <Rect x="0" y="0" width="100" height="100" fill="url(#authCreamGlow)" />
      </Svg>

      {/* Top-right floating language FAB */}
      <TouchableOpacity
        onPress={() => setLangMenuOpen(true)}
        style={[styles.langFab, { top: topInset + 12 }]}
        accessibilityLabel={t(lang, 'selectLanguage')}
      >
        <Ionicons name="language-outline" size={19} color={COLORS.deepTeal} />
        <Text style={styles.langFabText}>
          {lang === 'en' ? 'EN' : lang === 'hi' ? 'हिं' : 'मर'}
        </Text>
      </TouchableOpacity>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        enabled={Platform.OS !== 'web'}
      >
        <ScrollView
          contentContainerStyle={[styles.scrollContent, kbHeight > 0 ? { paddingBottom: 140 } : null]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <View style={styles.centerWrap}>
            <View style={styles.brandHeader}>
              <View style={styles.logoHalo}>
                <AlphaMomLogo size={76} />
              </View>
              <Text style={styles.brandTitle}>{t(lang, 'appName')}</Text>
              <Text style={styles.brandTagline}>{t(lang, 'tagline')}</Text>
            </View>

            <Card>
          <View style={styles.modeTabs}>
            <TouchableOpacity
              onPress={() => {
                setMode('login');
                setSessionId(null);
                setError('');
              }}
              style={[styles.modeTab, mode === 'login' && styles.modeTabActive]}
            >
              <Text style={[styles.modeTabText, mode === 'login' && styles.modeTabTextActive]}>
                {t(lang, 'loginTab')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setMode('register');
                setSessionId(null);
                setError('');
              }}
              style={[styles.modeTab, mode === 'register' && styles.modeTabActive]}
            >
              <Text style={[styles.modeTabText, mode === 'register' && styles.modeTabTextActive]}>
                {t(lang, 'registerTab')}
              </Text>
            </TouchableOpacity>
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
              <Text style={styles.label}>{t(lang, 'selectJourney')}</Text>
              <View style={styles.chipWrap}>
                {JOURNEYS.map((j) => (
                  <TouchableOpacity
                    key={j.key}
                    onPress={() => setActiveJourney(j.key)}
                    style={[styles.chip, activeJourney === j.key && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, activeJourney === j.key && styles.chipTextActive]}>
                      {t(lang, j.labelKey)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                onPress={() => setDpdpConsent(!dpdpConsent)}
                style={styles.checkRow}
              >
                <View style={[styles.checkbox, dpdpConsent && styles.checkboxChecked]}>
                  {dpdpConsent ? <Text style={styles.checkMark}>✓</Text> : null}
                </View>
                <Text style={styles.checkText}>{t(lang, 'dpdpConsentLabel')}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setDisclaimerAccepted(!disclaimerAccepted)}
                style={styles.checkRow}
              >
                <View style={[styles.checkbox, disclaimerAccepted && styles.checkboxChecked]}>
                  {disclaimerAccepted ? <Text style={styles.checkMark}>✓</Text> : null}
                </View>
                <Text style={styles.checkText}>{t(lang, 'disclaimerAcceptLabel')}</Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setDisclaimerModal(true)} style={{ marginBottom: 14 }}>
                <Text style={styles.linkText}>{t(lang, 'viewDisclaimer')}</Text>
              </TouchableOpacity>
            </>
          ) : null}

          {!sessionId ? (
            <PrimaryButton
              label={busy ? t(lang, 'loading') : t(lang, 'requestOtp')}
              onPress={handleRequestOtp}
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
                <Text style={styles.linkText}>Resend OTP</Text>
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity
            onPress={() => setShowServerCfg(!showServerCfg)}
            style={{ marginTop: 16, alignItems: 'center' }}
          >
            <Text style={styles.linkText}>
              {appMode === 'offline' ? 'Mode: 100% Offline On-Device (Tap to configure)' : 'Mode: Remote Server (Tap to configure)'}
            </Text>
          </TouchableOpacity>
          {showServerCfg ? (
            <View style={{ marginTop: 10 }}>
              <View style={styles.langRow}>
                {(['offline', 'server'] as AppMode[]).map((m) => (
                  <TouchableOpacity
                    key={m}
                    onPress={async () => {
                      await setAppMode(m);
                      setModeState(m);
                    }}
                    style={[styles.langChip, appMode === m && styles.langChipActive]}
                  >
                    <Text style={[styles.langText, appMode === m && styles.langTextActive]}>
                      {m === 'offline' ? '100% Offline (No PC Needed)' : 'Remote / PC Server'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {appMode === 'server' ? (
                <>
                  <LabeledInput
                    label="Backend API URL"
                    value={serverUrl}
                    onChangeText={setServerUrl}
                    placeholder="http://10.130.243.200:4500/api"
                    autoCapitalize="none"
                  />
                  <PrimaryButton
                    label="Save Server URL"
                    tone="outline"
                    onPress={async () => {
                      if (serverUrl.trim()) {
                        await setApiBaseUrl(serverUrl.trim());
                        setError('');
                      }
                    }}
                  />
                </>
              ) : null}
            </View>
          ) : null}
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={disclaimerModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t(lang, 'medicalDisclaimerTitle')}</Text>
            <ScrollView style={{ maxHeight: 420 }}>
              <Text style={styles.disclaimerBody}>{disclaimerText}</Text>
            </ScrollView>
            <PrimaryButton
              label={t(lang, 'close')}
              onPress={() => setDisclaimerModal(false)}
              style={{ marginTop: 14 }}
            />
          </View>
        </View>
      </Modal>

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
  container: { flex: 1, backgroundColor: '#E6F6F4' },
  logoHalo: {
    padding: 3,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.85)',
    shadowColor: '#2B6E70',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 4,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 24,
  },
  centerWrap: { width: '100%', maxWidth: 460, alignSelf: 'center' },
  brandHeader: { alignItems: 'center', marginBottom: 18 },
  brandTitle: { fontSize: 26, fontWeight: '800', color: COLORS.deepTeal, marginTop: 10 },
  brandTagline: { fontSize: 14, color: COLORS.inkMuted, marginTop: 3 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.ink, marginBottom: 6 },
  langRow: { flexDirection: 'row', gap: 8, marginBottom: 14, flexWrap: 'wrap' },
  langChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  langChipActive: { backgroundColor: COLORS.softAqua, borderColor: COLORS.pastelTeal },
  langText: { fontSize: 12, fontWeight: '600', color: COLORS.inkMuted },
  langTextActive: { color: COLORS.deepTeal, fontWeight: '700' },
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
    shadowColor: '#2B6E70',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 8,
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
  langOptionTextActive: { color: COLORS.deepTeal, fontWeight: '800' },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.cream,
    borderRadius: RADII.md,
    padding: 4,
    marginBottom: 14,
  },
  modeTab: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: RADII.sm },
  modeTabActive: { backgroundColor: '#FFFFFF' },
  modeTabText: { fontSize: 14, fontWeight: '600', color: COLORS.inkMuted },
  modeTabTextActive: { color: COLORS.deepTeal, fontWeight: '800' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.peach, borderColor: COLORS.peachDeep },
  chipText: { fontSize: 12, color: COLORS.inkMuted, fontWeight: '600' },
  chipTextActive: { color: COLORS.peachDeep, fontWeight: '700' },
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
  modalOverlay: { flex: 1, backgroundColor: 'rgba(30,52,59,0.5)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#FFF', borderRadius: RADII.lg, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.deepTeal, marginBottom: 10 },
  disclaimerBody: { fontSize: 13, lineHeight: 20, color: COLORS.ink },
});
