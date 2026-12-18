import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { DialogHeader, FormModal, PrimaryButton } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { styles } from '../styles';

export function TermsConsentModal({
  lang,
  termsOpen,
  setTermsOpen,
  disclaimerText,
  dpdpConsent,
  setDpdpConsent,
  disclaimerAccepted,
  setDisclaimerAccepted,
  handleAcceptTerms,
  acceptLabel,
}: {
  lang: Language;
  termsOpen: boolean;
  setTermsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  disclaimerText: string;
  dpdpConsent: boolean;
  setDpdpConsent: React.Dispatch<React.SetStateAction<boolean>>;
  disclaimerAccepted: boolean;
  setDisclaimerAccepted: React.Dispatch<React.SetStateAction<boolean>>;
  handleAcceptTerms: () => void;
  /** Accept button text; defaults to the OTP flow's "Accept & Send OTP". */
  acceptLabel?: string;
}) {
  return (
    <FormModal
      visible={termsOpen}
      onRequestClose={() => setTermsOpen(false)}
      header={
        <DialogHeader
          title={t(lang, 'medicalDisclaimerTitle')}
          subtitle={t(lang, 'dpdpShortSub')}
        />
      }
      footer={
        <View style={styles.termsChecks}>
          {!dpdpConsent || !disclaimerAccepted ? (
            <Text style={styles.termsHint}>{t(lang, 'scrollToAcceptTerms')}</Text>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
            <PrimaryButton
              label={t(lang, 'cancel')}
              tone="cancel"
              onPress={() => setTermsOpen(false)}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label={acceptLabel ?? t(lang, 'acceptAndSendOtp')}
              onPress={handleAcceptTerms}
              disabled={!dpdpConsent || !disclaimerAccepted}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      }
    >
      <Text style={styles.disclaimerBody}>{disclaimerText}</Text>
      <View style={styles.termsEndChecks}>
        <TouchableOpacity onPress={() => setDpdpConsent(!dpdpConsent)} style={styles.checkRow}>
          <View style={[styles.checkbox, dpdpConsent && styles.checkboxChecked]}>
            {dpdpConsent ? <Text style={styles.checkMark}>✓</Text> : null}
          </View>
          <Text style={styles.checkText}>{t(lang, 'dpdpConsentLabel')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setDisclaimerAccepted(!disclaimerAccepted)} style={styles.checkRow}>
          <View style={[styles.checkbox, disclaimerAccepted && styles.checkboxChecked]}>
            {disclaimerAccepted ? <Text style={styles.checkMark}>✓</Text> : null}
          </View>
          <Text style={styles.checkText}>{t(lang, 'disclaimerAcceptLabel')}</Text>
        </TouchableOpacity>
      </View>
    </FormModal>
  );
}
