import { useFields, field } from '../../../stores/useFields';
import { photoRefs, photosForBackup, restoreBackupPhotos } from '../../../services/scanPhotos';
import React from 'react';
import { Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { getTodayIstDate } from '@shared/dateUtils';
import { apiRequest } from '../../../api/client';
import { showAppAlert } from '../../../components/CommonUI';
import { t, useLanguage, type Language } from '../../../i18n/translations';
import { useDateTimePrefs, type DateFormatPref, type TimeFormatPref } from '../../../preferences/dateTimePrefs';
import { getNotificationPrefs, updateNotificationPrefs } from '../../../preferences/notificationPrefs';
import { rearmAllUpcomingMedicineDoses } from '../../../services/localNotifications';
import { canSendToGoogleDrive, sendFileToGoogleDrive } from '../../../ai/native/CareAssistNative';

const LANGS: Language[] = ['en', 'hi', 'mr'];
const DATE_FORMATS: DateFormatPref[] = ['DD-MM-YYYY', 'MM-DD-YYYY', 'YYYY-MM-DD'];
const TIME_FORMATS: TimeFormatPref[] = ['12h', '24h'];

/** Backup section names shown after a restore, in the app's language */
const RESTORE_LABEL_KEYS: Record<string, string> = {
  periodCycles: 'restoreLblPeriods',
  medicines: 'restoreLblMedicines',
  children: 'restoreLblChildren',
  appointments: 'restoreLblAppointments',
  pregnancies: 'restoreLblPregnancies',
  ivfCycles: 'restoreLblIvf',
  iuiCycles: 'restoreLblIui',
  medicineDoses: 'restoreLblDoses',
  vaccineRecords: 'restoreLblVaccines',
  growthRecords: 'restoreLblGrowth',
  motherHealthRecords: 'restoreLblVitals',
  careNotes: 'restoreLblNotes',
  doctorContacts: 'restoreLblDoctors',
  familyCareProfiles: 'restoreLblFamily',
  dailyLogs: 'restoreLblDailyLogs',
};

/** Backup export (save / share / copy) and restore state and actions for the Settings screen. */
export function useBackupRestore({
  setStatusMsg,
  onChangeLang,
  onUserUpdated,
}: {
  setStatusMsg: React.Dispatch<React.SetStateAction<string>>;
  onChangeLang: (l: Language) => void;
  onUserUpdated: (u: any) => void;
}) {
  const lang = useLanguage();
  const { dateFormat, timeFormat, setDateFormat, setTimeFormat } = useDateTimePrefs();
  const [{
    backupPreview,
    backupFileName,
    backupModalMsg,
    restoreOpen,
    restoreJson,
    restoreFileLabel,
    restoreError,
    restoring,
  }, {
    backupPreview: setBackupPreview,
    backupFileName: setBackupFileName,
    backupModalMsg: setBackupModalMsg,
    restoreOpen: setRestoreOpen,
    restoreJson: setRestoreJson,
    restoreFileLabel: setRestoreFileLabel,
    restoreError: setRestoreError,
    restoring: setRestoring,
  }] = useFields(() => ({
    backupPreview: field<string | null>(null),
    backupFileName: 'alphamom-care-backup.json',
    backupModalMsg: '',
    restoreOpen: false,
    restoreJson: '',
    restoreFileLabel: '',
    restoreError: '',
    restoring: false,
  }));

  const handleExportBackup = async () => {
    setStatusMsg('');
    setBackupModalMsg('');
    try {
      let incomplete = false;
      const backup = await apiRequest<any>('/account/backup');
      // App settings live outside the records, so add them for a full restore
      backup.settings = {
        language: lang,
        dateFormat,
        timeFormat,
        notificationPrefs: await getNotificationPrefs(),
      };
      // A large profile photo is a file on this phone: put the picture itself in the backup
      const avatar = String(backup.user?.avatarUrl || '');
      if (avatar.startsWith('file:') && Platform.OS !== 'web') {
        try {
          const b64 = await FileSystem.readAsStringAsync(avatar, { encoding: FileSystem.EncodingType.Base64 });
          const mime = /\.png$/i.test(avatar) ? 'image/png' : 'image/jpeg';
          backup.user = { ...backup.user, avatarUrl: `data:${mime};base64,${b64}` };
        } catch {
          incomplete = true;
          backup.user = { ...backup.user, avatarUrl: '' };
        }
      }
      // Prescription and report photos kept with medicines and notes go in too
      const photos = await photosForBackup(backup).catch(() => ({}));
      if (Platform.OS !== 'web' && Object.keys(photos).length < new Set(photoRefs(backup)).size) incomplete = true;
      if (incomplete) setBackupModalMsg(t(lang, 'backupIncomplete'));
      if (Object.keys(photos).length) backup.photos = photos;
      const json = JSON.stringify(backup, null, 2);
      // India date, as on Home (the UTC date is the day before until 05:30)
      const fileName = `alphamom-care-backup-${getTodayIstDate()}.json`;
      setBackupFileName(fileName);

      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);
        setStatusMsg(t(lang, 'msgBackupDownloaded').replace('{v}', fileName));
        return;
      }

      // Open the export modal (Save / Share / Copy). No file is written until the user picks one.
      setBackupPreview(json);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : t(lang, 'errExportBackup'));
    }
  };

  const handleSaveBackupToFolder = async () => {
    if (!backupPreview) return;
    setBackupModalMsg('');
    try {
      if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
        const perm = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!perm.granted) {
          setBackupModalMsg(t(lang, 'msgFolderCancelled'));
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
        setBackupModalMsg(t(lang, 'msgSavedToFolder').replace('{v}', backupFileName));
        setStatusMsg(t(lang, 'msgBackupSaved').replace('{v}', backupFileName));
        return;
      }
      await handleShareBackupFile();
    } catch (e) {
      setBackupModalMsg(e instanceof Error ? e.message : t(lang, 'errSaveFile'));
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
        setBackupModalMsg(t(lang, 'msgShareUnavailable'));
        return;
      }
      await Sharing.shareAsync(targetUri, {
        mimeType: 'application/json',
        UTI: 'public.json',
        dialogTitle: t(lang, 'shareBackupTitle').replace('{v}', backupFileName),
      });
    } catch (e) {
      setBackupModalMsg(e instanceof Error ? e.message : t(lang, 'errShareBackup'));
    } finally {
      // The share sheet has returned: drop the unencrypted health data from the app's storage
      await FileSystem.deleteAsync(targetUri, { idempotent: true }).catch(() => {});
    }
  };

  /** Drive reads the file after we hand it over, so the copy stays in the cache until the next export. */
  const driveCopyDir = `${FileSystem.cacheDirectory}drive-backup/`;

  const sendToDrive = async () => {
    if (!backupPreview) return;
    try {
      await FileSystem.deleteAsync(driveCopyDir, { idempotent: true });
      await FileSystem.makeDirectoryAsync(driveCopyDir, { intermediates: true });
      const target = `${driveCopyDir}${backupFileName}`;
      await FileSystem.writeAsStringAsync(target, backupPreview, { encoding: FileSystem.EncodingType.UTF8 });
      const opened = await sendFileToGoogleDrive(target, 'application/json', backupFileName);
      if (!opened) {
        await FileSystem.deleteAsync(driveCopyDir, { idempotent: true });
        setBackupModalMsg(t(lang, 'msgDriveNotInstalled'));
        return;
      }
      setBackupModalMsg(t(lang, 'msgDriveOpened'));
    } catch (e) {
      setBackupModalMsg(e instanceof Error ? e.message : t(lang, 'errShareBackup'));
    }
  };

  /** Asks first: this copy leaves the phone and is stored in the user's Google account. */
  const handleSaveToDrive = async () => {
    if (!backupPreview) return;
    setBackupModalMsg('');
    showAppAlert({
      title: t(lang, 'driveConsentTitle'),
      message: t(lang, 'driveConsentBody'),
      buttons: [
        { label: t(lang, 'cancel'), tone: 'cancel' },
        { label: t(lang, 'driveConsentOk'), onPress: () => void sendToDrive() },
      ],
    });
  };

  const handleCopyFullBackup = async () => {
    if (!backupPreview) return;
    try {
      await Clipboard.setStringAsync(backupPreview);
      setBackupModalMsg(t(lang, 'msgBackupCopied').replace('{v}', String(backupPreview.length)));
    } catch (e) {
      setBackupModalMsg(e instanceof Error ? e.message : t(lang, 'errCopyBackup'));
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
        setRestoreError(t(lang, 'errFileEmpty'));
        return;
      }
      setRestoreJson(content);
      setRestoreFileLabel(asset.name || 'backup.json');
    } catch (e) {
      setRestoreError(e instanceof Error ? e.message : t(lang, 'errReadJson'));
    }
  };

  const handleRestoreBackup = async () => {
    setRestoreError('');
    const raw = restoreJson.trim();
    if (!raw) {
      setRestoreError(t(lang, 'errChooseBackup'));
      return;
    }
    let parsed: any;
    try {
      parsed = JSON.parse(raw);
    } catch {
      setRestoreError(
        t(lang, 'errBadJson')
      );
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setRestoreError(t(lang, 'errBadJson'));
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
      setRestoreError(t(lang, 'errNotBackup'));
      return;
    }

    setRestoring(true);
    try {
      const res = await apiRequest<{ restoredCounts: Record<string, number>; user?: any }>('/account/restore', {
        method: 'POST',
        body: parsed,
      });
      if (res.user) onUserUpdated(res.user);
      let incomplete = false;
      await restoreBackupPhotos(parsed.photos).catch(() => { incomplete = true; });

      // Settings from the backup: language, date and time format, notifications
      let settingsRestored = false;
      const st = parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : null;
      let msgLang: Language = lang;
      if (st) {
        try {
          if (DATE_FORMATS.includes(st.dateFormat) && st.dateFormat !== dateFormat) {
            await setDateFormat(st.dateFormat);
            settingsRestored = true;
          }
          if (TIME_FORMATS.includes(st.timeFormat) && st.timeFormat !== timeFormat) {
            await setTimeFormat(st.timeFormat);
            settingsRestored = true;
          }
          if (st.notificationPrefs && typeof st.notificationPrefs === 'object') {
            // Counts as restored only when a setting really changes (the same backup again is "nothing new")
            const current = (await getNotificationPrefs()) as unknown as Record<string, unknown>;
            const changed = Object.entries(st.notificationPrefs).some(([k, v]) => k in current && current[k] !== v);
            if (changed) {
              await updateNotificationPrefs(st.notificationPrefs);
              settingsRestored = true;
            }
          }
          if (LANGS.includes(st.language) && st.language !== lang) {
            msgLang = st.language;
            onChangeLang(st.language);
            settingsRestored = true;
          }
        } catch {
          incomplete = true;
        }
      }
      // Restored medicines (and restored alarm settings) need their phone alarms set now
      if (Platform.OS !== 'web') await rearmAllUpcomingMedicineDoses().catch(() => { incomplete = true; });

      const counts = res.restoredCounts || {};
      const summaryParts = Object.entries(counts)
        .filter(([, n]) => Number(n) > 0)
        .map(([k, n]) => `${RESTORE_LABEL_KEYS[k] ? t(msgLang, RESTORE_LABEL_KEYS[k] as any) : k} +${n}`);
      if (settingsRestored) summaryParts.push(t(msgLang, 'restoreLblSettings'));
      let summaryMsg =
        summaryParts.length > 0
          ? t(msgLang, 'msgRestoreDone').replace('{v}', summaryParts.join(', '))
          : t(msgLang, 'msgRestoreNothingNew');

      if (incomplete) summaryMsg += ' ' + t(msgLang, 'restoreIncomplete');
      setRestoreOpen(false);
      setRestoreJson('');
      setRestoreFileLabel('');
      setRestoreError('');
      setStatusMsg(summaryMsg);
      if (Platform.OS !== 'web') {
        showAppAlert({ title: t(msgLang, 'backupRestoredTitle'), message: summaryMsg });
      }
    } catch (e) {
      setRestoreError(e instanceof Error ? e.message : t(lang, 'errRestoreBackup'));
    } finally {
      setRestoring(false);
    }
  };

  return {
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
    handleSaveToDrive,
    // Checked while the backup dialog is open, so installing Drive later shows the button
    driveAvailable: backupPreview ? canSendToGoogleDrive() : false,
    handleCopyFullBackup,
    handlePickBackupFile,
    handleRestoreBackup,
  };
}
