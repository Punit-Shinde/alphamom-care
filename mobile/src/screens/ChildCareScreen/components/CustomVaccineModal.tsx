import { ageFromDob } from '@shared/dateUtils';
import React from 'react';
import { Text, View } from 'react-native';
import {
  CollapsibleSection,
  DialogHeader,
  FormModal,
  InfoNotice,
  LabeledInput,
  PrimaryButton,
} from '../../../components/CommonUI';
import { FormCard, IconChip, NumberStepper, QuickDateField, formStyles as fs } from '../../../components/FormKit';
import { t, type Language } from '../../../i18n/translations';
import type { CustomVaccineForm } from '../hooks/useCustomVaccineForm';
import { usedVaccinePlaces } from './CompleteVaccineModal';

/** Optional vaccines Indian pediatricians often add to the national schedule (saved as shown). */
const COMMON_VACCINES = [
  'Influenza (Flu)',
  'Typhoid Conjugate',
  'Hepatitis A',
  'Varicella (Chickenpox)',
  'MMR',
  'Rotavirus',
  'HPV',
  'Meningococcal',
];

/** Names already used on this child first, then the common ones, each once. */
function nameSuggestions(vaxData: any): string[] {
  const used = (vaxData?.customVaccines || []).map((v: any) => String(v?.vaccineName || '').trim());
  const seen = new Set<string>();
  return [...used, ...COMMON_VACCINES]
    .filter((n) => {
      const k = n.toLowerCase();
      if (!n || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 10);
}

/** "9 months" on that date: days under a month, months under 2 years (same words as the child's age). */
function ageOn(lang: Language, dob: string | null | undefined, date: string): string {
  const age = dob ? ageFromDob(dob, date) : null;
  if (!age) return '';
  const unit = (n: number, one: 'ageDay' | 'ageMonth' | 'ageYear', many: 'ageDays' | 'ageMonths' | 'ageYears') =>
    t(lang, n === 1 ? one : many).replace('{n}', String(n));
  if (age.months < 1) return unit(age.totalDays, 'ageDay', 'ageDays');
  if (age.months < 24) return unit(age.months, 'ageMonth', 'ageMonths');
  const years = Math.floor(age.months / 12);
  const months = age.months % 12;
  const y = unit(years, 'ageYear', 'ageYears');
  return months ? `${y} ${unit(months, 'ageMonth', 'ageMonths')}` : y;
}

/** The dose is saved as "Dose 2"; the stepper shows just the number. A typed "Booster" is kept. */
const doseNumberOf = (dose: string) => dose.trim().match(/^(?:dose\s*)?(\d+)$/i)?.[1] ?? '';

/**
 * Add / Edit a custom vaccine: name from one-tap suggestions, dose with − / +, the day in one tap
 * and the child's age on that day as a chip. Brand, reminder, clinic and notes stay closed.
 */
export function CustomVaccineModal({
  lang,
  form,
  vaxData,
  childDob,
  childHospital,
}: {
  lang: Language;
  form: CustomVaccineForm;
  /** This child's vaccine records, for names and places used before */
  vaxData?: any;
  childDob?: string | null;
  childHospital?: string | null;
}) {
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
  const names = nameSuggestions(vaxData);
  const places = usedVaccinePlaces(vaxData, childHospital);
  const advised = t(lang, 'vaxAgeAsAdvised');
  const ageThen = /^\d{4}-\d{2}-\d{2}$/.test(vDate) ? ageOn(lang, childDob, vDate) : '';
  // Blank is saved as "As advised", so that chip is on for both
  const ageChips = [advised, ...(ageThen ? [ageThen] : [])];
  const isAgeOn = (a: string) => (a === advised ? !vAge.trim() || vAge.trim() === advised : vAge.trim() === a);

  const setName = (val: string) => {
    setVName(val);
    if (val.trim()) setVaxErrors((p) => ({ ...p, vName: '' }));
  };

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
        <View>
          {/* Next to Save, so a refused save is never silent while the form is scrolled */}
          {vaxSaveError ? <InfoNotice text={vaxSaveError} tone="error" /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setCustomVaxOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton
              label={savingVax ? t(lang, 'loading') : t(lang, 'save')}
              onPress={saveCustomVaccine}
              disabled={savingVax}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      }
    >
      <FormCard step={1} title={t(lang, 'cvCardWhat')} subtitle={t(lang, 'cvCardWhatHintLine')}>
        <LabeledInput
          label={t(lang, 'vaccineNameReq')}
          value={vName}
          error={vaxErrors.vName}
          onChangeText={setName}
          placeholder={t(lang, 'phVaccineName')}
        />
        <Text style={fs.label}>{t(lang, 'cvCommonVaccines')}</Text>
        <View style={fs.wrap}>
          {names.map((n) => (
            <IconChip
              key={n}
              icon="vaccine"
              label={n}
              on={vName.trim().toLowerCase() === n.toLowerCase()}
              onPress={() => setName(n)}
            />
          ))}
        </View>
        <NumberStepper
          testID="cv-dose"
          title={t(lang, 'doseNumberReq')}
          subtitle={vDose.trim() || 'Dose 1'}
          value={doseNumberOf(vDose)}
          step={1}
          min={1}
          startFrom={1}
          minusLabel={t(lang, 'qtyLess')}
          plusLabel={t(lang, 'qtyMore')}
          onChange={(v) => {
            const n = parseInt(v, 10);
            // Emptied: saved as "Dose 1", as before
            if (!v.trim()) setVDose('');
            else if (n >= 1) setVDose(`Dose ${n}`);
          }}
        />
      </FormCard>

      <FormCard step={2} title={t(lang, 'cvCardWhen')} subtitle={t(lang, 'cvCardWhenHintLine')}>
        <QuickDateField
          lang={lang}
          testID="cv-date"
          label={t(lang, 'recommendedVaxDateReq')}
          value={vDate}
          presets={['today', 'tomorrow']}
          error={vaxErrors.vDate}
          onChange={(val) => {
            setVDate(val);
            // The reminder may not come after the vaccine: pull it back with the date
            if (val && vRemDate && vRemDate > val) setVRemDate(val);
            if (val) setVaxErrors((p) => ({ ...p, vDate: '' }));
          }}
        />
        <LabeledInput
          label={t(lang, 'childAgeAtVaxReq')}
          value={vAge}
          onChangeText={setVAge}
          placeholder={t(lang, 'phVaxAge')}
        />
        <View style={fs.wrap}>
          {ageChips.map((a) => (
            <IconChip key={a} icon="birthday" label={a} on={isAgeOn(a)} onPress={() => setVAge(a === advised ? '' : a)} />
          ))}
        </View>
      </FormCard>

      <CollapsibleSection
        title={t(lang, 'advCustomVaxTitle')}
        subtitle={t(lang, 'advCustomVaxSub')}
        badgeText={`${[vBrand, vClinic, vDoc, vNotes].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
      >
        <LabeledInput label={t(lang, 'brandName')} value={vBrand} onChangeText={setVBrand} />
        <QuickDateField
          lang={lang}
          testID="cv-reminder"
          label={t(lang, 'reminderDateLabel')}
          value={vRemDate}
          presets={['today', 'tomorrow']}
          maxDate={vDate || undefined}
          optional
          error={vaxErrors.vRemDate}
          onChange={(val) => {
            setVRemDate(val);
            setVaxErrors((p) => ({ ...p, vRemDate: '' }));
          }}
        />
        {places.length ? (
          <View style={fs.wrap}>
            {places.map((p) => (
              <IconChip
                key={p}
                icon="clinic"
                label={p}
                on={vClinic.trim().toLowerCase() === p.toLowerCase()}
                onPress={() => setVClinic(vClinic.trim().toLowerCase() === p.toLowerCase() ? '' : p)}
              />
            ))}
          </View>
        ) : null}
        <LabeledInput label={t(lang, 'hospitalClinicOpt')} value={vClinic} onChangeText={setVClinic} />
        <LabeledInput label={t(lang, 'doctorNameOpt')} value={vDoc} onChangeText={setVDoc} />
        <LabeledInput label={t(lang, 'notes')} value={vNotes} onChangeText={setVNotes} multiline />
      </CollapsibleSection>
    </FormModal>
  );
}
