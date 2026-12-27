import { useFields, field } from '../../../stores/useFields';
import React from 'react';
import { View } from 'react-native';
import { TextInput as PaperTextInput } from 'react-native-paper';
import { apiRequest } from '../../../api/client';
import { AppIcon, DialogHeader, FormModal, InfoNotice, LabeledInput, PrimaryButton } from '../../../components/CommonUI';
import { ChipGroup, FormCard } from '../../../components/FormKit';
import { t, type Language } from '../../../i18n/translations';
import type { AppIconName } from '../../../utils/appIcons';
import { isValidEmail, isValidPhone } from '@shared/inputRules';
import { SPECIALTIES, specialtyChoice } from './specialties';

/** The field's icon at the start of the box, next to its label. */
const lead = (name: AppIconName) => ({
  left: <PaperTextInput.Icon icon={({ size }) => <AppIcon name={name} size={size} />} />,
});

/**
 * Add / Edit Doctor: three cards (who, how to reach, clinic). Specialty is one tap, with "Other"
 * for a typed one; the contact fields stay text, each with its icon.
 */
export function DoctorFormModal({
  lang,
  visible,
  editingDoc,
  onClose,
  onSaved,
}: {
  lang: Language;
  visible: boolean;
  editingDoc: any | null;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  // Filled once from the doctor being edited; the screen remounts the form on each open
  const d = editingDoc || {};
  const [{ doctorName, specialty }, { doctorName: setDoctorName, specialty: setSpecialty }] = useFields(() => ({
    doctorName: field<string>(d.doctorName || ''),
    specialty: field<string>(d.specialty || ''),
  }));
  // A saved specialty that is not one of the chips opens the typed box with it
  const [{ specTyped, clinicOrHospital, phone, whatsapp, email, address, notes, err }, {
    specTyped: setSpecTyped,
    clinicOrHospital: setClinicOrHospital,
    phone: setPhone,
    whatsapp: setWhatsapp,
    email: setEmail,
    address: setAddress,
    notes: setNotes,
    err: setErr,
  }] = useFields(() => ({
    specTyped: specialtyChoice(d.specialty || '') === 'Other',
    clinicOrHospital: field<string>(d.clinicOrHospital || ''),
    phone: field<string>(d.phone || ''),
    whatsapp: field<string>(d.whatsapp || ''),
    email: field<string>(d.email || ''),
    address: field<string>(d.address || ''),
    notes: field<string>(d.notes || ''),
    err: '',
  }));
  const [{ fieldErrs }, { fieldErrs: setFieldErrs }] = useFields(() => ({ fieldErrs: field<{ phone?: string; whatsapp?: string; email?: string }>({}) }));

  const chosen = specTyped ? 'Other' : specialtyChoice(specialty);

  const pickSpecialty = (v: string) => {
    if (v === 'Other') {
      setSpecTyped(true);
      if (!specTyped) setSpecialty('');
      return;
    }
    setSpecTyped(false);
    // Tapping the chosen one again clears it (it is optional)
    setSpecialty(chosen === v ? '' : v);
  };

  const saveDoctor = async () => {
    if (!doctorName.trim()) {
      setErr(t(lang, 'errDoctorNameRequired'));
      return;
    }
    // Same rules as the save (checkDoctorContact), shown under each field
    const errs = {
      phone: phone.trim() && !isValidPhone(phone.trim()) ? t(lang, 'inputPhoneInvalid') : undefined,
      whatsapp: whatsapp.trim() && !isValidPhone(whatsapp.trim()) ? t(lang, 'inputPhoneInvalid') : undefined,
      email: email.trim() && !isValidEmail(email.trim()) ? t(lang, 'inputEmailInvalid') : undefined,
    };
    setFieldErrs(errs);
    if (errs.phone || errs.whatsapp || errs.email) {
      setErr('');
      return;
    }
    setErr('');
    try {
      const body = {
        doctorName: doctorName.trim(),
        specialty: specialty.trim(),
        clinicOrHospital: clinicOrHospital.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim(),
        email: email.trim(),
        address: address.trim(),
        notes: notes.trim(),
      };
      if (editingDoc?.id) {
        await apiRequest(`/doctors/${editingDoc.id}`, { method: 'PUT', body });
      } else {
        await apiRequest('/doctors', { method: 'POST', body });
      }
      onClose();
      await onSaved();
    } catch (e: any) {
      setErr(e?.message || t(lang, 'errSaveDoctor'));
    }
  };

  return (
    <FormModal
      visible={visible}
      onRequestClose={onClose}
      header={
        <DialogHeader
          title={editingDoc ? t(lang, 'editDoctorBtn') : t(lang, 'addDoctorBtn')}
          subtitle={t(lang, 'doctorContactsSub')}
        />
      }
      footer={
        <View>
          {/* Next to Save, so a refused save is never silent while the form is scrolled */}
          {err ? <InfoNotice text={err} tone="error" /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={onClose} style={{ flex: 1 }} />
            <PrimaryButton label={t(lang, 'save')} onPress={saveDoctor} style={{ flex: 1 }} />
          </View>
        </View>
      }
    >
      <FormCard step={1} title={t(lang, 'docCardWho')} subtitle={t(lang, 'docCardWhoHintLine')}>
        <LabeledInput
          {...lead('doctor')}
          label={`${t(lang, 'doctorName')} *`}
          value={doctorName}
          onChangeText={setDoctorName}
          placeholder={t(lang, 'phDoctorSurname')}
        />
        <ChipGroup
          label={t(lang, 'docSpecLabel')}
          testIDPrefix="doc-spec"
          value={chosen}
          options={SPECIALTIES.map((s) => ({ value: s.value, label: t(lang, s.key), icon: s.icon }))}
          onChange={pickSpecialty}
        />
        {specTyped ? (
          <LabeledInput label={t(lang, 'docSpecTyped')} value={specialty} onChangeText={setSpecialty} placeholder={t(lang, 'doctorSpecialtyLabel')} />
        ) : null}
      </FormCard>

      <FormCard step={2} title={t(lang, 'docCardReach')} subtitle={t(lang, 'docCardReachHintLine')}>
        <LabeledInput
          {...lead('phone')}
          label={t(lang, 'phoneNumberLabel')}
          value={phone}
          onChangeText={(v) => {
            setPhone(v);
            setFieldErrs((p) => ({ ...p, phone: undefined }));
          }}
          error={fieldErrs.phone}
          keyboardType="phone-pad"
        />
        <LabeledInput
          {...lead('phone')}
          label="WhatsApp"
          value={whatsapp}
          onChangeText={(v) => {
            setWhatsapp(v);
            setFieldErrs((p) => ({ ...p, whatsapp: undefined }));
          }}
          error={fieldErrs.whatsapp}
          keyboardType="phone-pad"
        />
        <LabeledInput
          {...lead('email')}
          label={t(lang, 'emailLabel')}
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            setFieldErrs((p) => ({ ...p, email: undefined }));
          }}
          error={fieldErrs.email}
          keyboardType="email-address"
        />
      </FormCard>

      <FormCard step={3} title={t(lang, 'docCardPlace')} subtitle={t(lang, 'docCardPlaceHintLine')}>
        <LabeledInput {...lead('clinic')} label={t(lang, 'clinicName')} value={clinicOrHospital} onChangeText={setClinicOrHospital} />
        <LabeledInput {...lead('address')} label={t(lang, 'addressLabel')} value={address} onChangeText={setAddress} multiline />
        <LabeledInput label={t(lang, 'notes')} value={notes} onChangeText={setNotes} multiline />
      </FormCard>
    </FormModal>
  );
}
