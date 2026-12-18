import React from 'react';
// LOCAL-ONLY: storage mode switch is hidden
// import { setApiBaseUrl, setAppMode } from '../../../api/client';
import { type AppMode } from '../../../api/client';
import {
  Card,
  CollapsibleSection,
  InfoNotice,
  // LabeledInput, // LOCAL-ONLY
  PrimaryButton,
  // SelectDropdown, // LOCAL-ONLY
} from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { ai } from '../../../ai/i18n';
import { formatBytes } from '../../../ai/model/catalog';
import { modelManager, useModelState } from '../../../ai/model/modelRuntime';
import { openCareChat, setAiState } from '../../../ai/store';
import { ExpandableSectionHeader, useSettingsCardOpen } from './ExpandableSectionHeader';

export function PrivacyBackupCard({
  lang,
  aiModel,
  handleExportBackup,
  setRestoreError,
  setRestoreFileLabel,
  setRestoreOpen,
  setDisclaimerOpen,
  appMode,
  setModeState,
  serverUrl,
  setServerUrl,
  setStatusMsg,
  demoStep,
  demoMsg,
  setDemoConfirmOpen,
}: {
  lang: Language;
  aiModel: ReturnType<typeof useModelState>;
  handleExportBackup: () => Promise<void>;
  setRestoreError: React.Dispatch<React.SetStateAction<string>>;
  setRestoreFileLabel: React.Dispatch<React.SetStateAction<string>>;
  setRestoreOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setDisclaimerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  appMode: AppMode;
  setModeState: React.Dispatch<React.SetStateAction<AppMode>>;
  serverUrl: string;
  setServerUrl: React.Dispatch<React.SetStateAction<string>>;
  setStatusMsg: React.Dispatch<React.SetStateAction<string>>;
  demoStep: string | null;
  demoMsg: string;
  setDemoConfirmOpen: React.Dispatch<React.SetStateAction<boolean>>;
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
      <PrimaryButton label={t(lang, 'viewDisclaimer')} tone="outline" onPress={() => setDisclaimerOpen(true)} style={{ marginBottom: 12 }} />

      <CollapsibleSection
        title={t(lang, 'advancedSetup')}
        subtitle={t(lang, 'advancedSetupSub')}
      >
        {/* LOCAL-ONLY: storage mode (offline / server) and server URL, kept for later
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
        */}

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
        </>
      ) : null}
    </Card>
  );
}
