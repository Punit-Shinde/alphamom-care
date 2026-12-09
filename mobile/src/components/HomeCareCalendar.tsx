import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { AppointmentFormModal, type AppointmentItem } from './AppointmentsModal';
import {
  Card,
  CollapsibleSection,
  ConfirmDialog,
  FormModal,
  InfoNotice,
  LabeledInput,
  PillBadge,
  PrimaryButton,
  SectionTitle,
} from './CommonUI';
import { DatePickerField } from './DateTimePickers';
import {
  t,
  translateAppointmentType,
  translateFoodInstruction,
  translateStatusLabel,
  type Language,
} from '../i18n/translations';
import { addDays, diffDays, getTodayIstDate } from '../offline/dateUtils';
import { generateScheduledOccurrences, type FrequencyType } from '../offline/domainEngines';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import {
  applyDoseActionToLocalNotification,
  triggerWebOrFallbackToast,
} from '../services/localNotifications';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../theme';
import type { MainTab } from '../screens/DashboardScreen';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface CareMilestone {
  date: string;
  title: string;
  subtitle?: string;
  badge: string;
  tab: MainTab;
}

export function HomeCareCalendar({
  lang,
  refreshTrigger,
  onNavigateTab,
  onDataChanged,
}: {
  lang: Language;
  refreshTrigger?: number;
  onNavigateTab: (tab: MainTab) => void;
  onDataChanged: () => void | Promise<void>;
}) {
  const { formatDate, formatTime } = useDateTimePrefs();
  const mountedRef = useRef(true);
  const today = getTodayIstDate();

  const [showLegend, setShowLegend] = useState(false);
  const [calMonth, setCalMonth] = useState(() => {
    const [year, month] = today.split('-').map(Number);
    return { year, month: month - 1 };
  });
  const [selectedDate, setSelectedDate] = useState<string>(today);

  // Domain datasets
  const [fertility, setFertility] = useState<any>(null);
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [vaccines, setVaccines] = useState<any[]>([]);
  const [activeMedicines, setActiveMedicines] = useState<any[]>([]);
  const [selectedDateDoses, setSelectedDateDoses] = useState<any[]>([]);
  const [milestones, setMilestones] = useState<CareMilestone[]>([]);
  const [msg, setMsg] = useState('');

  // Selected date details modal & "+ Log" chooser modal
  const [dayModalOpen, setDayModalOpen] = useState(false);
  const [logMenuOpen, setLogMenuOpen] = useState(false);

  // Period add/edit modal
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [editingCycleId, setEditingCycleId] = useState<string | null>(null);
  const [periodStart, setPeriodStart] = useState(today);
  const [periodEnd, setPeriodEnd] = useState('');
  const [periodNotes, setPeriodNotes] = useState('');
  const [modalError, setModalError] = useState('');
  const [modalFieldErrors, setModalFieldErrors] = useState<Record<string, string>>({});
  const [deletePeriodId, setDeletePeriodId] = useState<string | null>(null);

  // Appointment add/edit modal
  const [apptModalOpen, setApptModalOpen] = useState(false);
  const [editingAppt, setEditingAppt] = useState<AppointmentItem | null>(null);
  const [deleteApptId, setDeleteApptId] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadCalendarData = useCallback(async () => {
    const [fRes, aRes, cRes, mRes, pRes, ivfRes, iuiRes] = await Promise.allSettled([
      apiRequest('/fertility'),
      apiRequest<{ appointments: AppointmentItem[] }>('/appointments'),
      apiRequest<{ children: any[] }>('/children'),
      apiRequest<{ active: any[] }>('/medicines'),
      apiRequest<any>('/pregnancy'),
      apiRequest<{ cycles: any[] }>('/ivf'),
      apiRequest<{ cycles: any[] }>('/iui'),
    ]);

    if (!mountedRef.current) return;

    if (fRes.status === 'fulfilled') setFertility(fRes.value);
    if (aRes.status === 'fulfilled') setAppointments(aRes.value.appointments || []);
    if (mRes.status === 'fulfilled') setActiveMedicines(mRes.value.active || []);

    if (cRes.status === 'fulfilled') {
      const children = cRes.value.children || [];
      if (children.length === 0) {
        setVaccines([]);
      } else {
        const vaxResults = await Promise.allSettled(
          children.map(async (ch) => {
            const v = await apiRequest<{ governmentSchedule?: any[]; customVaccines?: any[] }>(
              `/children/${ch.id}/vaccines`
            );
            const all = [...(v.governmentSchedule || []), ...(v.customVaccines || [])];
            return all.map((item) => ({ ...item, childName: ch.name }));
          })
        );
        if (!mountedRef.current) return;
        const flat: any[] = [];
        for (const r of vaxResults) {
          if (r.status === 'fulfilled') flat.push(...r.value);
        }
        setVaccines(flat);
      }
    }

    const collectedMilestones: CareMilestone[] = [];
    const pushMilestone = (
      date: string | null | undefined,
      title: string,
      badge: string,
      tab: MainTab,
      subtitle?: string
    ) => {
      if (typeof date === 'string' && ISO_DATE_RE.test(date)) {
        collectedMilestones.push({ date, title, badge, tab, subtitle });
      }
    };

    if (pRes.status === 'fulfilled' && pRes.value?.activePregnancy) {
      const preg = pRes.value.activePregnancy;
      const pregBadge = t(lang, 'sub_pregnancy');
      pushMilestone(preg.lmpDate, t(lang, 'lmpDate'), pregBadge, 'pregnancy');
      if (preg.pregnancyStartDate && preg.pregnancyStartDate !== preg.lmpDate) {
        pushMilestone(preg.pregnancyStartDate, t(lang, 'pregConfirmStartDate'), pregBadge, 'pregnancy');
      }
      pushMilestone(preg.eddDate, t(lang, 'eddLabel'), pregBadge, 'pregnancy');
      for (const s of preg.ultrasoundRecords || []) {
        pushMilestone(s.date, s.scanType || t(lang, 'ultrasoundScansTitle'), pregBadge, 'pregnancy', s.findings);
      }
      for (const m of preg.milestones || []) {
        pushMilestone(m.date, m.title || t(lang, 'pregnancyMilestonesTitle'), pregBadge, 'pregnancy', m.notes);
      }
    }

    if (ivfRes.status === 'fulfilled') {
      const ivfBadge = t(lang, 'sub_ivf');
      for (const c of ivfRes.value.cycles || []) {
        const clinicSub = c.clinicName || undefined;
        pushMilestone(c.startDate, t(lang, 'ivfStartDate'), ivfBadge, 'pregnancy', clinicSub);
        pushMilestone(c.stimulationStartDate, t(lang, 'stimStartDate'), ivfBadge, 'pregnancy', clinicSub);
        pushMilestone(c.eggRetrievalDate, t(lang, 'eggRetrievalDate'), ivfBadge, 'pregnancy', clinicSub);
        pushMilestone(c.embryoTransferDate, t(lang, 'embryoTransferDate'), ivfBadge, 'pregnancy', clinicSub);
        pushMilestone(c.betaHcgDate, t(lang, 'betaHcgReminder'), ivfBadge, 'pregnancy', c.betaHcgResult || clinicSub);
      }
    }

    if (iuiRes.status === 'fulfilled') {
      const iuiBadge = t(lang, 'sub_iui');
      for (const c of iuiRes.value.cycles || []) {
        const clinicSub = c.clinicName || undefined;
        pushMilestone(c.startDate, t(lang, 'iuiStartDate'), iuiBadge, 'pregnancy', clinicSub);
        pushMilestone(c.triggerInjectionDate, t(lang, 'triggerInjectionDate'), iuiBadge, 'pregnancy', c.triggerInjectionTime || clinicSub);
        pushMilestone(c.iuiProcedureDate, t(lang, 'iuiProcedureDate'), iuiBadge, 'pregnancy', clinicSub);
        pushMilestone(c.pregnancyTestDate, t(lang, 'pregTestRemDate'), iuiBadge, 'pregnancy', c.pregnancyTestResult || clinicSub);
      }
    }

    setMilestones(collectedMilestones);
  }, [lang]);

  const loadSelectedDateDoses = useCallback(async (dateStr: string) => {
    try {
      const res = await apiRequest<{ doses: any[] }>(`/medicines/doses/today?date=${dateStr}`);
      if (mountedRef.current) setSelectedDateDoses(res.doses || []);
    } catch {
      if (mountedRef.current) setSelectedDateDoses([]);
    }
  }, []);

  useEffect(() => {
    void loadCalendarData();
  }, [loadCalendarData, refreshTrigger]);

  useEffect(() => {
    void loadSelectedDateDoses(selectedDate);
  }, [selectedDate, loadSelectedDateDoses, refreshTrigger]);

  const periodHistory: any[] = useMemo(() => fertility?.periodHistory || [], [fertility]);

  const cycleOverlay = useMemo(() => {
    const est = fertility?.estimates;
    const avgLen = Math.min(
      45,
      Math.max(20, Math.round(est?.avgCycleLength || fertility?.profile?.avgCycleLength || 28))
    );
    const isIrreg = Boolean(est?.irregularCycles ?? fertility?.profile?.irregularCycles);
    const fertOffsetStart = isIrreg ? -6 : -5;
    const fertOffsetEnd = isIrreg ? 2 : 1;

    const chronological = [...periodHistory]
      .filter((c) => typeof c.startDate === 'string' && ISO_DATE_RE.test(c.startDate))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    const windows: Array<{ ovulationDate: string; fertileStart: string; fertileEnd: string }> = [];
    const predictedPeriods: string[] = [];

    for (let i = 0; i < chronological.length; i++) {
      const curStart = chronological[i].startDate;
      const nextStart = chronological[i + 1]?.startDate || addDays(curStart, avgLen);
      const ovDate = addDays(nextStart, -14);
      windows.push({
        ovulationDate: ovDate,
        fertileStart: addDays(ovDate, fertOffsetStart),
        fertileEnd: addDays(ovDate, fertOffsetEnd),
      });
    }

    if (chronological.length > 0) {
      let anchorStart = chronological[chronological.length - 1].startDate;
      for (let p = 0; p < 3; p++) {
        const nextPeriod = addDays(anchorStart, avgLen);
        predictedPeriods.push(nextPeriod);
        const upcomingNext = addDays(nextPeriod, avgLen);
        const ovDate = addDays(upcomingNext, -14);
        windows.push({
          ovulationDate: ovDate,
          fertileStart: addDays(ovDate, fertOffsetStart),
          fertileEnd: addDays(ovDate, fertOffsetEnd),
        });
        anchorStart = nextPeriod;
      }
    }

    const findLoggedCycleForDay = (ds: string) =>
      periodHistory.find((c: any) => {
        if (!c.startDate) return false;
        if (c.endDate) return ds >= c.startDate && ds <= c.endDate;
        return ds === c.startDate;
      });

    const isPredictedPeriod = (ds: string) =>
      Boolean(est?.expectedNextPeriodDate === ds || predictedPeriods.includes(ds));

    const isPeriodDay = (ds: string) => Boolean(isPredictedPeriod(ds) || findLoggedCycleForDay(ds));
    const isOvulationDay = (ds: string) => windows.some((w) => w.ovulationDate === ds);
    const isFertileDay = (ds: string) =>
      windows.some((w) => ds >= w.fertileStart && ds <= w.fertileEnd);

    return { findLoggedCycleForDay, isPredictedPeriod, isPeriodDay, isOvulationDay, isFertileDay };
  }, [fertility, periodHistory]);

  const apptByDate = useMemo(() => {
    const map = new Map<string, AppointmentItem[]>();
    for (const a of appointments) {
      if (!a.appointmentDate) continue;
      const list = map.get(a.appointmentDate) || [];
      list.push(a);
      map.set(a.appointmentDate, list);
    }
    return map;
  }, [appointments]);

  const vaxByDate = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const v of vaccines) {
      const ds = v.actualDate || v.recommendedDate;
      if (!ds) continue;
      const list = map.get(ds) || [];
      list.push(v);
      map.set(ds, list);
    }
    return map;
  }, [vaccines]);

  const milestonesByDate = useMemo(() => {
    const map = new Map<string, CareMilestone[]>();
    for (const m of milestones) {
      const list = map.get(m.date) || [];
      list.push(m);
      map.set(m.date, list);
    }
    return map;
  }, [milestones]);

  // Month grid rows & visible date range
  const { weekRows, rangeStart, rangeEnd, headerYear, headerMonth } = useMemo(() => {
    const { year, month } = calMonth;
    const firstDay = new Date(Date.UTC(year, month, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const mm = String(month + 1).padStart(2, '0');
    const cells: Array<{ day: number | null; dateStr: string | null }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, dateStr: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, dateStr: `${year}-${mm}-${String(d).padStart(2, '0')}` });
    }
    while (cells.length % 7 !== 0) cells.push({ day: null, dateStr: null });
    const rows: Array<Array<{ day: number | null; dateStr: string | null }>> = [];
    for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
    return {
      weekRows: rows,
      rangeStart: `${year}-${mm}-01`,
      rangeEnd: `${year}-${mm}-${String(daysInMonth).padStart(2, '0')}`,
      headerYear: year,
      headerMonth: month,
    };
  }, [calMonth]);

  // Medicine occurrences across the visible date range
  const visibleMedicineMap = useMemo(() => {
    const span = Math.max(1, diffDays(rangeStart, rangeEnd) + 1);
    const map = new Map<string, Array<{ medicine: any; scheduledTime: string }>>();

    for (const med of activeMedicines) {
      if (!med.startDate || !med.endDate || !med.frequencyType || !med.reminderTimes?.length) continue;
      if (med.endDate < rangeStart || med.startDate > rangeEnd) continue;
      try {
        const occs = generateScheduledOccurrences(
          {
            startDate: med.startDate,
            endDate: med.endDate,
            frequencyType: med.frequencyType as FrequencyType,
            frequencyConfig: med.frequencyConfig || {},
            reminderTimes: med.reminderTimes,
          },
          rangeStart,
          span
        );
        for (const o of occs) {
          if (o.scheduledDate < rangeStart || o.scheduledDate > rangeEnd) continue;
          const arr = map.get(o.scheduledDate) || [];
          arr.push({ medicine: med, scheduledTime: o.scheduledTime });
          map.set(o.scheduledDate, arr);
        }
      } catch {
        // ignore invalid medicine frequency
      }
    }
    return map;
  }, [activeMedicines, rangeStart, rangeEnd]);

  // Period Modal helpers
  const openAddPeriodModal = (initialStart?: string) => {
    setEditingCycleId(null);
    setPeriodStart(initialStart || selectedDate || today);
    setPeriodEnd('');
    setPeriodNotes('');
    setModalError('');
    setModalFieldErrors({});
    setPeriodModalOpen(true);
  };

  const openEditPeriodModal = (cycle: any) => {
    setEditingCycleId(cycle.id);
    setPeriodStart(cycle.startDate || today);
    setPeriodEnd(cycle.endDate || '');
    setPeriodNotes(cycle.notes || '');
    setModalError('');
    setModalFieldErrors({});
    setPeriodModalOpen(true);
  };

  const savePeriodModal = async () => {
    setModalError('');
    const errs: Record<string, string> = {};
    if (!periodStart) errs.periodStart = 'Period Start Date is required.';
    if (periodStart && periodEnd && periodEnd < periodStart) {
      errs.periodEnd = 'Period End Date cannot be earlier than Start Date.';
    }
    if (Object.keys(errs).length > 0) {
      setModalFieldErrors(errs);
      return;
    }
    setModalFieldErrors({});
    const irregular = Boolean(fertility?.profile?.irregularCycles);
    try {
      if (editingCycleId) {
        await apiRequest(`/fertility/cycles/${editingCycleId}`, {
          method: 'PUT',
          body: {
            startDate: periodStart,
            endDate: periodEnd || null,
            isIrregular: irregular,
            notes: periodNotes,
          },
        });
        setMsg(t(lang, 'updatePeriodEntry'));
      } else {
        await apiRequest('/fertility/cycles', {
          method: 'POST',
          body: {
            startDate: periodStart,
            endDate: periodEnd || null,
            cycleLength: fertility?.profile?.avgCycleLength || 28,
            isIrregular: irregular,
            notes: periodNotes,
          },
        });
        setMsg(t(lang, 'logPeriod'));
      }
      setPeriodModalOpen(false);
      await loadCalendarData();
      await onDataChanged();
    } catch (e) {
      setModalError(e instanceof Error ? e.message : 'Failed to save period entry');
    }
  };

  const executeDeletePeriod = async () => {
    if (!deletePeriodId) return;
    await apiRequest(`/fertility/cycles/${deletePeriodId}`, { method: 'DELETE' });
    setDeletePeriodId(null);
    await loadCalendarData();
    await onDataChanged();
  };

  const confirmDeleteAppt = async () => {
    if (!deleteApptId) return;
    await apiRequest(`/appointments/${deleteApptId}`, { method: 'DELETE' });
    setDeleteApptId(null);
    await loadCalendarData();
    await onDataChanged();
  };

  const handleDoseAction = async (dose: any, action: 'taken' | 'snooze' | 'skip') => {
    try {
      const res = await apiRequest<{ safetyGuidance?: string }>(`/medicines/doses/${dose.id}/action`, {
        method: 'POST',
        body: { action, snoozeMinutes: 15 },
      });
      if (res.safetyGuidance) {
        triggerWebOrFallbackToast('AlphaMom Care Safety Notice', res.safetyGuidance);
      }
      await applyDoseActionToLocalNotification(dose, action).catch(() => {});
      await loadSelectedDateDoses(selectedDate);
      await onDataChanged();
    } catch (err: any) {
      Alert.alert(t(lang, 'actionFailed'), err?.message || '');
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

  // Selected day items
  const selLoggedCycle = cycleOverlay.findLoggedCycleForDay(selectedDate);
  const selPredictedPeriod = !selLoggedCycle && cycleOverlay.isPredictedPeriod(selectedDate);
  const selOvulation = cycleOverlay.isOvulationDay(selectedDate);
  const selFertile = cycleOverlay.isFertileDay(selectedDate);
  const selAppts = apptByDate.get(selectedDate) || [];
  const selVaccines = vaxByDate.get(selectedDate) || [];
  const selMilestones = milestonesByDate.get(selectedDate) || [];

  const selScheduledFallback = useMemo(() => {
    if (selectedDateDoses.length > 0) return [];
    const fromVisible = visibleMedicineMap.get(selectedDate);
    if (fromVisible) return fromVisible;
    const out: Array<{ medicine: any; scheduledTime: string }> = [];
    for (const med of activeMedicines) {
      if (!med.startDate || !med.endDate || selectedDate < med.startDate || selectedDate > med.endDate) continue;
      if (!med.frequencyType || !med.reminderTimes?.length) continue;
      try {
        const occs = generateScheduledOccurrences(
          {
            startDate: med.startDate,
            endDate: med.endDate,
            frequencyType: med.frequencyType as FrequencyType,
            frequencyConfig: med.frequencyConfig || {},
            reminderTimes: med.reminderTimes,
          },
          selectedDate,
          1
        );
        for (const o of occs) {
          if (o.scheduledDate === selectedDate) {
            out.push({ medicine: med, scheduledTime: o.scheduledTime });
          }
        }
      } catch {
        // ignore
      }
    }
    return out.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
  }, [selectedDateDoses.length, visibleMedicineMap, selectedDate, activeMedicines]);

  const selectedDateEventCount =
    (selLoggedCycle ? 1 : 0) +
    (selPredictedPeriod ? 1 : 0) +
    (selOvulation || selFertile ? 1 : 0) +
    selAppts.length +
    selVaccines.length +
    selMilestones.length +
    (selectedDateDoses.length > 0 ? selectedDateDoses.length : selScheduledFallback.length);

  const hasAnyEventOnSelectedDate = selectedDateEventCount > 0;

  return (
    <Card style={styles.calendarCard}>
      {/* Header */}
      <SectionTitle title={t(lang, 'careCalendarTitle')} subtitle={t(lang, 'tapDateForDetails')} />

      {/* Month & Navigation Bar */}
      <View style={styles.monthBar}>
        <TouchableOpacity
          onPress={stepBackward}
          accessibilityRole="button"
          accessibilityLabel="Previous"
          style={styles.calNavBtn}
        >
          <Ionicons name="chevron-back" size={18} color={COLORS.deepTeal} />
        </TouchableOpacity>
        <View style={styles.monthTitleWrap}>
          <Text style={styles.monthHeader}>
            {monthLabel} {headerYear}
          </Text>
          {!isCurrentMonthAndDay ? (
            <TouchableOpacity onPress={jumpToToday} accessibilityRole="button" style={styles.todayChip}>
              <Text style={styles.todayChipTxt}>{t(lang, 'todayBtn')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <TouchableOpacity
          onPress={stepForward}
          accessibilityRole="button"
          accessibilityLabel="Next"
          style={styles.calNavBtn}
        >
          <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
        </TouchableOpacity>
      </View>

      {msg ? <InfoNotice text={msg} tone="aqua" /> : null}

      <View style={styles.calHeaderRow}>
        {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
          <Text key={idx} style={styles.calHeaderCell}>{t(lang, `wd_${idx}` as any)}</Text>
        ))}
      </View>

      <View style={styles.calWeeksWrap}>
        {weekRows.map((row, rIdx) => (
          <View key={`w-${rIdx}`} style={styles.calWeekRow}>
            {row.map((cell, cIdx) => {
              if (!cell.day || !cell.dateStr) {
                return <View key={`e-${rIdx}-${cIdx}`} style={styles.calCellSlot} />;
              }
              const ds = cell.dateStr;
              const isSelected = ds === selectedDate;
              const isToday = ds === today;
              const period = cycleOverlay.isPeriodDay(ds);
              const ovulation = cycleOverlay.isOvulationDay(ds);
              const fertile = cycleOverlay.isFertileDay(ds);
              const hasAppt = apptByDate.has(ds);
              const hasVax = vaxByDate.has(ds);
              const hasMed = visibleMedicineMap.has(ds);
              const hasMilestone = milestonesByDate.has(ds);

              return (
                <TouchableOpacity
                  key={ds}
                  activeOpacity={0.7}
                  onPress={() => {
                    setSelectedDate(ds);
                    setDayModalOpen(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={formatDate(ds)}
                  accessibilityState={{ selected: isSelected }}
                  style={styles.calCellSlot}
                >
                  <View
                    style={[
                      styles.calDayCircle,
                      fertile && { backgroundColor: COLORS.softAqua },
                      period && { backgroundColor: COLORS.lightPink },
                      ovulation && { backgroundColor: COLORS.deepTeal },
                      isToday && !isSelected && styles.todayRing,
                      isSelected && (ovulation ? styles.selectedRingDark : styles.selectedRing),
                    ]}
                  >
                    <Text
                      style={[
                        styles.calDayTxt,
                        ovulation && { color: '#FFFFFF', fontFamily: FONT_FAMILY.extraBold },
                        period && { color: COLORS.pinkDeep, fontFamily: FONT_FAMILY.extraBold },
                        fertile && !period && !ovulation && { color: COLORS.deepTeal, fontFamily: FONT_FAMILY.bold },
                        isSelected && !ovulation && !period && { color: COLORS.deepTeal, fontFamily: FONT_FAMILY.extraBold },
                      ]}
                    >
                      {cell.day}
                    </Text>
                  </View>
                  <View style={styles.dotsRow}>
                    {hasAppt ? <View style={[styles.eventDot, { backgroundColor: COLORS.peachDeep }]} /> : null}
                    {hasVax ? <View style={[styles.eventDot, { backgroundColor: COLORS.lavenderDeep }]} /> : null}
                    {hasMed ? <View style={[styles.eventDot, { backgroundColor: COLORS.deepTeal }]} /> : null}
                    {hasMilestone ? <View style={[styles.eventDot, { backgroundColor: COLORS.pinkDeep }]} /> : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      {/* Collapsible Legend */}
      <View style={styles.legendBar}>
        <TouchableOpacity
          onPress={() => setShowLegend((s) => !s)}
          accessibilityRole="button"
          style={styles.legendToggleBtn}
        >
          <Ionicons name="information-circle-outline" size={15} color={COLORS.deepTeal} />
          <Text style={styles.legendToggleTxt}>{t(lang, 'legendToggle')}</Text>
          <Ionicons name={showLegend ? 'chevron-up' : 'chevron-down'} size={14} color={COLORS.deepTeal} />
        </TouchableOpacity>
      </View>

      {showLegend ? (
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: COLORS.lightPink }]} />
            <Text style={styles.legendTxt}>{t(lang, 'legendPeriodEst')}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: COLORS.softAqua }]} />
            <Text style={styles.legendTxt}>{t(lang, 'legendFertileEst')}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: COLORS.deepTeal }]} />
            <Text style={styles.legendTxt}>{t(lang, 'legendOvulationEst')}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.peachDeep }]} />
            <Text style={styles.legendTxt}>{t(lang, 'legendAppointment')}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.lavenderDeep }]} />
            <Text style={styles.legendTxt}>{t(lang, 'legendVaccination')}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.deepTeal }]} />
            <Text style={styles.legendTxt}>{t(lang, 'legendMedicine')}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.pinkDeep }]} />
            <Text style={styles.legendTxt}>{t(lang, 'legendMilestone')}</Text>
          </View>
        </View>
      ) : null}

      {/* Compact Selected Date Footer Bar (tap to open Date Details Dialog) */}
      <View style={styles.selectedBar}>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => setDayModalOpen(true)}
          accessibilityRole="button"
          style={styles.selectedBarInfo}
        >
          <View style={styles.selectedBarTop}>
            <Text style={styles.selectedBarDate}>{formatDate(selectedDate)}</Text>
            {selectedDateEventCount > 0 ? (
              <PillBadge label={`${selectedDateEventCount}`} tone="teal" />
            ) : null}
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setLogMenuOpen(true)}
          accessibilityRole="button"
          style={styles.primaryLogBtn}
        >
          <Text style={styles.primaryLogBtnTxt}>{t(lang, 'logDateBtn')}</Text>
        </TouchableOpacity>
      </View>

      {/* DATE DETAILS DIALOG (Full listing for selectedDate) */}
      <FormModal
        visible={dayModalOpen}
        onRequestClose={() => setDayModalOpen(false)}
        header={
          <>
            <View style={styles.dayModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.dayPanelDate}>{formatDate(selectedDate)}</Text>
                <Text style={styles.dayPanelSub}>{t(lang, 'selectedDayEvents')}</Text>
              </View>
              <TouchableOpacity
                onPress={() => setDayModalOpen(false)}
                accessibilityRole="button"
                accessibilityLabel={t(lang, 'close')}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color={COLORS.ink} />
              </TouchableOpacity>
            </View>
            <View style={styles.dayQuickRow}>
              <TouchableOpacity
                onPress={() => {
                  setDayModalOpen(false);
                  if (selLoggedCycle) openEditPeriodModal(selLoggedCycle);
                  else openAddPeriodModal(selectedDate);
                }}
                accessibilityRole="button"
                style={[styles.inlineBtn, { backgroundColor: COLORS.lightPink }]}
              >
                <Text style={[styles.inlineBtnTxt, { color: COLORS.pinkDeep }]}>
                  {selLoggedCycle ? t(lang, 'updatePeriodEntry') : t(lang, 'logPeriodShort')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setDayModalOpen(false);
                  setEditingAppt(null);
                  setApptModalOpen(true);
                }}
                accessibilityRole="button"
                style={styles.inlineBtn}
              >
                <Text style={styles.inlineBtnTxt}>{t(lang, 'addApptShort')}</Text>
              </TouchableOpacity>
            </View>
          </>
        }
        footer={
          <PrimaryButton
            label={t(lang, 'close')}
            tone="outline"
            onPress={() => setDayModalOpen(false)}
          />
        }
      >

        {!hasAnyEventOnSelectedDate ? (
          <Text style={styles.emptyDayText}>{t(lang, 'noEventsOnDate')}</Text>
        ) : (
          <View style={styles.dayEventsList}>
            {/* Logged Period */}
            {selLoggedCycle ? (
              <View style={styles.eventCard}>
                <View style={styles.rowBetween}>
                  <PillBadge label={t(lang, 'loggedPeriodLabel')} tone="pink" />
                  <TouchableOpacity
                    onPress={() => {
                      setDayModalOpen(false);
                      openEditPeriodModal(selLoggedCycle);
                    }}
                    accessibilityRole="button"
                    style={styles.inlineBtn}
                  >
                    <Text style={styles.inlineBtnTxt}>{t(lang, 'edit')}</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.eventTitle}>
                  {formatDate(selLoggedCycle.startDate)} → {selLoggedCycle.endDate ? formatDate(selLoggedCycle.endDate) : t(lang, 'endDateNotSet')}
                </Text>
                {selLoggedCycle.notes ? <Text style={styles.eventMeta}>{selLoggedCycle.notes}</Text> : null}
              </View>
            ) : null}

            {/* Predicted Period / Ovulation / Fertile */}
            {selPredictedPeriod ? (
              <View style={styles.eventCard}>
                <PillBadge label={t(lang, 'predictedPeriodLabel')} tone="pink" />
                <Text style={styles.eventMeta}>{t(lang, 'estimatesNotMedical')}</Text>
              </View>
            ) : null}

            {selOvulation ? (
              <View style={styles.eventCard}>
                <PillBadge label={t(lang, 'legendOvulationEst')} tone="teal" />
                <Text style={styles.eventMeta}>{t(lang, 'estimatesNotMedical')}</Text>
              </View>
            ) : selFertile ? (
              <View style={styles.eventCard}>
                <PillBadge label={t(lang, 'legendFertileEst')} tone="teal" />
                <Text style={styles.eventMeta}>{t(lang, 'estimatesNotMedical')}</Text>
              </View>
            ) : null}

            {/* Doctor Appointments */}
            {selAppts.map((a) => (
              <View key={a.id} style={styles.eventCard}>
                <View style={styles.rowBetween}>
                  <PillBadge label={translateAppointmentType(lang, a.appointmentType)} tone="peach" />
                  <Text style={styles.eventTime}>{formatTime(a.appointmentTime)}</Text>
                </View>
                <Text style={styles.eventTitle}>Dr. {a.doctorName}</Text>
                {a.clinicOrHospital ? <Text style={styles.eventMeta}>{a.clinicOrHospital}</Text> : null}
                {a.purpose ? <Text style={styles.eventMeta}>{t(lang, 'purposeLabel')}: {a.purpose}</Text> : null}
                <View style={styles.eventActionRow}>
                  <TouchableOpacity
                    onPress={() => {
                      setDayModalOpen(false);
                      setEditingAppt(a);
                      setApptModalOpen(true);
                    }}
                    accessibilityRole="button"
                    style={styles.inlineBtn}
                  >
                    <Text style={styles.inlineBtnTxt}>{t(lang, 'edit')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setDayModalOpen(false);
                      setDeleteApptId(a.id);
                    }}
                    accessibilityRole="button"
                    style={[styles.inlineBtn, { backgroundColor: COLORS.dangerBg }]}
                  >
                    <Text style={[styles.inlineBtnTxt, { color: PALETTE.error.darker }]}>{t(lang, 'delete')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}

            {/* Vaccinations */}
            {selVaccines.map((v) => (
              <TouchableOpacity
                key={v.id}
                activeOpacity={0.8}
                onPress={() => {
                  setDayModalOpen(false);
                  onNavigateTab('children');
                }}
                accessibilityRole="button"
                style={styles.eventCard}
              >
                <View style={styles.rowBetween}>
                  <PillBadge label={t(lang, 'legendVaccination')} tone="info" />
                  <PillBadge
                    label={translateStatusLabel(lang, v.status)}
                    tone={v.status === 'completed' ? 'success' : v.status === 'missed' ? 'danger' : v.status === 'due' ? 'warning' : 'teal'}
                  />
                </View>
                <Text style={styles.eventTitle}>{v.vaccineName} ({v.childName})</Text>
                <Text style={styles.eventMeta}>
                  {v.recommendedAgeLabel ? `${v.recommendedAgeLabel} • ` : ''}
                  {v.sourceType === 'government' ? t(lang, 'badgeGovNis') : t(lang, 'badgeCustom')}
                </Text>
              </TouchableOpacity>
            ))}

            {/* Pregnancy / IVF / IUI Milestones */}
            {selMilestones.map((m, idx) => (
              <TouchableOpacity
                key={`${m.date}-${idx}`}
                activeOpacity={0.8}
                onPress={() => {
                  setDayModalOpen(false);
                  onNavigateTab(m.tab);
                }}
                accessibilityRole="button"
                style={styles.eventCard}
              >
                <PillBadge label={m.badge} tone="pink" />
                <Text style={styles.eventTitle}>{m.title}</Text>
                {m.subtitle ? <Text style={styles.eventMeta}>{m.subtitle}</Text> : null}
              </TouchableOpacity>
            ))}

            {/* Medicines (persisted doses for selectedDate) */}
            {selectedDateDoses.map((d) => (
              <View key={d.id} style={styles.eventCard}>
                <View style={styles.rowBetween}>
                  <PillBadge label={t(lang, 'legendMedicine')} tone="teal" />
                  <Text style={styles.eventTime}>
                    {formatTime(d.scheduledTime)} • {translateStatusLabel(lang, d.status)}
                  </Text>
                </View>
                <Text style={styles.eventTitle}>
                  {d.medicineName} • {d.quantity} ({d.form})
                </Text>
                <Text style={styles.eventMeta}>
                  {translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel)}
                </Text>
                {selectedDate <= today && (d.status === 'pending' || d.status === 'snoozed') ? (
                  <View style={styles.eventActionRow}>
                    <TouchableOpacity
                      onPress={() => handleDoseAction(d, 'taken')}
                      accessibilityRole="button"
                      style={[styles.inlineBtn, styles.inlinePrimaryBtn]}
                    >
                      <Text style={[styles.inlineBtnTxt, { color: '#FFFFFF' }]}>✓ {t(lang, 'taken')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleDoseAction(d, 'snooze')}
                      accessibilityRole="button"
                      style={[styles.inlineBtn, { backgroundColor: PALETTE.warning.lighter }]}
                    >
                      <Text style={[styles.inlineBtnTxt, { color: PALETTE.warning.darker }]}>{t(lang, 'snooze')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleDoseAction(d, 'skip')}
                      accessibilityRole="button"
                      style={[styles.inlineBtn, { backgroundColor: PALETTE.grey[200] }]}
                    >
                      <Text style={[styles.inlineBtnTxt, { color: PALETTE.grey[700] }]}>{t(lang, 'skip')}</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            ))}

            {/* Future medicine occurrences beyond persisted dose horizon */}
            {selScheduledFallback.map((item, idx) => (
              <TouchableOpacity
                key={`${item.medicine.id}-${item.scheduledTime}-${idx}`}
                activeOpacity={0.8}
                onPress={() => {
                  setDayModalOpen(false);
                  onNavigateTab('medicines');
                }}
                accessibilityRole="button"
                style={styles.eventCard}
              >
                <View style={styles.rowBetween}>
                  <PillBadge label={t(lang, 'medicineScheduledLabel')} tone="teal" />
                  <Text style={styles.eventTime}>{formatTime(item.scheduledTime)}</Text>
                </View>
                <Text style={styles.eventTitle}>
                  {item.medicine.medicineName} ({item.medicine.displayForm || item.medicine.form})
                </Text>
                <Text style={styles.eventMeta}>
                  {translateFoodInstruction(lang, item.medicine.foodInstruction, item.medicine.foodInstructionLabel)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </FormModal>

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
          <PrimaryButton
            label={t(lang, 'cancel')}
            tone="outline"
            onPress={() => setLogMenuOpen(false)}
          />
        }
      >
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
        </View>
      </FormModal>

      {/* ADD / EDIT PERIOD MODAL */}
      <FormModal
        visible={periodModalOpen}
        onRequestClose={() => setPeriodModalOpen(false)}
        header={
          <Text style={[styles.modalTitle, { marginBottom: 0 }]}>
            {editingCycleId ? t(lang, 'updatePeriodEntry') : t(lang, 'logPeriod')}
          </Text>
        }
        footer={
          <>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <PrimaryButton
                label={t(lang, 'cancel')}
                tone="outline"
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
        {modalError ? <InfoNotice text={modalError} tone="pink" /> : null}
        <DatePickerField
          label={t(lang, 'periodStartDateReq')}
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
        <CollapsibleSection
          title={t(lang, 'advCycleDetails')}
          subtitle={t(lang, 'advCycleDetailsSub')}
          badgeText={periodNotes.trim() ? `1 ${t(lang, 'filledSuffix')}` : undefined}
        >
          <LabeledInput
            label={t(lang, 'notes')}
            value={periodNotes}
            onChangeText={setPeriodNotes}
            multiline
          />
        </CollapsibleSection>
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
    </Card>
  );
}

const styles = StyleSheet.create({
  calendarCard: { marginBottom: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  monthTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  calNavBtn: {
    backgroundColor: COLORS.softAqua,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayChip: {
    backgroundColor: COLORS.softAqua,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
  },
  todayChipTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 11.5, color: COLORS.deepTeal },
  monthHeader: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 15,
    color: COLORS.ink,
  },
  calHeaderRow: { flexDirection: 'row', marginBottom: 4 },
  calHeaderCell: { flex: 1, textAlign: 'center', fontFamily: FONT_FAMILY.bold, fontSize: 12, color: PALETTE.grey[700] },
  calWeeksWrap: { gap: 4 },
  calWeekRow: { flexDirection: 'row', alignItems: 'center' },
  calCellSlot: {
    flex: 1,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADII.sm,
    overflow: 'hidden',
    position: 'relative',
  },
  calDayCircle: {
    width: 36,
    height: 36,
    borderRadius: RADII.sm,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayRing: {
    borderWidth: 1.5,
    borderColor: COLORS.deepTeal,
  },
  selectedRing: {
    borderWidth: 2,
    borderColor: COLORS.deepTeal,
  },
  selectedRingDark: {
    borderWidth: 2,
    borderColor: COLORS.ink,
  },
  calDayTxt: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13,
    lineHeight: 17,
    color: COLORS.ink,
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 2.5,
    height: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  eventDot: { width: 4.5, height: 4.5, borderRadius: 2.25 },
  legendBar: {
    marginTop: 8,
    alignItems: 'flex-start',
  },
  legendToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: RADII.pill,
    backgroundColor: PALETTE.grey[100],
  },
  legendToggleTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: COLORS.deepTeal },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 8,
    padding: 10,
    borderRadius: RADII.md,
    backgroundColor: PALETTE.grey[100],
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendSwatch: { width: 11, height: 11, borderRadius: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendTxt: { fontFamily: FONT_FAMILY.regular, fontSize: 11.5, color: PALETTE.grey[700] },
  selectedBar: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: PALETTE.grey[200],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  selectedBarInfo: { flex: 1 },
  selectedBarTop: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  selectedBarDate: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink },
  dayModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: PALETTE.grey[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayQuickRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  dayPanelDate: { fontFamily: FONT_FAMILY.extraBold, fontSize: 17, color: COLORS.deepTeal },
  dayPanelSub: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: PALETTE.grey[700] },
  primaryLogBtn: {
    backgroundColor: COLORS.deepTeal,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    minHeight: 38,
    justifyContent: 'center',
  },
  primaryLogBtnTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: '#FFFFFF' },
  emptyDayText: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: PALETTE.grey[700], paddingVertical: 6 },
  dayEventsList: { gap: 8 },
  eventCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    padding: 12,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    gap: 4,
  },
  eventTitle: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink },
  eventMeta: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: PALETTE.grey[700] },
  eventTime: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  eventActionRow: { flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap' },
  inlineBtn: {
    backgroundColor: COLORS.softAqua,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.sm,
    minHeight: 36,
    justifyContent: 'center',
  },
  inlinePrimaryBtn: {
    backgroundColor: COLORS.deepTeal,
  },
  inlineBtnTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  modalTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.deepTeal, marginBottom: 8 },
  modalDeleteLink: { marginTop: 14, alignItems: 'center', paddingVertical: 6 },
  modalDeleteTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: COLORS.danger },
});
