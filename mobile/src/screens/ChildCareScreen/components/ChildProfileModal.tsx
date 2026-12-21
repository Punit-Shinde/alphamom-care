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
  SelectDropdown,
} from '../../../components/CommonUI';
import { DatePickerField } from '../../../components/DateTimePickers';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import { CHILD_NAME_MAX, type ChildProfileForm } from '../hooks/useChildProfileForm';
import { styles } from '../styles';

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
      <DatePickerField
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
      <SelectDropdown
        label={t(lang, 'gender')}
        value={cGender}
        options={[
          { value: 'female', label: t(lang, 'genderFemale') },
          { value: 'male', label: t(lang, 'genderMale') },
          { value: 'other', label: t(lang, 'genderOther') },
        ]}
        onChange={(v) => setCGender(v as 'female' | 'male' | 'other')}
      />
      <CollapsibleSection
        title={t(lang, 'advBirthDetails')}
        subtitle={t(lang, 'advBirthDetailsSub')}
        badgeText={`${[cWeight, cHeight, cBlood, cPed, cHosp, cHist].filter((x) => x.trim()).length + (cJeEndemic ? 1 : 0)} ${t(lang, 'filledSuffix')}`}
      >
        <LabeledInput
          label={t(lang, 'birthWeight')}
          value={cWeight}
          error={childErrors.cWeight}
          onChangeText={(val) => {
            setCWeight(val);
            setChildErrors((p) => ({ ...p, cWeight: '' }));
          }}
          keyboardType="decimal-pad"
          placeholder={t(lang, 'phWeightKg')}
        />
        <LabeledInput
          label={t(lang, 'birthHeight')}
          value={cHeight}
          error={childErrors.cHeight}
          onChangeText={(val) => {
            setCHeight(val);
            setChildErrors((p) => ({ ...p, cHeight: '' }));
          }}
          keyboardType="decimal-pad"
          placeholder={t(lang, 'phHeightCm')}
        />
        <LabeledInput label={t(lang, 'bloodGroup')} value={cBlood} onChangeText={setCBlood} />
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
