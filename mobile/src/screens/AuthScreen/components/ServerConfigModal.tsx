import React from 'react';
import { View } from 'react-native';
import { setApiBaseUrl, setAppMode, type AppMode } from '../../../api/client';
import { DialogHeader, FormModal, LabeledInput, PrimaryButton, SelectDropdown } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';

export function ServerConfigModal({
  lang,
  showServerCfg,
  setShowServerCfg,
  appMode,
  setModeState,
  serverUrl,
  setServerUrl,
  setError,
}: {
  lang: Language;
  showServerCfg: boolean;
  setShowServerCfg: React.Dispatch<React.SetStateAction<boolean>>;
  appMode: AppMode;
  setModeState: React.Dispatch<React.SetStateAction<AppMode>>;
  serverUrl: string;
  setServerUrl: React.Dispatch<React.SetStateAction<string>>;
  setError: React.Dispatch<React.SetStateAction<string>>;
}) {
  return (
    <FormModal
      visible={showServerCfg}
      onRequestClose={() => setShowServerCfg(false)}
      header={
        <DialogHeader
          title={t(lang, 'connectionStorageBtn')}
          subtitle={t(lang, 'advancedSetupSub')}
        />
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton
            label={appMode === 'server' ? t(lang, 'close') : t(lang, 'done')}
            tone={appMode === 'server' ? 'cancel' : 'teal'}
            onPress={() => setShowServerCfg(false)}
            style={{ flex: 1 }}
          />
          {appMode === 'server' ? (
            <PrimaryButton
              label={t(lang, 'saveServerUrl')}
              onPress={async () => {
                if (serverUrl.trim()) {
                  await setApiBaseUrl(serverUrl.trim());
                  setError('');
                  setShowServerCfg(false);
                }
              }}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
      }
    >
      <SelectDropdown
        label={t(lang, 'storageMode')}
        value={appMode}
        options={[
          { value: 'offline', label: t(lang, 'offlineModeShort') },
          { value: 'server', label: t(lang, 'serverModeLabel') },
        ]}
        onChange={async (val) => {
          const m = val as AppMode;
          await setAppMode(m);
          setModeState(m);
        }}
      />
      {appMode === 'server' ? (
        <LabeledInput
          label="Backend API URL"
          value={serverUrl}
          onChangeText={setServerUrl}
          placeholder="http://10.130.243.200:4500/api"
          autoCapitalize="none"
        />
      ) : null}
    </FormModal>
  );
}
