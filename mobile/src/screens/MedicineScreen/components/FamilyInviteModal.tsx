import { useFields } from '../../../stores/useFields';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { DialogHeader, FormModal, InfoNotice, LabeledInput, PrimaryButton } from '../../../components/CommonUI';
import { FormCard, IconChip, formStyles as fs } from '../../../components/FormKit';
import { t, type Language } from '../../../i18n/translations';
import type { AppIconName } from '../../../utils/appIcons';
import type { FamilyInviteController } from '../hooks/useFamilyInvite';
import { styles } from '../styles';

/** Relations offered as one tap. The English value is what is saved (as Alphi saves it too). */
const RELATIONS: { value: string; key: 'relHusband' | 'relMother' | 'relFather' | 'relMotherInLaw' | 'relSister' | 'relBrother'; icon: AppIconName }[] = [
  { value: 'Husband', key: 'relHusband', icon: 'gender_male' },
  { value: 'Mother', key: 'relMother', icon: 'person_mother' },
  { value: 'Father', key: 'relFather', icon: 'gender_male' },
  { value: 'Mother-in-law', key: 'relMotherInLaw', icon: 'person_mother' },
  { value: 'Sister', key: 'relSister', icon: 'gender_female' },
  { value: 'Brother', key: 'relBrother', icon: 'gender_male' },
];

export function FamilyInviteModal({ lang, family }: { lang: Language; family: FamilyInviteController }) {
  const {
    inviteModalOpen,
    setInviteModalOpen,
    inviteError,
    famMobile,
    setFamMobile,
    famName,
    setFamName,
    famRel,
    setFamRel,
    famConsent,
    setFamConsent,
    famShareNames,
    setFamShareNames,
    inviteFamily,
  } = family;

  // "Other" stays chosen while she types, even if the text is empty for a moment
  const [{ otherMode, seenOpen }, { otherMode: setOtherMode, seenOpen: setSeenOpen }] = useFields(() => ({ otherMode: false, seenOpen: inviteModalOpen }));
  if (seenOpen !== inviteModalOpen) {
    setSeenOpen(inviteModalOpen);
    if (inviteModalOpen) setOtherMode(false);
  }
  const known = RELATIONS.some((r) => r.value === famRel);
  const showOther = otherMode || (Boolean(famRel) && !known);

  return (
    <FormModal
      visible={inviteModalOpen}
      onRequestClose={() => setInviteModalOpen(false)}
      header={
        <DialogHeader
          title={t(lang, 'inviteFamilyMember')}
          subtitle={t(lang, 'familyShortSub')}
        />
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton
            label={t(lang, 'cancel')}
            tone="cancel"
            onPress={() => setInviteModalOpen(false)}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            label={t(lang, 'inviteBtn')}
            onPress={inviteFamily}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      {inviteError ? <InfoNotice text={inviteError} tone="error" /> : null}
      <FormCard step={1} title={t(lang, 'fmInviteWhoQ')} subtitle={t(lang, 'fmInviteWhoQHintLine')}>
        <LabeledInput label={t(lang, 'familyMobile')} value={famMobile} onChangeText={setFamMobile} keyboardType="phone-pad" placeholder="9876543210" />
        <LabeledInput label={t(lang, 'familyMemberName')} value={famName} onChangeText={setFamName} />
        <Text style={fs.label}>{t(lang, 'fmRelationQ')}</Text>
        <View style={fs.wrap}>
          {RELATIONS.map((r) => (
            <IconChip
              key={r.value}
              testID={`family-rel-${r.value}`}
              icon={r.icon}
              label={t(lang, r.key)}
              on={!showOther && famRel === r.value}
              onPress={() => {
                setOtherMode(false);
                setFamRel(r.value);
              }}
            />
          ))}
          <IconChip
            testID="family-rel-other"
            icon="family"
            label={t(lang, 'fmRelOther')}
            on={showOther}
            onPress={() => {
              if (showOther) return;
              setOtherMode(true);
              setFamRel('');
            }}
          />
        </View>
        {showOther ? (
          <LabeledInput label={t(lang, 'fmRelOtherLabel')} value={famRel} onChangeText={setFamRel} />
        ) : null}
      </FormCard>

      <FormCard step={2} title={t(lang, 'fmInviteShareQ')} subtitle={t(lang, 'fmInviteShareQHintLine')}>
        <TouchableOpacity onPress={() => setFamConsent(!famConsent)} style={styles.checkRow}>
          <View style={[styles.checkbox, famConsent && styles.checkboxChecked]}>
            {famConsent ? <Text style={{ color: '#FFF', fontWeight: '800' }}>✓</Text> : null}
          </View>
          <Text style={styles.checkText}>{t(lang, 'patientConsentShare')}</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setFamShareNames(!famShareNames)} style={styles.checkRow}>
          <View style={[styles.checkbox, famShareNames && styles.checkboxChecked]}>
            {famShareNames ? <Text style={{ color: '#FFF', fontWeight: '800' }}>✓</Text> : null}
          </View>
          <Text style={styles.checkText}>{t(lang, 'includeMedNamesOpt')}</Text>
        </TouchableOpacity>
      </FormCard>
    </FormModal>
  );
}
