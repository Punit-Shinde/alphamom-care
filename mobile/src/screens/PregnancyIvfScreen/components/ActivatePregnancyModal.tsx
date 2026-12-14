import React from 'react';
import { View } from 'react-native';
import { DialogHeader, FormModal, PrimaryButton } from '../../../components/CommonUI';
import { DatePickerField } from '../../../components/DateTimePickers';
import { t, type Language } from '../../../i18n/translations';
import type { PregnancyLogs } from '../hooks/usePregnancyLogs';

export function ActivatePregnancyModal({ lang, logs }: { lang: Language; logs: PregnancyLogs }) {
  const { activateModalOpen, setActivateModalOpen, activatePregnancyMode, pregLmp, setPregLmp, pregStart, setPregStart } = logs;
  return (
    <FormModal
      visible={activateModalOpen}
      onRequestClose={() => setActivateModalOpen(false)}
      header={<DialogHeader title={t(lang, 'startNewPregnancy')} subtitle={t(lang, 'activatePregSub')} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setActivateModalOpen(false)} style={{ flex: 1 }} />
          <PrimaryButton label={t(lang, 'activatePregnancyMode')} onPress={activatePregnancyMode} style={{ flex: 1 }} />
        </View>
      }
    >
      <DatePickerField label={t(lang, 'lmpDate')} value={pregLmp} onChange={setPregLmp} />
      <DatePickerField label={t(lang, 'pregConfirmStartDate')} value={pregStart} initialFocusDate={pregLmp} minDate={pregLmp || undefined} onChange={setPregStart} />
    </FormModal>
  );
}
