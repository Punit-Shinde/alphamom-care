import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiRequest } from '../api/client';
import { t, translateAppointmentType, type Language } from '../i18n/translations';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../theme';
import {
  Card,
  CollapsibleSection,
  ConfirmDialog,
  DialogHeader,
  EmptyState,
  FormModal,
  HeaderActionButton,
  ILLUSTRATIONS,
  LabeledInput,
  MultiSelectDropdown,
  PillBadge,
  PrimaryButton,
  SelectDropdown,
  SubPageHeader,
  SummaryLinkCard,
} from './CommonUI';
import { DatePickerField, TimePickerField } from './DateTimePickers';
import { upcomingAppointmentsFirst } from '../utils/listOrder';
import { getTodayIstDate } from '../offline/dateUtils';

export const APPOINTMENT_TYPES = [
  'Gynecologist',
  'IVF Specialist',
  'IUI Treatment',
  'Embryo Transfer',
  'Pregnancy Checkups',
  'Ultrasound and Scans',
  'Blood Tests',
  'Pediatrician',
  'Vaccination Appointments',
  'Other Doctor Appointments',
] as const;

export const REMINDER_OPTIONS: Array<{ offset: 5 | 4 | 3 | 0; key: 'rem_5' | 'rem_4' | 'rem_3' | 'rem_0' }> = [
  { offset: 5, key: 'rem_5' },
  { offset: 4, key: 'rem_4' },
  { offset: 3, key: 'rem_3' },
  { offset: 0, key: 'rem_0' },
];

export interface AppointmentItem {
  id: string;
  childId: string | null;
  appointmentType: string;
  doctorName: string;
  clinicOrHospital: string;
  appointmentDate: string;
  appointmentTime: string;
  purpose: string;
  notes: string;
  reminderOffsets: number[];
  status: string;
}

export function AppointmentFormModal({
  visible,
  lang,
  editingItem,
  initialDate,
  defaultType = 'Gynecologist',
  childId = null,
  onClose,
  onSaved,
}: {
  visible: boolean;
  lang: Language;
  editingItem: AppointmentItem | null;
  initialDate?: string;
  defaultType?: string;
  childId?: string | null;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const [appointmentType, setAppointmentType] = useState<string>(defaultType);
  const [doctorName, setDoctorName] = useState('');
  const [clinicOrHospital, setClinicOrHospital] = useState('');
  const [appointmentDate, setAppointmentDate] = useState(initialDate || getTodayIstDate());
  const [appointmentTime, setAppointmentTime] = useState('10:30');
  const [purpose, setPurpose] = useState('');
  const [notes, setNotes] = useState('');
  const [reminderOffsets, setReminderOffsets] = useState<number[]>([5, 4, 3, 0]);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!visible) return;
    if (editingItem) {
      setAppointmentType(editingItem.appointmentType);
      setDoctorName(editingItem.doctorName);
      setClinicOrHospital(editingItem.clinicOrHospital);
      setAppointmentDate(editingItem.appointmentDate);
      setAppointmentTime(editingItem.appointmentTime);
      setPurpose(editingItem.purpose);
      setNotes(editingItem.notes);
      setReminderOffsets(editingItem.reminderOffsets);
    } else {
      setAppointmentType(defaultType);
      setDoctorName('');
      setClinicOrHospital('');
      setAppointmentDate(initialDate || getTodayIstDate());
      setAppointmentTime('10:30');
      setPurpose('');
      setNotes('');
      setReminderOffsets([5, 4, 3, 0]);
    }
    setError('');
    setFieldErrors({});
  }, [visible, editingItem, initialDate, defaultType]);

  const saveAppointment = async () => {
    setError('');
    const errs: Record<string, string> = {};
    if (!doctorName.trim()) {
      errs.doctorName = 'Doctor Name is required.';
    }
    if (!appointmentDate.trim()) {
      errs.appointmentDate = 'Appointment Date is required.';
    }
    if (!appointmentTime.trim()) {
      errs.appointmentTime = 'Appointment Time is required.';
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    try {
      const payload = {
        childId: childId ?? editingItem?.childId ?? null,
        appointmentType,
        doctorName: doctorName.trim(),
        clinicOrHospital: clinicOrHospital.trim(),
        appointmentDate: appointmentDate.trim(),
        appointmentTime: appointmentTime.trim(),
        purpose: purpose.trim(),
        notes: notes.trim(),
        reminderOffsets,
      };
      if (editingItem?.id) {
        await apiRequest(`/appointments/${editingItem.id}`, { method: 'PUT', body: payload });
      } else {
        await apiRequest('/appointments', { method: 'POST', body: payload });
      }
      onClose();
      await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save appointment');
    }
  };

  return (
    <FormModal
      visible={visible}
      onRequestClose={onClose}
      header={
        <DialogHeader
          title={editingItem ? t(lang, 'edit') : t(lang, 'addAppointment')}
          subtitle={t(lang, 'appointmentsSub')}
        />
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={onClose} style={{ flex: 1 }} />
          <PrimaryButton label={t(lang, 'save')} onPress={saveAppointment} style={{ flex: 1 }} />
        </View>
      }
    >
      {error ? <Text style={styles.errText}>{error}</Text> : null}

      <SelectDropdown
        label={t(lang, 'appointmentTypeLabel')}
        value={appointmentType}
        options={APPOINTMENT_TYPES.map((tp) => ({ value: tp, label: translateAppointmentType(lang, tp) }))}
        onChange={setAppointmentType}
      />

      <LabeledInput
        label={`${t(lang, 'doctorName')} *`}
        value={doctorName}
        onChangeText={(val) => {
          setDoctorName(val);
          if (val.trim()) setFieldErrors((p) => ({ ...p, doctorName: '' }));
        }}
        error={fieldErrors.doctorName}
        placeholder="e.g., Dr. Deshmukh"
      />
      <DatePickerField
        label={`${t(lang, 'date')} *`}
        value={appointmentDate}
        error={fieldErrors.appointmentDate}
        onChange={(val) => {
          setAppointmentDate(val);
          if (val) setFieldErrors((p) => ({ ...p, appointmentDate: '' }));
        }}
      />
      <TimePickerField
        label={`${t(lang, 'time')} *`}
        value={appointmentTime}
        error={fieldErrors.appointmentTime}
        onChange={(val) => {
          setAppointmentTime(val);
          if (val) setFieldErrors((p) => ({ ...p, appointmentTime: '' }));
        }}
      />

      <CollapsibleSection
        title={t(lang, 'advApptDetails')}
        subtitle={t(lang, 'advApptDetailsSub')}
        badgeText={`${[clinicOrHospital, purpose, notes].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
      >
        <LabeledInput label={t(lang, 'clinicName')} value={clinicOrHospital} onChangeText={setClinicOrHospital} placeholder={t(lang, 'clinicName')} />
        <LabeledInput label={t(lang, 'purposeLabel')} value={purpose} onChangeText={setPurpose} placeholder={t(lang, 'purposePlaceholder')} />
        <LabeledInput label={t(lang, 'notes')} value={notes} onChangeText={setNotes} placeholder={t(lang, 'optionalNotesPlaceholder')} multiline />
        <MultiSelectDropdown
          label={t(lang, 'reminderTiming')}
          values={reminderOffsets.map(String)}
          options={REMINDER_OPTIONS.map((opt) => ({
            value: String(opt.offset),
            label: t(lang, opt.key),
          }))}
          onChange={(next) => setReminderOffsets(next.map(Number))}
        />
      </CollapsibleSection>
    </FormModal>
  );
}

export function useAppointmentsManager({
  lang,
  defaultType = 'Gynecologist',
  childId = null,
  refreshTrigger,
  onChanged,
}: {
  lang: Language;
  defaultType?: string;
  childId?: string | null;
  refreshTrigger?: number;
  onChanged?: () => void;
}) {
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AppointmentItem | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const { formatDate, formatTime } = useDateTimePrefs();

  const load = async () => {
    try {
      const res = await apiRequest<{ appointments: AppointmentItem[] }>('/appointments');
      setAppointments(res.appointments);
    } catch {
      // handled gracefully
    }
  };

  useEffect(() => {
    load();
  }, [refreshTrigger]);

  const openNew = () => {
    setEditingItem(null);
    setModalOpen(true);
  };

  const openEdit = (item: AppointmentItem) => {
    setEditingItem(item);
    setModalOpen(true);
  };

  const deleteAppointment = (id: string) => {
    setDeleteTargetId(id);
  };

  const confirmDeleteAppointment = async () => {
    if (!deleteTargetId) return;
    await apiRequest(`/appointments/${deleteTargetId}`, { method: 'DELETE' });
    setDeleteTargetId(null);
    await load();
    onChanged?.();
  };

  return {
    lang,
    defaultType,
    childId,
    appointments,
    modalOpen,
    setModalOpen,
    editingItem,
    deleteTargetId,
    setDeleteTargetId,
    formatDate,
    formatTime,
    load,
    openNew,
    openEdit,
    deleteAppointment,
    confirmDeleteAppointment,
    onChanged,
  };
}

export type AppointmentsController = ReturnType<typeof useAppointmentsManager>;

export function AppointmentsSummaryCard({
  ctrl,
  onPress,
}: {
  ctrl: AppointmentsController;
  onPress: () => void;
}) {
  const { lang, appointments } = ctrl;
  return (
    <SummaryLinkCard
      title={t(lang, 'appointmentsTitle')}
      subtitle={t(lang, 'appointmentsSub')}
      imageSource={ILLUSTRATIONS.doctorAvatar}
      count={appointments.length}
      onPress={onPress}
    />
  );
}

export function AppointmentsSubPage({
  ctrl,
  parentBreadcrumb,
  onBack,
}: {
  ctrl: AppointmentsController;
  parentBreadcrumb: string;
  onBack: () => void;
}) {
  const { lang, appointments, formatDate, formatTime, openNew, openEdit, deleteAppointment } = ctrl;
  return (
    <View style={styles.subPageShell}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: parentBreadcrumb, onPress: onBack },
          { label: t(lang, 'appointmentsTitle') },
        ]}
        subtitle={t(lang, 'appointmentsSub')}
        right={<HeaderActionButton label={`+ ${t(lang, 'add')}`} onPress={openNew} />}
      />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.subPageScrollBody}
        showsVerticalScrollIndicator={false}
      >
        {appointments.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.doctorAvatar} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          upcomingAppointmentsFirst(appointments).map((a) => (
            <View key={a.id} style={styles.apptCard}>
              <View style={styles.rowBetween}>
                <PillBadge label={translateAppointmentType(lang, a.appointmentType)} tone="pink" />
                <Text style={styles.dateText}>
                  {formatDate(a.appointmentDate)} • {formatTime(a.appointmentTime)}
                </Text>
              </View>
              <Text style={styles.docText}>Dr. {a.doctorName}</Text>
              {a.clinicOrHospital ? <Text style={styles.metaText}>{a.clinicOrHospital}</Text> : null}
              {a.purpose ? <Text style={styles.metaText}>{t(lang, 'purposeLabel')}: {a.purpose}</Text> : null}
              <Text style={styles.remText}>
                {t(lang, 'reminderTiming')}:{' '}
                {a.reminderOffsets.map((o) => (o === 0 ? t(lang, 'rem_0') : t(lang, (`rem_${o}`) as any))).join(', ')}
              </Text>
              <View style={styles.actionRow}>
                <TouchableOpacity onPress={() => openEdit(a)} style={[styles.smallBtn, styles.editOutlineBtn]}>
                  <Text style={styles.smallBtnText}>{t(lang, 'edit')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => deleteAppointment(a.id)} style={[styles.smallBtn, styles.delBtn]}>
                  <Text style={[styles.smallBtnText, { color: PALETTE.error.dark }]}>{t(lang, 'delete')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

export function AppointmentsModals({ ctrl }: { ctrl: AppointmentsController }) {
  const {
    lang,
    editingItem,
    defaultType,
    childId,
    modalOpen,
    setModalOpen,
    load,
    onChanged,
    deleteTargetId,
    setDeleteTargetId,
    confirmDeleteAppointment,
  } = ctrl;
  return (
    <>
      <AppointmentFormModal
        visible={modalOpen}
        lang={lang}
        editingItem={editingItem}
        defaultType={defaultType}
        childId={childId}
        onClose={() => setModalOpen(false)}
        onSaved={async () => {
          await load();
          onChanged?.();
        }}
      />
      <ConfirmDialog
        visible={Boolean(deleteTargetId)}
        title={t(lang, 'confirmDelete')}
        message={t(lang, 'deleteApptConfirm')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={confirmDeleteAppointment}
      />
    </>
  );
}

export function AppointmentsManager({
  lang,
  defaultType = 'Gynecologist',
  childId = null,
  refreshTrigger,
  onChanged,
}: {
  lang: Language;
  defaultType?: string;
  childId?: string | null;
  refreshTrigger?: number;
  onChanged?: () => void;
}) {
  const ctrl = useAppointmentsManager({ lang, defaultType, childId, refreshTrigger, onChanged });
  const [open, setOpen] = useState(false);

  return (
    <>
      {open ? (
        <AppointmentsSubPage
          ctrl={ctrl}
          parentBreadcrumb={t(lang, 'tab_children')}
          onBack={() => setOpen(false)}
        />
      ) : (
        <AppointmentsSummaryCard ctrl={ctrl} onPress={() => setOpen(true)} />
      )}
      <AppointmentsModals ctrl={ctrl} />
    </>
  );
}

const styles = StyleSheet.create({
  subPageShell: { flex: 1, backgroundColor: COLORS.appBg },
  subPageScrollBody: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28 },
  apptCard: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  dateText: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  docText: { fontFamily: FONT_FAMILY.bold, fontSize: 15, color: COLORS.ink },
  metaText: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: COLORS.inkMuted, marginTop: 2 },
  remText: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: COLORS.deepTeal, marginTop: 6 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  smallBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 40,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editOutlineBtn: { borderWidth: 1.5, borderColor: COLORS.deepTeal },
  delBtn: { borderWidth: 1.5, borderColor: PALETTE.error.dark },
  smallBtnText: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: COLORS.deepTeal },
  modalTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.deepTeal, marginBottom: 12 },
  errText: { fontFamily: FONT_FAMILY.semiBold, color: COLORS.danger, marginBottom: 10 },
});
