import React from 'react';
import { Text } from 'react-native';
import { DialogHeader, FormModal, PrimaryButton } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { styles } from '../styles';

export function DisclaimerModal({
  lang,
  disclaimerOpen,
  setDisclaimerOpen,
  disclaimerText,
}: {
  lang: Language;
  disclaimerOpen: boolean;
  setDisclaimerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  disclaimerText: string;
}) {
  return (
    <FormModal
      visible={disclaimerOpen}
      onRequestClose={() => setDisclaimerOpen(false)}
      header={<DialogHeader title={t(lang, 'medicalDisclaimerTitle')} subtitle={t(lang, 'privacyShortSub')} />}
      footer={<PrimaryButton label={t(lang, 'close')} tone="cancel" onPress={() => setDisclaimerOpen(false)} />}
    >
      <Text style={styles.disclaimerText}>{disclaimerText}</Text>
    </FormModal>
  );
}
