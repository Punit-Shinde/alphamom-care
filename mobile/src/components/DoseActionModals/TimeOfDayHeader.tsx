import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppIcon } from '../CommonUI';
import { t, type Language } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, RADII } from '../../theme';
import type { TimeOfDaySlot } from '../../utils/listOrder';
import type { AppIconName } from '../../utils/appIcons';

const CFG: Record<TimeOfDaySlot, { labelKey: 'slotMorning' | 'slotAfternoon' | 'slotEvening' | 'slotNight'; icon: AppIconName }> = {
  morning: { labelKey: 'slotMorning', icon: 'time_morning' },
  afternoon: { labelKey: 'slotAfternoon', icon: 'time_afternoon' },
  evening: { labelKey: 'slotEvening', icon: 'time_evening' },
  night: { labelKey: 'slotNight', icon: 'time_night' },
};

/** Morning / Afternoon / Evening / Night heading over a group of doses, with how many there are. */
export function TimeOfDayHeader({ slot, lang, count }: { slot: TimeOfDaySlot; lang: Language; count: number }) {
  const meta = CFG[slot];
  return (
    <View style={styles.row}>
      <AppIcon name={meta.icon} size={17} />
      <Text style={styles.txt}>{t(lang, meta.labelKey)}</Text>
      <View style={styles.badge}>
        <Text style={styles.badgeTxt}>{count}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  txt: { flex: 1, fontFamily: FONT_FAMILY.extraBold, fontSize: 13, color: COLORS.ink },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.softAqua,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
  },
  badgeTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 11, color: COLORS.deepTeal },
});
