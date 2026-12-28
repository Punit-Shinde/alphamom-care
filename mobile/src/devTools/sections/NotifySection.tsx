import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { InfoNotice, PrimaryButton, showAppAlert } from '../../components/CommonUI';
import { useFields } from '../../stores/useFields';
import { COLORS, FONT_FAMILY, PALETTE } from '../../theme';
import { istDateOf, istTimeOf, isClockFaked, realNow } from '../clock';
import { cancelAllScheduled, fireSample, listScheduled, NOTIFY_SUPPORTED, type SampleKind, type ScheduledRow } from '../notifyTools';

const SAMPLES: { kind: SampleKind; label: string }[] = [
  { kind: 'dose', label: 'Dose alarm' },
  { kind: 'appointment', label: 'Appointment' },
  { kind: 'vaccine', label: 'Vaccine' },
  { kind: 'betaHcg', label: 'Beta-hCG' },
];

function whenText(ms: number | null): string {
  if (ms == null) return 'no fixed time';
  const mins = Math.round((ms - realNow()) / 60_000);
  const rel = mins < 60 ? `${mins}m` : mins < 48 * 60 ? `${Math.round(mins / 60)}h` : `${Math.round(mins / 1440)}d`;
  return `${istDateOf(ms)} ${istTimeOf(ms)} IST (in ${rel})`;
}

/** Tester tools: fire each reminder kind now and see what the phone has scheduled. */
export function NotifySection(): React.ReactElement {
  const [{ rows, loaded, msg }, set] = useFields(() => ({ rows: [] as ScheduledRow[], loaded: false, msg: '' }));

  const refresh = async () => {
    set.rows(await listScheduled());
    set.loaded(true);
  };

  useEffect(() => {
    if (NOTIFY_SUPPORTED) void refresh().catch(() => set.loaded(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!NOTIFY_SUPPORTED) {
    return (
      <View style={styles.wrap} testID="devtools-notify">
        <InfoNotice text="Phone notifications do not exist on web. Open the app on a phone to fire reminders and list scheduled alarms." />
      </View>
    );
  }

  const fire = async (kind: SampleKind) => {
    set.msg(await fireSample(kind));
    await refresh();
  };

  return (
    <View style={styles.wrap} testID="devtools-notify">
      <Text style={styles.label}>Fire now (rings in about 4 seconds, uses the real channels and buttons)</Text>
      <View style={styles.grid}>
        {SAMPLES.map((s) => (
          <PrimaryButton key={s.kind} label={s.label} tone="outline" style={styles.cell} onPress={() => fire(s.kind)} />
        ))}
      </View>
      {msg ? <Text style={styles.msg}>{msg}</Text> : null}
      {isClockFaked() ? <InfoNotice tone="warning" text="The clock is faked, but alarms below are listed and ring at real times." /> : null}

      <View style={styles.headRow}>
        <Text style={styles.label}>Scheduled: {loaded ? rows.length : '...'}</Text>
      </View>
      <View style={styles.grid}>
        <PrimaryButton label="Refresh" tone="outline" style={styles.cell} onPress={refresh} />
        <PrimaryButton
          label="Cancel all"
          tone="danger"
          style={styles.cell}
          disabled={!rows.length}
          onPress={() =>
            showAppAlert({
              title: 'Cancel all scheduled notifications?',
              message: 'Dose and care reminders come back the next time the app starts or a record changes.',
              buttons: [
                { label: 'Keep', tone: 'cancel' },
                { label: 'Cancel all', tone: 'danger', onPress: () => void cancelAllScheduled().then(refresh) },
              ],
            })
          }
        />
      </View>
      {rows.map((r) => (
        <View key={r.id} style={styles.item}>
          <Text style={styles.itemTitle} numberOfLines={1}>
            {r.title}
          </Text>
          <Text style={styles.itemMeta} numberOfLines={1}>
            {r.kind} · {whenText(r.when)}
          </Text>
          <Text style={styles.itemId} numberOfLines={1}>
            {r.id}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, paddingVertical: 6 },
  label: { fontFamily: FONT_FAMILY.semiBold, fontSize: 13, color: COLORS.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { flexGrow: 1, flexBasis: '45%' },
  msg: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.info },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  item: { paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: PALETTE.grey[200] },
  itemTitle: { fontFamily: FONT_FAMILY.semiBold, fontSize: 13, color: COLORS.ink },
  itemMeta: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted },
  itemId: { fontFamily: FONT_FAMILY.regular, fontSize: 10, color: COLORS.inkDisabled },
});
