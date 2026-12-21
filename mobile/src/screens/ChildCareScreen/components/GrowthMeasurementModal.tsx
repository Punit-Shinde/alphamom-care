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
import type { GrowthForm } from '../hooks/useGrowthForm';

export function GrowthMeasurementModal({ lang, form }: { lang: Language; form: GrowthForm }) {
  const {
    growthOpen,
    setGrowthOpen,
    gDate,
    setGDate,
    gWeight,
    setGWeight,
    gHeight,
    setGHeight,
    gNotes,
    setGNotes,
    saveGrowth,
    gError,
    setGError,
    editingGrowthId,
    childDob,
  } = form;

  return (
    <FormModal
      visible={growthOpen}
      animationType="none"
      onRequestClose={() => {
        setGError('');
        setGrowthOpen(false);
      }}
      header={<DialogHeader title={t(lang, editingGrowthId ? 'editMeasurement' : 'addMeasurement')} subtitle={t(lang, 'growthShortSub')} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton
            label={t(lang, 'cancel')}
            tone="cancel"
            onPress={() => {
              setGError('');
              setGrowthOpen(false);
            }}
            style={{ flex: 1 }}
          />
          <PrimaryButton label={t(lang, 'save')} onPress={saveGrowth} style={{ flex: 1 }} />
        </View>
      }
    >
      {gError ? <InfoNotice text={gError} tone="error" /> : null}
      <DatePickerField
        label={t(lang, 'date')}
        value={gDate}
        onChange={(v) => {
          setGDate(v);
          setGError('');
        }}
        minDate={childDob || undefined}
        maxDate={getTodayIstDate()}
      />
      <LabeledInput label={t(lang, 'weightKgLabel')} value={gWeight} onChangeText={setGWeight} keyboardType="numeric" />
      <LabeledInput label={t(lang, 'heightCmLabel')} value={gHeight} onChangeText={setGHeight} keyboardType="numeric" />
      <CollapsibleSection
        title={t(lang, 'additionalNotesTitle')}
        badgeText={gNotes.trim() ? `1 ${t(lang, 'filledSuffix')}` : undefined}
      >
        <LabeledInput label={t(lang, 'notes')} value={gNotes} onChangeText={setGNotes} multiline />
      </CollapsibleSection>
    </FormModal>
  );
}
