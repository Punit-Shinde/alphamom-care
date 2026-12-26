import { useFields, field } from '../../stores/useFields';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { DialogHeader, FormModal, PrimaryButton } from '../CommonUI';
import { IconChip, formStyles as fs } from '../FormKit';
import { t, type Language } from '../../i18n/translations';
import { getNotificationPrefs } from '../../preferences/notificationPrefs';
import { minutesLabel, SNOOZE_CHOICES } from './shared';

/** Snooze a dose: minutes as one tap, starting from her default in Notification Settings. */
export function SnoozeModal({
  lang,
  target,
  onClose,
  onConfirm,
}: {
  lang: Language;
  target: any | null;
  onClose: () => void;
  onConfirm: (dose: any, minutes: number) => void | Promise<void>;
}) {
  const [{ minutes }, { minutes: setMinutes }] = useFields(() => ({ minutes: field<number>(15) }));

  useEffect(() => {
    if (target) {
      getNotificationPrefs()
        .then((p) => setMinutes(p.snoozeMinutes || 15))
        .catch(() => setMinutes(15));
    }
  }, [target, setMinutes]);

  return (
    <FormModal
      visible={Boolean(target)}
      onRequestClose={onClose}
      header={
        <DialogHeader
          title={t(lang, 'snoozeTitle')}
          subtitle={target?.medicineName ? `${target.medicineName} • ${t(lang, 'snoozeSub')}` : t(lang, 'snoozeSub')}
        />
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={onClose} style={{ flex: 1 }} />
          <PrimaryButton
            label={`${t(lang, 'snoozeConfirmBtn')} (${minutesLabel(lang, minutes)})`}
            onPress={() => {
              // Returned so the button stays busy until the snooze is saved
              if (target) return onConfirm(target, minutes);
            }}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      <View style={fs.wrap}>
        {SNOOZE_CHOICES.map((mins) => (
          <IconChip
            key={mins}
            testID={`snooze-${mins}`}
            icon="status_snoozed"
            label={minutesLabel(lang, mins)}
            on={minutes === mins}
            onPress={() => setMinutes(mins)}
          />
        ))}
      </View>
    </FormModal>
  );
}
