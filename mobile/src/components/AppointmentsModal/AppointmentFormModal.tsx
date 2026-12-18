import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { apiRequest } from '../../api/client';
import { t, translateAppointmentType, type Language } from '../../i18n/translations';
import { COLORS, FONT_FAMILY } from '../../theme';
import {
  CollapsibleSection,
  DialogHeader,
  FormModal,
  LabeledInput,
  MultiSelectDropdown,
  PrimaryButton,
  SelectDropdown,
} from '../CommonUI';
import { DatePickerField, TimePickerField } from '../DateTimePickers';
import { getTodayIstDate } from '@shared/dateUtils';
import { APPOINTMENT_TYPES, REMINDER_OPTIONS, type AppointmentItem } from './utils';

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
  const [savedDoctors, setSavedDoctors] = useState<any[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!visible) return;
    // Pick from saved doctors; "other" means type a name by hand
    const editingName = String(editingItem?.doctorName || '').trim().toLowerCase();
    setSavedDoctors([]);
    setSelectedDoctorId(editingItem ? 'other' : '');
    apiRequest<{ doctors: any[] }>('/doctors')
      .then((res) => {
        const list = res.doctors || [];
        setSavedDoctors(list);
        if (editingItem) {
          const match = list.find((d) => String(d.doctorName || '').trim().toLowerCase() === editingName);
          setSelectedDoctorId(match ? match.id : 'other');
        } else if (list.length === 0) {
          setSelectedDoctorId('other');
        }
      })
      .catch(() => setSelectedDoctorId((cur) => cur || 'other'));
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
      errs.doctorName = t(lang, 'errDoctorNameRequired');
    }
    if (!appointmentDate.trim()) {
      errs.appointmentDate = t(lang, 'errApptDateRequired');
    }
    if (!appointmentTime.trim()) {
      errs.appointmentTime = t(lang, 'errApptTimeRequired');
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
      setError(e instanceof Error ? e.message : t(lang, 'errSaveAppointment'));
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

      {savedDoctors.length > 0 ? (
        <SelectDropdown
          label={`${t(lang, 'doctorContactsTitle')} *`}
          value={selectedDoctorId}
          placeholder={t(lang, 'selectDoctor')}
          error={selectedDoctorId === 'other' ? undefined : fieldErrors.doctorName}
          options={[
            ...savedDoctors.map((d) => ({
              value: d.id,
              label: `Dr. ${d.doctorName}${d.clinicOrHospital ? ` (${d.clinicOrHospital})` : ''}`,
            })),
            { value: 'other', label: t(lang, 'doctorOtherOption') },
          ]}
          onChange={(id) => {
            setSelectedDoctorId(id);
            const doc = savedDoctors.find((d) => d.id === id);
            if (doc) {
              setDoctorName(doc.doctorName);
              if (doc.clinicOrHospital) setClinicOrHospital(doc.clinicOrHospital);
              setFieldErrors((p) => ({ ...p, doctorName: '' }));
            } else if (id === 'other') {
              setDoctorName('');
            }
          }}
        />
      ) : null}

      {/* Typed name only when no saved doctor fits */}
      {selectedDoctorId === 'other' ? (
        <LabeledInput
          label={`${t(lang, 'doctorName')} *`}
          value={doctorName}
          onChangeText={(val) => {
            setDoctorName(val);
            if (val.trim()) setFieldErrors((p) => ({ ...p, doctorName: '' }));
          }}
          error={fieldErrors.doctorName}
          placeholder={t(lang, 'phDoctorName')}
        />
      ) : null}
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
        <LabeledInput label={t(lang, 'purposeLabel')} value={purpose} onChangeText={setPurpose} placeholder={t(lang, 'purposePlaceholder')} voice />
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

const styles = StyleSheet.create({
  modalTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.deepTeal, marginBottom: 12 },
  errText: { fontFamily: FONT_FAMILY.semiBold, color: COLORS.danger, marginBottom: 10 },
});
