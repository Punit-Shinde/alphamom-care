import { useFields, field } from '../../stores/useFields';
import { RequestState } from '../../components/RequestState';
import React, { useCallback, useEffect } from 'react';
import { BackHandler, View } from 'react-native';
import { apiRequest } from '../../api/client';
import { ConfirmDialog, FadeInView, SkeletonPage } from '../../components/CommonUI';
import { CalendarPickerModal, ClockPickerModal } from '../../components/DateTimePickers';
import {
  AppointmentsModals,
  AppointmentsSubPage,
  useAppointmentsManager,
} from '../../components/AppointmentsModal';
import { t, type Language } from '../../i18n/translations';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { getTabSessionValue, setTabSessionValue, useSessionState } from '../../preferences/tabSessionState';
import { DoseActionModals } from '../../components/DoseActionModals';
import {
  cancelMedicineLocalNotifications,
  scheduleUpcomingMedicineDoses,
} from '../../services/localNotifications';
import { type MedSubTab } from './utils';
import { styles } from './styles';
import { useMedicineData } from './hooks/useMedicineData';
import { useDoseActions } from './hooks/useDoseActions';
import { useMedicineForm } from './hooks/useMedicineForm';
import { useFamilyInvite } from './hooks/useFamilyInvite';
import { MedicineRootPage } from './components/MedicineRootPage';
import { TodayDosesSubPage } from './components/TodayDosesSubPage';
import { AllMedicinesSubPage } from './components/AllMedicinesSubPage';
import { MedicineHistorySubPage } from './components/MedicineHistorySubPage';
import { FamilySubPage } from './components/FamilySubPage';
import { FamilyInviteModal } from './components/FamilyInviteModal';
import { MedicineFormModal } from './components/MedicineFormModal';
import { StatusReasonModal } from './components/StatusReasonModal';
import { FAMILY_SHARING_ENABLED } from '../../config/features';

// Last shortcut (from Home, a notification, etc.) already applied. Kept outside the component so a
// shortcut that mounts this screen still opens its sub-page, but a later remount does not repeat it.
let appliedShortcutSeq = 0;

export function MedicineScreen({
  lang,
  initialSubTab = 'today',
  medShortcutSeq = 0,
  activeJourney,
  onOpenPharmacy,
  onOpenDoctors,
}: {
  lang: Language;
  initialSubTab?: MedSubTab;
  medShortcutSeq?: number;
  activeJourney?: string;
  onOpenPharmacy: () => void;
  onOpenDoctors?: () => void;
}) {
  const { formatDate, formatTimeWithSlot } = useDateTimePrefs();
  const [storedSubPage, setSubPage] = useSessionState<'root' | 'today' | 'all' | 'history' | 'family' | 'appointments'>(
    'med:subPage',
    () =>
      medShortcutSeq > 0 && ((FAMILY_SHARING_ENABLED && initialSubTab === 'family') || initialSubTab === 'history')
        ? initialSubTab
        : 'root'
  );
  // While family sharing is hidden, a remembered 'family' page shows the main page instead
  const subPage = !FAMILY_SHARING_ENABLED && storedSubPage === 'family' ? 'root' : storedSubPage;
  const [expandedMedGroup, setExpandedMedGroup] = useSessionState<'active' | 'paused' | 'completed' | null>('med:expandedGroup', 'active');

  const formatTimeWithTag = useCallback(
    (hhmm: string) => formatTimeWithSlot(hhmm, lang),
    [formatTimeWithSlot, lang]
  );

  useEffect(() => {
    if (subPage === 'root') return;
    const h = BackHandler.addEventListener('hardwareBackPress', () => {
      setSubPage('root');
      return true;
    });
    return () => h.remove();
  }, [subPage, setSubPage]);

  useEffect(() => {
    if (medShortcutSeq > 0 && medShortcutSeq !== appliedShortcutSeq) {
      appliedShortcutSeq = medShortcutSeq;
      // Back from the shortcut's page lands on the matching group (Medicines or Care)
      setTabSessionValue('med:rootSeg', initialSubTab === 'appointments' ? 'care' : 'medicines');
      if ((FAMILY_SHARING_ENABLED && initialSubTab === 'family') || initialSubTab === 'history' || initialSubTab === 'today' || initialSubTab === 'appointments') {
        setSubPage(initialSubTab);
      } else if (initialSubTab === 'list') {
        setSubPage('all');
      }
    }
  }, [medShortcutSeq, initialSubTab, setSubPage]);

  const { loading, failed, status, pageStatus, todayDoses, medicines, history, historyTotal, loadMoreHistory, familyData, childrenList, loadAll } = useMedicineData();

  const {
    safetyMsg,
    skipTarget,
    setSkipTarget,
    missedTarget,
    setMissedTarget,
    snoozeTarget,
    setSnoozeTarget,
    lateTakenTarget,
    setLateTakenTarget,
    runSafely,
    handleDoseAction,
  } = useDoseActions(lang, loadAll);
  const [{ statusReasonTarget, statusPreset, statusCustomNote, deleteMedTarget }, {
    statusReasonTarget: setStatusReasonTarget,
    statusPreset: setStatusPreset,
    statusCustomNote: setStatusCustomNote,
    deleteMedTarget: setDeleteMedTarget,
  }] = useFields(() => ({
    statusReasonTarget: field<{ medicine: any; mode: 'pause' | 'resume' } | null>(null),
    statusPreset: '',
    statusCustomNote: '',
    deleteMedTarget: field<{ id: string; name: string } | null>(null),
  }));

  const medForm = useMedicineForm({ activeJourney, loadAll });
  const { reminderTimes, setReminderTimes, timeEditIndex, clockAddOpen, setClockAddOpen, customCalOpen, setCustomCalOpen, customDatesText, setCustomDatesText } =
    medForm;

  const family = useFamilyInvite(loadAll);
  const { setInviteModalOpen, setInviteError, inviteResult, revokeTarget, setRevokeTarget } = family;

  const apptCtrl = useAppointmentsManager({ lang, defaultType: 'Other Doctor Appointments', onChanged: loadAll });

  const openStatusReasonTarget = (target: { medicine: any; mode: 'pause' | 'resume' } | null) => {
    setStatusPreset('');
    setStatusCustomNote('');
    setStatusReasonTarget(target);
  };

  const openAddMedicine = () => {
    medForm.resetForm();
    medForm.setFormOpen(true);
  };

  // "Add medicine" on Home (no medicine yet) opens the add form here, once
  useEffect(() => {
    if (!getTabSessionValue('med:openAdd')) return;
    setTabSessionValue('med:openAdd', false);
    medForm.resetForm();
    medForm.setFormOpen(true);
  }, [medShortcutSeq, medForm]);

  const confirmDeleteMedicine = (id: string, name: string) => {
    setDeleteMedTarget({ id, name });
  };

  const executeDeleteMedicine = async () => {
    if (!deleteMedTarget) return;
    await apiRequest(`/medicines/${deleteMedTarget.id}`, { method: 'DELETE' });
    await cancelMedicineLocalNotifications(deleteMedTarget.id).catch(() => {});
    setDeleteMedTarget(null);
    await loadAll();
  };

  const totalMedsCount =
    medicines.active.length + medicines.paused.length + medicines.completedOrDiscontinued.length;
  const totalFamilyCount =
    (familyData.careProfiles || []).length +
    (familyData.caregivers || []).length +
    (familyData.monitoringPatients || []).length;

  const executePauseOrResume = async () => {
    if (!statusReasonTarget) return;
    const { medicine: med, mode } = statusReasonTarget;
    const reason = [statusPreset, statusCustomNote.trim()].filter(Boolean).join(' — ');
    setStatusReasonTarget(null);
    await runSafely(async () => {
      if (mode === 'pause') {
        await apiRequest(`/medicines/${med.id}/pause`, { method: 'POST', body: { reason } });
        await cancelMedicineLocalNotifications(med.id).catch(() => {});
      } else {
        const res = await apiRequest<{ upcomingDoses: any[]; medicine: any }>(`/medicines/${med.id}/resume`, {
          method: 'POST',
          body: { reason },
        });
        await scheduleUpcomingMedicineDoses(res.medicine, res.upcomingDoses).catch(() => {});
      }
      await loadAll();
    });
  };

  const goRoot = () => setSubPage('root');

  const renderSubPage = () => {
    if (subPage === 'appointments') {
      return (
        <AppointmentsSubPage
          ctrl={apptCtrl}
          parentBreadcrumb={t(lang, 'tab_medicines')}
          onBack={goRoot}
        />
      );
    }

    if (subPage === 'today') {
      return (
        <TodayDosesSubPage
          lang={lang}
          todayDoses={todayDoses}
          safetyMsg={safetyMsg}
          formatTime={formatTimeWithTag}
          onBack={goRoot}
          onAddMedicine={openAddMedicine}
          handleDoseAction={handleDoseAction}
          setLateTakenTarget={setLateTakenTarget}
          setSnoozeTarget={setSnoozeTarget}
          setSkipTarget={setSkipTarget}
          setMissedTarget={setMissedTarget}
        />
      );
    }

    if (subPage === 'all') {
      return (
        <AllMedicinesSubPage
          lang={lang}
          medicines={medicines}
          expandedMedGroup={expandedMedGroup}
          setExpandedMedGroup={setExpandedMedGroup}
          formatDate={formatDate}
          formatTimeWithTag={formatTimeWithTag}
          onBack={goRoot}
          onAddMedicine={openAddMedicine}
          onEditMedicine={medForm.openEditMedicine}
          onPauseResume={openStatusReasonTarget}
          onDeleteMedicine={confirmDeleteMedicine}
        />
      );
    }

    if (subPage === 'history') {
      return (
        <MedicineHistorySubPage
          lang={lang}
          history={history}
          total={historyTotal}
          onLoadMore={() => void loadMoreHistory()}
          loadStatus={pageStatus}
          formatDate={formatDate}
          formatTime={formatTimeWithTag}
          onBack={goRoot}
        />
      );
    }

    // subPage === 'family'
    return (
      <FamilySubPage
        lang={lang}
        familyData={familyData}
        inviteResult={inviteResult}
        onBack={goRoot}
        onInvite={() => {
          setInviteError(null);
          setInviteModalOpen(true);
        }}
        onRevoke={setRevokeTarget}
        loadAll={loadAll}
      />
    );
  };

  if (failed) return <RequestState status={status} retry={loadAll} />;
  if (loading) {
    return <SkeletonPage hero={110} cards={4} />;
  }

  return (
    <FadeInView style={{ flex: 1 }}>
      <RequestState status={status} retry={loadAll} />
      {subPage !== 'root' ? (
        renderSubPage()
      ) : (
        <MedicineRootPage
          lang={lang}
          safetyMsg={safetyMsg}
          todayCount={todayDoses.length}
          totalMedsCount={totalMedsCount}
          historyTotal={historyTotal}
          totalFamilyCount={totalFamilyCount}
          apptCtrl={apptCtrl}
          onAddMedicine={openAddMedicine}
          onOpenSubPage={setSubPage}
          onOpenPharmacy={onOpenPharmacy}
          onOpenDoctors={onOpenDoctors}
        />
      )}

      <FamilyInviteModal lang={lang} family={family} />

      {/* ADD / EDIT MEDICINE MANUAL MODAL */}
      <MedicineFormModal
        lang={lang}
        medForm={medForm}
        medicines={[...medicines.active, ...medicines.paused, ...medicines.completedOrDiscontinued]}
        childrenList={childrenList}
        formatDate={formatDate}
        formatTimeWithTag={formatTimeWithTag}
      />

      <ConfirmDialog
        visible={Boolean(deleteMedTarget)}
        title={t(lang, 'confirmDelete')}
        message={deleteMedTarget ? `${t(lang, 'delete')} ${deleteMedTarget.name}?` : ''}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteMedTarget(null)}
        onConfirm={executeDeleteMedicine}
      />

      <ConfirmDialog
        visible={Boolean(revokeTarget)}
        title={t(lang, 'revokeAccess')}
        message={
          revokeTarget
            ? `${t(lang, 'revokeAccess')}: ${revokeTarget.familyName} (${revokeTarget.relationship})?`
            : ''
        }
        confirmLabel={t(lang, 'revokeAccess')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={async () => {
          if (!revokeTarget) return;
          await apiRequest(`/family/${revokeTarget.id}`, { method: 'DELETE' });
          setRevokeTarget(null);
          loadAll();
        }}
      />

      {/* Changes the tapped reminder time, or adds one */}
      <ClockPickerModal
        visible={clockAddOpen}
        value={timeEditIndex !== null ? reminderTimes[timeEditIndex] ?? '09:00' : '20:00'}
        title={t(lang, 'addTime')}
        onSelect={(hhmm) => {
          if (timeEditIndex !== null) {
            const next = reminderTimes.map((x, i) => (i === timeEditIndex ? hhmm : x));
            setReminderTimes([...new Set(next)].sort());
          } else if (!reminderTimes.includes(hhmm)) {
            // Once / twice / three times daily have a set number of times: one more makes it a custom count
            if (['once_daily', 'twice_daily', 'three_times_daily'].includes(medForm.frequencyType)) {
              medForm.onSelectFrequency('custom_times_per_day');
            }
            setReminderTimes([...reminderTimes, hhmm].sort());
          }
        }}
        onClose={() => {
          setClockAddOpen(false);
          medForm.setTimeEditIndex(null);
        }}
      />

      <CalendarPickerModal
        visible={customCalOpen}
        title={t(lang, 'customDatesCalendar')}
        onSelect={(iso) => {
          const existing = customDatesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          if (!existing.includes(iso)) {
            setCustomDatesText([...existing, iso].sort().join(', '));
          }
        }}
        onClose={() => setCustomCalOpen(false)}
      />

      <DoseActionModals
        lang={lang}
        skipTarget={skipTarget}
        missedTarget={missedTarget}
        snoozeTarget={snoozeTarget}
        lateTakenTarget={lateTakenTarget}
        onCloseSkip={() => setSkipTarget(null)}
        onCloseMissed={() => setMissedTarget(null)}
        onCloseSnooze={() => setSnoozeTarget(null)}
        onCloseLateTaken={() => setLateTakenTarget(null)}
        onConfirmSkip={(dose, reason, opts) => {
          setSkipTarget(null);
          void handleDoseAction(dose, 'skip', { notes: reason, ...opts });
        }}
        onConfirmMissed={(dose, reason) => {
          setMissedTarget(null);
          void handleDoseAction(dose, 'missed', { notes: reason });
        }}
        onConfirmSnooze={(dose, minutes) => {
          setSnoozeTarget(null);
          void handleDoseAction(dose, 'snooze', { snoozeMinutes: minutes });
        }}
        onConfirmLateTaken={(dose, takenAt) => {
          setLateTakenTarget(null);
          void handleDoseAction(dose, 'taken', { takenAt });
        }}
      />

      {/* PAUSE / RESUME REASON MODAL */}
      <StatusReasonModal
        lang={lang}
        statusReasonTarget={statusReasonTarget}
        setStatusReasonTarget={setStatusReasonTarget}
        statusPreset={statusPreset}
        setStatusPreset={setStatusPreset}
        statusCustomNote={statusCustomNote}
        setStatusCustomNote={setStatusCustomNote}
        executePauseOrResume={executePauseOrResume}
      />

      <AppointmentsModals ctrl={apptCtrl} />
    </FadeInView>
  );
}
