import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../../api/client';
import { AlphaMomLoader, ConfirmDialog } from '../../components/CommonUI';
import { CalendarPickerModal, ClockPickerModal } from '../../components/DateTimePickers';
import {
  AppointmentsModals,
  AppointmentsSubPage,
  useAppointmentsManager,
} from '../../components/AppointmentsModal';
import { t, type Language } from '../../i18n/translations';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { useSessionState } from '../../preferences/tabSessionState';
import { DoseActionModals } from '../../components/DoseActionModals';
import {
  cancelMedicineLocalNotifications,
  scheduleUpcomingMedicineDoses,
} from '../../services/localNotifications';
import { getDetailedTimeTag } from '../../utils/listOrder';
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

// Last shortcut (from Home, a notification, etc.) already applied. Kept outside the component so a
// shortcut that mounts this screen still opens its sub-page, but a later remount does not repeat it.
let appliedShortcutSeq = 0;

export function MedicineScreen({
  lang,
  initialSubTab = 'today',
  medShortcutSeq = 0,
  medResetKey,
  activeJourney,
  onOpenPharmacy,
}: {
  lang: Language;
  initialSubTab?: MedSubTab;
  medShortcutSeq?: number;
  medResetKey?: number;
  activeJourney?: string;
  onOpenPharmacy: () => void;
}) {
  const { formatDate, formatTime } = useDateTimePrefs();
  const [subPage, setSubPage] = useSessionState<'root' | 'today' | 'all' | 'history' | 'family' | 'appointments'>(
    'med:subPage',
    () => (medShortcutSeq > 0 && (initialSubTab === 'family' || initialSubTab === 'history') ? initialSubTab : 'root')
  );
  const [expandedMedGroup, setExpandedMedGroup] = useSessionState<'active' | 'paused' | 'completed' | null>('med:expandedGroup', 'active');

  const formatTimeWithTag = useCallback(
    (hhmm: string) => {
      const tag = getDetailedTimeTag(hhmm);
      const tagKey =
        tag === 'morning'
          ? 'slotMorning'
          : tag === 'afternoon'
            ? 'slotAfternoon'
            : tag === 'evening'
              ? 'slotEvening'
              : tag === 'night'
                ? 'slotNight'
                : 'slotBedtime';
      return `${formatTime(hhmm)} • ${t(lang, tagKey)}`;
    },
    [formatTime, lang]
  );

  useEffect(() => {
    if (medResetKey) setSubPage('root');
  }, [medResetKey, setSubPage]);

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
      if (initialSubTab === 'family' || initialSubTab === 'history' || initialSubTab === 'today' || initialSubTab === 'appointments') {
        setSubPage(initialSubTab);
      } else if (initialSubTab === 'list') {
        setSubPage('all');
      }
    }
  }, [medShortcutSeq, initialSubTab, setSubPage]);

  const { loading, todayDoses, medicines, history, historyTotal, familyData, loadAll } = useMedicineData();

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
  const [statusReasonTarget, setStatusReasonTarget] = useState<{ medicine: any; mode: 'pause' | 'resume' } | null>(null);
  const [statusPreset, setStatusPreset] = useState('');
  const [statusCustomNote, setStatusCustomNote] = useState('');
  const [deleteMedTarget, setDeleteMedTarget] = useState<{ id: string; name: string } | null>(null);

  const medForm = useMedicineForm({ activeJourney, loadAll });
  const { reminderTimes, setReminderTimes, clockAddOpen, setClockAddOpen, customCalOpen, setCustomCalOpen, customDatesText, setCustomDatesText } =
    medForm;

  const family = useFamilyInvite(loadAll);
  const { setInviteModalOpen, setInviteError, inviteResult, revokeTarget, setRevokeTarget } = family;

  const apptCtrl = useAppointmentsManager({ lang, defaultType: 'Other', onChanged: loadAll });

  useEffect(() => {
    if (statusReasonTarget) {
      setStatusPreset('');
      setStatusCustomNote('');
    }
  }, [statusReasonTarget]);

  const openAddMedicine = () => {
    medForm.resetForm();
    medForm.setFormOpen(true);
  };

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
    (familyData.caregivers || []).length + (familyData.monitoringPatients || []).length;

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
          parentBreadcrumb={t(lang, 'bcMedicines')}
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
          formatTime={formatTime}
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
          onPauseResume={setStatusReasonTarget}
          onDeleteMedicine={confirmDeleteMedicine}
        />
      );
    }

    if (subPage === 'history') {
      return (
        <MedicineHistorySubPage
          lang={lang}
          history={history}
          formatDate={formatDate}
          formatTime={formatTime}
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

  if (loading) {
    return (
      <View style={styles.loaderCenter}>
        <AlphaMomLoader label={t(lang, 'mod_medicines')} subtitle={t(lang, 'loading')} />
      </View>
    );
  }

  return (
    <>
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
        />
      )}

      <FamilyInviteModal lang={lang} family={family} />

      {/* ADD / EDIT MEDICINE MANUAL MODAL */}
      <MedicineFormModal
        lang={lang}
        medForm={medForm}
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

      <ClockPickerModal
        visible={clockAddOpen}
        value="20:00"
        title={t(lang, 'addTime')}
        onSelect={(hhmm) => {
          if (!reminderTimes.includes(hhmm)) {
            setReminderTimes([...reminderTimes, hhmm].sort());
          }
        }}
        onClose={() => setClockAddOpen(false)}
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
        onConfirmSkip={(dose, reason) => {
          setSkipTarget(null);
          void handleDoseAction(dose, 'skip', { notes: reason });
        }}
        onConfirmMissed={(dose, reason) => {
          setMissedTarget(null);
          void handleDoseAction(dose, 'missed', { notes: reason });
        }}
        onConfirmSnooze={(dose, minutes) => {
          setSnoozeTarget(null);
          void handleDoseAction(dose, 'snooze', { snoozeMinutes: minutes });
        }}
        onConfirmLateTaken={(dose) => {
          setLateTakenTarget(null);
          void handleDoseAction(dose, 'taken');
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
    </>
  );
}
