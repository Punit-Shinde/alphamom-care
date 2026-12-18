import React, { useState } from 'react';
import { Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { apiRequest } from '../../../api/client';
import { showAppAlert } from '../../../components/CommonUI';
import { t, useLanguage } from '../../../i18n/translations';

/** Backup export (save / share / copy) and restore state and actions for the Settings screen. */
export function useBackupRestore({
  setStatusMsg,
}: {
  setStatusMsg: React.Dispatch<React.SetStateAction<string>>;
}) {
  const lang = useLanguage();
  const [backupPreview, setBackupPreview] = useState<string | null>(null);
  const [backupFileName, setBackupFileName] = useState('alphamom-care-backup.json');
  const [backupModalMsg, setBackupModalMsg] = useState('');
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreJson, setRestoreJson] = useState('');
  const [restoreFileLabel, setRestoreFileLabel] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [restoring, setRestoring] = useState(false);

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
          ? t(lang, 'msgRestoreDone').replace('{v}', summaryParts.join(', '))
          : t(lang, 'msgRestoreNothingNew');

      setRestoreOpen(false);
      setRestoreJson('');
      setRestoreFileLabel('');
      setRestoreError('');
      setStatusMsg(summaryMsg);
      if (Platform.OS !== 'web') {
        showAppAlert({ title: t(lang, 'backupRestoredTitle'), message: summaryMsg });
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
    handleCopyFullBackup,
    handlePickBackupFile,
    handleRestoreBackup,
  };
}
