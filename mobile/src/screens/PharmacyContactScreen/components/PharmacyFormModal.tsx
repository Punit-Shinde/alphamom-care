import React from 'react';
import { View } from 'react-native';
import { isValidEmail, isValidPhone } from '@shared/inputRules';
import { DialogHeader, FormModal, LabeledInput, PrimaryButton } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { savePharmacy, type PharmacyInfo } from '../../../preferences/pharmacyPrefs';
import { field, useFields } from '../../../stores/useFields';

type Errs = { name?: string; phone?: string; whatsapp?: string; email?: string };

/**
 * Add / Edit her pharmacy: name and phone are needed (so Call works), WhatsApp, email and
 * address are optional. Saved on this phone. The screen remounts it on each open.
 */
export function PharmacyFormModal({
  lang,
  visible,
  editing,
  onClose,
}: {
  lang: Language;
  visible: boolean;
  /** The saved pharmacy when editing; null when adding */
  editing: PharmacyInfo | null;
  onClose: () => void;
}) {
  const p = editing || ({} as Partial<PharmacyInfo>);
  const [f, set] = useFields(() => ({
    name: field<string>(p.name || ''),
    phone: field<string>(p.phone || ''),
    whatsapp: field<string>(p.whatsapp || ''),
    email: field<string>(p.email || ''),
    address: field<string>(p.address || ''),
    errs: field<Errs>({}),
  }));

  const change = (key: 'name' | 'phone' | 'whatsapp' | 'email' | 'address') => (v: string) => {
    set[key](v);
    if (key !== 'address') set.errs((e) => ({ ...e, [key]: undefined }));
  };

  const save = async () => {
    const errs: Errs = {
      name: f.name.trim() ? undefined : t(lang, 'pharmacyNameRequired'),
      phone: !f.phone.trim()
        ? t(lang, 'pharmacyPhoneRequired')
        : isValidPhone(f.phone.trim())
          ? undefined
          : t(lang, 'inputPhoneInvalid'),
      whatsapp: f.whatsapp.trim() && !isValidPhone(f.whatsapp.trim()) ? t(lang, 'inputPhoneInvalid') : undefined,
      email: f.email.trim() && !isValidEmail(f.email.trim()) ? t(lang, 'inputEmailInvalid') : undefined,
    };
    set.errs(errs);
    if (errs.name || errs.phone || errs.whatsapp || errs.email) return;
    await savePharmacy({
      name: f.name.trim(),
      phone: f.phone.trim(),
      whatsapp: f.whatsapp.trim(),
      email: f.email.trim(),
      address: f.address.trim(),
    });
    onClose();
  };

  return (
    <FormModal
      visible={visible}
      onRequestClose={onClose}
      header={
        <DialogHeader
          title={editing ? t(lang, 'pharmacyFormEditTitle') : t(lang, 'pharmacyFormAddTitle')}
          subtitle={t(lang, 'pharmacyFormSub')}
        />
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={onClose} style={{ flex: 1 }} />
          <PrimaryButton label={t(lang, 'save')} onPress={save} style={{ flex: 1 }} />
        </View>
      }
    >
      <LabeledInput
        testID="pharmacy-name"
        label={`${t(lang, 'pharmacyNameLabel')} *`}
        value={f.name}
        onChangeText={change('name')}
        error={f.errs.name}
      />
      <LabeledInput
        testID="pharmacy-phone"
        label={`${t(lang, 'pharmacyPhoneLabel')} *`}
        value={f.phone}
        onChangeText={change('phone')}
        error={f.errs.phone}
        keyboardType="phone-pad"
      />
      <LabeledInput
        testID="pharmacy-whatsapp"
        label={t(lang, 'pharmacyWhatsappLabel')}
        value={f.whatsapp}
        onChangeText={change('whatsapp')}
        error={f.errs.whatsapp}
        keyboardType="phone-pad"
      />
      <LabeledInput
        testID="pharmacy-email"
        label={t(lang, 'emailLabel')}
        value={f.email}
        onChangeText={change('email')}
        error={f.errs.email}
        keyboardType="email-address"
        autoCapitalize="none"
      />
      <LabeledInput
        testID="pharmacy-address"
        label={t(lang, 'addressLabel')}
        value={f.address}
        onChangeText={change('address')}
        multiline
        voice={false}
      />
    </FormModal>
  );
}
