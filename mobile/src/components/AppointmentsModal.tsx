import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiRequest } from '../api/client';
import { t, type Language } from '../i18n/translations';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { COLORS, RADII } from '../theme';
import { Card, ConfirmDialog, FormModal, LabeledInput, PillBadge, PrimaryButton, SectionTitle } from './CommonUI';
import { DatePickerField, TimePickerField } from './DateTimePickers';

const APPOINTMENT_TYPES = [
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

const REMINDER_OPTIONS: Array<{ offset: 5 | 4 | 3 | 0; key: 'rem_5' | 'rem_4' | 'rem_3' | 'rem_0' }> = [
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

export function AppointmentsManager({
  lang,
  defaultType = 'Gynecologist',
  childId = null,
  onChanged,
}: {
  lang: Language;
  defaultType?: string;
  childId?: string | null;
  onChanged?: () => void;
}) {
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [appointmentType, setAppointmentType] = useState<string>(defaultType);
  const [doctorName, setDoctorName] = useState('');
  const [clinicOrHospital, setClinicOrHospital] = useState('');
  const [appointmentDate, setAppointmentDate] = useState(new Date().toISOString().slice(0, 10));
  const [appointmentTime, setAppointmentTime] = useState('10:30');
  const [purpose, setPurpose] = useState('');
  const [notes, setNotes] = useState('');
  const [reminderOffsets, setReminderOffsets] = useState<number[]>([5, 4, 3, 0]);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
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
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setAppointmentType(defaultType);
    setDoctorName('');
    setClinicOrHospital('');
    setAppointmentDate(new Date().toISOString().slice(0, 10));
    setAppointmentTime('10:30');
    setPurpose('');
    setNotes('');
    setReminderOffsets([5, 4, 3, 0]);
    setError('');
    setFieldErrors({});
  };

  const openEdit = (item: AppointmentItem) => {
    setEditingId(item.id);
    setAppointmentType(item.appointmentType);
    setDoctorName(item.doctorName);
    setClinicOrHospital(item.clinicOrHospital);
    setAppointmentDate(item.appointmentDate);
    setAppointmentTime(item.appointmentTime);
    setPurpose(item.purpose);
    setNotes(item.notes);
    setReminderOffsets(item.reminderOffsets);
    setError('');
    setFieldErrors({});
    setModalOpen(true);
  };

  const toggleOffset = (off: number) => {
    setReminderOffsets((prev) =>
      prev.includes(off) ? prev.filter((x) => x !== off) : [...prev, off]
    );
  };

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
        childId,
        appointmentType,
        doctorName: doctorName.trim(),
        clinicOrHospital: clinicOrHospital.trim(),
        appointmentDate: appointmentDate.trim(),
        appointmentTime: appointmentTime.trim(),
        purpose: purpose.trim(),
        notes: notes.trim(),
        reminderOffsets,
      };
      if (editingId) {
        await apiRequest(`/appointments/${editingId}`, { method: 'PUT', body: payload });
      } else {
        await apiRequest('/appointments', { method: 'POST', body: payload });
      }
      setModalOpen(false);
      resetForm();
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save appointment');
    }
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

  return (
    <Card>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <SectionTitle title={t(lang, 'appointmentsTitle')} />
        </View>
        <PrimaryButton
          label={`+ ${t(lang, 'add')}`}
          onPress={() => {
            resetForm();
            setModalOpen(true);
          }}
          style={{ paddingVertical: 8, paddingHorizontal: 14 }}
        />
      </View>

      {appointments.length === 0 ? (
        <Text style={styles.emptyText}>{t(lang, 'noItemsYet')}</Text>
      ) : (
        appointments.map((a) => (
          <View key={a.id} style={styles.apptCard}>
            <View style={styles.rowBetween}>
              <PillBadge label={a.appointmentType} tone="pink" />
              <Text style={styles.dateText}>
                {formatDate(a.appointmentDate)} • {formatTime(a.appointmentTime)}
              </Text>
            </View>
            <Text style={styles.docText}>Dr. {a.doctorName}</Text>
            {a.clinicOrHospital ? <Text style={styles.metaText}>{a.clinicOrHospital}</Text> : null}
            {a.purpose ? <Text style={styles.metaText}>Purpose: {a.purpose}</Text> : null}
            <Text style={styles.remText}>
              Reminders: {a.reminderOffsets.map((o) => (o === 0 ? 'Day-of' : `${o}d before`)).join(', ')}
            </Text>
            <View style={styles.actionRow}>
              <TouchableOpacity onPress={() => openEdit(a)} style={styles.smallBtn}>
                <Text style={styles.smallBtnText}>{t(lang, 'edit')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => deleteAppointment(a.id)} style={[styles.smallBtn, styles.delBtn]}>
                <Text style={[styles.smallBtnText, { color: COLORS.danger }]}>{t(lang, 'delete')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}

      <FormModal visible={modalOpen} onRequestClose={() => setModalOpen(false)}>
        <Text style={styles.modalTitle}>
          {editingId ? t(lang, 'edit') : t(lang, 'addAppointment')}
        </Text>
        {error ? <Text style={styles.errText}>{error}</Text> : null}

        <Text style={styles.label}>Appointment Type</Text>
        <View style={styles.chipWrap}>
          {APPOINTMENT_TYPES.map((tp) => (
            <TouchableOpacity
              key={tp}
              onPress={() => setAppointmentType(tp)}
              style={[styles.chip, appointmentType === tp && styles.chipActive]}
            >
              <Text style={[styles.chipText, appointmentType === tp && styles.chipTextActive]}>
                {tp}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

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
        <LabeledInput label={t(lang, 'clinicName')} value={clinicOrHospital} onChangeText={setClinicOrHospital} placeholder="Clinic / Hospital" />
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
        <LabeledInput label="Purpose" value={purpose} onChangeText={setPurpose} placeholder="Scan / Consultation / Follow-up" />
        <LabeledInput label={t(lang, 'notes')} value={notes} onChangeText={setNotes} placeholder="Optional notes" multiline />

        <Text style={styles.label}>{t(lang, 'reminderTiming')}</Text>
        <View style={styles.chipWrap}>
          {REMINDER_OPTIONS.map((opt) => {
            const selected = reminderOffsets.includes(opt.offset);
            return (
              <TouchableOpacity
                key={opt.offset}
                onPress={() => toggleOffset(opt.offset)}
                style={[styles.chip, selected && styles.chipActive]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                  {selected ? '✓ ' : ''}{t(lang, opt.key)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="outline" onPress={() => setModalOpen(false)} style={{ flex: 1 }} />
          <PrimaryButton label={t(lang, 'save')} onPress={saveAppointment} style={{ flex: 1 }} />
        </View>
      </FormModal>
      <ConfirmDialog
        visible={Boolean(deleteTargetId)}
        title={t(lang, 'confirmDelete')}
        message="Delete this doctor appointment?"
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={confirmDeleteAppointment}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  emptyText: { color: COLORS.inkMuted, fontSize: 13 },
  apptCard: {
    backgroundColor: COLORS.cream,
    borderRadius: RADII.md,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  dateText: { fontSize: 12, fontWeight: '700', color: COLORS.deepTeal },
  docText: { fontSize: 15, fontWeight: '700', color: COLORS.ink },
  metaText: { fontSize: 13, color: COLORS.inkMuted, marginTop: 2 },
  remText: { fontSize: 12, color: COLORS.deepTeal, marginTop: 6, fontWeight: '600' },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  smallBtn: { backgroundColor: COLORS.softAqua, paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADII.sm },
  delBtn: { backgroundColor: COLORS.dangerBg },
  smallBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.deepTeal },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(30,52,59,0.45)', justifyContent: 'center', padding: 16 },
  modalCard: { backgroundColor: '#FFF', borderRadius: RADII.lg, padding: 18, maxHeight: '90%' },
  modalTitle: { fontSize: 19, fontWeight: '800', color: COLORS.ink, marginBottom: 12 },
  errText: { color: COLORS.danger, marginBottom: 10, fontWeight: '600' },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.ink, marginBottom: 6 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.softAqua, borderColor: COLORS.pastelTeal },
  chipText: { fontSize: 12, color: COLORS.inkMuted, fontWeight: '600' },
  chipTextActive: { color: COLORS.deepTeal, fontWeight: '700' },
});
