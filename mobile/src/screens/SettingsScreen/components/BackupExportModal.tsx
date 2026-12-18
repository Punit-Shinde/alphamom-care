import React from 'react';
import { Text, View } from 'react-native';
import { DialogHeader, FormModal, InfoNotice, PrimaryButton } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import { styles } from '../styles';

export function BackupExportModal({
  lang,
  backupPreview,
  setBackupPreview,
  backupModalMsg,
  handleSaveBackupToFolder,
  handleShareBackupFile,
  handleCopyFullBackup,
  handleSaveToDrive,
  driveAvailable,
}: {
  lang: Language;
  backupPreview: string | null;
  setBackupPreview: React.Dispatch<React.SetStateAction<string | null>>;
  backupModalMsg: string;
  handleSaveBackupToFolder: () => Promise<void>;
  handleShareBackupFile: () => Promise<void>;
  handleCopyFullBackup: () => Promise<void>;
  handleSaveToDrive: () => Promise<void>;
  driveAvailable: boolean;
}) {
  return (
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
          {driveAvailable ? (
            <PrimaryButton
              label={t(lang, 'saveToDriveBtn')}
              tone="outline"
              onPress={handleSaveToDrive}
            />
          ) : null}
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
  );
}
