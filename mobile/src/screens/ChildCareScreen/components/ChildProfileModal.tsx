import { ageFromDob, getTodayIstDate } from '@shared/dateUtils';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { AvatarPickerSection, BABY_AVATAR_PRESETS } from '../../../components/AvatarMedia';
import {
  CollapsibleSection,
  DialogHeader,
  FormModal,
  InfoNotice,
  LabeledInput,
  PrimaryButton,
} from '../../../components/CommonUI';
import { DatePickerField } from '../../../components/DateTimePickers';
import { ChipGroup, FieldError, FormCard, IconChip, NumberStepper, formStyles as fs } from '../../../components/FormKit';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import { CHILD_NAME_MAX, type ChildProfileForm } from '../hooks/useChildProfileForm';
import { styles } from '../styles';

type Gender = 'female' | 'male' | 'other';

/** Saved as typed before ("B+"), so the chips keep that plain form; the label shows a real minus. */
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const bloodLabel = (g: string) => g.replace('-', '−');
/** "b +ve", "O−" and "o-" all match their chip */
const normBlood = (g: string) =>
  g.trim().toUpperCase().replace(/\s+/g, '').replace(/[−–]/g, '-').replace(/\+VE$/, '+').replace(/-VE$/, '-');

/**
 * Add / Edit Child: photo, then two cards (the child, at birth) with one-tap gender and blood
 * group and − / + for the birth numbers. Doctor, hospital and history stay closed at the end.
 */
export function ChildProfileModal({ lang, form }: { lang: Language; form: ChildProfileForm }) {
  const {
    childModalOpen,
    setChildModalOpen,
    editingChildId,
    cName,
    setCName,
    cDob,
    setCDob,
    cGender,
    setCGender,
    cWeight,
    setCWeight,
    cHeight,
    setCHeight,
    cBlood,
    setCBlood,
    cPed,
    setCPed,
    cHosp,
    setCHosp,
    cHist,
    setCHist,
    cJeEndemic,
    setCJeEndemic,
    cAvatarUrl,
    setCAvatarUrl,
    childErrors,
    setChildErrors,
    childSaveError,
    savingChild,
    saveChild,
    deleteChild,
  } = form;
  // The national schedule ends at 16 years: an older DOB is allowed (a typo is likelier) but flagged
  const dobAge = /^\d{4}-\d{2}-\d{2}$/.test(cDob) ? ageFromDob(cDob, getTodayIstDate()) : null;
  const dobVeryOld = Boolean(dobAge && dobAge.months >= 16 * 12);

  // A blood group saved in another spelling ("B positive") keeps its own chip, so it is not lost
  const bloodChoice = BLOOD_GROUPS.find((g) => g === normBlood(cBlood)) ?? cBlood.trim();
  const bloodOptions = [...BLOOD_GROUPS, ...(bloodChoice && !BLOOD_GROUPS.includes(bloodChoice) ? [bloodChoice] : [])];
  const moreFilled = [cPed, cHosp, cHist].filter((x) => x.trim()).length + (cJeEndemic ? 1 : 0);

  return (
    <FormModal
      visible={childModalOpen}
      onRequestClose={() => setChildModalOpen(false)}
      header={
        <DialogHeader
          title={editingChildId ? t(lang, 'editChildProfile') : t(lang, 'addChildProfile')}
          subtitle={t(lang, 'fillDetailsSub')}
        />
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setChildModalOpen(false)} style={{ flex: 1 }} />
          <PrimaryButton
            label={savingChild ? t(lang, 'loading') : t(lang, 'save')}
            onPress={saveChild}
            disabled={savingChild}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      {childSaveError ? <InfoNotice text={childSaveError} tone="error" /> : null}
      <AvatarPickerSection
        lang={lang}
        label={t(lang, 'babyPhotoAvatarLabel')}
        value={cAvatarUrl}
        presets={BABY_AVATAR_PRESETS}
        defaultPresetId="preset:baby_classic"
        onChange={setCAvatarUrl}
      />

      <FormCard step={1} title={t(lang, 'childCardAbout')} subtitle={t(lang, 'childCardAboutHintLine')}>
        <LabeledInput
          label={`${t(lang, 'childName')} *`}
          value={cName}
          maxLength={CHILD_NAME_MAX}
          error={childErrors.cName}
          onChangeText={(val) => {
            setCName(val);
            if (val.trim()) setChildErrors((p) => ({ ...p, cName: '' }));
          }}
        />
        {/* Typed or picked: a birthday can be years back, so no Today / Yesterday chips here */}
        <DatePickerField
          typeable
          invalidText={t(lang, 'dateTypedInvalid')}
          label={`${t(lang, 'dob')} *`}
          maxDate={getTodayIstDate()}
          value={cDob}
          error={childErrors.cDob}
          onChange={(val) => {
            setCDob(val);
            if (val) setChildErrors((p) => ({ ...p, cDob: '' }));
          }}
        />
        {dobVeryOld ? <InfoNotice text={t(lang, 'childDobOldWarning')} tone="warning" /> : null}
        <ChipGroup<Gender>
          tiles
          label={t(lang, 'gender')}
          testIDPrefix="child-gender"
          options={[
            { value: 'female', label: t(lang, 'genderFemale'), icon: 'gender_female' },
            { value: 'male', label: t(lang, 'genderMale'), icon: 'gender_male' },
            { value: 'other', label: t(lang, 'genderOther'), icon: 'gender_other' },
          ]}
          value={cGender || null}
          // Optional: tapping the chosen one again clears it
          onChange={(v) => setCGender(cGender === v ? '' : v)}
        />
      </FormCard>

      <FormCard step={2} title={t(lang, 'childCardBirth')} subtitle={t(lang, 'childCardBirthHintLine')}>
        <NumberStepper
          testID="child-weight"
          title={t(lang, 'birthWeight')}
          value={cWeight}
          step={0.1}
          min={0.3}
          max={10}
          startFrom={3}
          minusLabel={t(lang, 'qtyLess')}
          plusLabel={t(lang, 'qtyMore')}
          onChange={(val) => {
            setCWeight(val);
            setChildErrors((p) => ({ ...p, cWeight: '' }));
          }}
        />
        <FieldError text={childErrors.cWeight} />
        <NumberStepper
          testID="child-height"
          title={t(lang, 'birthHeight')}
          value={cHeight}
          step={0.5}
          min={20}
          max={80}
          startFrom={50}
          minusLabel={t(lang, 'qtyLess')}
          plusLabel={t(lang, 'qtyMore')}
          onChange={(val) => {
            setCHeight(val);
            setChildErrors((p) => ({ ...p, cHeight: '' }));
          }}
        />
        <FieldError text={childErrors.cHeight} />
        <Text style={fs.label}>{t(lang, 'bloodGroup')}</Text>
        <View style={fs.wrap}>
          {bloodOptions.map((g) => (
            <IconChip
              key={g}
              testID={`child-blood-${g}`}
              icon="blood_group"
              label={bloodLabel(g)}
              on={bloodChoice === g}
              // Optional: tapping the chosen one again clears it
              onPress={() => setCBlood(bloodChoice === g ? '' : g)}
            />
          ))}
        </View>
      </FormCard>

      <CollapsibleSection
        title={t(lang, 'childMoreTitle')}
        subtitle={t(lang, 'childMoreSub')}
        badgeText={`${moreFilled} ${t(lang, 'filledSuffix')}`}
      >
        <LabeledInput label={t(lang, 'pediatrician')} value={cPed} onChangeText={setCPed} />
        <LabeledInput label={t(lang, 'hospitalDetailsLabel')} value={cHosp} onChangeText={setCHosp} voice />
        <LabeledInput label={t(lang, 'medicalHistoryOpt')} value={cHist} onChangeText={setCHist} multiline />
        <TouchableOpacity onPress={() => setCJeEndemic(!cJeEndemic)} style={styles.checkRow}>
          <View style={[styles.checkbox, cJeEndemic && styles.checkboxChecked]}>
            {cJeEndemic ? <Text style={{ color: '#FFF', fontWeight: '800' }}>✓</Text> : null}
          </View>
          <Text style={{ flex: 1, fontSize: 12.5, color: COLORS.ink }}>
            {t(lang, 'jeEndemicDistrict')} {t(lang, 'jeEndemicInclude')}
          </Text>
        </TouchableOpacity>
      </CollapsibleSection>
      {editingChildId ? (
        <PrimaryButton
          label={t(lang, 'deleteChildProfile')}
          tone="danger"
          onPress={deleteChild}
          disabled={savingChild}
          style={{ marginTop: 12 }}
        />
      ) : null}
    </FormModal>
  );
}
