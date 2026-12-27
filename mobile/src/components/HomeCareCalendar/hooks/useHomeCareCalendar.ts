import { isPending } from '../../../stores/operations';
import { useFields, field } from '../../../stores/useFields';
import { useMemo } from 'react';
import { } from 'react-native';
import { apiRequest } from '../../../api/client';
import type { AppointmentItem } from '../../AppointmentsModal';
import { t, type Language } from '../../../i18n/translations';
import { addDays, getTodayIstDate } from '@shared/dateUtils';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { getNotificationPrefs } from '../../../preferences/notificationPrefs';
import { useSessionState } from '../../../preferences/tabSessionState';
import {
  applyDoseActionToLocalNotification,
  triggerWebOrFallbackToast,
} from '../../../services/localNotifications';
import type { MainTab } from '../../../screens/DashboardScreen';
import { buildDaySubPageContent } from '../daySubPageContent';
import { calendarLogActions, MONTH_NAMES, type LegendFilterKey } from '../utils';
import { useCalendarData } from './useCalendarData';
import { useCalendarIndexes } from './useCalendarIndexes';
import { usePeriodModal } from './usePeriodModal';
import { showAppAlert } from '../../CommonUI';
import { usePhaseProfile } from '../../../state/useActiveMode';
import { getVisibleCalendarLegend, isModuleVisible } from '@shared/phaseProfile';

export function useHomeCareCalendar({
  lang,
  activeJourney,
  refreshTrigger,
  onNavigateTab,
  onDataChanged,
  onCloseDaySubPage,
}: {
  lang: Language;
  activeJourney?: string;
  refreshTrigger?: number;
  onNavigateTab: (tab: MainTab) => void;
  onDataChanged: () => void | Promise<void>;
  onCloseDaySubPage?: () => void;
}) {
  const { formatDate, formatTime, formatTimeWithSlot } = useDateTimePrefs();
  const today = getTodayIstDate();

  const [calMonth, setCalMonth] = useSessionState<{ year: number; month: number }>('homeCal:month', () => {
    const [year, month] = today.split('-').map(Number);
    return { year, month: month - 1 };
  });
  const [selectedDate, setSelectedDate] = useSessionState<string>('homeCal:selectedDate', today);
  const [storedFilters, setActiveFilters] = useSessionState<LegendFilterKey[]>('homeCal:filters', []);
  // Her phase decides the legend chips and the dots (PHASES-BRIEF.md); a filter kept from
  // another phase for a chip no longer shown is ignored
  const profile = usePhaseProfile();
  const legendKeys = useMemo(() => getVisibleCalendarLegend(profile) as LegendFilterKey[], [profile]);
  const legendOn = (key: LegendFilterKey) => legendKeys.includes(key);
  // Same array between renders, so effects keyed on it run only when the filters change
  const activeFilters = useMemo(() => storedFilters.filter((k) => legendKeys.includes(k)), [storedFilters, legendKeys]);
  const [{ skipTarget, snoozeTarget }, { skipTarget: setSkipTarget, snoozeTarget: setSnoozeTarget }] = useFields(() => ({ skipTarget: field<any | null>(null), snoozeTarget: field<any | null>(null) }));

  const {
    fertility,
    appointments: allAppointments,
    childrenList: allChildren,
    vaccines: allVaccines,
    activeMedicines,
    selectedDateDoses,
    milestones: allMilestones,
    dailyLogs,
    loaded,
    calendarStatus,
    loadCalendarData,
    loadSelectedDateDoses,
  } = useCalendarData({ lang, refreshTrigger, selectedDate });
  // Records of a hidden module are not drawn (nothing is deleted)
  const childrenOn = isModuleVisible(profile, 'children');
  const childrenList = childrenOn ? allChildren : [];
  // A child's visit needs the Child module too
  const appointments = useMemo(
    () => (childrenOn ? allAppointments : allAppointments.filter((a: any) => !a.childId)),
    [allAppointments, childrenOn]
  );
  const vaccines = legendOn('vaccination') ? allVaccines : [];
  const milestones = useMemo(
    () => allMilestones.filter((m) => !m.module || isModuleVisible(profile, m.module)),
    [allMilestones, profile]
  );

  // "+ Log" chooser modal
  const [{ logMenuOpen }, { logMenuOpen: setLogMenuOpen }] = useFields(() => ({ logMenuOpen: false }));
  // Daily log dialog (sleep, water, kicks) for the selected day
  const [{ dailyLogOpen }, { dailyLogOpen: setDailyLogOpen }] = useFields(() => ({ dailyLogOpen: false }));
  const dailyLogByDate = useMemo(() => new Map(dailyLogs.map((l) => [String(l.date), l])), [dailyLogs]);

  // Appointment add/edit modal
  const [{ apptModalOpen, editingAppt, deleteApptId }, {
    apptModalOpen: setApptModalOpen,
    editingAppt: setEditingAppt,
    deleteApptId: setDeleteApptId,
  }] = useFields(() => ({
    apptModalOpen: false,
    editingAppt: field<AppointmentItem | null>(null),
    deleteApptId: field<string | null>(null),
  }));

  const {
    msg,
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
  } = usePeriodModal({ lang, today, selectedDate, fertility, loadCalendarData, onDataChanged });

  const {
    cycleOverlay,
    apptByDate,
    vaxByDate,
    milestonesByDate,
    weekRows,
    headerYear,
    headerMonth,
    visibleMedicineMap,
    selScheduledFallback,
  } = useCalendarIndexes({
    lang,
    calMonth,
    selectedDate,
    fertility,
    appointments,
    childrenList,
    vaccines,
    activeMedicines,
    selectedDateDoses,
    milestones,
    // Period predictions, fertile window and ovulation only where their chips show
    predictions: legendOn('fertile'),
  });

  const confirmDeleteAppt = async () => {
    if (!deleteApptId) return;
    await apiRequest(`/appointments/${deleteApptId}`, { method: 'DELETE' });
    setDeleteApptId(null);
    await loadCalendarData();
    await onDataChanged();
  };

  const handleDoseAction = async (
    dose: any,
    action: 'taken' | 'snooze' | 'skip',
    opts?: { snoozeMinutes?: number; notes?: string; skipScope?: 'single' | 'today' | 'until_date'; skipUntilDate?: string; skipUntilTime?: string; takenAt?: string }
  ) => {
    try {
      const snoozeMins =
        action === 'snooze'
          ? (opts?.snoozeMinutes ?? (await getNotificationPrefs()).snoozeMinutes)
          : 15;
      if (isPending('POST', `/medicines/doses/${dose.id}/action`)) return;
      const res = await apiRequest<{ safetyGuidance?: string; skippedIds?: string[] }>(`/medicines/doses/${dose.id}/action`, {
        method: 'POST',
        body: {
          action,
          snoozeMinutes: snoozeMins,
          ...(typeof opts?.notes === 'string' && opts.notes.trim() ? { notes: opts.notes.trim() } : {}),
          ...(opts?.skipScope ? { skipScope: opts.skipScope } : {}),
          ...(opts?.skipUntilDate ? { skipUntilDate: opts.skipUntilDate } : {}),
          ...(opts?.skipUntilTime ? { skipUntilTime: opts.skipUntilTime } : {}),
          ...(opts?.takenAt ? { takenAt: opts.takenAt } : {}),
        },
      });
      if (res.safetyGuidance) {
        triggerWebOrFallbackToast('AlphaMom Care Safety Notice', res.safetyGuidance);
      }
      await applyDoseActionToLocalNotification(dose, action, snoozeMins).catch(() => {});
      for (const extraId of res.skippedIds || []) {
        if (extraId !== dose.id) {
          await applyDoseActionToLocalNotification({ ...dose, id: extraId }, 'skip', snoozeMins).catch(() => {});
        }
      }
      await loadSelectedDateDoses(selectedDate);
      await onDataChanged();
    } catch (err: any) {
      showAppAlert({ title: t(lang, 'actionFailed'), message: err?.message || '' });
    }
  };

  const monthLabel = (() => {
    try {
      const loc = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-US';
      return new Intl.DateTimeFormat(loc, { month: 'long' }).format(new Date(headerYear, headerMonth, 1));
    } catch {
      return MONTH_NAMES[headerMonth];
    }
  })();

  const stepBackward = () => {
    setCalMonth((prev) =>
      prev.month === 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month: prev.month - 1 }
    );
  };

  const stepForward = () => {
    setCalMonth((prev) =>
      prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 }
    );
  };

  const [todayYear, todayMonthNum] = today.split('-').map(Number);
  const isCurrentMonthAndDay =
    headerYear === todayYear && headerMonth === todayMonthNum - 1 && selectedDate === today;

  const jumpToToday = () => {
    const [y, m] = today.split('-').map(Number);
    setCalMonth({ year: y, month: m - 1 });
    setSelectedDate(today);
  };

  const stepSelectedDay = (delta: number) => {
    const next = addDays(selectedDate, delta);
    setSelectedDate(next);
    const [ny, nm] = next.split('-').map(Number);
    setCalMonth({ year: ny, month: nm - 1 });
  };

  // Selected day items
  const selLoggedCycle = legendOn('period') ? cycleOverlay.findLoggedCycleForDay(selectedDate) : undefined;
  const selPredictedPeriod = !selLoggedCycle && cycleOverlay.isPredictedPeriod(selectedDate);
  const selOvulation = cycleOverlay.isOvulationDay(selectedDate);
  const selFertile = cycleOverlay.isFertileDay(selectedDate);
  const selAppts = apptByDate.get(selectedDate) || [];
  const selVaccines = vaxByDate.get(selectedDate) || [];
  const selMilestones = milestonesByDate.get(selectedDate) || [];
  const selDailyLog = dailyLogByDate.get(selectedDate) ?? null;

  const toggleLegendFilter = (key: LegendFilterKey) => {
    setActiveFilters((prev) => {
      const next = prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key];
      // Every filter picked is the same as none
      const shown = next.filter(legendOn);
      return shown.length === legendKeys.length ? [] : shown;
    });
  };

  const hasActiveFilter = activeFilters.length > 0;
  const shown = (key: LegendFilterKey) => legendOn(key) && (!hasActiveFilter || activeFilters.includes(key));
  const showPeriod = shown('period');
  const showFertile = shown('fertile');
  const showOvulation = shown('ovulation');
  const showAppointment = shown('appointment');
  const showVaccination = shown('vaccination');
  const showMedicine = shown('medicine');
  const showMilestone = shown('milestone');
  const showDailyLog = shown('dailyLog');

  const visLoggedCycle = showPeriod ? selLoggedCycle : null;
  const visPredictedPeriod = showPeriod && selPredictedPeriod;
  const visOvulation = showOvulation && selOvulation;
  const visFertile = showFertile && selFertile;
  const visAppts = showAppointment ? selAppts : [];
  const visVaccines = showVaccination ? selVaccines : [];
  const visMilestones = showMilestone ? selMilestones : [];
  const visDateDoses = showMedicine ? selectedDateDoses : [];
  const visScheduledFallback = showMedicine ? selScheduledFallback : [];

  const selectedDateEventCount =
    (visLoggedCycle ? 1 : 0) +
    (visPredictedPeriod ? 1 : 0) +
    (visOvulation || visFertile ? 1 : 0) +
    visAppts.length +
    visVaccines.length +
    visMilestones.length +
    (showDailyLog && selDailyLog ? 1 : 0) +
    (visDateDoses.length > 0 ? visDateDoses.length : visScheduledFallback.length);

  const selectedDayCategoryCounts: Record<LegendFilterKey, number> = {
    period: (selLoggedCycle ? 1 : 0) + (selPredictedPeriod ? 1 : 0),
    fertile: selFertile && !selOvulation ? 1 : 0,
    ovulation: selOvulation ? 1 : 0,
    appointment: selAppts.length,
    vaccination: selVaccines.length,
    medicine: selectedDateDoses.length > 0 ? selectedDateDoses.length : selScheduledFallback.length,
    milestone: selMilestones.length,
    dailyLog: selDailyLog ? 1 : 0,
  };
  const selectedDayTotalAll =
    selectedDayCategoryCounts.period +
    selectedDayCategoryCounts.fertile +
    selectedDayCategoryCounts.ovulation +
    selectedDayCategoryCounts.appointment +
    selectedDayCategoryCounts.vaccination +
    selectedDayCategoryCounts.medicine +
    selectedDayCategoryCounts.milestone +
    selectedDayCategoryCounts.dailyLog;

  const getDaySubPageContent = (
    expandedLegend: LegendFilterKey | null,
    onToggleLegend: (key: LegendFilterKey) => void
  ) =>
    buildDaySubPageContent(
      {
        lang,
        today,
        selectedDate,
        formatDate,
        formatTime,
        formatTimeWithSlot: (v: string | null | undefined) => formatTimeWithSlot(v, lang),
        hasActiveFilter,
        activeFilters,
        selLoggedCycle,
        selPredictedPeriod,
        selFertile,
        selOvulation,
        selAppts,
        selVaccines,
        selMilestones,
        selDailyLog,
        showKicks: activeJourney === 'pregnancy',
        openDailyLog: () => setDailyLogOpen(true),
        selectedDateDoses,
        selScheduledFallback,
        openEditPeriodModal,
        setEditingAppt,
        setApptModalOpen,
        setDeleteApptId,
        setSnoozeTarget,
        setSkipTarget,
        handleDoseAction,
        onCloseDaySubPage,
        onNavigateTab,
      },
      expandedLegend,
      onToggleLegend
    );

  const logActions = calendarLogActions(legendKeys, activeFilters, selectedDate > today);
  const clearFilters = () => setActiveFilters([]);

  return {
    loaded,
    calendarStatus,
    lang,
    activeJourney,
    today,
    formatDate,
    formatTime,
    headerMonth,
    headerYear,
    weekRows,
    monthLabel,
    stepBackward,
    stepForward,
    stepSelectedDay,
    jumpToToday,
    isCurrentMonthAndDay,
    selectedDate,
    setSelectedDate,
    msg,
    activeFilters,
    setActiveFilters,
    hasActiveFilter,
    legendKeys,
    toggleLegendFilter,
    clearFilters,
    skipTarget,
    setSkipTarget,
    snoozeTarget,
    setSnoozeTarget,
    handleDoseAction,
    showPeriod,
    showOvulation,
    showFertile,
    showAppointment,
    showVaccination,
    showMedicine,
    showMilestone,
    showDailyLog,
    dailyLogByDate,
    dailyLogOpen,
    setDailyLogOpen,
    cycleOverlay,
    apptByDate,
    vaxByDate,
    visibleMedicineMap,
    milestonesByDate,
    selectedDateEventCount,
    selectedDayCategoryCounts,
    selectedDayTotalAll,
    getDaySubPageContent,
    selLoggedCycle,
    logActions,
    canLog: Object.values(logActions).some(Boolean),
    openLog: () => logActions.dailyLog ? setDailyLogOpen(true) : setLogMenuOpen(true),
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
  };
}

export type HomeCalendarController = ReturnType<typeof useHomeCareCalendar>;
