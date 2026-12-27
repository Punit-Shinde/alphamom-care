import { useFields, field } from '../../stores/useFields';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { apiRequest } from '../../api/client';
import { t, translateAppointmentType, type Language } from '../../i18n/translations';
import { FONT_FAMILY, PALETTE } from '../../theme';
import { appointmentTypeIcon } from '../../utils/appIcons';
import { CollapsibleSection, DialogHeader, FormModal, InfoNotice, LabeledInput, PrimaryButton } from '../CommonUI';
import { ChipGroup, FormCard, QuickDateField, QuickTimeField } from '../FormKit';
import { getNowIstTime, getTodayIstDate } from '@shared/dateUtils';
import { APPOINTMENT_TYPES, REMINDER_OPTIONS, type AppointmentItem } from './utils';

// 10:30 is the form's starting time, so it is one of the one-tap times
const TIME_PRESETS = ['09:00', '10:30', '12:00', '17:00'];

/** A type outside the list (an old "Other") falls back to "Other Doctor Appointments". */
const knownType = (tp: string) =>
  (APPOINTMENT_TYPES as readonly string[]).includes(tp) ? tp : 'Other Doctor Appointments';

/**
 * Add / Edit Appointment: four numbered cards (type, doctor, date and time, reminders) with
 * one-tap choices and icons, and clinic, purpose and notes closed at the end. No dropdowns.
 */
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
  const [{
    appointmentType,
    doctorName,
    clinicOrHospital,
    appointmentDate,
    appointmentTime,
    purpose,
    notes,
    reminderOffsets,
    savedDoctors,
    selectedDoctorId,
    error,
    fieldErrors,
  }, {
    appointmentType: setAppointmentType,
    doctorName: setDoctorName,
    clinicOrHospital: setClinicOrHospital,
    appointmentDate: setAppointmentDate,
    appointmentTime: setAppointmentTime,
    purpose: setPurpose,
    notes: setNotes,
    reminderOffsets: setReminderOffsets,
    savedDoctors: setSavedDoctors,
    selectedDoctorId: setSelectedDoctorId,
    error: setError,
    fieldErrors: setFieldErrors,
  }] = useFields(() => ({
    appointmentType: field<string>(knownType(defaultType)),
    doctorName: '',
    clinicOrHospital: '',
    appointmentDate: initialDate || getTodayIstDate(),
    appointmentTime: '10:30',
    purpose: '',
    notes: '',
    reminderOffsets: field<number[]>([5, 4, 3, 0]),
    savedDoctors: field<any[]>([]),
    selectedDoctorId: '',
    error: '',
    fieldErrors: field<Record<string, string>>({}),
  }));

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
          setSelectedDoctorId(match ? String(match.id) : 'other');
        } else if (list.length === 0) {
          setSelectedDoctorId('other');
        }
      })
      .catch(() => setSelectedDoctorId((cur) => cur || 'other'));
    if (editingItem) {
      setAppointmentType(knownType(editingItem.appointmentType));
      setDoctorName(editingItem.doctorName);
      setClinicOrHospital(editingItem.clinicOrHospital);
      setAppointmentDate(editingItem.appointmentDate);
      setAppointmentTime(editingItem.appointmentTime);
      setPurpose(editingItem.purpose);
      setNotes(editingItem.notes);
      setReminderOffsets(editingItem.reminderOffsets);
    } else {
      setAppointmentType(knownType(defaultType));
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
  }, [visible, editingItem, initialDate, defaultType, setSavedDoctors, setSelectedDoctorId, setError, setFieldErrors, setAppointmentType, setDoctorName, setClinicOrHospital, setAppointmentDate, setAppointmentTime, setPurpose, setNotes, setReminderOffsets]);

  // A date and time already gone: warn (saving a past visit to keep a record is allowed).
  // Only when the user picked it: an edited appointment that has simply passed is left alone.
  const dateTimeChanged =
    !editingItem || editingItem.appointmentDate !== appointmentDate || editingItem.appointmentTime !== appointmentTime;
  const today = getTodayIstDate();
  const isPast =
    dateTimeChanged &&
    Boolean(appointmentDate) &&
    (appointmentDate < today || (appointmentDate === today && Boolean(appointmentTime) && appointmentTime < getNowIstTime()));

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

  const pickDoctor = (id: string) => {
    setSelectedDoctorId(id);
    const doc = savedDoctors.find((d) => String(d.id) === id);
    if (doc) {
      setDoctorName(doc.doctorName);
      if (doc.clinicOrHospital) setClinicOrHospital(doc.clinicOrHospital);
      setFieldErrors((p) => ({ ...p, doctorName: '' }));
    } else if (id === 'other') {
      setDoctorName('');
    }
  };

  // Several reminders can be on at once; kept in the list's order (5, 4, 3 days, the day)
  const toggleReminder = (v: string) => {
    const n = Number(v);
    const next = reminderOffsets.includes(n) ? reminderOffsets.filter((x) => x !== n) : [...reminderOffsets, n];
    setReminderOffsets(REMINDER_OPTIONS.map((o) => o.offset).filter((o) => next.includes(o)));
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
        <View>
          {/* Next to Save, so a refused save is never silent while the form is scrolled */}
          {error ? <InfoNotice text={error} tone="error" /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={onClose} style={{ flex: 1 }} />
            <PrimaryButton label={t(lang, 'save')} onPress={saveAppointment} style={{ flex: 1 }} />
          </View>
        </View>
      }
    >
      <FormCard step={1} title={t(lang, 'apptCardType')} subtitle={t(lang, 'apptCardTypeHintLine')}>
        <ChipGroup
          testIDPrefix="appt-type"
          value={appointmentType}
          options={APPOINTMENT_TYPES.map((tp) => ({ value: tp, label: translateAppointmentType(lang, tp), icon: appointmentTypeIcon(tp) }))}
          onChange={setAppointmentType}
        />
      </FormCard>

      <FormCard step={2} title={t(lang, 'apptCardDoctor')} subtitle={t(lang, 'apptCardDoctorHintLine')}>
        {savedDoctors.length > 0 ? (
          <ChipGroup
            label={`${t(lang, 'doctorContactsTitle')} *`}
            testIDPrefix="appt-doc"
            value={selectedDoctorId}
            error={selectedDoctorId === 'other' ? undefined : fieldErrors.doctorName}
            options={[
              ...savedDoctors.map((d) => ({
                value: String(d.id),
                label: `Dr. ${d.doctorName}${d.clinicOrHospital ? ` (${d.clinicOrHospital})` : ''}`,
                icon: 'doctor' as const,
              })),
              { value: 'other', label: t(lang, 'doctorOtherOption'), icon: 'add' as const },
            ]}
            onChange={pickDoctor}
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
      </FormCard>

      <FormCard step={3} title={t(lang, 'apptCardWhen')} subtitle={t(lang, 'apptCardWhenHintLine')}>
        <QuickDateField
          lang={lang}
          testID="appt-date"
          label={`${t(lang, 'date')} *`}
          value={appointmentDate}
          presets={['today', 'tomorrow']}
          error={fieldErrors.appointmentDate}
          onChange={(val) => {
            setAppointmentDate(val);
            if (val) setFieldErrors((p) => ({ ...p, appointmentDate: '' }));
          }}
        />
        <QuickTimeField
          lang={lang}
          testID="appt-time"
          label={`${t(lang, 'time')} *`}
          value={appointmentTime}
          presets={TIME_PRESETS}
          error={fieldErrors.appointmentTime}
          onChange={(val) => {
            setAppointmentTime(val);
            if (val) setFieldErrors((p) => ({ ...p, appointmentTime: '' }));
          }}
        />
        {isPast ? <Text style={styles.warnText}>{t(lang, 'apptPastWarning')}</Text> : null}
      </FormCard>

      <FormCard step={4} title={t(lang, 'apptCardReminders')} subtitle={t(lang, 'apptCardRemindersHintLine')} badge={`${reminderOffsets.length}`} badgeIcon="reminder">
        <ChipGroup
          testIDPrefix="appt-rem"
          value={reminderOffsets.map(String)}
          options={REMINDER_OPTIONS.map((opt) => ({ value: String(opt.offset), label: t(lang, opt.key), icon: 'reminder' as const }))}
          onChange={toggleReminder}
        />
      </FormCard>

      <CollapsibleSection
        title={t(lang, 'apptExtraTitle')}
        subtitle={t(lang, 'apptExtraSub')}
        badgeText={`${[clinicOrHospital, purpose, notes].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
      >
        <LabeledInput label={t(lang, 'clinicName')} value={clinicOrHospital} onChangeText={setClinicOrHospital} placeholder={t(lang, 'clinicName')} />
        <LabeledInput label={t(lang, 'purposeLabel')} value={purpose} onChangeText={setPurpose} placeholder={t(lang, 'purposePlaceholder')} voice />
        <LabeledInput label={t(lang, 'notes')} value={notes} onChangeText={setNotes} placeholder={t(lang, 'optionalNotesPlaceholder')} multiline />
      </CollapsibleSection>
    </FormModal>
  );
}

const styles = StyleSheet.create({
  warnText: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12.5, color: PALETTE.warning.darker, marginTop: -4, marginBottom: 10 },
});
