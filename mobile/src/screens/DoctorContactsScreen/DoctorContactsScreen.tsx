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
import { Card, ConfirmDialog, EmptyState, ILLUSTRATIONS, showAppAlert, SubPageHeader } from '../../components/CommonUI';
import { t, type Language } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, NAV_CLEARANCE, PALETTE, RADII } from '../../theme';
import { DoctorFormModal } from './components/DoctorFormModal';
import { specialtyLabel } from './components/specialties';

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

  // A new key on each open starts the form fresh from the doctor being edited (or empty)
  const [formKey, setFormKey] = useState(0);
  const openAdd = () => {
    setEditingDoc(null);
    setFormKey((k) => k + 1);
    setModalOpen(true);
  };

  const openEdit = (d: any) => {
    setEditingDoc(d);
    setFormKey((k) => k + 1);
    setModalOpen(true);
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
                  {d.specialty ? <Text style={styles.meta}>{specialtyLabel(lang, d.specialty)}</Text> : null}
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

      <DoctorFormModal
        key={formKey}
        lang={lang}
        visible={modalOpen}
        editingDoc={editingDoc}
        onClose={() => setModalOpen(false)}
        onSaved={loadDoctors}
      />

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
