import React, { useCallback, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { InfoNotice, LabeledInput, PrimaryButton, showAppAlert } from '../../components/CommonUI';
import { field, useFields } from '../../stores/useFields';
import { COLORS, FONT_FAMILY } from '../../theme';
import { deleteSnapshot, formatBytes, listSnapshots, type SnapshotInfo } from '../dataSnapshots';
import { resetAllData, restoreSnapshotById, saveCurrentSnapshot } from '../dataSession';

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Tester tools: wipe every account on the phone, and save / restore named copies of the data. */
export function DataSection() {
  const [{ name, snapshots, msg, busy }, set] = useFields(() => ({
    name: '',
    snapshots: field<SnapshotInfo[]>([]),
    msg: '',
    busy: false,
  }));

  const reload = useCallback(async () => {
    set.snapshots(await listSnapshots());
  }, [set]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const run = async (work: () => Promise<void>) => {
    set.busy(true);
    set.msg('');
    try {
      await work();
    } catch (e) {
      showAppAlert({ title: 'Data tools', message: errText(e) });
    } finally {
      set.busy(false);
    }
  };

  const confirmReset = () =>
    showAppAlert({
      title: 'Reset all data?',
      message: 'Deletes every account and record on this phone, signs out and cancels scheduled alarms. Saved snapshots are kept.',
      buttons: [
        { label: 'Cancel', tone: 'cancel' },
        { label: 'Wipe everything', tone: 'danger', onPress: () => void run(resetAllData) },
      ],
    });

  const save = () =>
    run(async () => {
      const info = await saveCurrentSnapshot(name);
      set.name('');
      await reload();
      set.msg(`Saved "${info.name}" (${formatBytes(info.size)})`);
    });

  const confirmRestore = (s: SnapshotInfo) =>
    showAppAlert({
      title: `Restore "${s.name}"?`,
      message: 'Replaces all data on this phone with this snapshot. Changes since then are lost.',
      buttons: [
        { label: 'Cancel', tone: 'cancel' },
        {
          label: 'Restore',
          onPress: () =>
            void run(async () => {
              const signedIn = await restoreSnapshotById(s.id);
              // After the session reset, which clears pending alerts
              showAppAlert({
                title: 'Snapshot restored',
                message: signedIn ? `"${s.name}" is loaded.` : `"${s.name}" is loaded. This account is not in it: sign in again.`,
              });
            }),
        },
      ],
    });

  const confirmDelete = (s: SnapshotInfo) =>
    showAppAlert({
      title: `Delete "${s.name}"?`,
      buttons: [
        { label: 'Cancel', tone: 'cancel' },
        {
          label: 'Delete',
          tone: 'danger',
          onPress: () =>
            void run(async () => {
              await deleteSnapshot(s.id);
              await reload();
            }),
        },
      ],
    });

  return (
    <View style={styles.wrap} testID="dev-data-section">
      <InfoNotice text="Snapshots keep every account on this phone. Restore keeps you signed in when your account is in the snapshot." />
      <PrimaryButton label="Reset all data" tone="danger" disabled={busy} onPress={confirmReset} />

      <Text style={styles.heading}>Snapshots</Text>
      <LabeledInput label="Snapshot name" value={name} onChangeText={set.name} placeholder="e.g. IVF day 5" voice={false} testID="dev-snapshot-name" />
      <PrimaryButton label="Save snapshot" disabled={busy} onPress={save} />
      {msg ? <Text style={styles.msg}>{msg}</Text> : null}

      {snapshots.length === 0 ? (
        <Text style={styles.empty}>No snapshots yet.</Text>
      ) : (
        snapshots.map((s) => (
          <View key={s.id} style={styles.row} testID={`dev-snapshot-${s.id}`}>
            <Text style={styles.name} numberOfLines={1}>{s.name}</Text>
            <Text style={styles.meta}>{`${new Date(s.savedAt).toLocaleString()} · ${formatBytes(s.size)}`}</Text>
            <View style={styles.actions}>
              <PrimaryButton label="Restore" tone="outline" disabled={busy} onPress={() => confirmRestore(s)} style={styles.action} />
              <PrimaryButton label="Delete" tone="cancel" disabled={busy} onPress={() => confirmDelete(s)} style={styles.action} />
            </View>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  heading: { fontFamily: FONT_FAMILY.bold, fontSize: 15, color: COLORS.ink, marginTop: 8 },
  msg: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: COLORS.success },
  empty: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: COLORS.inkMuted },
  row: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 10, gap: 4 },
  name: { fontFamily: FONT_FAMILY.semiBold, fontSize: 14, color: COLORS.ink },
  meta: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  action: { flex: 1 },
});
