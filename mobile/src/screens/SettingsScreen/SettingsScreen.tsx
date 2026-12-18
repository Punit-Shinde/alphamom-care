import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { apiRequest, clearAuthToken, getApiBaseUrl, getAppMode, type AppMode } from '../../api/client';
import {
  cancelAllScheduledMedicineNotifications,
  initializeNotifications,
} from '../../services/localNotifications';
import { loadDemoData } from '../../services/demoData';
import {
  Card,
  ConfirmDialog,
  InfoNotice,
  KeyboardAwareScrollView,
  PrimaryButton,
  SectionTitle,
} from '../../components/CommonUI';
import { t, type Language } from '../../i18n/translations';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import {
  DEFAULT_NOTIFICATION_PREFS,
  getNotificationPrefs,
  updateNotificationPrefs,
  type NotificationPrefs,
} from '../../preferences/notificationPrefs';
import { clearTabSessionState, useSessionState } from '../../preferences/tabSessionState';
import { useModelState } from '../../ai/model/modelRuntime';
import { PharmacyContactScreen } from '../PharmacyContactScreen';
import { AboutScreen } from '../AboutScreen';
import { AboutCard } from './components/AboutCard';
import { HelpCard } from './components/HelpCard';
import { HelpScreen } from '../HelpScreen';
import type { TourId } from '../../components/Tour';
import { BackupExportModal } from './components/BackupExportModal';
import { DisclaimerModal } from './components/DisclaimerModal';
import { EditProfileModal } from './components/EditProfileModal';
import { NotificationSettingsCard } from './components/NotificationSettingsCard';
import { PharmacyCard } from './components/PharmacyCard';
import { PrivacyBackupCard } from './components/PrivacyBackupCard';
import { ProfilePrefsCard } from './components/ProfilePrefsCard';
import { RestoreBackupModal } from './components/RestoreBackupModal';
import { useBackupRestore } from './hooks/useBackupRestore';
import { styles } from './styles';

export function SettingsScreen({
  lang,
  user,
  onChangeLang,
  onUserUpdated,
  onLoggedOut,
  onOpenPharmacy,
  onOpenDoctors,
  onOpenFamily,
  onStartTour,
  onReplayAllTours,
}: {
  lang: Language;
  user: any;
  onChangeLang: (l: Language) => void;
  onUserUpdated: (u: any) => void;
  onLoggedOut: () => void;
  onOpenPharmacy?: () => void;
  onOpenDoctors?: () => void;
  onOpenFamily?: () => void;
  /** Opens a tour's page and plays it (from Get help). */
  onStartTour: (id: TourId) => void;
  /** Forgets every seen tour and starts again from Home. */
  onReplayAllTours: () => void;
}) {
  const aiModel = useModelState();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [activeJourney, setActiveJourney] = useState(user?.activeJourney || 'planning');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || 'preset:mom_hero');
  const [statusMsg, setStatusMsg] = useState('');
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const [disclaimerText, setDisclaimerText] = useState('');
  const {
    backupPreview,
    setBackupPreview,
    backupModalMsg,
    restoreOpen,
    setRestoreOpen,
    restoreJson,
    setRestoreJson,
    restoreFileLabel,
    setRestoreFileLabel,
    restoreError,
    setRestoreError,
    restoring,
    handleExportBackup,
    handleSaveBackupToFolder,
    handleShareBackupFile,
    handleCopyFullBackup,
    handlePickBackupFile,
    handleRestoreBackup,
  } = useBackupRestore({ setStatusMsg });
  const [serverUrl, setServerUrl] = useState('');
  const [appMode, setModeState] = useState<AppMode>('offline');
  const [deleteAccOpen, setDeleteAccOpen] = useState(false);
  const [pharmacyOpen, setPharmacyOpen] = useState(false);
  // Kept per session like other tabs' sub pages, so the header and nav can close them (resetTabPages)
  const [aboutOpen, setAboutOpen] = useSessionState('settings:aboutOpen', false);
  const [helpOpen, setHelpOpen] = useSessionState('settings:helpOpen', false);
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
      setDemoMsg(e instanceof Error ? e.message : t(lang, 'errLoadSample'));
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
    setStatusMsg(t(lang, 'msgProfileSaved'));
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

  if (helpOpen) {
    return (
      <HelpScreen
        lang={lang}
        onBack={() => setHelpOpen(false)}
        onStartTour={(id) => {
          setHelpOpen(false);
          onStartTour(id);
        }}
        onReplayAll={() => {
          setHelpOpen(false);
          onReplayAllTours();
        }}
      />
    );
  }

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
    <KeyboardAwareScrollView scrollKey="tab:settings" style={styles.container} contentContainerStyle={styles.content}>
      {statusMsg ? <InfoNotice text={statusMsg} tone="success" /> : null}

      {/* 1. ACCOUNT & PREFERENCES CARD */}
      <ProfilePrefsCard
        lang={lang}
        user={user}
        avatarUrl={avatarUrl}
        setAvatarUrl={setAvatarUrl}
        setProfileModalOpen={setProfileModalOpen}
        fullName={fullName}
        activeJourney={activeJourney}
        handleLanguageChange={handleLanguageChange}
        dateFormat={dateFormat}
        setDateFormat={setDateFormat}
        timeFormat={timeFormat}
        setTimeFormat={setTimeFormat}
        formatDate={formatDate}
        formatTime={formatTime}
        setStatusMsg={setStatusMsg}
      />

      {/* 2. NOTIFICATION SETTINGS CARD */}
      <NotificationSettingsCard
        lang={lang}
        notifPrefs={notifPrefs}
        setNotifPrefs={setNotifPrefs}
        handleNotifToggle={handleNotifToggle}
        setStatusMsg={setStatusMsg}
      />

      {/* 3. DATA, PRIVACY & BACKUP CARD */}
      <PrivacyBackupCard
        lang={lang}
        aiModel={aiModel}
        handleExportBackup={handleExportBackup}
        setRestoreError={setRestoreError}
        setRestoreFileLabel={setRestoreFileLabel}
        setRestoreOpen={setRestoreOpen}
        setDisclaimerOpen={setDisclaimerOpen}
        appMode={appMode}
        setModeState={setModeState}
        serverUrl={serverUrl}
        setServerUrl={setServerUrl}
        setStatusMsg={setStatusMsg}
        demoStep={demoStep}
        demoMsg={demoMsg}
        setDemoConfirmOpen={setDemoConfirmOpen}
      />

      {/* 4. PHARMACY, DOCTOR CONTACTS & FAMILY */}
      <PharmacyCard
        lang={lang}
        onOpenPharmacy={onOpenPharmacy}
        setPharmacyOpen={setPharmacyOpen}
      />

      {(onOpenDoctors || onOpenFamily) ? (
        <Card>
          <SectionTitle title={t(lang, 'addFamilyMemberShort')} subtitle={t(lang, 'doctorContactsTitle')} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {onOpenFamily ? (
              <PrimaryButton
                label={`+ ${t(lang, 'addFamilyMemberShort')}`}
                tone="outline"
                onPress={onOpenFamily}
                style={{ flex: 1 }}
              />
            ) : null}
            {onOpenDoctors ? (
              <PrimaryButton
                label={t(lang, 'doctorContactsTitle')}
                tone="outline"
                onPress={onOpenDoctors}
                style={{ flex: 1 }}
              />
            ) : null}
          </View>
        </Card>
      ) : null}

      {/* 5. ABOUT CARD */}
      <AboutCard
        lang={lang}
        setAboutOpen={setAboutOpen}
      />

      {/* 6. GET HELP CARD: app tours and Ask Alphi */}
      <HelpCard lang={lang} onOpen={() => setHelpOpen(true)} />

      {/* 7. LOGOUT ACTION (no card around it) */}
      <PrimaryButton label={t(lang, 'logout')} tone="danger" onPress={handleLogout} style={{ width: '100%', marginBottom: 16 }} />

      {/* EDIT PROFILE MODAL */}
      <EditProfileModal
        lang={lang}
        profileModalOpen={profileModalOpen}
        setProfileModalOpen={setProfileModalOpen}
        saveProfile={saveProfile}
        avatarUrl={avatarUrl}
        setAvatarUrl={setAvatarUrl}
        fullName={fullName}
        setFullName={setFullName}
        email={email}
        setEmail={setEmail}
        activeJourney={activeJourney}
        setActiveJourney={setActiveJourney}
        handleDeleteAccount={handleDeleteAccount}
      />

      <DisclaimerModal
        lang={lang}
        disclaimerOpen={disclaimerOpen}
        setDisclaimerOpen={setDisclaimerOpen}
        disclaimerText={disclaimerText}
      />

      <BackupExportModal
        lang={lang}
        backupPreview={backupPreview}
        setBackupPreview={setBackupPreview}
        backupModalMsg={backupModalMsg}
        handleSaveBackupToFolder={handleSaveBackupToFolder}
        handleShareBackupFile={handleShareBackupFile}
        handleCopyFullBackup={handleCopyFullBackup}
      />

      <RestoreBackupModal
        lang={lang}
        restoreOpen={restoreOpen}
        setRestoreOpen={setRestoreOpen}
        restoreError={restoreError}
        setRestoreError={setRestoreError}
        restoring={restoring}
        handleRestoreBackup={handleRestoreBackup}
        restoreFileLabel={restoreFileLabel}
        handlePickBackupFile={handlePickBackupFile}
        restoreJson={restoreJson}
        setRestoreJson={setRestoreJson}
      />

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
