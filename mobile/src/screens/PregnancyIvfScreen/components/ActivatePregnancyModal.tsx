import { addDays, getTodayIstDate } from '@shared/dateUtils';
import { INPUT_LIMITS } from '@shared/inputRules';
import React from 'react';
import { View } from 'react-native';
import { DialogHeader, FormModal, InfoNotice, LabeledInput, PrimaryButton, SegmentedTabs, SelectDropdown } from '../../../components/CommonUI';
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
    pregTransferDate,
    setPregTransferDate,
    pregEmbryoAge,
    setPregEmbryoAge,
    pregFormError,
  } = logs;
  const today = getTodayIstDate();
  // Same limits the save checks: LMP within the last 42 weeks, due date today to 280 days ahead
  const minLmp = addDays(today, -INPUT_LIMITS.pregnancy.maxLmpDaysAgo);
  const maxEdd = addDays(today, INPUT_LIMITS.pregnancy.maxEddDaysAhead);

  return (
    <View>
      {pregFormError ? <InfoNotice text={pregFormError} tone="error" /> : null}
      <SegmentedTabs
        value={pregStartMode}
        onChange={(v) => setPregStartMode(v as 'lmp' | 'week' | 'edd' | 'transfer')}
        style={{ marginBottom: 12 }}
        options={[
          { value: 'lmp', label: t(lang, 'pregStartByLmp') },
          { value: 'week', label: t(lang, 'pregStartByWeek') },
          { value: 'edd', label: t(lang, 'pregStartByEdd') },
          { value: 'transfer', label: t(lang, 'pregStartByTransfer') },
        ]}
      />
      {pregStartMode === 'lmp' ? (
        <DatePickerField label={t(lang, 'lmpDate')} value={pregLmp} onChange={setPregLmp} minDate={minLmp} maxDate={today} />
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
      ) : pregStartMode === 'edd' ? (
        <DatePickerField label={t(lang, 'eddLabel')} value={pregEdd} onChange={setPregEdd} minDate={today} maxDate={maxEdd} />
      ) : (
        <>
          <DatePickerField
            label={t(lang, 'embryoTransferDate')}
            value={pregTransferDate}
            onChange={setPregTransferDate}
            maxDate={today}
          />
          <SelectDropdown
            label={t(lang, 'embryoAgeLabel')}
            value={pregEmbryoAge}
            options={[
              { value: 'day3', label: t(lang, 'day3Embryo') },
              { value: 'day5', label: t(lang, 'day5Embryo') },
            ]}
            onChange={(v) => setPregEmbryoAge(v as 'day3' | 'day5')}
          />
        </>
      )}
      <DatePickerField
        label={t(lang, 'pregConfirmStartDate')}
        value={pregStart}
        initialFocusDate={pregStartMode === 'lmp' ? pregLmp : pregStartMode === 'transfer' ? pregTransferDate || undefined : undefined}
        minDate={pregStartMode === 'lmp' ? pregLmp || undefined : pregStartMode === 'transfer' ? pregTransferDate || undefined : undefined}
        maxDate={today}
        onChange={setPregStart}
      />
    </View>
  );
}

export function ActivatePregnancyModal({ lang, logs }: { lang: Language; logs: PregnancyLogs }) {
  const { activateModalOpen, setActivateModalOpen, activatePregnancyMode, editingPregId } = logs;
  return (
    <FormModal
      visible={activateModalOpen}
      onRequestClose={() => setActivateModalOpen(false)}
      header={
        editingPregId ? (
          <DialogHeader title={t(lang, 'editPregnancyTitle')} subtitle={t(lang, 'editPregnancySub')} />
        ) : (
          <DialogHeader title={t(lang, 'startNewPregnancy')} subtitle={t(lang, 'activatePregSub')} />
        )
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setActivateModalOpen(false)} style={{ flex: 1 }} />
          <PrimaryButton
            label={editingPregId ? t(lang, 'save') : t(lang, 'activatePregnancyMode')}
            onPress={activatePregnancyMode}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      <StartPregnancyFields lang={lang} logs={logs} />
    </FormModal>
  );
}
