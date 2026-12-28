import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { InfoNotice, PrimaryButton } from '../../components/CommonUI';
import { DatePickerField, TimePickerField } from '../../components/DateTimePickers';
import { useFields } from '../../stores/useFields';
import { COLORS, FONT_FAMILY } from '../../theme';
import { appNow, daysFromRealToday, getActiveClock, istDateOf, istTimeOf, realNow } from '../clock';
import { applyClockSetting } from '../clockApply';

const DAY_MS = 86_400_000;

function weekday(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });
}

function offsetLabel(days: number): string {
  if (days === 0) return 'real today';
  return `${days > 0 ? '+' : ''}${days} day${Math.abs(days) === 1 ? '' : 's'}`;
}

/** Tester tools: move the app's today (saved, applied by reloading the app). */
export function ClockSection(): React.ReactElement {
  const active = getActiveClock();
  const [{ days, time }, set] = useFields(() => ({ days: active?.days ?? 0, time: active?.time ?? '' }));

  const appToday = istDateOf(appNow());
  const appTime = istTimeOf(appNow());
  const draftDate = istDateOf(realNow() + days * DAY_MS);
  const changed = days !== (active?.days ?? 0) || time !== (active?.time ?? '');

  return (
    <View style={styles.wrap} testID="devtools-clock">
      {active ? (
        <InfoNotice tone="warning" text="The app's clock is FAKED. Due, missed and pregnancy-week logic all follow it. Phone alarms still ring on the real clock." />
      ) : null}

      <View style={styles.bigBox}>
        <Text style={styles.caption}>The app thinks today is</Text>
        <Text style={styles.bigDate} testID="devtools-clock-today">
          {weekday(appToday)} {appToday}
        </Text>
        <Text style={styles.caption}>
          {appTime} IST · {active ? `${offsetLabel(active.days)}${active.time ? `, started at ${active.time}` : ''}` : 'real clock'}
        </Text>
      </View>

      <Text style={styles.label}>New date: {weekday(draftDate)} {draftDate} ({offsetLabel(days)})</Text>
      <View style={styles.row}>
        {[-7, -1, 1, 7].map((step) => (
          <PrimaryButton
            key={step}
            label={`${step > 0 ? '+' : ''}${step}`}
            tone="outline"
            style={styles.stepBtn}
            onPress={() => set.days((d) => d + step)}
          />
        ))}
      </View>
      <DatePickerField label="Or pick the date" value={draftDate} onChange={(iso) => set.days(daysFromRealToday(iso))} yearsBack={3} />
      <TimePickerField label="Time of day at start (optional, IST)" value={time} onChange={set.time} />
      {time ? <PrimaryButton label="Clear time" tone="cancel" onPress={() => set.time('')} /> : null}

      <PrimaryButton
        label="Apply and reload app"
        disabled={!changed}
        onPress={() => applyClockSetting({ days, time: time || null })}
      />
      <PrimaryButton
        label="Back to real today"
        tone="danger"
        disabled={!active && days === 0 && !time}
        onPress={() => applyClockSetting(null)}
      />
      <Text style={styles.note}>
        Applying reloads the app. Dose and care reminders are cleared and set again for the new date, but the phone rings
        them at real times: a dose on the fake day rings on that real calendar day, not now. Use the Notifications section
        to see a reminder right away.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, paddingVertical: 6 },
  bigBox: { alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: COLORS.softAqua },
  bigDate: { fontFamily: FONT_FAMILY.bold, fontSize: 24, color: COLORS.ink },
  caption: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted },
  label: { fontFamily: FONT_FAMILY.semiBold, fontSize: 13, color: COLORS.ink },
  row: { flexDirection: 'row', gap: 8 },
  stepBtn: { flex: 1 },
  note: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted },
});
