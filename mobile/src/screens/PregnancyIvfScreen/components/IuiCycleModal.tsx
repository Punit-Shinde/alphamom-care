import React from 'react';
import { View } from 'react-native';
import { CollapsibleSection, DialogHeader, FormModal, InfoNotice, LabeledInput, PrimaryButton } from '../../../components/CommonUI';
import { FormCard, QuickDateField, QuickTimeField } from '../../../components/FormKit';
import { t, type Language } from '../../../i18n/translations';
import type { IuiForm } from '../hooks/useIuiForm';
import { splitError } from './pregForm/fieldError';
import { ResultTiles } from './pregForm/ResultTiles';

/** The trigger shot is usually given late in the evening (24 to 36 hours before the IUI) */
const TRIGGER_TIMES = ['20:00', '21:00', '22:00', '23:00'];

/**
 * IUI cycle in three numbered cards (cycle, trigger and IUI, pregnancy test), with the
 * monitoring notes closed at the end.
 */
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
  const err = splitError(lang, iuiFormError, { inputIuiEmpty: 'start', inputTriggerAfterIui: 'trigger' });

  return (
    <FormModal
      visible={iuiModalOpen}
      onRequestClose={() => setIuiModalOpen(false)}
      header={<DialogHeader title={editingIuiId ? t(lang, 'updateIuiCycle') : t(lang, 'sub_iui')} subtitle={t(lang, 'iuiHistorySub')} />}
      footer={
        <View>
          {err.marked ? <InfoNotice text={t(lang, 'medFixMarkedFields')} tone="error" /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setIuiModalOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton label={editingIuiId ? t(lang, 'updateIuiCycle') : t(lang, 'saveIuiCycle')} onPress={saveIuiCycle} style={{ flex: 1 }} />
          </View>
        </View>
      }
    >
      {err.top ? <InfoNotice text={err.top} tone="error" /> : null}
      <FormCard step={1} title={t(lang, 'pfCycleClinic')} subtitle={t(lang, 'pfCycleClinicHintLine')}>
        <QuickDateField
          testID="iui-start-date"
          lang={lang}
          label={t(lang, 'iuiStartDate')}
          value={iuiStart}
          onChange={setIuiStart}
          optional
          error={err.of('start')}
        />
        <LabeledInput label={t(lang, 'clinicName')} value={iuiClinic} onChangeText={setIuiClinic} />
        <LabeledInput label={t(lang, 'doctorName')} value={iuiDoctor} onChangeText={setIuiDoctor} />
      </FormCard>

      <FormCard step={2} title={t(lang, 'pfTriggerIui')} subtitle={t(lang, 'pfTriggerIuiHintLine')}>
        {/* The trigger comes on or before the IUI (same rule as the save) */}
        <QuickDateField
          testID="iui-trigger-date"
          lang={lang}
          label={t(lang, 'triggerInjectionDate')}
          value={triggerDate}
          onChange={setTriggerDate}
          minDate={iuiStart || undefined}
          maxDate={iuiProcDate || undefined}
          optional
          error={err.of('trigger')}
        />
        <QuickTimeField
          testID="iui-trigger-time"
          lang={lang}
          label={t(lang, 'triggerInjectionTime')}
          value={triggerTime}
          onChange={setTriggerTime}
          presets={TRIGGER_TIMES}
        />
        <QuickDateField
          testID="iui-proc-date"
          lang={lang}
          label={t(lang, 'iuiProcedureDate')}
          value={iuiProcDate}
          onChange={setIuiProcDate}
          minDate={iuiStart || undefined}
          optional
        />
      </FormCard>

      <FormCard step={3} title={t(lang, 'pfPregTest')} subtitle={t(lang, 'pfPregTestHintLine')}>
        {/* A reminder date: usually ahead, so Today and Tomorrow */}
        <QuickDateField
          testID="iui-test-date"
          lang={lang}
          label={t(lang, 'pregTestRemDate')}
          value={iuiTestDate}
          onChange={setIuiTestDate}
          presets={['today', 'tomorrow']}
          minDate={iuiProcDate || iuiStart || undefined}
          optional
        />
        <ResultTiles lang={lang} label={t(lang, 'pregTestResult')} value={iuiTestResult} onChange={setIuiTestResult} testIDPrefix="iui-result" />
      </FormCard>

      <CollapsibleSection
        title={t(lang, 'pfMonitoringNotes')}
        subtitle={t(lang, 'pfMonitoringNotesSub')}
        badgeText={`${[iuiFollicle, iuiOvulation].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
      >
        <LabeledInput label={t(lang, 'follicleMonitoring')} value={iuiFollicle} onChangeText={setIuiFollicle} voice />
        <LabeledInput label={t(lang, 'ovulationMonitoring')} value={iuiOvulation} onChangeText={setIuiOvulation} voice />
      </CollapsibleSection>
    </FormModal>
  );
}
