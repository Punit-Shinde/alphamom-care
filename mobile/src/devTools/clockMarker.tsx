import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FONT_FAMILY, PALETTE } from '../theme';
import { appNow, getActiveClock, istDateOf } from './clock';

/** A thin bar under the app header while the clock is faked, so testers never forget it. */
export function FakeClockMarker(): React.ReactElement | null {
  const clock = getActiveClock();
  if (!clock) return null;
  const sign = clock.days > 0 ? '+' : '';
  const parts = [`FAKE TODAY ${istDateOf(appNow())}`, clock.days ? `${sign}${clock.days}d` : null, clock.time ? `from ${clock.time}` : null];
  return (
    <View style={styles.bar} testID="fake-clock-marker">
      <Text style={styles.text} numberOfLines={1}>
        {parts.filter(Boolean).join(' · ')} · alarms use real time
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: PALETTE.warning.dark, paddingVertical: 2, paddingHorizontal: 12 },
  text: { color: '#FFFFFF', fontFamily: FONT_FAMILY.semiBold, fontSize: 11, textAlign: 'center' },
});
