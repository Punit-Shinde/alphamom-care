import React from 'react';
import {
  Card,
  InfoNotice,
  PrimaryButton,
} from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { ai } from '../../../ai/i18n';
import { formatBytes } from '../../../ai/model/catalog';
import { modelManager, useModelState } from '../../../ai/model/modelRuntime';
import { openCareChat } from '../../../ai/store';
import { ExpandableSectionHeader, useSettingsCardOpen } from './ExpandableSectionHeader';

export function PrivacyBackupCard({
  lang,
  aiModel,
  handleExportBackup,
  setRestoreError,
  setRestoreFileLabel,
  setRestoreOpen,
  setDisclaimerOpen,
}: {
  lang: Language;
  aiModel: ReturnType<typeof useModelState>;
  handleExportBackup: () => Promise<void>;
  setRestoreError: React.Dispatch<React.SetStateAction<string>>;
  setRestoreFileLabel: React.Dispatch<React.SetStateAction<string>>;
  setRestoreOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setDisclaimerOpen: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const [open, toggleOpen] = useSettingsCardOpen('privacy');
  return (
    <Card>
      <ExpandableSectionHeader
        title={t(lang, 'privacyBackupTitle')}
        subtitle={t(lang, 'privacyShortSub')}
        expanded={open}
        onToggle={toggleOpen}
      />
      {open ? (
        <>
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
      <PrimaryButton label={t(lang, 'viewDisclaimer')} tone="outline" onPress={() => setDisclaimerOpen(true)} />

        </>
      ) : null}
    </Card>
  );
}
