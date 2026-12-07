import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { apiRequest, clearAuthToken, getApiBaseUrl, getAppMode, setApiBaseUrl, setAppMode, type AppMode } from '../api/client';
import { cancelAllScheduledMedicineNotifications } from '../services/localNotifications';
import { loadDemoData } from '../services/demoData';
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
import { PHARMACY_INFO } from '../constants/pharmacy';
import { PharmacyContactScreen } from './PharmacyContactScreen';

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
  onOpenPharmacy,
}: {
  lang: Language;
  user: any;
  onChangeLang: (l: Language) => void;
  onUserUpdated: (u: any) => void;
  onLoggedOut: () => void;
  onOpenPharmacy?: () => void;
}) {
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [activeJourney, setActiveJourney] = useState(user?.activeJourney || 'planning');
  const [statusMsg, setStatusMsg] = useState('');
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const [disclaimerText, setDisclaimerText] = useState('');
  const [backupPreview, setBackupPreview] = useState<string | null>(null);
  const [backupFileName, setBackupFileName] = useState('alphamom-care-backup.json');
  const [backupModalMsg, setBackupModalMsg] = useState('');
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreJson, setRestoreJson] = useState('');
  const [restoreFileLabel, setRestoreFileLabel] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [serverUrl, setServerUrl] = useState('');
  const [appMode, setModeState] = useState<AppMode>('offline');
  const [deleteAccOpen, setDeleteAccOpen] = useState(false);
  const [pharmacyOpen, setPharmacyOpen] = useState(false);
  const [demoConfirmOpen, setDemoConfirmOpen] = useState(false);
  const [demoStep, setDemoStep] = useState<string | null>(null);
  const [demoMsg, setDemoMsg] = useState('');

  const executeLoadDemoData = async () => {
    setDemoConfirmOpen(false);
    setDemoMsg('');
    setDemoStep('...');
    try {
      await loadDemoData((s) => setDemoStep(s));
      setDemoMsg(t(lang, 'demoDataLoaded'));
    } catch (e) {
      setDemoMsg(e instanceof Error ? e.message : 'Could not load sample data');
    } finally {
      setDemoStep(null);
    }
  };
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
    setStatusMsg('');
    setBackupModalMsg('');
    try {
      const backup = await apiRequest('/account/backup');
      const json = JSON.stringify(backup, null, 2);
      const fileName = `alphamom-care-backup-${new Date().toISOString().slice(0, 10)}.json`;
      setBackupFileName(fileName);

      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);
        setStatusMsg(`Backup downloaded as ${fileName}.`);
        return;
      }

      // Write full JSON cache file and open full export modal (Save / Share / Copy)
      if (FileSystem.cacheDirectory) {
        const tempUri = `${FileSystem.cacheDirectory}${fileName}`;
        await FileSystem.writeAsStringAsync(tempUri, json, {
          encoding: FileSystem.EncodingType.UTF8,
        });
      }
      setBackupPreview(json);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : 'Failed to export backup');
    }
  };

  const handleSaveBackupToFolder = async () => {
    if (!backupPreview) return;
    setBackupModalMsg('');
    try {
      if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
        const perm = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!perm.granted) {
          setBackupModalMsg('Folder selection cancelled. You can use Share or Copy Full JSON below.');
          return;
        }
        const baseName = backupFileName.replace(/\.json$/i, '');
        const destUri = await FileSystem.StorageAccessFramework.createFileAsync(
          perm.directoryUri,
          baseName,
          'application/json'
        );
        await FileSystem.writeAsStringAsync(destUri, backupPreview, {
          encoding: FileSystem.EncodingType.UTF8,
        });
        setBackupModalMsg(`Saved ${backupFileName} to your chosen folder!`);
        setStatusMsg(`Backup saved as ${backupFileName}.`);
        return;
      }
      await handleShareBackupFile();
    } catch (e) {
      setBackupModalMsg(e instanceof Error ? e.message : 'Could not save file. Try Share .json instead.');
    }
  };

  const handleShareBackupFile = async () => {
    if (!backupPreview) return;
    setBackupModalMsg('');
    try {
      const targetUri = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}${backupFileName}`;
      await FileSystem.writeAsStringAsync(targetUri, backupPreview, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        setBackupModalMsg('Sharing is not available on this device. Use Copy Full JSON.');
        return;
      }
      await Sharing.shareAsync(targetUri, {
        mimeType: 'application/json',
        UTI: 'public.json',
        dialogTitle: `Save or Share ${backupFileName}`,
      });
    } catch (e) {
      setBackupModalMsg(e instanceof Error ? e.message : 'Failed to share backup file.');
    }
  };

  const handleCopyFullBackup = async () => {
    if (!backupPreview) return;
    try {
      await Clipboard.setStringAsync(backupPreview);
      setBackupModalMsg(`Copied complete backup (${backupPreview.length} characters) to clipboard.`);
    } catch (e) {
      setBackupModalMsg(e instanceof Error ? e.message : 'Failed to copy backup JSON.');
    }
  };

  const handlePickBackupFile = async () => {
    setRestoreError('');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      let content = '';
      if (Platform.OS === 'web') {
        const resp = await fetch(asset.uri);
        content = await resp.text();
      } else {
        content = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FileSystem.EncodingType.UTF8,
        });
      }
      if (!content.trim()) {
        setRestoreError('The selected file is empty.');
        return;
      }
      setRestoreJson(content);
      setRestoreFileLabel(asset.name || 'backup.json');
    } catch (e) {
      setRestoreError(e instanceof Error ? e.message : 'Could not read the selected JSON file.');
    }
  };

  const handleRestoreBackup = async () => {
    setRestoreError('');
    const raw = restoreJson.trim();
    if (!raw) {
      setRestoreError('Please choose a .json backup file or paste the complete backup JSON.');
      return;
    }
    let parsed: any;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      setRestoreError(
        `Invalid or incomplete JSON (make sure it wasn't cut off): ${e instanceof Error ? e.message : 'Parse error'}`
      );
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setRestoreError('Backup JSON must be a valid JSON object.');
      return;
    }
    const knownKeys = [
      'periodCycles',
      'fertilityProfile',
      'medicines',
      'children',
      'appointments',
      'pregnancies',
      'ivfCycles',
      'iuiCycles',
      'user',
    ];
    if (!knownKeys.some((k) => k in parsed)) {
      setRestoreError('This JSON file does not appear to be an AlphaMom Care backup.');
      return;
    }

    setRestoring(true);
    try {
      const res = await apiRequest<{ restoredCounts: Record<string, number> }>('/account/restore', {
        method: 'POST',
        body: parsed,
      });
      const counts = res.restoredCounts || {};
      const totalAdded = Object.values(counts).reduce((sum, n) => sum + (Number(n) || 0), 0);
      const summaryParts = Object.entries(counts)
        .filter(([, n]) => Number(n) > 0)
        .map(([k, n]) => `${k}: +${n}`);
      const summaryMsg =
        totalAdded > 0
          ? `Backup restored successfully (${summaryParts.join(', ')}).`
          : 'Backup imported cleanly. All records in this backup were already present.';

      setRestoreOpen(false);
      setRestoreJson('');
      setRestoreFileLabel('');
      setRestoreError('');
      setStatusMsg(summaryMsg);
      if (Platform.OS !== 'web') {
        Alert.alert('Backup Restored', summaryMsg);
      }
    } catch (e) {
      setRestoreError(e instanceof Error ? e.message : 'Failed to restore backup');
    } finally {
      setRestoring(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    await cancelAllScheduledMedicineNotifications().catch(() => {});
    await clearAuthToken();
    onLoggedOut();
  };

  const handleDeleteAccount = () => {
    setDeleteAccOpen(true);
  };

  const executeDeleteAccount = async () => {
    await apiRequest('/account', { method: 'DELETE' });
    setDeleteAccOpen(false);
    await cancelAllScheduledMedicineNotifications().catch(() => {});
    await clearAuthToken();
    onLoggedOut();
  };

  if (pharmacyOpen) {
    return <PharmacyContactScreen lang={lang} onBack={() => setPharmacyOpen(false)} />;
  }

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
        <LabeledInput label={t(lang, 'emailOptLabel')} value={email} onChangeText={setEmail} keyboardType="email-address" />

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
            <SectionTitle title={t(lang, 'privacyBackupTitle')} />
          </View>
        </View>
        <InfoNotice
          text={t(lang, 'privacyComplianceBody')}
          tone="aqua"
        />
        <PrimaryButton label={t(lang, 'exportBackup')} tone="outline" onPress={handleExportBackup} style={{ marginBottom: 10 }} />
        <PrimaryButton
          label={t(lang, 'restoreBackup')}
          tone="outline"
          onPress={() => {
            setRestoreError('');
            setRestoreFileLabel('');
            setRestoreOpen(true);
          }}
          style={{ marginBottom: 10 }}
        />
        <PrimaryButton label={t(lang, 'viewDisclaimer')} tone="outline" onPress={() => setDisclaimerOpen(true)} style={{ marginBottom: 10 }} />
        <PrimaryButton
          label={demoStep ? `${t(lang, 'loadingDemoData')}: ${demoStep}` : t(lang, 'loadDemoData')}
          tone="teal"
          disabled={!!demoStep}
          onPress={() => setDemoConfirmOpen(true)}
        />
        {demoMsg ? <InfoNotice text={demoMsg} tone="aqua" /> : null}
      </Card>

      <Card>
        <SectionTitle title={t(lang, 'storageServerTitle')} subtitle={t(lang, 'storageServerSub')} />
        <SelectDropdown
          label={t(lang, 'appStorageModeLabel')}
          value={appMode}
          options={[
            { value: 'offline', label: t(lang, 'offlineStandaloneLabel') },
            { value: 'server', label: t(lang, 'serverModeLabel') },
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
              label={t(lang, 'saveServerUrl')}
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
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => {
            if (onOpenPharmacy) {
              onOpenPharmacy();
            } else {
              setPharmacyOpen(true);
            }
          }}
          style={styles.pharmacyRow}
        >
          <Image source={ILLUSTRATIONS.pharmacy} style={styles.pharmacyIllus} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.pharmacyLabel}>{t(lang, 'yourPharmacyTitle')}</Text>
            <Text style={styles.pharmacyName}>{PHARMACY_INFO.storeName}</Text>
            <Text style={styles.pharmacySub}>{t(lang, 'yourPharmacySub')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={COLORS.deepTeal} />
        </TouchableOpacity>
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

      <Modal visible={Boolean(backupPreview)} animationType="slide" transparent onRequestClose={() => setBackupPreview(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t(lang, 'exportBackupModalTitle')}</Text>
            {backupModalMsg ? <InfoNotice text={backupModalMsg} tone="aqua" /> : null}
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              <PrimaryButton
                label={t(lang, 'downloadJsonBtn')}
                onPress={handleSaveBackupToFolder}
                style={{ flex: 1, paddingVertical: 9, paddingHorizontal: 10 }}
              />
              <PrimaryButton
                label={t(lang, 'shareFileBtn')}
                tone="outline"
                onPress={handleShareBackupFile}
                style={{ flex: 1, paddingVertical: 9, paddingHorizontal: 10 }}
              />
            </View>
            <PrimaryButton
              label={t(lang, 'copyFullJsonBtn')}
              tone="outline"
              onPress={handleCopyFullBackup}
              style={{ marginBottom: 10, paddingVertical: 9 }}
            />
            <Text style={styles.backupMeta}>
              JSON ({backupPreview?.length || 0} chars)
            </Text>
            <ScrollView style={{ maxHeight: 260, backgroundColor: PALETTE.grey[100], padding: 10, borderRadius: RADII.sm }}>
              <Text style={{ fontSize: 11, fontFamily: 'monospace', color: COLORS.ink }} selectable>
                {backupPreview}
              </Text>
            </ScrollView>
            <PrimaryButton label={t(lang, 'close')} onPress={() => setBackupPreview(null)} style={{ marginTop: 12 }} />
          </View>
        </View>
      </Modal>

      <FormModal visible={restoreOpen} onRequestClose={() => setRestoreOpen(false)}>
        <Text style={styles.modalTitle}>{t(lang, 'restoreBackup')}</Text>
        {restoreError ? <InfoNotice text={restoreError} tone="pink" /> : null}
        <PrimaryButton
          label={restoreFileLabel ? `${restoreFileLabel}` : t(lang, 'chooseJsonFileBtn')}
          tone="outline"
          onPress={handlePickBackupFile}
          style={{ marginBottom: 12, paddingVertical: 10 }}
        />
        <LabeledInput
          label={t(lang, 'orPasteJsonLabel')}
          value={restoreJson}
          onChangeText={(txt) => {
            setRestoreJson(txt);
            if (restoreError) setRestoreError('');
          }}
          error={restoreError ? restoreError : undefined}
          multiline
          style={{ minHeight: 140 }}
          placeholder='{"schemaVersion":"1.0",...}'
        />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton
            label={t(lang, 'cancel')}
            tone="outline"
            onPress={() => {
              setRestoreOpen(false);
              setRestoreError('');
            }}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            label={restoring ? t(lang, 'restoringBtn') : t(lang, 'restoreBtn')}
            disabled={restoring}
            onPress={handleRestoreBackup}
            style={{ flex: 1 }}
          />
        </View>
      </FormModal>

      <ConfirmDialog
        visible={demoConfirmOpen}
        title={t(lang, 'loadDemoData')}
        message={t(lang, 'loadDemoDataConfirm')}
        confirmLabel={t(lang, 'loadDemoDataBtn')}
        cancelLabel={t(lang, 'cancel')}
        tone="teal"
        onCancel={() => setDemoConfirmOpen(false)}
        onConfirm={executeLoadDemoData}
      />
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
  container: { flex: 1, backgroundColor: COLORS.appBg },
  content: { padding: 16, paddingBottom: 32 },
  profileBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 },
  profileIllus: { width: 52, height: 52, borderRadius: 16, backgroundColor: COLORS.softAqua },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(20,26,33,0.5)', justifyContent: 'center', padding: 16 },
  modalCard: { backgroundColor: '#FFF', borderRadius: RADII.lg, padding: 18 },
  modalTitle: { fontFamily: FONT_FAMILY.bold, fontSize: 17, color: COLORS.deepTeal, marginBottom: 10 },
  backupMeta: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: COLORS.inkMuted, marginBottom: 6 },
  disclaimerText: { fontFamily: FONT_FAMILY.regular, fontSize: 13, lineHeight: 20, color: PALETTE.text.primary },
  pharmacyRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pharmacyIllus: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: COLORS.softAqua,
  },
  pharmacyLabel: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: COLORS.inkMuted },
  pharmacyName: { fontFamily: FONT_FAMILY.extraBold, fontSize: 16, color: COLORS.deepTeal, marginTop: 1 },
  pharmacySub: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted, marginTop: 2 },
});
