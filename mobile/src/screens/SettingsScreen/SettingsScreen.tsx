import React, { useEffect, useState } from 'react';
import { getDisclaimerText } from '@shared/content/disclaimerI18n';
import { apiRequest, clearAuthToken, getApiBaseUrl, getAppMode, type AppMode } from '../../api/client';
import {
  cancelAllScheduledMedicineNotifications,
  rearmAllUpcomingMedicineDoses,
  rescheduleMedicineAlarmsForSoundChange,
  ensureExactAlarmPermission,
  initializeNotifications,
} from '../../services/localNotifications';
import { loadDemoData } from '../../services/demoData';
import {
  ConfirmDialog,
  InfoNotice,
  KeyboardAwareScrollView,
  // PrimaryButton, // LOCAL-ONLY: only the hidden logout button used it
} from '../../components/CommonUI';
import { showAppAlert } from '../../components/CommonUI/appAlertStore';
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
import { AboutScreen } from '../AboutScreen';
import { AboutCard } from './components/AboutCard';
import { HelpCard } from './components/HelpCard';
import { MyPhaseCard } from './components/MyPhaseCard';
import { MyPhasePage } from './components/MyPhasePage';
import { HelpScreen } from '../HelpScreen';
import type { TourId } from '../../components/Tour';
import { BackupExportModal } from './components/BackupExportModal';
import { DisclaimerModal } from './components/DisclaimerModal';
import { EditProfileModal } from './components/EditProfileModal';
import { NotificationSettingsCard } from './components/NotificationSettingsCard';
import { PrivacyBackupCard } from './components/PrivacyBackupCard';
import { AdvancedToolsCard } from './components/AdvancedToolsCard';
import { useAdminTools } from '../../preferences/adminTools';
import { ProfilePrefsCard } from './components/ProfilePrefsCard';
import { RestoreBackupModal } from './components/RestoreBackupModal';
import { useBackupRestore } from './hooks/useBackupRestore';
import { styles } from './styles';
import { clearCareReminders, syncCareReminders } from '../../services/careReminders';

export function SettingsScreen({
  lang,
  user,
  onChangeLang,
  onUserUpdated,
  onLoggedOut,
  onStartTour,
  onReplayAllTours,
}: {
  lang: Language;
  user: any;
  onChangeLang: (l: Language) => void;
  onUserUpdated: (u: any) => void;
  onLoggedOut: () => void;
  /** Opens a tour's page and plays it (from Get help). */
  onStartTour: (id: TourId) => void;
  /** Forgets every seen tour and starts again from Home. */
  onReplayAllTours: () => void;
}) {
  const aiModel = useModelState();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [dateOfBirth, setDateOfBirth] = useState(user?.dateOfBirth || '');
  const [email, setEmail] = useState(user?.email || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || 'preset:mom_hero');
  const [statusMsg, setStatusMsg] = useState('');
  const adminTools = useAdminTools();
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const [nameError, setNameError] = useState('');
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
    handleSaveToDrive,
    driveAvailable,
    handleShareBackupFile,
    handleCopyFullBackup,
    handlePickBackupFile,
    handleRestoreBackup,
  } = useBackupRestore({ setStatusMsg, onChangeLang, onUserUpdated });
  const [serverUrl, setServerUrl] = useState('');
  const [appMode, setModeState] = useState<AppMode>('offline');
  const [deleteAccOpen, setDeleteAccOpen] = useState(false);
  // Kept per session like other tabs' sub pages, so the header and nav can close them (resetTabPages)
  const [aboutOpen, setAboutOpen] = useSessionState('settings:aboutOpen', false);
  const [helpOpen, setHelpOpen] = useSessionState('settings:helpOpen', false);
  const [phaseOpen, setPhaseOpen] = useSessionState('settings:phaseOpen', false);
  const [demoConfirmOpen, setDemoConfirmOpen] = useState(false);
  const [demoStep, setDemoStep] = useState<string | null>(null);
  const [demoMsg, setDemoMsg] = useState('');
  const [profileModalOpen, setProfileModalOpenRaw] = useState(false);
  const setProfileModalOpen: React.Dispatch<React.SetStateAction<boolean>> = (next) => {
    const open = typeof next === 'function' ? next(profileModalOpen) : next;
    if (open) {
      // Start from what is saved, so a cancelled edit doesn't linger
      setFullName(user?.fullName || '');
      setDateOfBirth(user?.dateOfBirth || '');
      setNameError('');
    }
    setProfileModalOpenRaw(open);
  };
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
        // Switched back on: bring back the reminders that were cancelled when it was turned off
        await rearmAllUpcomingMedicineDoses().catch(() => {});
        void ensureExactAlarmPermission(true);
      }
    }
    if (key === 'appointmentAlerts' || key === 'vaccinationAlerts') {
      if (nextVal) await initializeNotifications().catch(() => {});
      await syncCareReminders().catch(() => {});
    }
    // Reminders already set keep the sound they were made with: re-arm them with the new setting
    if (key === 'alarmSound') {
      await rescheduleMedicineAlarmsForSoundChange().catch(() => {});
    }
  };

  const saveProfile = async () => {
    setStatusMsg('');
    // Same rule as the API (checkPersonName), shown under the field instead of after saving
    if (!fullName.trim()) {
      setNameError(t(lang, 'nameRequired'));
      return;
    }
    try {
      const res = await apiRequest<{ user: any }>('/account/profile', {
        method: 'PUT',
        body: { fullName, dateOfBirth, email, language: lang, avatarUrl },
      });
      onUserUpdated(res.user);
      setProfileModalOpen(false);
      setStatusMsg(t(lang, 'msgProfileSaved'));
    } catch (e) {
      showAppAlert({ title: t(lang, 'editProfile'), message: e instanceof Error ? e.message : String(e) });
    }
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

  // LOCAL-ONLY: logout hidden, like login and registration. Restore with server mode.
  // const handleLogout = async () => {
  //   try {
  //     await apiRequest('/auth/logout', { method: 'POST' });
  //   } catch {
  //     // ignore
  //   }
  //   await cancelAllScheduledMedicineNotifications().catch(() => {});
  //   await clearAuthToken();
  //   clearTabSessionState();
  //   onLoggedOut();
  // };

  const handleDeleteAccount = () => {
    setProfileModalOpen(false);
    setDeleteAccOpen(true);
  };

  const executeDeleteAccount = async () => {
    await apiRequest('/account', { method: 'DELETE' });
    setDeleteAccOpen(false);
    await cancelAllScheduledMedicineNotifications().catch(() => {});
    await clearCareReminders();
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

  if (phaseOpen) {
    return <MyPhasePage lang={lang} onBack={() => setPhaseOpen(false)} onUserUpdated={onUserUpdated} />;
  }

  if (aboutOpen) {
    return <AboutScreen lang={lang} onBack={() => setAboutOpen(false)} />;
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
        activeJourney={user?.activeJourney || 'planning'}
        handleLanguageChange={handleLanguageChange}
        dateFormat={dateFormat}
        setDateFormat={setDateFormat}
        timeFormat={timeFormat}
        setTimeFormat={setTimeFormat}
        formatDate={formatDate}
        formatTime={formatTime}
        setStatusMsg={setStatusMsg}
      />

      {/* My Phase & Modules: stage, method and the Child tab */}
      <MyPhaseCard lang={lang} onOpen={() => setPhaseOpen(true)} />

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
      />

      {/* Admin only (7 taps on the version in About): sample data */}
      {adminTools ? (
        <AdvancedToolsCard
          lang={lang}
          appMode={appMode}
          setModeState={setModeState}
          serverUrl={serverUrl}
          setServerUrl={setServerUrl}
          setStatusMsg={setStatusMsg}
          demoStep={demoStep}
          demoMsg={demoMsg}
          setDemoConfirmOpen={setDemoConfirmOpen}
        />
      ) : null}

      {/* 4. ABOUT CARD */}
      <AboutCard
        lang={lang}
        setAboutOpen={setAboutOpen}
      />

      {/* 5. GET HELP CARD: app tours and Ask Alphi */}
      <HelpCard lang={lang} onOpen={() => setHelpOpen(true)} />

      {/* LOCAL-ONLY: logout hidden, like login and registration. Restore with server mode.
      <PrimaryButton label={t(lang, 'logout')} tone="danger" onPress={handleLogout} style={{ width: '100%', marginBottom: 16 }} />
      */}

      {/* EDIT PROFILE MODAL */}
      <EditProfileModal
        lang={lang}
        profileModalOpen={profileModalOpen}
        setProfileModalOpen={setProfileModalOpen}
        saveProfile={saveProfile}
        avatarUrl={avatarUrl}
        setAvatarUrl={setAvatarUrl}
        fullName={fullName}
        setFullName={(v) => {
          setFullName(v);
          setNameError('');
        }}
        nameError={nameError}
        dateOfBirth={dateOfBirth}
        setDateOfBirth={setDateOfBirth}
        email={email}
        setEmail={setEmail}
        handleDeleteAccount={handleDeleteAccount}
      />

      <DisclaimerModal
        lang={lang}
        disclaimerOpen={disclaimerOpen}
        setDisclaimerOpen={setDisclaimerOpen}
        disclaimerText={getDisclaimerText(lang)}
      />

      <BackupExportModal
        lang={lang}
        backupPreview={backupPreview}
        setBackupPreview={setBackupPreview}
        backupModalMsg={backupModalMsg}
        handleSaveBackupToFolder={handleSaveBackupToFolder}
        handleShareBackupFile={handleShareBackupFile}
        handleCopyFullBackup={handleCopyFullBackup}
        handleSaveToDrive={handleSaveToDrive}
        driveAvailable={driveAvailable}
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
