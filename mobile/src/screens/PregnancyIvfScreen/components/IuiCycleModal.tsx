import React from 'react';
import { Text, View } from 'react-native';
import { styles } from '../styles';
import { CollapsibleSection, DialogHeader, FormModal, InfoNotice, LabeledInput, PrimaryButton, SelectDropdown } from '../../../components/CommonUI';
import { DatePickerField, TimePickerField } from '../../../components/DateTimePickers';
import { t, type Language } from '../../../i18n/translations';
import type { IuiForm } from '../hooks/useIuiForm';
import { testResultOptions } from '../utils';

export function IuiCycleModal({ lang, iui }: { lang: Language; iui: IuiForm }) {
  const {
    iuiModalOpen,
    setIuiModalOpen,
    editingIuiId,
    saveIuiCycle,
    iuiFormError,
    iuiStart,
    setIuiStart,
    iuiClinic,
    setIuiClinic,
    iuiDoctor,
    setIuiDoctor,
    iuiProcDate,
    setIuiProcDate,
    iuiTestDate,
    setIuiTestDate,
    iuiFollicle,
    setIuiFollicle,
    iuiOvulation,
    setIuiOvulation,
    triggerDate,
    setTriggerDate,
    triggerTime,
    setTriggerTime,
    iuiTestResult,
    setIuiTestResult,
  } = iui;
  return (
    <FormModal
      visible={iuiModalOpen}
      onRequestClose={() => setIuiModalOpen(false)}
      header={
        <DialogHeader
          title={editingIuiId ? t(lang, 'updateIuiCycle') : t(lang, 'sub_iui')}
          subtitle={t(lang, 'iuiHistorySub')}
        />
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setIuiModalOpen(false)} style={{ flex: 1 }} />
          <PrimaryButton label={editingIuiId ? t(lang, 'updateIuiCycle') : t(lang, 'saveIuiCycle')} onPress={saveIuiCycle} style={{ flex: 1 }} />
        </View>
      }
    >
      {iuiFormError ? <InfoNotice text={iuiFormError} tone="error" /> : null}
      <DatePickerField label={t(lang, 'iuiStartDate')} value={iuiStart} onChange={setIuiStart} optional />
      <LabeledInput label={t(lang, 'clinicName')} value={iuiClinic} onChangeText={setIuiClinic} />
      <LabeledInput label={t(lang, 'doctorName')} value={iuiDoctor} onChangeText={setIuiDoctor} />
      <DatePickerField label={t(lang, 'iuiProcedureDate')} value={iuiProcDate} initialFocusDate={triggerDate || iuiStart} minDate={iuiStart || undefined} onChange={setIuiProcDate} optional />
      <DatePickerField label={t(lang, 'pregTestRemDate')} value={iuiTestDate} initialFocusDate={iuiProcDate || iuiStart} minDate={iuiProcDate || iuiStart || undefined} onChange={setIuiTestDate} optional />
      <SelectDropdown
        label={t(lang, 'pregTestResult')}
        value={iuiTestResult}
        options={testResultOptions(lang, iuiTestResult)}
        onChange={setIuiTestResult}
      />
      <Text style={[styles.muted, { marginTop: -4, marginBottom: 12 }]}>{t(lang, 'testResultPositiveHint')}</Text>

      <CollapsibleSection
        title={t(lang, 'advIuiTitle')}
        subtitle={t(lang, 'advIuiSub')}
        badgeText={`${[iuiFollicle, iuiOvulation, triggerDate].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
      >
        <LabeledInput label={t(lang, 'follicleMonitoring')} value={iuiFollicle} onChangeText={setIuiFollicle} voice />
        <LabeledInput label={t(lang, 'ovulationMonitoring')} value={iuiOvulation} onChangeText={setIuiOvulation} voice />
        <DatePickerField label={t(lang, 'triggerInjectionDate')} value={triggerDate} initialFocusDate={iuiStart} minDate={iuiStart || undefined} maxDate={iuiProcDate || undefined} onChange={setTriggerDate} optional />
        <TimePickerField label={t(lang, 'triggerInjectionTime')} value={triggerTime} onChange={setTriggerTime} />
      </CollapsibleSection>
    </FormModal>
  );
}
