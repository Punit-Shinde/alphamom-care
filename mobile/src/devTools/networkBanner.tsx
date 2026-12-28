import React from 'react';
import { Text, View } from 'react-native';
import { COLORS, FONT_FAMILY } from '../theme';
import { useDevFaultsActive, useNetworkFaults } from './networkFaults';

/** A loud strip while fake network trouble is on, so nobody mistakes it for a real bug. */
export function NetworkFaultsBanner() {
  const active = useDevFaultsActive();
  const { delayMs, failPct, writesOnly } = useNetworkFaults();
  if (!active) return null;
  const parts = [delayMs ? `+${delayMs} ms delay` : '', failPct ? `${failPct}% ${writesOnly ? 'writes ' : ''}fail` : ''].filter(Boolean);
  return (
    <View
      testID="devtools-network-banner"
      style={{ backgroundColor: COLORS.dangerBg, borderColor: COLORS.dangerMain, borderWidth: 1, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10 }}
    >
      <Text style={{ color: COLORS.danger, fontFamily: FONT_FAMILY.bold, fontSize: 12 }}>
        NETWORK FAULTS ON: {parts.join(', ')}
      </Text>
    </View>
  );
}
