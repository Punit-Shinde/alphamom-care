import React from 'react';
import { Text, View } from 'react-native';
import { Switch } from 'react-native-paper';
// LOCAL-ONLY: storage mode switch is hidden
// import { setApiBaseUrl, setAppMode } from '../../../api/client';
import { type AppMode } from '../../../api/client';
import {
  Card,
  InfoNotice,
  // LabeledInput, // LOCAL-ONLY
  PrimaryButton,
  SelectDropdown,
} from '../../../components/CommonUI';
import { DEMO_SCENARIOS, scenarioTakesChildren, type DemoScenario } from '../../../services/demoData';
import { COLORS } from '../../../theme';
import { styles } from '../styles';
import { t, type Language } from '../../../i18n/translations';
import { setAdminTools } from '../../../preferences/adminTools';
import { ExpandableSectionHeader, useSettingsCardOpen } from './ExpandableSectionHeader';

/**
 * Advanced & Demo Tools (load sample data), its own card in Account. Admin only: Account shows it
 * only after the 7-tap unlock in About (preferences/adminTools).
 */
export function AdvancedToolsCard({
  lang,
  appMode,
  setModeState,
  serverUrl,
  setServerUrl,
  setStatusMsg,
  demoStep,
  demoMsg,
  setDemoConfirmOpen,
  demoScenario,
  setDemoScenario,
  demoWithChildren,
  setDemoWithChildren,
}: {
  lang: Language;
  appMode: AppMode;
  setModeState: React.Dispatch<React.SetStateAction<AppMode>>;
  serverUrl: string;
  setServerUrl: React.Dispatch<React.SetStateAction<string>>;
  setStatusMsg: React.Dispatch<React.SetStateAction<string>>;
  demoStep: string | null;
  demoMsg: string;
  setDemoConfirmOpen: React.Dispatch<React.SetStateAction<boolean>>;
  demoScenario: DemoScenario;
  setDemoScenario: (s: DemoScenario) => void;
  demoWithChildren: boolean;
  setDemoWithChildren: (v: boolean) => void;
}) {
  const [open, toggleOpen] = useSettingsCardOpen('advanced');
  return (
    <Card>
      <ExpandableSectionHeader
        title={t(lang, 'advancedSetup')}
        subtitle={t(lang, 'advancedSetupSub')}
        expanded={open}
        onToggle={toggleOpen}
      />
      {open ? (
        <>
          <InfoNotice text={t(lang, 'adminOnlyNote')} tone="warning" />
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

        <SelectDropdown
          label={t(lang, 'demoScenarioLabel')}
          value={demoScenario}
          options={DEMO_SCENARIOS.map((s) => ({ value: s, label: t(lang, `demoScenario_${s}` as any) }))}
          onChange={(v) => setDemoScenario(v as DemoScenario)}
        />
        {scenarioTakesChildren(demoScenario) ? (
          <View style={[styles.notifSwitchRow, { marginBottom: 6 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.notifTitle}>{t(lang, 'demoWithChildren')}</Text>
              <Text style={styles.notifSub}>{t(lang, 'demoWithChildrenSub')}</Text>
            </View>
            <Switch value={demoWithChildren} onValueChange={setDemoWithChildren} color={COLORS.deepTeal} />
          </View>
        ) : null}
        <PrimaryButton
          label={demoStep ? `${t(lang, 'loadingDemoData')}: ${demoStep}` : t(lang, 'loadDemoData')}
          tone="teal"
          disabled={!!demoStep}
          onPress={() => setDemoConfirmOpen(true)}
          style={{ marginBottom: 10 }}
        />
        {demoMsg ? <InfoNotice text={demoMsg} tone="aqua" /> : null}
          <PrimaryButton label={t(lang, 'adminHide')} tone="cancel" onPress={() => setAdminTools(false)} />
        </>
      ) : null}
    </Card>
  );
}
