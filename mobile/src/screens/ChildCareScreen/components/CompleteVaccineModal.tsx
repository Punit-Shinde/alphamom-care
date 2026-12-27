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
import { FormCard, IconChip, QuickDateField, formStyles as fs } from '../../../components/FormKit';
import { t, type Language } from '../../../i18n/translations';
import type { CompleteVaccineForm } from '../hooks/useCompleteVaccineForm';

/** Places this child had vaccines at before (and the profile's hospital), newest names first, once each. */
export function usedVaccinePlaces(vaxData: any, childHospital?: string | null): string[] {
  const all: any[] = [...(vaxData?.governmentSchedule || []), ...(vaxData?.customVaccines || [])];
  const given = all
    .filter((v) => String(v?.hospitalOrClinic || '').trim())
    .sort((a, b) => String(b.actualDate || '').localeCompare(String(a.actualDate || '')))
    .map((v) => String(v.hospitalOrClinic).trim());
  const seen = new Set<string>();
  return [String(childHospital || '').trim(), ...given].filter((p) => {
    const k = p.toLowerCase();
    if (!p || seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 6);
}

/** Mark a vaccine given (or change when / where): the day in one tap, the place from ones used before. */
export function CompleteVaccineModal({
  lang,
  form,
  vaxData,
  childHospital,
}: {
  lang: Language;
  form: CompleteVaccineForm;
  /** This child's vaccine records, for the places used before */
  vaxData?: any;
  childHospital?: string | null;
}) {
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
  const places = usedVaccinePlaces(vaxData, childHospital);
  // A date the check refused is shown under the date; anything else (no network) next to Save
  const dateErr = (['inputDateInvalid', 'inputDateInFuture', 'inputDateBeforeBirth'] as const).some((c) => completeError === t(lang, c))
    ? completeError
    : '';
  const otherErr = completeError && !dateErr ? completeError : '';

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
        <View>
          {otherErr ? <InfoNotice text={otherErr} tone="error" /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setCompleteModalVax(null)} style={{ flex: 1 }} />
            <PrimaryButton label={t(lang, 'save')} onPress={submitCompleteVaccine} style={{ flex: 1 }} />
          </View>
        </View>
      }
    >
      <FormCard step={1} title={t(lang, 'vaxCardWhen')} subtitle={t(lang, 'vaxCardWhenHintLine')}>
        <QuickDateField
          lang={lang}
          testID="vax-done-date"
          label={t(lang, 'actualDate')}
          value={actualDate}
          presets={['today', 'yesterday']}
          minDate={childDob || undefined}
          maxDate={getTodayIstDate()}
          error={dateErr}
          onChange={(v) => {
            setActualDate(v);
            setCompleteError('');
          }}
        />
      </FormCard>

      <FormCard step={2} title={t(lang, 'vaxCardWhere')} subtitle={t(lang, 'vaxCardWhereHintLine')}>
        {places.length ? (
          <View style={fs.wrap}>
            {places.map((p) => (
              <IconChip
                key={p}
                icon="clinic"
                label={p}
                on={compClinic.trim().toLowerCase() === p.toLowerCase()}
                // Optional: tapping the chosen one again clears it
                onPress={() => setCompClinic(compClinic.trim().toLowerCase() === p.toLowerCase() ? '' : p)}
              />
            ))}
          </View>
        ) : null}
        <LabeledInput label={t(lang, 'vaxCentreHospital')} value={compClinic} onChangeText={setCompClinic} />
      </FormCard>

      <CollapsibleSection
        title={t(lang, 'vaxMoreTitle')}
        subtitle={t(lang, 'vaxMoreSub')}
        badgeText={`${compDoc.trim() ? 1 : 0} ${t(lang, 'filledSuffix')}`}
      >
        <LabeledInput label={t(lang, 'doctorName')} value={compDoc} onChangeText={setCompDoc} />
      </CollapsibleSection>
    </FormModal>
  );
}
