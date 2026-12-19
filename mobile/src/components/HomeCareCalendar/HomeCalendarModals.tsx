import { getTodayIstDate } from '@shared/dateUtils';
import { Text, TouchableOpacity, View } from 'react-native';
import { AppointmentFormModal } from '../AppointmentsModal';
import {
  CollapsibleSection,
  ConfirmDialog,
  DialogHeader,
  FormModal,
  InfoNotice,
  LabeledInput,
  PrimaryButton,
} from '../CommonUI';
import { DailyLogModal } from '../DailyLog';
import { DatePickerField } from '../DateTimePickers';
import { DoseActionModals } from '../DoseActionModals';
import { PeriodMarkingsFields } from '../PeriodMarkingsFields';
import { t } from '../../i18n/translations';
import type { HomeCalendarController } from './hooks/useHomeCareCalendar';
import { styles } from './styles';
import { journeyToDefaultAppointmentType } from './utils';

export function HomeCalendarModals({ cal }: { cal: HomeCalendarController }) {
  const {
    lang,
    activeJourney,
    formatDate,
    selectedDate,
    selLoggedCycle,
    logMenuOpen,
    setLogMenuOpen,
    openAddPeriodModal,
    openEditPeriodModal,
    periodModalOpen,
    setPeriodModalOpen,
    editingCycleId,
    periodStart,
    setPeriodStart,
    periodEnd,
    setPeriodEnd,
    periodFlow,
    setPeriodFlow,
    periodSymptoms,
    setPeriodSymptoms,
    periodNotes,
    setPeriodNotes,
    modalError,
    modalFieldErrors,
    setModalFieldErrors,
    savePeriodModal,
    deletePeriodId,
    setDeletePeriodId,
    executeDeletePeriod,
    apptModalOpen,
    setApptModalOpen,
    editingAppt,
    setEditingAppt,
    deleteApptId,
    setDeleteApptId,
    confirmDeleteAppt,
    loadCalendarData,
    onDataChanged,
  } = cal;
  const { dailyLogOpen, setDailyLogOpen } = cal;
  // Sleep and water are logged for today or past days, not the future
  const canLogDay = selectedDate <= cal.today;

  return (
    <>

      {/* QUICK "+ LOG" CHOOSER MODAL */}
      <FormModal
        visible={logMenuOpen}
        onRequestClose={() => setLogMenuOpen(false)}
        header={
          <>
            <Text style={[styles.modalTitle, { marginBottom: 2 }]}>{t(lang, 'chooseLogAction')}</Text>
            <Text style={styles.eventMeta}>{formatDate(selectedDate)}</Text>
          </>
        }
        footer={
          <View style={{ gap: 10 }}>
            <PrimaryButton
              label={selLoggedCycle ? t(lang, 'updatePeriodEntry') : t(lang, 'logPeriod')}
              onPress={() => {
                setLogMenuOpen(false);
                if (selLoggedCycle) openEditPeriodModal(selLoggedCycle);
                else openAddPeriodModal(selectedDate);
              }}
            />
            <PrimaryButton
              label={t(lang, 'addAppointment')}
              tone="outline"
              onPress={() => {
                setLogMenuOpen(false);
                setEditingAppt(null);
                setApptModalOpen(true);
              }}
            />
            {canLogDay ? (
              <PrimaryButton
                label={t(lang, 'dailyLogBtn')}
                tone="outline"
                onPress={() => {
                  setLogMenuOpen(false);
                  setDailyLogOpen(true);
                }}
              />
            ) : null}
            <PrimaryButton
              label={t(lang, 'cancel')}
              tone="cancel"
              onPress={() => setLogMenuOpen(false)}
            />
          </View>
        }
      />

      {/* DAILY LOG: sleep, water, baby kicks (charts on Health Insights) */}
      <DailyLogModal
        visible={dailyLogOpen}
        date={selectedDate}
        dateLabel={formatDate(selectedDate)}
        lang={lang}
        showKicks={activeJourney === 'pregnancy'}
        onClose={() => setDailyLogOpen(false)}
        onSaved={() => void onDataChanged()}
      />

      {/* ADD / EDIT PERIOD MODAL */}
      <FormModal
        visible={periodModalOpen}
        onRequestClose={() => setPeriodModalOpen(false)}
        header={
          <DialogHeader
            title={editingCycleId ? t(lang, 'updatePeriodEntry') : t(lang, 'logPeriod')}
            subtitle={t(lang, 'periodHistorySub')}
          />
        }
        footer={
          <>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <PrimaryButton
                label={t(lang, 'cancel')}
                tone="cancel"
                onPress={() => setPeriodModalOpen(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton label={t(lang, 'save')} onPress={savePeriodModal} style={{ flex: 1 }} />
            </View>
            {editingCycleId ? (
              <TouchableOpacity
                onPress={() => {
                  const target = editingCycleId;
                  setPeriodModalOpen(false);
                  setDeletePeriodId(target);
                }}
                style={styles.modalDeleteLink}
              >
                <Text style={styles.modalDeleteTxt}>{t(lang, 'removeMistakenEntry')}</Text>
              </TouchableOpacity>
            ) : null}
          </>
        }
      >
        {modalError ? <InfoNotice text={modalError} tone="error" /> : null}
        <DatePickerField
          label={t(lang, 'periodStartDateReq')}
          maxDate={getTodayIstDate()}
          value={periodStart}
          error={modalFieldErrors.periodStart}
          onChange={(val) => {
            setPeriodStart(val);
            setModalFieldErrors((p) => ({ ...p, periodStart: '' }));
            if (periodEnd && val && periodEnd < val) setPeriodEnd('');
          }}
        />
        <DatePickerField
          label={t(lang, 'periodEndDateOpt')}
          value={periodEnd}
          initialFocusDate={periodStart}
          minDate={periodStart || undefined}
          error={modalFieldErrors.periodEnd}
          onChange={(val) => {
            setPeriodEnd(val);
            setModalFieldErrors((p) => ({ ...p, periodEnd: '' }));
          }}
          optional
        />
        <PeriodMarkingsFields
          lang={lang}
          flowIntensity={periodFlow}
          setFlowIntensity={setPeriodFlow}
          symptoms={periodSymptoms}
          setSymptoms={setPeriodSymptoms}
          notes={periodNotes}
          setNotes={setPeriodNotes}
        />
      </FormModal>

      <ConfirmDialog
        visible={Boolean(deletePeriodId)}
        title={t(lang, 'confirmDelete')}
        message={t(lang, 'deletePeriodConfirm')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeletePeriodId(null)}
        onConfirm={executeDeletePeriod}
      />

      {/* ADD / EDIT APPOINTMENT MODAL */}
      <AppointmentFormModal
        visible={apptModalOpen}
        lang={lang}
        editingItem={editingAppt}
        initialDate={selectedDate}
        defaultType={journeyToDefaultAppointmentType(activeJourney)}
        onClose={() => setApptModalOpen(false)}
        onSaved={async () => {
          await loadCalendarData();
          await onDataChanged();
        }}
      />

      <ConfirmDialog
        visible={Boolean(deleteApptId)}
        title={t(lang, 'confirmDelete')}
        message={t(lang, 'deleteApptConfirm')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteApptId(null)}
        onConfirm={confirmDeleteAppt}
      />

      <DoseActionModals
        lang={lang}
        skipTarget={cal.skipTarget}
        snoozeTarget={cal.snoozeTarget}
        onCloseSkip={() => cal.setSkipTarget(null)}
        onCloseSnooze={() => cal.setSnoozeTarget(null)}
        onConfirmSkip={(dose, reason, opts) => {
          cal.setSkipTarget(null);
          void cal.handleDoseAction(dose, 'skip', { notes: reason, ...opts });
        }}
        onConfirmSnooze={(dose, minutes) => {
          cal.setSnoozeTarget(null);
          void cal.handleDoseAction(dose, 'snooze', { snoozeMinutes: minutes });
        }}
      />
    </>
  );
}
