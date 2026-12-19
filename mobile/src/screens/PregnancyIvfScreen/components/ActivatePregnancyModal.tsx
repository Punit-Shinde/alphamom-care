import { getTodayIstDate } from '@shared/dateUtils';
import React from 'react';
import { View } from 'react-native';
import { DialogHeader, FormModal, LabeledInput, PrimaryButton, SegmentedTabs } from '../../../components/CommonUI';
import { DatePickerField } from '../../../components/DateTimePickers';
import { t, type Language } from '../../../i18n/translations';
import type { PregnancyLogs } from '../hooks/usePregnancyLogs';

export function StartPregnancyFields({ lang, logs }: { lang: Language; logs: PregnancyLogs }) {
  const {
    pregStartMode,
    setPregStartMode,
    pregLmp,
    setPregLmp,
    pregStart,
    setPregStart,
    pregWeek,
    setPregWeek,
    pregDay,
    setPregDay,
    pregEdd,
    setPregEdd,
  } = logs;

  return (
    <View>
      <SegmentedTabs
        value={pregStartMode}
        onChange={(v) => setPregStartMode(v as 'lmp' | 'week' | 'edd')}
        style={{ marginBottom: 12 }}
        options={[
          { value: 'lmp', label: t(lang, 'pregStartByLmp') },
          { value: 'week', label: t(lang, 'pregStartByWeek') },
          { value: 'edd', label: t(lang, 'pregStartByEdd') },
        ]}
      />
      {pregStartMode === 'lmp' ? (
        <DatePickerField label={t(lang, 'lmpDate')} value={pregLmp} onChange={setPregLmp} maxDate={getTodayIstDate()} />
      ) : pregStartMode === 'week' ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <LabeledInput
              label={t(lang, 'currentWeekLabel')}
              value={pregWeek}
              onChangeText={setPregWeek}
              keyboardType="numeric"
              placeholder="16"
            />
          </View>
          <View style={{ flex: 1 }}>
            <LabeledInput
              label={t(lang, 'currentDayLabel')}
              value={pregDay}
              onChangeText={setPregDay}
              keyboardType="numeric"
              placeholder="0"
            />
          </View>
        </View>
      ) : (
        <DatePickerField label={t(lang, 'eddLabel')} value={pregEdd} onChange={setPregEdd} />
      )}
      <DatePickerField
        label={t(lang, 'pregConfirmStartDate')}
        value={pregStart}
        initialFocusDate={pregStartMode === 'lmp' ? pregLmp : undefined}
        minDate={pregStartMode === 'lmp' ? pregLmp || undefined : undefined}
        onChange={setPregStart}
      />
    </View>
  );
}

export function ActivatePregnancyModal({ lang, logs }: { lang: Language; logs: PregnancyLogs }) {
  const { activateModalOpen, setActivateModalOpen, activatePregnancyMode } = logs;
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
      <StartPregnancyFields lang={lang} logs={logs} />
    </FormModal>
  );
}
