import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Switch } from 'react-native-paper';
import { InfoNotice, PrimaryButton, SelectDropdown } from '../../components/CommonUI';
import { COLORS, FONT_FAMILY } from '../../theme';
import { NetworkFaultsBanner } from '../networkBanner';
import { DELAY_OPTIONS, FAIL_OPTIONS, resetNetworkFaults, setNetworkFaults, useNetworkFaults } from '../networkFaults';

/** Tester tools: slow down or fail API calls (offline mode included) to test skeletons and retries. */
export function NetworkSection(): React.ReactElement {
  const { delayMs, failPct, writesOnly, delayed, failed } = useNetworkFaults();
  return (
    <View style={styles.wrap} testID="devtools-network">
      <NetworkFaultsBanner />
      <SelectDropdown
        label="Delay every API call"
        value={String(delayMs)}
        options={DELAY_OPTIONS.map((v) => ({ value: String(v), label: v ? `${v} ms` : 'No delay' }))}
        onChange={(v) => setNetworkFaults({ delayMs: Number(v) })}
      />
      <SelectDropdown
        label="Fail API calls"
        value={String(failPct)}
        options={FAIL_OPTIONS.map((v) => ({ value: String(v), label: v ? `${v}% fail` : 'Never fail' }))}
        onChange={(v) => setNetworkFaults({ failPct: Number(v) })}
      />
      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Fail only writes</Text>
          <Text style={styles.sub}>Saves, edits and deletes fail; loading still works (still delayed)</Text>
        </View>
        <Switch value={writesOnly} onValueChange={(v) => setNetworkFaults({ writesOnly: v })} color={COLORS.deepTeal} testID="devtools-network-writes" />
      </View>
      <Text style={styles.counter} testID="devtools-network-counter">
        Since enabled: {delayed} delayed, {failed} failed
      </Text>
      <InfoNotice text="The delay is kept after a reload (to see first-load skeletons). Failures are not: a reload turns them off, so a 100% failure can never lock you out of this panel." />
      <PrimaryButton label="Turn off and reset counters" tone="outline" onPress={resetNetworkFaults} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, paddingVertical: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontFamily: FONT_FAMILY.semiBold, fontSize: 14, color: COLORS.ink },
  sub: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted },
  counter: { fontFamily: FONT_FAMILY.semiBold, fontSize: 13, color: COLORS.ink },
});
