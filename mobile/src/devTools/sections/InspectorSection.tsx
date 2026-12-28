import React, { useCallback, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { getVisibleTabs } from '@shared/phaseProfile';
import { PrimaryButton, showAppAlert } from '../../components/CommonUI';
import { useActiveMode } from '../../state/useActiveMode';
import { field, useFields } from '../../stores/useFields';
import { COLORS, FONT_FAMILY } from '../../theme';
import { inspectorText, loadInspectorData, type InspectorData, type InspectorRecord } from '../inspectorData';

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value} selectable>{value}</Text>
    </View>
  );
}

function Records({ title, items }: { title: string; items: InspectorRecord[] }) {
  return (
    <Line
      label={title}
      value={items.length ? items.map((r) => `${r.id} [${r.status}]\n${r.dates}`).join('\n') : 'none'}
    />
  );
}

/** Tester tools: read-only view of the phase profile, tabs, open records and table sizes. */
export function InspectorSection() {
  const mode = useActiveMode();
  const [{ data, error }, set] = useFields(() => ({
    data: field<InspectorData | null>(null),
    error: '',
  }));

  const refresh = useCallback(async () => {
    try {
      set.data(await loadInspectorData());
      set.error('');
    } catch (e) {
      set.error(e instanceof Error ? e.message : String(e));
    }
  }, [set]);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const p = mode.profile;
  const copy = async () => {
    await Clipboard.setStringAsync(inspectorText(mode, data));
    showAppAlert({ title: 'Copied', message: 'State copied as text.' });
  };

  return (
    <View style={styles.wrap} testID="dev-inspector-section">
      <Line label="Today (app)" value={data?.today ?? '...'} />
      <Line label="App mode" value={data?.appMode ?? '...'} />
      <Line label="User id" value={data?.userId ?? '-'} />
      <Line label="Active mode" value={`${mode.mode} · journey ${mode.journey} · week ${mode.pregnancyWeek ?? '-'}`} />
      <Line
        label="Profile"
        value={`stage ${p.stage}\nmethod ${p.method ?? '-'}\nhasChildren ${p.hasChildren}\nmiddleView ${p.middleView}\nonboarding done ${p.onboardingCompleted}`}
      />
      <Line label="Visible tabs" value={getVisibleTabs(p).join(', ')} />
      {data ? (
        <>
          <Records title="Active pregnancy" items={data.pregnancies} />
          <Records title="Open IVF cycles" items={data.ivfCycles} />
          <Records title="Open IUI cycles" items={data.iuiCycles} />
          <Line
            label="Rows"
            value={Object.entries(data.rows).map(([t, n]) => `${t}: ${n}`).join('\n') || '-'}
          />
          <Text style={styles.stamp}>{`Read at ${data.loadedAt}`}</Text>
        </>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.actions}>
        <PrimaryButton label="Refresh" tone="outline" onPress={refresh} style={styles.action} />
        <PrimaryButton label="Copy as text" tone="outline" onPress={copy} style={styles.action} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  line: { flexDirection: 'row', gap: 10, paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  label: { width: 110, fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: COLORS.inkMuted },
  value: { flex: 1, fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.ink },
  stamp: { fontFamily: FONT_FAMILY.regular, fontSize: 11, color: COLORS.inkMuted },
  error: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.danger },
  actions: { flexDirection: 'row', gap: 8, marginTop: 6 },
  action: { flex: 1 },
});
