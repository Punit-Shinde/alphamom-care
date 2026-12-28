import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Switch } from 'react-native-paper';
import { modelManager, useModelState } from '../../ai/model/modelRuntime';
import { InfoNotice, PrimaryButton, SelectDropdown } from '../../components/CommonUI';
import { COLORS, FONT_FAMILY } from '../../theme';
import {
  clearAnswerPaths,
  devForcedQuick,
  forcedModelId,
  PATH_LABELS,
  resetAiDebug,
  setAiDebug,
  useAiDebug,
  type ForceMode,
} from '../aiDebug';

const MODE_OPTIONS: { value: ForceMode; label: string }[] = [
  { value: 'auto', label: 'Auto (normal choice)' },
  { value: 'quick', label: 'Quick (no model)' },
  { value: 'full', label: 'Full model only' },
  { value: 'lite', label: 'Lite model only' },
];

const time = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function SwitchRow({ title, sub, value, onChange, testID }: { title: string; sub: string; value: boolean; onChange: (v: boolean) => void; testID: string }) {
  return (
    <View style={styles.switchRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} color={COLORS.deepTeal} testID={testID} />
    </View>
  );
}

/** Tester tools: force Alphi's mode, fake a model load failure, see which step answered. */
export function AlphiSection(): React.ReactElement {
  const { forceMode, failNextLoad, recordPaths, showPathInChat, paths } = useAiDebug();
  const model = useModelState();
  const installed = model.model?.id ?? null;
  const forcedQuick = devForcedQuick(installed, forceMode);
  const wanted = forcedModelId(forceMode);

  return (
    <View style={styles.wrap} testID="devtools-alphi">
      <Text style={styles.sub} testID="devtools-alphi-model">
        Model: {model.model?.label ?? 'none'} · {model.status}
        {model.backend ? ` · ${model.backend}` : ''}
        {model.error ? ` · error ${model.error}` : ''}
      </Text>
      <SelectDropdown
        label="Answer mode"
        value={forceMode}
        options={MODE_OPTIONS}
        onChange={(v) => setAiDebug({ forceMode: v as ForceMode })}
      />
      {forceMode !== 'auto' ? (
        <InfoNotice
          tone="warning"
          text={
            wanted && forcedQuick
              ? `Forced ${forceMode}, but ${installed ? `the installed model is ${installed}` : 'no model is installed'}: Alphi stays in quick mode. Install ${wanted} from the chat's setup first.`
              : forcedQuick
                ? 'Forced quick mode: open questions get the "needs the model" reply and the quick chip shows.'
                : `Forced ${forceMode}: only ${wanted} may answer.`
          }
        />
      ) : null}

      <SwitchRow
        title="Fail the next model load"
        sub="The next load throws, to test the failure card and fallback. Turns itself off after use."
        value={failNextLoad}
        onChange={(v) => setAiDebug({ failNextLoad: v })}
        testID="devtools-alphi-failload"
      />
      {failNextLoad && model.status === 'ready' ? (
        <PrimaryButton label="Unload model now (so the next question loads it)" tone="outline" onPress={() => modelManager.releaseEngine()} />
      ) : null}

      <SwitchRow
        title="Record answer path"
        sub="Which step answered each message (last 20)"
        value={recordPaths}
        onChange={(v) => setAiDebug({ recordPaths: v })}
        testID="devtools-alphi-record"
      />
      <SwitchRow
        title="Show answer path in chat"
        sub="A small grey label under each Alphi reply"
        value={showPathInChat}
        onChange={(v) => setAiDebug({ showPathInChat: v })}
        testID="devtools-alphi-showpath"
      />

      {paths.length ? (
        <View style={styles.list} testID="devtools-alphi-paths">
          {paths.map((p) => (
            <View key={p.messageId} style={styles.item}>
              <Text style={styles.itemHead}>
                {time(p.at)} · {PATH_LABELS[p.path]}
              </Text>
              <Text style={styles.sub} numberOfLines={2}>
                {p.question}
                {p.detail ? `  [${p.detail}]` : ''}
              </Text>
            </View>
          ))}
          <PrimaryButton label="Clear list" tone="cancel" onPress={clearAnswerPaths} />
        </View>
      ) : recordPaths || showPathInChat ? (
        <Text style={styles.sub}>No replies recorded yet. Ask Alphi something.</Text>
      ) : null}

      <PrimaryButton label="Reset Alphi debug" tone="outline" onPress={resetAiDebug} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, paddingVertical: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontFamily: FONT_FAMILY.semiBold, fontSize: 14, color: COLORS.ink },
  sub: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted },
  list: { gap: 6 },
  item: { borderLeftWidth: 3, borderLeftColor: COLORS.deepTeal, paddingLeft: 8 },
  itemHead: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: COLORS.ink },
});
