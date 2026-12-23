import React from 'react';
import { View } from 'react-native';
import { AppIcon } from '../CommonUI/AppIcon';
import type { AppIconName } from '../../utils/appIcons';
import type { LegendFilterKey } from './utils';

type EventKind = Extract<LegendFilterKey, 'appointment' | 'vaccination' | 'medicine' | 'milestone' | 'dailyLog'>;

/**
 * One clear symbol per kind of event, the same in the day cells, the legend and the day page,
 * and the same as on every other screen (src/utils/appIcons.ts).
 */
export const EVENT_ICONS: Record<EventKind, AppIconName> = {
  appointment: 'appointment',
  vaccination: 'vaccine',
  medicine: 'medicine',
  milestone: 'milestone',
  dailyLog: 'daily_log',
};

export function EventIcon({ kind, size = 11 }: { kind: EventKind; size?: number }) {
  return (
    // testID (data-testid on the web) names the kind for the browser checks
    <View testID={`cal-ev-${kind}`}>
      <AppIcon name={EVENT_ICONS[kind]} size={size} />
    </View>
  );
}

export type { EventKind };
