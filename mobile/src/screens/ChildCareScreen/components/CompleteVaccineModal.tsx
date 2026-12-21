import { getTodayIstDate } from '@shared/dateUtils';
import React from 'react';
import { View } from 'react-native';
import {
  CollapsibleSection,
  DialogHeader,
  FormModal,
  InfoNotice,
  LabeledInput,
  PrimaryButton,
} from '../../../components/CommonUI';
import { DatePickerField } from '../../../components/DateTimePickers';
import { t, type Language } from '../../../i18n/translations';
import type { CompleteVaccineForm } from '../hooks/useCompleteVaccineForm';

export function CompleteVaccineModal({ lang, form }: { lang: Language; form: CompleteVaccineForm }) {
  const {
    completeModalVax,
    setCompleteModalVax,
    actualDate,
    setActualDate,
    compClinic,
    setCompClinic,
    compDoc,
    setCompDoc,
    submitCompleteVaccine,
    completeError,
    setCompleteError,
    childDob,
  } = form;

  return (
    <FormModal
      visible={Boolean(completeModalVax)}
      animationType="none"
      onRequestClose={() => setCompleteModalVax(null)}
      header={
        <DialogHeader
          title={`${t(lang, completeModalVax?.actualDate ? 'editCompletionTitle' : 'markCompleted')}: ${completeModalVax?.vaccineName || ''}`}
          subtitle={t(lang, 'fillDetailsSub')}
        />
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setCompleteModalVax(null)} style={{ flex: 1 }} />
          <PrimaryButton label={t(lang, 'save')} onPress={submitCompleteVaccine} style={{ flex: 1 }} />
        </View>
      }
    >
      {completeError ? <InfoNotice text={completeError} tone="error" /> : null}
      <DatePickerField
        label={t(lang, 'actualDate')}
        value={actualDate}
        onChange={(v) => {
          setActualDate(v);
          setCompleteError('');
        }}
        minDate={childDob || undefined}
        maxDate={getTodayIstDate()}
      />
      <CollapsibleSection
        title={t(lang, 'advClinicDetails')}
        subtitle={t(lang, 'advClinicDetailsSub')}
        badgeText={`${[compClinic, compDoc].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
      >
        <LabeledInput label={t(lang, 'vaxCentreHospital')} value={compClinic} onChangeText={setCompClinic} />
        <LabeledInput label={t(lang, 'doctorName')} value={compDoc} onChangeText={setCompDoc} />
      </CollapsibleSection>
    </FormModal>
  );
}
