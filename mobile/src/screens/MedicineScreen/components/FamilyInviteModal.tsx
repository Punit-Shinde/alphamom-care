import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { DialogHeader, FormModal, InfoNotice, LabeledInput, PrimaryButton } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import type { FamilyInviteController } from '../hooks/useFamilyInvite';
import { styles } from '../styles';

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
      <LabeledInput label={t(lang, 'familyMobile')} value={famMobile} onChangeText={setFamMobile} keyboardType="phone-pad" placeholder="9876543210" />
      <LabeledInput label={t(lang, 'familyMemberName')} value={famName} onChangeText={setFamName} />
      <LabeledInput label={t(lang, 'relationship')} value={famRel} onChangeText={setFamRel} />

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
    </FormModal>
  );
}
