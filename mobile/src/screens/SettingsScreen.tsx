import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Switch } from 'react-native-paper';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { apiRequest, clearAuthToken, getApiBaseUrl, getAppMode, setApiBaseUrl, setAppMode, type AppMode } from '../api/client';
import {
  cancelAllScheduledMedicineNotifications,
  initializeNotifications,
} from '../services/localNotifications';
import { loadDemoData } from '../services/demoData';
import {
  AvatarPickerSection,
  MOM_AVATAR_PRESETS,
  ProfileAvatar,
} from '../components/AvatarMedia';
import {
  AlphaMomLogo,
  Card,
  CollapsibleSection,
  ConfirmDialog,
  DialogHeader,
  FormModal,
  HeaderActionButton,
  ILLUSTRATIONS,
  InfoNotice,
  KeyboardAwareScrollView,
  LabeledInput,
  PillBadge,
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
import {
  DEFAULT_NOTIFICATION_PREFS,
  getNotificationPrefs,
  updateNotificationPrefs,
  type NotificationPrefs,
  type SnoozeMinutesPref,
} from '../preferences/notificationPrefs';
import { clearTabSessionState } from '../preferences/tabSessionState';
import { COLORS, FONT_FAMILY, PALETTE, RADII, NAV_CLEARANCE } from '../theme';
import { PHARMACY_INFO } from '../constants/pharmacy';
import { ai } from '../ai/i18n';
import { formatBytes } from '../ai/model/catalog';
import { modelManager, useModelState } from '../ai/model/modelRuntime';
import { PharmacyContactScreen } from './PharmacyContactScreen';
import { AboutScreen } from './AboutScreen';
import { openCareChat, setAiState } from '../ai/store';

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
  const aiModel = useModelState();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [activeJourney, setActiveJourney] = useState(user?.activeJourney || 'planning');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || 'preset:mom_hero');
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
  const [aboutOpen, setAboutOpen] = useState(false);
  const [demoConfirmOpen, setDemoConfirmOpen] = useState(false);
  const [demoStep, setDemoStep] = useState<string | null>(null);
  const [demoMsg, setDemoMsg] = useState('');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(DEFAULT_NOTIFICATION_PREFS);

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
    getNotificationPrefs().then(setNotifPrefs).catch(() => {});
    apiRequest<{ text: string }>('/disclaimer', { skipAuth: true })
      .then((res) => setDisclaimerText(res.text))
      .catch(() => {});
  }, []);

  const handleNotifToggle = async (
    key: 'medicineAlarms' | 'appointmentAlerts' | 'vaccinationAlerts' | 'alarmSound',
    nextVal: boolean
  ) => {
    const updated = await updateNotificationPrefs({ [key]: nextVal });
    setNotifPrefs(updated);
    if (key === 'medicineAlarms') {
      if (!nextVal) {
        await cancelAllScheduledMedicineNotifications().catch(() => {});
      } else {
        await initializeNotifications().catch(() => {});
      }
    }
  };

  const saveProfile = async () => {
    setStatusMsg('');
    const res = await apiRequest<{ user: any }>('/account/profile', {
      method: 'PUT',
      body: { fullName, email, language: lang, activeJourney, avatarUrl },
    });
    onUserUpdated(res.user);
    setProfileModalOpen(false);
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

      // Open the export modal (Save / Share / Copy). No file is written until the user picks one.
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
    const targetUri = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}${backupFileName}`;
    try {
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
    } finally {
      // The share sheet has returned: drop the unencrypted health data from the app's storage
      await FileSystem.deleteAsync(targetUri, { idempotent: true }).catch(() => {});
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
    clearTabSessionState();
    onLoggedOut();
  };

  const handleDeleteAccount = () => {
    setProfileModalOpen(false);
    setDeleteAccOpen(true);
  };

  const executeDeleteAccount = async () => {
    await apiRequest('/account', { method: 'DELETE' });
    setDeleteAccOpen(false);
    await cancelAllScheduledMedicineNotifications().catch(() => {});
    await clearAuthToken();
    clearTabSessionState();
    onLoggedOut();
  };

  if (aboutOpen) {
    return <AboutScreen lang={lang} onBack={() => setAboutOpen(false)} />;
  }

  if (pharmacyOpen) {
    return (
      <PharmacyContactScreen
        lang={lang}
        parentBreadcrumb={t(lang, 'tab_settings')}
        onBack={() => setPharmacyOpen(false)}
      />
    );
  }

  return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      {statusMsg ? <InfoNotice text={statusMsg} tone="success" /> : null}

      {/* 1. ACCOUNT & PREFERENCES CARD */}
      <Card>
        <View style={styles.profileBanner}>
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={() => {
              setAvatarUrl(user?.avatarUrl || 'preset:mom_hero');
              setProfileModalOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={t(lang, 'profilePhotoLabel')}
          >
            <ProfileAvatar
              value={user?.avatarUrl || avatarUrl}
              size={54}
              borderRadius={16}
              fallback={ILLUSTRATIONS.heroMotherBaby}
            />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.profileNameText}>{fullName || user?.fullName || 'Mom'}</Text>
            <Text style={styles.profileMetaText}>{user?.mobileMasked || ''}</Text>
            <View style={{ marginTop: 4 }}>
              <PillBadge label={t(lang, (`journey_${activeJourney}`) as any)} tone="peach" />
            </View>
          </View>
          <HeaderActionButton
            label={t(lang, 'edit')}
            tone="soft"
            onPress={() => {
              setAvatarUrl(user?.avatarUrl || 'preset:mom_hero');
              setProfileModalOpen(true);
            }}
          />
        </View>

        <View style={styles.prefsDivider} />

        <SectionTitle
          title={t(lang, 'prefsAndProfile')}
          subtitle={`${formatDate('2026-12-05')} • ${formatTime('14:30')}`}
        />

        <SelectDropdown
          label={t(lang, 'selectLanguage')}
          value={lang}
          options={(['en', 'hi', 'mr'] as Language[]).map((l) => ({ value: l, label: LANGUAGE_LABELS[l] }))}
          onChange={(val) => handleLanguageChange(val as Language)}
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

      {/* 2. NOTIFICATION SETTINGS CARD */}
      <Card>
        <SectionTitle
          title={t(lang, 'notificationSettingsTitle')}
          subtitle={t(lang, 'notificationSettingsSub')}
        />
        {(
          [
            {
              key: 'medicineAlarms',
              icon: 'alarm-outline',
              label: t(lang, 'medAlarmsLabel'),
              sub: t(lang, 'medAlarmsSub'),
              value: notifPrefs.medicineAlarms,
            },
            {
              key: 'appointmentAlerts',
              icon: 'calendar-outline',
              label: t(lang, 'apptRemindersLabel'),
              sub: t(lang, 'apptRemindersSub'),
              value: notifPrefs.appointmentAlerts,
            },
            {
              key: 'vaccinationAlerts',
              icon: 'shield-checkmark-outline',
              label: t(lang, 'vaxRemindersLabel'),
              sub: t(lang, 'vaxRemindersSub'),
              value: notifPrefs.vaccinationAlerts,
            },
            {
              key: 'alarmSound',
              icon: 'volume-high-outline',
              label: t(lang, 'alarmSoundLabel'),
              sub: t(lang, 'alarmSoundSub'),
              value: notifPrefs.alarmSound,
            },
          ] as const
        ).map((item, idx) => (
          <View
            key={item.key}
            style={[styles.notifSwitchRow, idx > 0 && styles.notifSwitchBorder]}
          >
            <View style={styles.notifIconBox}>
              <Ionicons name={item.icon} size={18} color={COLORS.deepTeal} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.notifTitle}>{item.label}</Text>
              <Text style={styles.notifSub}>{item.sub}</Text>
            </View>
            <Switch
              value={item.value}
              onValueChange={(val) => {
                void handleNotifToggle(item.key, val);
              }}
              color={COLORS.deepTeal}
            />
          </View>
        ))}

        <View style={{ marginTop: 10 }}>
          <SelectDropdown
            label={t(lang, 'snoozeDurationLabel')}
            value={String(notifPrefs.snoozeMinutes)}
            options={[
              { value: '5', label: '5 min' },
              { value: '10', label: '10 min' },
              { value: '15', label: '15 min' },
              { value: '30', label: '30 min' },
            ]}
            onChange={async (val) => {
              const mins = Number(val) as SnoozeMinutesPref;
              const updated = await updateNotificationPrefs({ snoozeMinutes: mins });
              setNotifPrefs(updated);
              setStatusMsg(`${t(lang, 'snoozeDurationLabel')}: ${mins} min`);
            }}
          />
          <PrimaryButton
            label={t(lang, 'checkNotifPermBtn')}
            tone="outline"
            onPress={async () => {
              const ok = await initializeNotifications();
              setStatusMsg(ok ? t(lang, 'notifEnabledFeedback') : t(lang, 'notifBlockedFeedback'));
            }}
            style={{ marginBottom: 0 }}
          />
        </View>
      </Card>

      {/* 3. DATA, PRIVACY & BACKUP CARD */}
      <Card>
        <SectionTitle
          title={t(lang, 'privacyBackupTitle')}
          subtitle={t(lang, 'privacyShortSub')}
          left={<Image source={ILLUSTRATIONS.familyCare} style={styles.profileIllus} resizeMode="cover" />}
        />
        <InfoNotice text={t(lang, 'privacyComplianceBody')} tone="aqua" />
        <InfoNotice text={ai(lang, 'aiPrivacyNote')} tone="aqua" />
        {['installed', 'ready', 'paused'].includes(aiModel.status) ? (
          <PrimaryButton
            label={`${ai(lang, 'removeModel')}${aiModel.model ? ` (${formatBytes(aiModel.model.sizeBytes)})` : ''}`}
            tone="cancel"
            onPress={() => void modelManager.removeModel()}
            style={{ marginBottom: 10 }}
          />
        ) : null}
        {['installed', 'ready'].includes(aiModel.status) && aiModel.fits.length > 1 ? (
          <PrimaryButton
            label={ai(lang, 'changeModel')}
            tone="outline"
            onPress={async () => {
              // Removing the current model brings back the Lite / Full picker in the chat.
              await modelManager.removeModel();
              openCareChat();
            }}
            style={{ marginBottom: 10 }}
          />
        ) : null}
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
        <PrimaryButton label={t(lang, 'viewDisclaimer')} tone="outline" onPress={() => setDisclaimerOpen(true)} style={{ marginBottom: 12 }} />

        <CollapsibleSection
          title={t(lang, 'advancedSetup')}
          subtitle={t(lang, 'advancedSetupSub')}
        >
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
                    try {
                      await setApiBaseUrl(serverUrl.trim());
                      setStatusMsg(`API Server URL updated to ${serverUrl.trim()}`);
                    } catch (e) {
                      setStatusMsg(e instanceof Error ? e.message : 'Invalid server address');
                    }
                  }
                }}
                style={{ marginBottom: 12 }}
              />
            </>
          ) : null}

          <PrimaryButton
            label={demoStep ? `${t(lang, 'loadingDemoData')}: ${demoStep}` : t(lang, 'loadDemoData')}
            tone="teal"
            disabled={!!demoStep}
            onPress={() => setDemoConfirmOpen(true)}
            style={{ marginBottom: 10 }}
          />
          {demoMsg ? <InfoNotice text={demoMsg} tone="aqua" /> : null}
          <PrimaryButton label={t(lang, 'botPlayBtn')} tone="outline" onPress={() => setAiState({ playgroundOpen: true })} style={{ marginBottom: 10 }} />
        </CollapsibleSection>
      </Card>

      {/* 4. PHARMACY CARD */}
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
          accessibilityRole="button"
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

      {/* 5. ABOUT CARD */}
      <Card>
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => setAboutOpen(true)}
          accessibilityRole="button"
          style={styles.pharmacyRow}
        >
          <View style={styles.aboutIcon}>
            <AlphaMomLogo size={40} variant="mark" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.pharmacyLabel}>{t(lang, 'aboutTitle')}</Text>
            <Text style={styles.pharmacyName}>{t(lang, 'appName')}</Text>
            <Text style={styles.pharmacySub}>{t(lang, 'aboutSub')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={COLORS.deepTeal} />
        </TouchableOpacity>
      </Card>

      {/* 6. LOGOUT ACTION (no card around it) */}
      <PrimaryButton label={t(lang, 'logout')} tone="danger" onPress={handleLogout} style={{ width: '100%', marginBottom: 16 }} />

      {/* EDIT PROFILE MODAL */}
      <FormModal
        visible={profileModalOpen}
        onRequestClose={() => setProfileModalOpen(false)}
        header={<DialogHeader title={t(lang, 'editProfile')} subtitle={t(lang, 'fillDetailsSub')} />}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setProfileModalOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton label={t(lang, 'save')} onPress={saveProfile} style={{ flex: 1 }} />
          </View>
        }
      >
        <AvatarPickerSection
          lang={lang}
          label={t(lang, 'profilePhotoLabel')}
          value={avatarUrl}
          presets={MOM_AVATAR_PRESETS}
          defaultPresetId="preset:mom_hero"
          onChange={setAvatarUrl}
        />
        <LabeledInput label={t(lang, 'fullName')} value={fullName} onChangeText={setFullName} />
        <LabeledInput label={t(lang, 'emailOptLabel')} value={email} onChangeText={setEmail} keyboardType="email-address" />
        <SelectDropdown
          label={t(lang, 'selectJourney')}
          value={activeJourney}
          options={JOURNEYS.map((j) => ({ value: j, label: t(lang, (`journey_${j}`) as any) }))}
          onChange={setActiveJourney}
        />
        <CollapsibleSection
          title={t(lang, 'advancedAccountTitle')}
          subtitle={t(lang, 'advancedAccountSub')}
        >
          <PrimaryButton
            label={t(lang, 'deleteAccount')}
            tone="danger"
            onPress={handleDeleteAccount}
            style={{ marginBottom: 8 }}
          />
        </CollapsibleSection>
      </FormModal>

      <FormModal
        visible={disclaimerOpen}
        onRequestClose={() => setDisclaimerOpen(false)}
        header={<DialogHeader title={t(lang, 'medicalDisclaimerTitle')} subtitle={t(lang, 'privacyShortSub')} />}
        footer={<PrimaryButton label={t(lang, 'close')} tone="cancel" onPress={() => setDisclaimerOpen(false)} />}
      >
        <Text style={styles.disclaimerText}>{disclaimerText}</Text>
      </FormModal>

      <FormModal
        visible={Boolean(backupPreview)}
        onRequestClose={() => setBackupPreview(null)}
        header={
          <>
            <DialogHeader title={t(lang, 'exportBackupModalTitle')} subtitle={t(lang, 'privacyShortSub')} />
            {backupModalMsg ? (
              <View style={{ marginTop: 8 }}>
                <InfoNotice text={backupModalMsg} tone="success" />
              </View>
            ) : null}
          </>
        }
        footer={
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PrimaryButton
                label={t(lang, 'downloadJsonBtn')}
                onPress={handleSaveBackupToFolder}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label={t(lang, 'shareFileBtn')}
                tone="outline"
                onPress={handleShareBackupFile}
                style={{ flex: 1 }}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PrimaryButton
                label={t(lang, 'close')}
                tone="cancel"
                onPress={() => setBackupPreview(null)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label={t(lang, 'copyFullJsonBtn')}
                tone="outline"
                onPress={handleCopyFullBackup}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        }
      >
        <Text style={styles.backupMeta}>JSON ({backupPreview?.length || 0} chars)</Text>
        <View style={styles.backupCodeBox}>
          <Text style={{ fontSize: 11, fontFamily: 'monospace', color: COLORS.ink }} selectable>
            {backupPreview}
          </Text>
        </View>
      </FormModal>

      <FormModal
        visible={restoreOpen}
        onRequestClose={() => setRestoreOpen(false)}
        header={<DialogHeader title={t(lang, 'restoreBackup')} subtitle={t(lang, 'privacyShortSub')} />}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton
              label={t(lang, 'cancel')}
              tone="cancel"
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
        }
      >
        {restoreError ? <InfoNotice text={restoreError} tone="error" /> : null}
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
  content: { padding: 16, paddingBottom: NAV_CLEARANCE },
  profileBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 },
  profileIllus: { width: 52, height: 52, borderRadius: 16, backgroundColor: COLORS.softAqua },
  profileNameText: { fontFamily: FONT_FAMILY.extraBold, fontSize: 16.5, color: COLORS.ink },
  profileMetaText: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: PALETTE.grey[700], marginTop: 1 },
  editPillBtn: {
    backgroundColor: COLORS.softAqua,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: RADII.pill,
  },
  editPillTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  prefsDivider: {
    height: 1,
    backgroundColor: PALETTE.grey[200],
    marginVertical: 12,
  },
  modalTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.deepTeal, marginBottom: 10 },
  backupMeta: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: PALETTE.grey[700], marginBottom: 6 },
  backupCodeBox: { backgroundColor: PALETTE.grey[100], padding: 10, borderRadius: RADII.sm },
  disclaimerText: { fontFamily: FONT_FAMILY.regular, fontSize: 13, lineHeight: 20, color: PALETTE.text.primary },
  pharmacyRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  aboutIcon: { width: 56, height: 56, borderRadius: 14, backgroundColor: COLORS.softAqua, alignItems: 'center', justifyContent: 'center' },
  pharmacyIllus: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: COLORS.softAqua,
  },
  pharmacyLabel: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: PALETTE.grey[700] },
  pharmacyName: { fontFamily: FONT_FAMILY.extraBold, fontSize: 16, color: COLORS.deepTeal, marginTop: 1 },
  pharmacySub: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: PALETTE.grey[700], marginTop: 2 },
  notifSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  notifSwitchBorder: {
    borderTopWidth: 1,
    borderTopColor: PALETTE.grey[200],
  },
  notifIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.softAqua,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  notifTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  notifSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11.5,
    color: PALETTE.grey[700],
    marginTop: 1,
  },
});
