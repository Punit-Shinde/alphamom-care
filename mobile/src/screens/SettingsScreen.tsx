import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiRequest, clearAuthToken, getApiBaseUrl, getAppMode, setApiBaseUrl, setAppMode, type AppMode } from '../api/client';
import {
  Card,
  ConfirmDialog,
  FormModal,
  InfoNotice,
  KeyboardAwareScrollView,
  LabeledInput,
  PrimaryButton,
  SectionTitle,
} from '../components/CommonUI';
import { LANGUAGE_LABELS, t, type Language } from '../i18n/translations';
import {
  useDateTimePrefs,
  type DateFormatPref,
  type TimeFormatPref,
} from '../preferences/dateTimePrefs';
import { COLORS, RADII } from '../theme';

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
        <SectionTitle title={t(lang, 'editProfile')} subtitle={`Mobile: ${user?.mobileMasked || ''}`} />
        <LabeledInput label={t(lang, 'fullName')} value={fullName} onChangeText={setFullName} />
        <LabeledInput label="Email (Optional)" value={email} onChangeText={setEmail} keyboardType="email-address" />

        <Text style={styles.label}>{t(lang, 'selectJourney')}</Text>
        <View style={styles.chipWrap}>
          {JOURNEYS.map((j) => (
            <TouchableOpacity
              key={j}
              onPress={() => setActiveJourney(j)}
              style={[styles.chip, activeJourney === j && styles.chipActive]}
            >
              <Text style={[styles.chipText, activeJourney === j && styles.chipTextActive]}>
                {t(lang, (`journey_${j}`) as any)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <PrimaryButton label={t(lang, 'save')} onPress={saveProfile} />
      </Card>

      <Card>
        <SectionTitle title={t(lang, 'selectLanguage')} />
        <View style={styles.chipWrap}>
          {(['en', 'hi', 'mr'] as Language[]).map((l) => (
            <TouchableOpacity
              key={l}
              onPress={() => handleLanguageChange(l)}
              style={[styles.chip, lang === l && styles.chipActive]}
            >
              <Text style={[styles.chipText, lang === l && styles.chipTextActive]}>{LANGUAGE_LABELS[l]}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      <Card>
        <SectionTitle
          title={t(lang, 'dateTimePrefsTitle')}
          subtitle={`Preview: ${formatDate('2026-12-05')} • ${formatTime('14:30')}`}
        />
        <Text style={styles.label}>{t(lang, 'dateFormatLabel')}</Text>
        <View style={styles.chipWrap}>
          {(
            [
              { k: 'DD-MM-YYYY', l: 'DD-MM-YYYY' },
              { k: 'MM-DD-YYYY', l: 'MM-DD-YYYY' },
              { k: 'YYYY-MM-DD', l: 'YYYY-MM-DD' },
            ] as Array<{ k: DateFormatPref; l: string }>
          ).map((opt) => (
            <TouchableOpacity
              key={opt.k}
              onPress={async () => {
                await setDateFormat(opt.k);
                setStatusMsg(`Date format updated to ${opt.l}`);
              }}
              style={[styles.chip, dateFormat === opt.k && styles.chipActive]}
            >
              <Text style={[styles.chipText, dateFormat === opt.k && styles.chipTextActive]}>
                {opt.l}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>{t(lang, 'timeFormatLabel')}</Text>
        <View style={styles.chipWrap}>
          {(
            [
              { k: '12h', l: t(lang, 'timeFormat12h') },
              { k: '24h', l: t(lang, 'timeFormat24h') },
            ] as Array<{ k: TimeFormatPref; l: string }>
          ).map((opt) => (
            <TouchableOpacity
              key={opt.k}
              onPress={async () => {
                await setTimeFormat(opt.k);
                setStatusMsg(`Time format updated to ${opt.l}`);
              }}
              style={[styles.chip, timeFormat === opt.k && styles.chipActive]}
            >
              <Text style={[styles.chipText, timeFormat === opt.k && styles.chipTextActive]}>
                {opt.l}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      <Card>
        <SectionTitle title="Privacy, DPDP Compliance & Backup" />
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
        <View style={styles.chipWrap}>
          {(['offline', 'server'] as AppMode[]).map((m) => (
            <TouchableOpacity
              key={m}
              onPress={async () => {
                await setAppMode(m);
                setModeState(m);
                setStatusMsg(
                  m === 'offline'
                    ? 'Switched to 100% Offline Standalone Mode.'
                    : 'Switched to Remote Server Mode.'
                );
              }}
              style={[styles.chip, appMode === m && styles.chipActive]}
            >
              <Text style={[styles.chipText, appMode === m && styles.chipTextActive]}>
                {m === 'offline' ? '100% Offline (On-Device)' : 'Remote / PC Server'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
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
  label: { fontSize: 13, fontWeight: '700', color: COLORS.ink, marginBottom: 6 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADII.pill, backgroundColor: COLORS.cream, borderWidth: 1, borderColor: COLORS.border },
  chipActive: { backgroundColor: COLORS.softAqua, borderColor: COLORS.pastelTeal },
  chipText: { fontSize: 12.5, fontWeight: '600', color: COLORS.inkMuted },
  chipTextActive: { color: COLORS.deepTeal, fontWeight: '800' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(30,52,59,0.5)', justifyContent: 'center', padding: 16 },
  modalCard: { backgroundColor: '#FFF', borderRadius: RADII.lg, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.deepTeal, marginBottom: 10 },
  disclaimerText: { fontSize: 13, lineHeight: 20, color: COLORS.ink },
});
