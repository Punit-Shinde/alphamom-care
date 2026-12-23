import React from 'react';
import { View } from 'react-native';
import { t, type Language } from '../../i18n/translations';
import { styles } from './styles';
import { CALENDAR_COLORS, type LegendFilterKey } from './utils';
import { EventIcon, type EventKind } from './EventIcon';

export interface LegendItem {
  key: LegendFilterKey;
  label: string;
  indicator: React.ReactNode;
}

/**
 * The Care Calendar legend chips her phase shows (getVisibleCalendarLegend), in order. Without the
 * fertile window (IVF / IUI) the period chip shows logged days only, so it is plain "Period".
 */
export function legendItems(lang: Language, keys: LegendFilterKey[]): LegendItem[] {
  const icon = (kind: EventKind) => <EventIcon kind={kind} size={13} />;
  const swatch = (bg: string, border?: string) => (
    <View style={[styles.legendSwatch, { backgroundColor: bg }, border ? { borderWidth: 1, borderColor: border } : null]} />
  );
  const all: Record<LegendFilterKey, Omit<LegendItem, 'key'>> = {
    period: {
      label: t(lang, keys.includes('fertile') ? 'legendPeriodEst' : 'legendPeriodLogged'),
      indicator: swatch(CALENDAR_COLORS.periodBg, CALENDAR_COLORS.periodBorder),
    },
    fertile: { label: t(lang, 'legendFertileEst'), indicator: swatch(CALENDAR_COLORS.fertileBg, CALENDAR_COLORS.fertileBorder) },
    ovulation: { label: t(lang, 'legendOvulationEst'), indicator: swatch(CALENDAR_COLORS.ovulationBg) },
    appointment: { label: t(lang, 'legendAppointment'), indicator: icon('appointment') },
    vaccination: { label: t(lang, 'legendVaccination'), indicator: icon('vaccination') },
    medicine: { label: t(lang, 'legendMedicine'), indicator: icon('medicine') },
    milestone: { label: t(lang, 'legendMilestone'), indicator: icon('milestone') },
    dailyLog: { label: t(lang, 'legendDailyLog'), indicator: icon('dailyLog') },
  };
  return keys.map((key) => ({ key, ...all[key] }));
}
