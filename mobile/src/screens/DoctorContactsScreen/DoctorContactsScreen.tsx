import React, { useCallback, useEffect, useState } from 'react';
import {
  BackHandler,
  Image,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../../api/client';
import {
  Card,
  ConfirmDialog,
  DialogHeader,
  EmptyState,
  FormModal,
  ILLUSTRATIONS,
  InfoNotice,
  LabeledInput,
  PrimaryButton,
  SubPageHeader,
} from '../../components/CommonUI';
import { t, type Language } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, NAV_CLEARANCE, PALETTE, RADII } from '../../theme';
import { showAppAlert } from '../../components/CommonUI';
import { isValidEmail, isValidPhone } from '@shared/inputRules';

export function DoctorContactsScreen({
  lang,
  parentBreadcrumb,
  onBack,
}: {
  lang: Language;
  parentBreadcrumb?: string;
  onBack: () => void;
}) {
  const [doctors, setDoctors] = useState<any[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<any | null>(null);
  const [doctorName, setDoctorName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [clinicOrHospital, setClinicOrHospital] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');
  const [fieldErrs, setFieldErrs] = useState<{ phone?: string; whatsapp?: string; email?: string }>({});
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const loadDoctors = useCallback(async () => {
    try {
      const res = await apiRequest<{ doctors: any[] }>('/doctors');
      setDoctors(res.doctors || []);
    } catch {
      // handled cleanly
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<{ doctors: any[] }>('/doctors')
      .then((res) => {
        if (active) setDoctors(res.doctors || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const openAdd = () => {
    setEditingDoc(null);
    setDoctorName('');
    setSpecialty('');
    setClinicOrHospital('');
    setPhone('');
    setWhatsapp('');
    setEmail('');
    setAddress('');
    setNotes('');
    setErr('');
    setFieldErrs({});
    setModalOpen(true);
  };

  const openEdit = (d: any) => {
    setEditingDoc(d);
    setDoctorName(d.doctorName || '');
    setSpecialty(d.specialty || '');
    setClinicOrHospital(d.clinicOrHospital || '');
    setPhone(d.phone || '');
    setWhatsapp(d.whatsapp || '');
    setEmail(d.email || '');
    setAddress(d.address || '');
    setNotes(d.notes || '');
    setErr('');
    setFieldErrs({});
    setModalOpen(true);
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
      setModalOpen(false);
      await loadDoctors();
    } catch (e: any) {
      setErr(e?.message || t(lang, 'errSaveDoctor'));
    }
  };

  const callDoc = async (num: string, name: string) => {
    try {
      await Linking.openURL(`tel:${num}`);
    } catch {
      showAppAlert({ title: name, message: num });
    }
  };

  const whatsappDoc = async (num: string, name: string) => {
    const clean = num.replace(/\D/g, '');
    const waNum = clean.length === 10 ? `91${clean}` : clean;
    try {
      await Linking.openURL(`https://wa.me/${waNum}`);
    } catch {
      showAppAlert({ title: name, message: num });
    }
  };

  const openMaps = async (addr: string, name: string) => {
    const q = encodeURIComponent(`${name}, ${addr}`);
    const url = Platform.OS === 'android' ? `geo:0,0?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`;
    try {
      await Linking.openURL(url);
    } catch {
      showAppAlert({ title: name, message: addr });
    }
  };

  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: parentBreadcrumb || t(lang, 'tab_home'), onPress: onBack },
          { label: t(lang, 'doctorsClinicsTitle') },
        ]}
        left={<Image source={ILLUSTRATIONS.doctorAvatar} style={styles.headerIllus} resizeMode="cover" />}
        title={t(lang, 'doctorsClinicsTitle')}
        subtitle={t(lang, 'doctorContactsSub')}
        fullWidthAction={{
          label: `+ ${t(lang, 'addDoctorBtn')}`,
          onPress: openAdd,
        }}
      />

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        {doctors.length === 0 ? (
          <Card>
            <EmptyState imageSource={ILLUSTRATIONS.doctorAvatar} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          doctors.map((d) => (
            <View key={d.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.docName}>Dr. {d.doctorName}</Text>
                  {d.specialty ? <Text style={styles.meta}>{d.specialty}</Text> : null}
                  {d.clinicOrHospital ? <Text style={styles.meta}>{d.clinicOrHospital}</Text> : null}
                </View>
                <TouchableOpacity onPress={() => openEdit(d)} style={styles.iconBtn}>
                  <Ionicons name="create-outline" size={18} color={COLORS.deepTeal} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setDeleteId(d.id)} style={[styles.iconBtn, { backgroundColor: PALETTE.error.lighter }]}>
                  <Ionicons name="trash-outline" size={18} color={PALETTE.error.darker} />
                </TouchableOpacity>
              </View>

              {d.email ? (
                <TouchableOpacity
                  onPress={() => Linking.openURL(`mailto:${d.email}`).catch(() => showAppAlert({ title: d.doctorName, message: d.email }))}
                  accessibilityRole="link"
                  style={styles.emailRow}
                >
                  <Ionicons name="mail-outline" size={14} color={COLORS.deepTeal} />
                  <Text style={styles.emailTxt}>{d.email}</Text>
                </TouchableOpacity>
              ) : null}
              {d.address ? <Text style={[styles.meta, { marginTop: 4 }]}>{d.address}</Text> : null}
              {d.notes ? <Text style={[styles.notesTxt]}>{d.notes}</Text> : null}

              <View style={styles.actionRow}>
                {d.phone ? (
                  <TouchableOpacity onPress={() => callDoc(d.phone, d.doctorName)} style={[styles.actBtn, { backgroundColor: COLORS.deepTeal }]}>
                    <Ionicons name="call" size={14} color="#FFFFFF" />
                    <Text style={[styles.actTxt, { color: '#FFFFFF' }]}>{t(lang, 'callShort')}</Text>
                  </TouchableOpacity>
                ) : null}
                {(d.whatsapp || d.phone) ? (
                  <TouchableOpacity
                    onPress={() => whatsappDoc(d.whatsapp || d.phone, d.doctorName)}
                    style={[styles.actBtn, { backgroundColor: '#E7F8EE' }]}
                  >
                    <Ionicons name="logo-whatsapp" size={14} color="#168A42" />
                    <Text style={[styles.actTxt, { color: '#168A42' }]}>{t(lang, 'whatsappBtn')}</Text>
                  </TouchableOpacity>
                ) : null}
                {d.address ? (
                  <TouchableOpacity
                    onPress={() => openMaps(d.address, d.clinicOrHospital || d.doctorName)}
                    style={[styles.actBtn, { backgroundColor: COLORS.softAqua }]}
                  >
                    <Ionicons name="location-outline" size={14} color={COLORS.deepTeal} />
                    <Text style={[styles.actTxt, { color: COLORS.deepTeal }]}>{t(lang, 'openMapsBtn')}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <FormModal
        visible={modalOpen}
        onRequestClose={() => setModalOpen(false)}
        header={
          <DialogHeader
            title={editingDoc ? t(lang, 'editDoctorBtn') : t(lang, 'addDoctorBtn')}
            subtitle={t(lang, 'doctorContactsSub')}
          />
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setModalOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton label={t(lang, 'save')} onPress={saveDoctor} style={{ flex: 1 }} />
          </View>
        }
      >
        {err ? <InfoNotice text={err} tone="error" /> : null}
        <LabeledInput label={`${t(lang, 'doctorName')} *`} value={doctorName} onChangeText={setDoctorName} placeholder={t(lang, 'phDoctorSurname')} />
        <LabeledInput label={t(lang, 'doctorSpecialtyLabel')} value={specialty} onChangeText={setSpecialty} />
        <LabeledInput label={t(lang, 'clinicName')} value={clinicOrHospital} onChangeText={setClinicOrHospital} />
        <LabeledInput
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
          label={t(lang, 'emailLabel')}
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            setFieldErrs((p) => ({ ...p, email: undefined }));
          }}
          error={fieldErrs.email}
          keyboardType="email-address"
        />
        <LabeledInput label={t(lang, 'addressLabel')} value={address} onChangeText={setAddress} multiline />
        <LabeledInput label={t(lang, 'notes')} value={notes} onChangeText={setNotes} multiline />
      </FormModal>

      <ConfirmDialog
        visible={Boolean(deleteId)}
        title={t(lang, 'confirmDelete')}
        message={t(lang, 'confirmDeleteDoctor').replace(
          '{name}',
          doctors.find((d) => d.id === deleteId)?.doctorName || ''
        )}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteId(null)}
        onConfirm={async () => {
          if (!deleteId) return;
          await apiRequest(`/doctors/${deleteId}`, { method: 'DELETE' });
          setDeleteId(null);
          await loadDoctors();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  emailRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, alignSelf: 'flex-start' },
  emailTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12.5, color: COLORS.deepTeal, textDecorationLine: 'underline' },
  headerIllus: { width: 44, height: 44, borderRadius: 12, backgroundColor: COLORS.softAqua },
  scrollBody: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: NAV_CLEARANCE },
  card: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    padding: 14,
    marginBottom: 10,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  docName: { fontFamily: FONT_FAMILY.extraBold, fontSize: 15.5, color: COLORS.ink },
  meta: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: PALETTE.grey[700], marginTop: 2 },
  notesTxt: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: COLORS.ink, marginTop: 6 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.softAqua,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  actBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.sm,
  },
  actTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5 },
});
