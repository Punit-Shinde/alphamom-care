import React, { useState } from 'react';
import { Alert, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { apiRequest } from '../../../api/client';

/** Backup export (save / share / copy) and restore state and actions for the Settings screen. */
export function useBackupRestore({
  setStatusMsg,
}: {
  setStatusMsg: React.Dispatch<React.SetStateAction<string>>;
}) {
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
