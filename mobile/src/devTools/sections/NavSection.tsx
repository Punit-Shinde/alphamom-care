import React from 'react';
import { Text, View } from 'react-native';
import { Switch } from 'react-native-paper';
import { InfoNotice } from '../../components/CommonUI';
import { COLORS, FONT_FAMILY } from '../../theme';
import { setShowAllTabs, useShowAllTabs } from '../navOverride';

/** Show every tab in the bottom bar, whatever the phase. */
export function NavSection() {
  const on = useShowAllTabs();
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: FONT_FAMILY.semiBold, color: COLORS.ink }}>Show all tabs</Text>
          <Text style={{ fontFamily: FONT_FAMILY.regular, color: COLORS.inkMuted, fontSize: 12 }}>
            Periods, Pregnancy / IVF / IUI and Child always in the bottom bar
          </Text>
        </View>
        <Switch value={on} onValueChange={(v) => void setShowAllTabs(v)} color={COLORS.deepTeal} testID="devtools-all-tabs" />
      </View>
      {on ? (
        <InfoNotice
          tone="warning"
          text="Pages outside her phase open with whatever data exists. Home, reminders, Alphi and the calendar still follow her real phase."
        />
      ) : null}
    </View>
  );
}
