import React, { useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { apiRequest, clearAuthToken, getApiBaseUrl, getAppMode, setApiBaseUrl, setAppMode, type AppMode } from '../api/client';
import {
  Card,
  ConfirmDialog,
  FormModal,
  ILLUSTRATIONS,
  InfoNotice,
  KeyboardAwareScrollView,
  LabeledInput,
  PrimaryButton,
  SectionTitle,
  SelectDropdown,
} from '../components/CommonUI';
import { LANGUAGE_LABELS, t, type Language } from '../i18n/translations';
import {
  useDateTimePrefs,
  type DateFormatPref,
  type TimeFormatPref,
} from '../preferences/dateTimePrefs';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../theme';

const JOURNEYS = [
  'planning',
  'ivf',
  'iui',
  'embryo_transfer',
  'pregnancy',
  'child_care',
] as const;

export function SettingsScreen({
  lang,
  user,
  onChangeLang,
  onUserUpdated,
  onLoggedOut,
}: {
  lang: Language;
  user: any;
  onChangeLang: (l: Language) => void;
  onUserUpdated: (u: any) => void;
  onLoggedOut: () => void;
}) {
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [activeJourney, setActiveJourney] = useState(user?.activeJourney || 'planning');
  const [statusMsg, setStatusMsg] = useState('');
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const [disclaimerText, setDisclaimerText] = useState('');
  const [backupPreview, setBackupPreview] = useState<string | null>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreJson, setRestoreJson] = useState('');
  const [serverUrl, setServerUrl] = useState('');
  const [appMode, setModeState] = useState<AppMode>('offline');
  const [deleteAccOpen, setDeleteAccOpen] = useState(false);
  const { dateFormat, timeFormat, setDateFormat, setTimeFormat, formatDate, formatTime } = useDateTimePrefs();

  useEffect(() => {
    getAppMode().then(setModeState).catch(() => {});
    getApiBaseUrl().then(setServerUrl).catch(() => {});
    apiRequest<{ text: string }>('/disclaimer', { skipAuth: true })
      .then((res) => setDisclaimerText(res.text))
      .catch(() => {});
  }, []);

  const saveProfile = async () => {
    setStatusMsg('');
    const res = await apiRequest<{ user: any }>('/account/profile', {
      method: 'PUT',
      body: { fullName, email, language: lang, activeJourney },
    });
    onUserUpdated(res.user);
    setStatusMsg('Profile & preferences saved.');
  };

  const handleLanguageChange = async (nextLang: Language) => {
    onChangeLang(nextLang);
    try {
      const res = await apiRequest<{ user: any }>('/account/profile', {
        method: 'PUT',
        body: { language: nextLang },
      });
      onUserUpdated(res.user);
    } catch {
      // local language still applied
    }
  };

  const handleExportBackup = async () => {
    const backup = await apiRequest('/account/backup');
    const json = JSON.stringify(backup, null, 2);
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `alphamom-care-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg('Backup JSON downloaded.');
    } else {
      setBackupPreview(json.slice(0, 1800));
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    await clearAuthToken();
    onLoggedOut();
  };

  const handleDeleteAccount = () => {
    setDeleteAccOpen(true);
  };

  const executeDeleteAccount = async () => {
    await apiRequest('/account', { method: 'DELETE' });
    setDeleteAccOpen(false);
    await clearAuthToken();
    onLoggedOut();
  };

  return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      {statusMsg ? <InfoNotice text={statusMsg} tone="aqua" /> : null}

      <Card>
        <View style={styles.profileBanner}>
          <Image source={ILLUSTRATIONS.heroMotherBaby} style={styles.profileIllus} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <SectionTitle title={t(lang, 'editProfile')} subtitle={`Mobile: ${user?.mobileMasked || ''}`} />
          </View>
        </View>
        <LabeledInput label={t(lang, 'fullName')} value={fullName} onChangeText={setFullName} />
        <LabeledInput label="Email (Optional)" value={email} onChangeText={setEmail} keyboardType="email-address" />

        <SelectDropdown
          label={t(lang, 'selectJourney')}
          value={activeJourney}
          options={JOURNEYS.map((j) => ({ value: j, label: t(lang, (`journey_${j}`) as any) }))}
          onChange={setActiveJourney}
        />
        <PrimaryButton label={t(lang, 'save')} onPress={saveProfile} />
      </Card>

      <Card>
        <SectionTitle title={t(lang, 'selectLanguage')} />
        <SelectDropdown
          label={t(lang, 'selectLanguage')}
          value={lang}
          options={(['en', 'hi', 'mr'] as Language[]).map((l) => ({ value: l, label: LANGUAGE_LABELS[l] }))}
          onChange={(val) => handleLanguageChange(val as Language)}
          style={{ marginBottom: 0 }}
        />
      </Card>

      <Card>
        <SectionTitle
          title={t(lang, 'dateTimePrefsTitle')}
          subtitle={`Preview: ${formatDate('2026-12-05')} • ${formatTime('14:30')}`}
        />
        <SelectDropdown
          label={t(lang, 'dateFormatLabel')}
          value={dateFormat}
          options={[
            { value: 'DD-MM-YYYY', label: 'DD-MM-YYYY' },
            { value: 'MM-DD-YYYY', label: 'MM-DD-YYYY' },
            { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
          ]}
          onChange={async (val) => {
            const fmt = val as DateFormatPref;
            await setDateFormat(fmt);
            setStatusMsg(`Date format updated to ${fmt}`);
          }}
        />
        <SelectDropdown
          label={t(lang, 'timeFormatLabel')}
          value={timeFormat}
          options={[
            { value: '12h', label: t(lang, 'timeFormat12h') },
            { value: '24h', label: t(lang, 'timeFormat24h') },
          ]}
          onChange={async (val) => {
            const fmt = val as TimeFormatPref;
            await setTimeFormat(fmt);
            setStatusMsg(`Time format updated to ${fmt === '12h' ? t(lang, 'timeFormat12h') : t(lang, 'timeFormat24h')}`);
          }}
          style={{ marginBottom: 0 }}
        />
      </Card>

      <Card>
        <View style={styles.profileBanner}>
          <Image source={ILLUSTRATIONS.familyCare} style={styles.profileIllus} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <SectionTitle title="Privacy, DPDP Compliance & Backup" />
          </View>
        </View>
        <InfoNotice
          text="Your sensitive fertility, pregnancy, medicine, and child records are encrypted at rest and controlled under India's Digital Personal Data Protection (DPDP) Act."
          tone="aqua"
        />
        <PrimaryButton label={t(lang, 'exportBackup')} tone="outline" onPress={handleExportBackup} style={{ marginBottom: 10 }} />
        <PrimaryButton label={t(lang, 'restoreBackup')} tone="outline" onPress={() => setRestoreOpen(true)} style={{ marginBottom: 10 }} />
        <PrimaryButton label={t(lang, 'viewDisclaimer')} tone="outline" onPress={() => setDisclaimerOpen(true)} />
      </Card>

      <Card>
        <SectionTitle title="Storage & Server Mode" subtitle="Works 100% offline on your phone without a PC" />
        <SelectDropdown
          label="App Storage Mode"
          value={appMode}
          options={[
            { value: 'offline', label: '100% Offline (On-Device)' },
            { value: 'server', label: 'Remote / PC Server' },
          ]}
          onChange={async (val) => {
            const m = val as AppMode;
            await setAppMode(m);
            setModeState(m);
            setStatusMsg(
              m === 'offline'
                ? 'Switched to 100% Offline Standalone Mode.'
                : 'Switched to Remote Server Mode.'
            );
          }}
          style={appMode === 'offline' ? { marginBottom: 0 } : undefined}
        />
        {appMode === 'server' ? (
          <>
            <LabeledInput
              label="API Server URL"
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
                  setStatusMsg(`API Server URL updated to ${serverUrl.trim()}`);
                }
              }}
            />
          </>
        ) : null}
      </Card>

      <Card>
        <PrimaryButton label={t(lang, 'logout')} tone="peach" onPress={handleLogout} style={{ marginBottom: 10 }} />
        <PrimaryButton label={t(lang, 'deleteAccount')} tone="danger" onPress={handleDeleteAccount} />
      </Card>

      <Modal visible={disclaimerOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t(lang, 'medicalDisclaimerTitle')}</Text>
            <ScrollView style={{ maxHeight: 400 }}>
              <Text style={styles.disclaimerText}>{disclaimerText}</Text>
            </ScrollView>
            <PrimaryButton label={t(lang, 'close')} onPress={() => setDisclaimerOpen(false)} style={{ marginTop: 12 }} />
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(backupPreview)} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Data Backup (JSON Preview)</Text>
            <ScrollView style={{ maxHeight: 360 }}>
              <Text style={{ fontSize: 11, fontFamily: 'monospace', color: COLORS.ink }}>{backupPreview}</Text>
            </ScrollView>
            <PrimaryButton label={t(lang, 'close')} onPress={() => setBackupPreview(null)} style={{ marginTop: 12 }} />
          </View>
        </View>
      </Modal>

      <FormModal visible={restoreOpen} onRequestClose={() => setRestoreOpen(false)}>
        <Text style={styles.modalTitle}>{t(lang, 'restoreBackup')}</Text>
        <LabeledInput
          label="Paste Backup JSON"
          value={restoreJson}
          onChangeText={setRestoreJson}
          multiline
          style={{ minHeight: 140 }}
          placeholder='{"schemaVersion":"1.0",...}'
        />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="outline" onPress={() => setRestoreOpen(false)} style={{ flex: 1 }} />
          <PrimaryButton
            label="Restore"
            onPress={async () => {
              try {
                const parsed = JSON.parse(restoreJson);
                const res = await apiRequest<{ restoredCounts: any }>('/account/restore', {
                  method: 'POST',
                  body: parsed,
                });
                setRestoreOpen(false);
                setRestoreJson('');
                setStatusMsg(`Backup restored: ${JSON.stringify(res.restoredCounts)}`);
              } catch (e) {
                setStatusMsg(e instanceof Error ? e.message : 'Invalid backup JSON');
              }
            }}
            style={{ flex: 1 }}
          />
        </View>
      </FormModal>

      <ConfirmDialog
        visible={deleteAccOpen}
        title={t(lang, 'deleteAccount')}
        message={t(lang, 'deleteAccountWarning')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteAccOpen(false)}
        onConfirm={executeDeleteAccount}
      />
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.cream },
  content: { padding: 16, paddingBottom: 32 },
  profileBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 },
  profileIllus: { width: 52, height: 52, borderRadius: 16, backgroundColor: COLORS.softAqua },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(20,26,33,0.5)', justifyContent: 'center', padding: 16 },
  modalCard: { backgroundColor: '#FFF', borderRadius: RADII.lg, padding: 18 },
  modalTitle: { fontFamily: FONT_FAMILY.bold, fontSize: 17, color: COLORS.deepTeal, marginBottom: 10 },
  disclaimerText: { fontFamily: FONT_FAMILY.regular, fontSize: 13, lineHeight: 20, color: PALETTE.text.primary },
});
