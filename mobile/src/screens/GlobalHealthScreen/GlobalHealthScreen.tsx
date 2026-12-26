import { useFields, field } from '../../stores/useFields';
import { RequestState } from '../../components/RequestState';
import { useList, healthList } from '../../stores/lists';
import React, { useEffect } from 'react';
import { BackHandler, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { apiRequest } from '../../api/client';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  ILLUSTRATIONS,
  SubPageHeader,
  FadeInView,
} from '../../components/CommonUI';
import { t, type Language } from '../../i18n/translations';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { getTodayIstDate } from '@shared/dateUtils';
import { checkVitals, InputError } from '@shared/inputRules';
import { COLORS, FONT_FAMILY, NAV_CLEARANCE, PALETTE, RADII } from '../../theme';
import { lastVitals, VitalsFormModal } from './components/VitalsFormModal';

export function GlobalHealthScreen({
  lang,
  parentBreadcrumb,
  onBack,
}: {
  lang: Language;
  parentBreadcrumb?: string;
  onBack: () => void;
}) {
  const { formatDate } = useDateTimePrefs();
  const { rows: records, ready, status, reload: loadRecords } = useList(healthList);
  const [{ modalOpen, date, weightKg, bloodPressure, bloodSugar, notes, err }, {
    modalOpen: setModalOpen,
    date: setDate,
    weightKg: setWeightKg,
    bloodPressure: setBloodPressure,
    bloodSugar: setBloodSugar,
    notes: setNotes,
    err: setErr,
  }] = useFields(() => ({
    modalOpen: false,
    date: getTodayIstDate(),
    weightKg: '',
    bloodPressure: '',
    bloodSugar: '',
    notes: '',
    err: '',
  }));
  const [{ fieldErrs }, { fieldErrs: setFieldErrs }] = useFields(() => ({
    fieldErrs: field<{ weightKg?: string; bloodPressure?: string; bloodSugar?: string }>({}),
  }));
  // The record being edited; null when adding a new one
  const [{ editingId, deleteId }, { editingId: setEditingId, deleteId: setDeleteId }] = useFields(() => ({ editingId: field<string | null>(null), deleteId: field<string | null>(null) }));
  const deleteTarget = records.find((r) => r.id === deleteId);

  /** Opens the form empty (new record) or filled from a record (edit). */
  const openForm = (r?: any) => {
    setEditingId(r?.id ?? null);
    setDate(r?.date || getTodayIstDate());
    setWeightKg(r?.weightKg ? String(r.weightKg) : '');
    setBloodPressure(r?.bloodPressure ? String(r.bloodPressure) : '');
    setBloodSugar(r?.bloodSugar ? String(r.bloodSugar) : '');
    setNotes(r?.notes || '');
    setErr('');
    setFieldErrs({});
    setModalOpen(true);
  };

  /** Each value on its own (the same rules the save uses), so every wrong field shows its message. */
  const fieldError = (field: 'weightKg' | 'bloodPressure' | 'bloodSugar', value: string) => {
    if (!value.trim()) return undefined;
    try {
      checkVitals({ [field]: value });
      return undefined;
    } catch (e) {
      return e instanceof InputError ? t(lang, e.code) : undefined;
    }
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);


  const saveRecord = async () => {
    if (!weightKg.trim() && !bloodPressure.trim() && !bloodSugar.trim() && !notes.trim()) {
      setErr(t(lang, 'errHealthAtLeastOne'));
      return;
    }
    const errs = {
      weightKg: fieldError('weightKg', weightKg),
      bloodPressure: fieldError('bloodPressure', bloodPressure),
      bloodSugar: fieldError('bloodSugar', bloodSugar),
    };
    setFieldErrs(errs);
    if (errs.weightKg || errs.bloodPressure || errs.bloodSugar) {
      setErr('');
      return;
    }
    setErr('');
    try {
      await apiRequest(editingId ? `/health-records/${editingId}` : '/health-records', {
        method: editingId ? 'PUT' : 'POST',
        body: {
          date: date || getTodayIstDate(),
          weightKg: weightKg.trim(),
          bloodPressure: bloodPressure.trim(),
          bloodSugar: bloodSugar.trim(),
          notes: notes.trim(),
        },
      });
      setWeightKg('');
      setBloodPressure('');
      setBloodSugar('');
      setNotes('');
      setEditingId(null);
      setModalOpen(false);
      await loadRecords();
    } catch (e: any) {
      setErr(e?.message || t(lang, 'errSaveHealth'));
    }
  };

  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: parentBreadcrumb || t(lang, 'tab_home'), onPress: onBack },
          { label: t(lang, 'globalHealthTitle') },
        ]}
        left={<Image source={ILLUSTRATIONS.motherHealth} style={styles.headerIllus} resizeMode="cover" />}
        title={t(lang, 'globalHealthTitle')}
        subtitle={t(lang, 'globalHealthSub')}
        fullWidthAction={{
          label: `+ ${t(lang, 'addHealthRecordBtn')}`,
          // A cancelled entry does not come back: the form opens empty
          onPress: () => openForm(),
        }}
      />
      <RequestState status={status} retry={loadRecords} />
      {ready && <FadeInView style={{ flex: 1 }}><ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        {records.length === 0 ? (
          <Card>
            <EmptyState imageSource={ILLUSTRATIONS.motherHealth} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          records.map((r) => (
            <View key={r.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.bold}>{formatDate(r.date)}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity onPress={() => openForm(r)} style={styles.editBtn}>
                    <Text style={styles.editTxt}>{t(lang, 'edit')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setDeleteId(r.id)} style={styles.delBtn}>
                    <Text style={styles.delTxt}>{t(lang, 'delete')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <Text style={styles.muted}>
                {t(lang, 'weightKgLabel')}: {r.weightKg || '—'} • {t(lang, 'vitalsBpLabel')}:{' '}
                {r.bloodPressure || '—'} • {t(lang, 'bloodSugarLabel')}: {r.bloodSugar || '—'}
              </Text>
              {r.notes ? <Text style={styles.notesTxt}>{r.notes}</Text> : null}
            </View>
          ))
        )}
      </ScrollView></FadeInView>}

      <VitalsFormModal
        lang={lang}
        visible={modalOpen}
        editing={Boolean(editingId)}
        f={{
          date,
          setDate,
          weightKg,
          setWeightKg: (v) => {
            setWeightKg(v);
            setFieldErrs((p) => ({ ...p, weightKg: undefined }));
          },
          bloodPressure,
          setBloodPressure: (v) => {
            setBloodPressure(v);
            setFieldErrs((p) => ({ ...p, bloodPressure: undefined }));
          },
          bloodSugar,
          setBloodSugar: (v) => {
            setBloodSugar(v);
            setFieldErrs((p) => ({ ...p, bloodSugar: undefined }));
          },
          notes,
          setNotes,
        }}
        // Other days only: editing a record starts from the readings before it, not from itself
        last={lastVitals(records.filter((r) => r.id !== editingId))}
        err={err}
        fieldErrs={fieldErrs}
        onClose={() => setModalOpen(false)}
        onSave={saveRecord}
      />

      <ConfirmDialog
        visible={Boolean(deleteId)}
        title={t(lang, 'confirmDelete')}
        message={t(lang, 'confirmDeleteVitals').replace('{date}', deleteTarget ? formatDate(deleteTarget.date) : '')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteId(null)}
        onConfirm={async () => {
          if (!deleteId) return;
          await apiRequest(`/health-records/${deleteId}`, { method: 'DELETE' });
          setDeleteId(null);
          await loadRecords();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  headerIllus: { width: 44, height: 44, borderRadius: 13 },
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
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  bold: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink },
  muted: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: PALETTE.grey[700], marginTop: 4 },
  notesTxt: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: COLORS.ink, marginTop: 6, lineHeight: 18 },
  editBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADII.sm, backgroundColor: COLORS.softAqua },
  editTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 11.5, color: COLORS.deepTeal },
  delBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADII.sm, backgroundColor: PALETTE.error.lighter },
  delTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 11.5, color: PALETTE.error.darker },
});
