import React from 'react';
import { View } from 'react-native';
import { AvatarPickerSection, MOM_AVATAR_PRESETS } from '../../../components/AvatarMedia';
import {
  CollapsibleSection,
  DialogHeader,
  FormModal,
  InfoNotice,
  LabeledInput,
  PrimaryButton,
  SelectDropdown,
} from '../../../components/CommonUI';
import { INPUT_LIMITS } from '@shared/inputRules';
import { DatePickerField } from '../../../components/DateTimePickers';
import { t, type Language } from '../../../i18n/translations';
import { useActiveMode } from '../../../state/useActiveMode';
import { latestUserDob } from '../../AuthScreen';
import { JOURNEYS } from '../utils';

export function EditProfileModal({
  lang,
  profileModalOpen,
  setProfileModalOpen,
  saveProfile,
  avatarUrl,
  setAvatarUrl,
  fullName,
  setFullName,
  nameError,
  dateOfBirth,
  setDateOfBirth,
  email,
  setEmail,
  activeJourney,
  setActiveJourney,
  handleDeleteAccount,
}: {
  lang: Language;
  profileModalOpen: boolean;
  setProfileModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  saveProfile: () => Promise<void>;
  avatarUrl: string;
  setAvatarUrl: React.Dispatch<React.SetStateAction<string>>;
  fullName: string;
  setFullName: (v: string) => void;
  nameError: string;
  dateOfBirth: string;
  setDateOfBirth: React.Dispatch<React.SetStateAction<string>>;
  email: string;
  setEmail: React.Dispatch<React.SetStateAction<string>>;
  activeJourney: string;
  setActiveJourney: React.Dispatch<React.SetStateAction<string>>;
  handleDeleteAccount: () => void;
}) {
  const mode = useActiveMode();
  return (
    <FormModal
      visible={profileModalOpen}
      onRequestClose={() => setProfileModalOpen(false)}
      header={<DialogHeader title={t(lang, 'editProfile')} subtitle={t(lang, 'fillDetailsSub')} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setProfileModalOpen(false)} style={{ flex: 1 }} />
          <PrimaryButton label={t(lang, 'save')} onPress={saveProfile} style={{ flex: 1 }} />
        </View>
      }
    >
      <AvatarPickerSection
        lang={lang}
        label={t(lang, 'profilePhotoLabel')}
        value={avatarUrl}
        presets={MOM_AVATAR_PRESETS}
        defaultPresetId="preset:mom_hero"
        onChange={setAvatarUrl}
      />
      <LabeledInput
        label={t(lang, 'fullName')}
        value={fullName}
        onChangeText={setFullName}
        error={nameError || undefined}
        maxLength={INPUT_LIMITS.nameMaxLength}
      />
      <DatePickerField
        label={t(lang, 'yourDob')}
        value={dateOfBirth}
        onChange={setDateOfBirth}
        maxDate={latestUserDob()}
        initialFocusDate="1995-01-01"
        yearsBack={70}
        optional
      />
      {/* Email is hidden: nothing uses it yet (no email reminders or sign-in). The saved value is kept. */}
      {/* <LabeledInput label={t(lang, 'emailOptLabel')} value={email} onChangeText={setEmail} keyboardType="email-address" /> */}
      <SelectDropdown
        label={t(lang, 'selectJourney')}
        value={activeJourney}
        options={JOURNEYS.map((j) => ({ value: j, label: t(lang, (`journey_${j}`) as any) }))}
        onChange={setActiveJourney}
      />
      {/* An active pregnancy, IVF or IUI record sets the mode, whatever is picked here */}
      {mode.mode !== 'period' && mode.journey !== activeJourney ? (
        <InfoNotice
          text={t(lang, 'journeyOverrideHint').replace('{mode}', t(lang, (`journey_${mode.journey}`) as any))}
          tone="info"
        />
      ) : null}
      <CollapsibleSection
        title={t(lang, 'advancedAccountTitle')}
        subtitle={t(lang, 'advancedAccountSub')}
      >
        <PrimaryButton
          label={t(lang, 'deleteAccount')}
          tone="danger"
          onPress={handleDeleteAccount}
          style={{ marginBottom: 8 }}
        />
      </CollapsibleSection>
    </FormModal>
  );
}
