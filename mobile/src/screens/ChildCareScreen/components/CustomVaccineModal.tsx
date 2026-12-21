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
import type { CustomVaccineForm } from '../hooks/useCustomVaccineForm';

export function CustomVaccineModal({ lang, form }: { lang: Language; form: CustomVaccineForm }) {
  const {
    customVaxOpen,
    setCustomVaxOpen,
    editingVaxId,
    vName,
    setVName,
    vBrand,
    setVBrand,
    vDose,
    setVDose,
    vDate,
    setVDate,
    vAge,
    setVAge,
    vRemDate,
    setVRemDate,
    vClinic,
    setVClinic,
    vDoc,
    setVDoc,
    vNotes,
    setVNotes,
    vaxErrors,
    setVaxErrors,
    vaxSaveError,
    savingVax,
    saveCustomVaccine,
  } = form;

  return (
    <FormModal
      visible={customVaxOpen}
      onRequestClose={() => setCustomVaxOpen(false)}
      header={
        <DialogHeader
          title={editingVaxId ? t(lang, 'editCustomVaccine') : t(lang, 'addCustomVaccine')}
          subtitle={t(lang, 'customVaxShortSub')}
        />
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setCustomVaxOpen(false)} style={{ flex: 1 }} />
          <PrimaryButton
            label={savingVax ? t(lang, 'loading') : t(lang, 'save')}
            onPress={saveCustomVaccine}
            disabled={savingVax}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      {vaxSaveError ? <InfoNotice text={vaxSaveError} tone="error" /> : null}
      <LabeledInput
        label={t(lang, 'vaccineNameReq')}
        value={vName}
        error={vaxErrors.vName}
        onChangeText={(val) => {
          setVName(val);
          if (val.trim()) setVaxErrors((p) => ({ ...p, vName: '' }));
        }}
        placeholder={t(lang, 'phVaccineName')}
      />
      <LabeledInput label={t(lang, 'doseNumberReq')} value={vDose} onChangeText={setVDose} />
      <DatePickerField
        label={t(lang, 'recommendedVaxDateReq')}
        value={vDate}
        error={vaxErrors.vDate}
        onChange={(val) => {
          setVDate(val);
          // The reminder may not come after the vaccine: pull it back with the date
          if (val && vRemDate && vRemDate > val) setVRemDate(val);
          if (val) setVaxErrors((p) => ({ ...p, vDate: '' }));
        }}
      />
      <LabeledInput label={t(lang, 'childAgeAtVaxReq')} value={vAge} onChangeText={setVAge} placeholder={t(lang, 'phVaxAge')} />
      <CollapsibleSection
        title={t(lang, 'advCustomVaxTitle')}
        subtitle={t(lang, 'advCustomVaxSub')}
        badgeText={`${[vBrand, vClinic, vDoc, vNotes].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
      >
        <LabeledInput label={t(lang, 'brandName')} value={vBrand} onChangeText={setVBrand} />
        <DatePickerField
          label={t(lang, 'reminderDateLabel')}
          value={vRemDate}
          initialFocusDate={vDate}
          maxDate={vDate || undefined}
          error={vaxErrors.vRemDate}
          onChange={(val) => {
            setVRemDate(val);
            setVaxErrors((p) => ({ ...p, vRemDate: '' }));
          }}
          optional
        />
        <LabeledInput label={t(lang, 'hospitalClinicOpt')} value={vClinic} onChangeText={setVClinic} />
        <LabeledInput label={t(lang, 'doctorNameOpt')} value={vDoc} onChangeText={setVDoc} />
        <LabeledInput label={t(lang, 'notes')} value={vNotes} onChangeText={setVNotes} multiline />
      </CollapsibleSection>
    </FormModal>
  );
}
