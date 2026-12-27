import { useFields, field } from '../../stores/useFields';
import React from 'react';
import { View } from 'react-native';
import { DialogHeader, FormModal, InfoNotice, PrimaryButton } from '../CommonUI';
import { ChipGroup } from '../FormKit';
import { t, type Language } from '../../i18n/translations';

type When = 'now' | 'min30' | 'hour1' | 'due';
const MINUTES_AGO: Record<Exclude<When, 'due'>, number> = { now: 0, min30: 30, hour1: 60 };

/** The moment the dose was due (doses are scheduled in India time). */
function dueMs(dose: any): number {
  return Date.parse(`${dose?.scheduledDate}T${dose?.scheduledTime}:00+05:30`);
}

/**
 * Taken on a dose already marked skipped or missed: asks her to check with the doctor first,
 * then when she took it (just now, a while ago, or at the dose time) so the history is right.
 */
export function LateTakenModal({
  lang,
  target,
  onClose,
  onConfirm,
}: {
  lang: Language;
  target: any | null;
  onClose: () => void;
  onConfirm: (dose: any, takenAt?: string) => void | Promise<void>;
}) {
  if (!target) return null;
  return <DoseTimeForm key={target.id} {...{ lang, target, onClose, onConfirm }} />;
}

function DoseTimeForm({ lang, target, onClose, onConfirm }: React.ComponentProps<typeof LateTakenModal>) {
  const [{ when, now }, { when: setWhen }] = useFields(() => ({ when: field<When>('now'), now: Date.now() }));
  const due = dueMs(target);
  // Only choices after the dose was due: "1 hour ago" for a dose due 20 minutes ago is not offered
  const choices = (['now', 'min30', 'hour1', 'due'] as When[]).filter(
    (w) => w === 'now' || w === 'due' || !Number.isFinite(due) || now - MINUTES_AGO[w] * 60_000 >= due
  );
  const takenAt = (): string | undefined => {
    if (when === 'now') return undefined;
    if (when === 'due') return Number.isFinite(due) ? new Date(due).toISOString() : undefined;
    return new Date(Date.now() - MINUTES_AGO[when] * 60_000).toISOString();
  };

  return (
    <FormModal
      visible={Boolean(target)}
      onRequestClose={onClose}
      header={<DialogHeader title={t(lang, 'lateTakenTitle')} subtitle={target?.medicineName || t(lang, 'draftDoseTitle')} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={onClose} style={{ flex: 1 }} />
          <PrimaryButton
            label={t(lang, 'lateTakenConfirm')}
            onPress={() => {
              if (target) return onConfirm(target, takenAt());
            }}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      <InfoNotice text={t(lang, 'lateTakenMsg')} tone="warning" />
      <ChipGroup
        label={t(lang, 'ltWhenLabel' as any)}
        testIDPrefix="late-taken"
        value={when}
        onChange={setWhen}
        options={choices.map((w) => ({
          value: w,
          icon: w === 'due' ? 'status_pending' : 'status_taken',
          label: t(lang, `lt_${w}` as any),
        }))}
      />
    </FormModal>
  );
}
