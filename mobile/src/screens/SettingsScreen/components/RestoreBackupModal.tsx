import React from 'react';
import { View } from 'react-native';
import { DialogHeader, FormModal, InfoNotice, LabeledInput, PrimaryButton } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';

export function RestoreBackupModal({
  lang,
  restoreOpen,
  setRestoreOpen,
  restoreError,
  setRestoreError,
  restoring,
  handleRestoreBackup,
  restoreFileLabel,
  handlePickBackupFile,
  restoreJson,
  setRestoreJson,
}: {
  lang: Language;
  restoreOpen: boolean;
  setRestoreOpen: React.Dispatch<React.SetStateAction<boolean>>;
  restoreError: string;
  setRestoreError: React.Dispatch<React.SetStateAction<string>>;
  restoring: boolean;
  handleRestoreBackup: () => Promise<void>;
  restoreFileLabel: string;
  handlePickBackupFile: () => Promise<void>;
  restoreJson: string;
  setRestoreJson: React.Dispatch<React.SetStateAction<string>>;
}) {
  return (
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
        voice={false}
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
  );
}
