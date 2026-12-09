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
  DialogHeader,
  EmptyState,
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

function getChildBirthdayForYear(dob: string, year: number): string | null {
  if (!ISO_DATE_RE.test(dob)) return null;
  const [yStr, mStr, dStr] = dob.split('-');
  const birthYear = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (!birthYear || year <= birthYear) return null;
  let targetDay = day;
  if (month === 2 && day === 29) {
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    if (!isLeap) targetDay = 28;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
}

// Distinct, non-overlapping color palette for each calendar indicator
const CALENDAR_COLORS = {
  periodBg: '#FAD2DF',       // Rose pink
  periodBorder: '#DC6B8E',   // Swatch outline for contrast on grey legend bar
  periodText: '#9F1239',
  fertileBg: '#DBEAFE',      // Lighter shade of ovulation cobalt blue
  fertileBorder: '#93C5FD',  // Swatch outline for contrast on grey legend bar
  fertileText: '#1E40AF',
  ovulationBg: '#1D4ED8',    // Cobalt blue
  ovulationText: '#FFFFFF',
  appointmentDot: '#E04A14', // Burnt orange
  vaccinationDot: '#7E22CE', // Deep purple
  medicineDot: '#16A34A',    // Emerald green
  milestoneDot: '#334155',   // Dark slate charcoal
};

type LegendFilterKey =
  | 'period'
  | 'fertile'
  | 'ovulation'
  | 'appointment'
  | 'vaccination'
  | 'medicine'
  | 'milestone';

interface CareMilestone {
  date: string;
  title: string;
  subtitle?: string;
  badge: string;
  tab: MainTab;
}

function journeyToDefaultAppointmentType(activeJourney?: string): string {
  switch (activeJourney) {
    case 'ivf':
      return 'IVF Specialist';
    case 'embryo_transfer':
      return 'Embryo Transfer';
    case 'iui':
      return 'IUI Treatment';
    case 'pregnancy':
      return 'Pregnancy Checkups';
    case 'child_care':
      return 'Pediatrician';
    case 'planning':
    default:
      return 'Gynecologist';
  }
}

export function HomeCareCalendar({
  lang,
  activeJourney,
  refreshTrigger,
  onNavigateTab,
  onDataChanged,
}: {
  lang: Language;
  activeJourney?: string;
  refreshTrigger?: number;
  onNavigateTab: (tab: MainTab) => void;
  onDataChanged: () => void | Promise<void>;
}) {
  const { formatDate, formatTime } = useDateTimePrefs();
  const mountedRef = useRef(true);
  const today = getTodayIstDate();

  const [calMonth, setCalMonth] = useState(() => {
    const [year, month] = today.split('-').map(Number);
    return { year, month: month - 1 };
  });
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [activeFilters, setActiveFilters] = useState<LegendFilterKey[]>([]);

  // Domain datasets
  const [fertility, setFertility] = useState<any>(null);
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [childrenList, setChildrenList] = useState<any[]>([]);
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
      setChildrenList(children);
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
    const add = (item: CareMilestone) => {
      const list = map.get(item.date) || [];
      list.push(item);
      map.set(item.date, list);
    };

    for (const m of milestones) {
      add(m);
    }

    const years = Array.from(
      new Set([calMonth.year, Number(selectedDate.slice(0, 4))].filter((y) => Number.isFinite(y) && y > 0))
    );
    const childBadge = t(lang, 'mod_children');

    for (const ch of childrenList) {
      if (typeof ch?.dob !== 'string' || !ISO_DATE_RE.test(ch.dob)) continue;
      const birthYear = Number(ch.dob.slice(0, 4));
      const birthStats = [
        ch.birthWeightKg ? `${ch.birthWeightKg} kg` : null,
        ch.birthHeightCm ? `${ch.birthHeightCm} cm` : null,
      ]
        .filter(Boolean)
        .join(' • ');
      add({
        date: ch.dob,
        title: `${ch.name} — ${t(lang, 'dob')}`,
        subtitle: birthStats || undefined,
        badge: childBadge,
        tab: 'children',
      });

      for (const yr of years) {
        const bdayDate = getChildBirthdayForYear(ch.dob, yr);
        if (!bdayDate) continue;
        const age = yr - birthYear;
        add({
          date: bdayDate,
          title: `${ch.name} — ${t(lang, 'childBirthdayLabel')}`,
          subtitle: `${age} ${age === 1 ? t(lang, 'yearOldOne') : t(lang, 'yearsOldMany')}`,
          badge: childBadge,
          tab: 'children',
        });
      }
    }

    return map;
  }, [milestones, childrenList, calMonth.year, selectedDate, lang]);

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

  const toggleLegendFilter = (key: LegendFilterKey) => {
    setActiveFilters((prev) => {
      const next = prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key];
      return next.length === 7 ? [] : next;
    });
  };

  const hasActiveFilter = activeFilters.length > 0;
  const showPeriod = !hasActiveFilter || activeFilters.includes('period');
  const showFertile = !hasActiveFilter || activeFilters.includes('fertile');
  const showOvulation = !hasActiveFilter || activeFilters.includes('ovulation');
  const showAppointment = !hasActiveFilter || activeFilters.includes('appointment');
  const showVaccination = !hasActiveFilter || activeFilters.includes('vaccination');
  const showMedicine = !hasActiveFilter || activeFilters.includes('medicine');
  const showMilestone = !hasActiveFilter || activeFilters.includes('milestone');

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
    (visDateDoses.length > 0 ? visDateDoses.length : visScheduledFallback.length);

  const hasAnyEventOnSelectedDate = selectedDateEventCount > 0;

  const renderLegendOption = (
    key: LegendFilterKey,
    label: string,
    indicator: React.ReactNode
  ) => {
    const isSelected = activeFilters.includes(key);
    const isDimmed = hasActiveFilter && !isSelected;
    return (
      <TouchableOpacity
        key={key}
        activeOpacity={0.7}
        onPress={() => toggleLegendFilter(key)}
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        style={[
          styles.legendItem,
          isSelected && styles.legendItemSelected,
          isDimmed && styles.legendItemDimmed,
        ]}
      >
        {indicator}
        <Text style={[styles.legendTxt, isSelected && styles.legendTxtSelected]}>
          {label}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <Card style={styles.calendarCard}>
      {/* Header */}
      <View style={styles.calCardHeader}>
        <View style={{ flex: 1 }}>
          <SectionTitle title={t(lang, 'careCalendarTitle')} subtitle={t(lang, 'calCardShortSub')} />
        </View>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => setDayModalOpen(true)}
          accessibilityRole="button"
          style={styles.headerDatePill}
        >
          <Text style={styles.headerDateTxt}>{formatDate(selectedDate)}</Text>
          {selectedDateEventCount > 0 ? (
            <View style={styles.headerCountBadge}>
              <Text style={styles.headerCountTxt}>{selectedDateEventCount}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      </View>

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
              const period = showPeriod && cycleOverlay.isPeriodDay(ds);
              const ovulation = showOvulation && cycleOverlay.isOvulationDay(ds);
              const fertile = showFertile && cycleOverlay.isFertileDay(ds);
              const hasAppt = showAppointment && apptByDate.has(ds);
              const hasVax = showVaccination && vaxByDate.has(ds);
              const hasMed = showMedicine && visibleMedicineMap.has(ds);
              const hasMilestone = showMilestone && milestonesByDate.has(ds);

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
                      fertile && { backgroundColor: CALENDAR_COLORS.fertileBg },
                      period && { backgroundColor: CALENDAR_COLORS.periodBg },
                      ovulation && { backgroundColor: CALENDAR_COLORS.ovulationBg },
                      isToday && !isSelected && (ovulation ? styles.todayRingDark : styles.todayRing),
                      isSelected && (ovulation ? styles.selectedRingDark : styles.selectedRing),
                    ]}
                  >
                    <Text
                      style={[
                        styles.calDayTxt,
                        ovulation && { color: CALENDAR_COLORS.ovulationText, fontFamily: FONT_FAMILY.extraBold },
                        period && !ovulation && { color: CALENDAR_COLORS.periodText, fontFamily: FONT_FAMILY.extraBold },
                        fertile && !period && !ovulation && { color: CALENDAR_COLORS.fertileText, fontFamily: FONT_FAMILY.bold },
                        isSelected && !ovulation && !period && !fertile && { color: COLORS.deepTeal, fontFamily: FONT_FAMILY.extraBold },
                      ]}
                    >
                      {cell.day}
                    </Text>
                  </View>
                  <View style={styles.dotsRow}>
                    {hasAppt ? <View style={[styles.eventDot, { backgroundColor: CALENDAR_COLORS.appointmentDot }]} /> : null}
                    {hasVax ? <View style={[styles.eventDot, { backgroundColor: CALENDAR_COLORS.vaccinationDot }]} /> : null}
                    {hasMed ? <View style={[styles.eventDot, { backgroundColor: CALENDAR_COLORS.medicineDot }]} /> : null}
                    {hasMilestone ? <View style={[styles.eventDot, { backgroundColor: CALENDAR_COLORS.milestoneDot }]} /> : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      {/* Always-visible Interactive Calendar Legend (tap to filter calendar) */}
      <View style={styles.legendWrapper}>
        <View style={styles.legendContainer}>
          <View style={styles.legendColLeft}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setActiveFilters([])}
              accessibilityRole="button"
              accessibilityState={{ selected: !hasActiveFilter }}
              style={[
                styles.legendItem,
                !hasActiveFilter ? styles.legendItemSelected : styles.legendItemDimmed,
              ]}
            >
              <Ionicons
                name={!hasActiveFilter ? 'checkmark-circle' : 'apps-outline'}
                size={13}
                color={!hasActiveFilter ? COLORS.deepTeal : PALETTE.grey[600]}
                style={{ flexShrink: 0 }}
              />
              <Text style={[styles.legendTxt, !hasActiveFilter && styles.legendTxtSelected]}>
                {t(lang, 'filterAll')}
              </Text>
            </TouchableOpacity>
            {renderLegendOption(
              'period',
              t(lang, 'legendPeriodEst'),
              <View
                style={[
                  styles.legendSwatch,
                  {
                    backgroundColor: CALENDAR_COLORS.periodBg,
                    borderWidth: 1,
                    borderColor: CALENDAR_COLORS.periodBorder,
                  },
                ]}
              />
            )}
            {renderLegendOption(
              'fertile',
              t(lang, 'legendFertileEst'),
              <View
                style={[
                  styles.legendSwatch,
                  {
                    backgroundColor: CALENDAR_COLORS.fertileBg,
                    borderWidth: 1,
                    borderColor: CALENDAR_COLORS.fertileBorder,
                  },
                ]}
              />
            )}
            {renderLegendOption(
              'ovulation',
              t(lang, 'legendOvulationEst'),
              <View style={[styles.legendSwatch, { backgroundColor: CALENDAR_COLORS.ovulationBg }]} />
            )}
          </View>

          <View style={styles.legendColRight}>
            {renderLegendOption(
              'appointment',
              t(lang, 'legendAppointment'),
              <View style={[styles.legendDot, { backgroundColor: CALENDAR_COLORS.appointmentDot }]} />
            )}
            {renderLegendOption(
              'vaccination',
              t(lang, 'legendVaccination'),
              <View style={[styles.legendDot, { backgroundColor: CALENDAR_COLORS.vaccinationDot }]} />
            )}
            {renderLegendOption(
              'medicine',
              t(lang, 'legendMedicine'),
              <View style={[styles.legendDot, { backgroundColor: CALENDAR_COLORS.medicineDot }]} />
            )}
            {renderLegendOption(
              'milestone',
              t(lang, 'legendMilestone'),
              <View style={[styles.legendDot, { backgroundColor: CALENDAR_COLORS.milestoneDot }]} />
            )}
          </View>
        </View>
      </View>

      {/* Full-width Log Action Button */}
      <View style={styles.selectedBar}>
        <PrimaryButton
          label={t(lang, 'logDateBtn')}
          onPress={() => setLogMenuOpen(true)}
        />
      </View>

      {/* DATE DETAILS DIALOG (Full listing for selectedDate) */}
      <FormModal
        visible={dayModalOpen}
        onRequestClose={() => setDayModalOpen(false)}
        header={
          <View style={styles.dayModalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.dayPanelDate}>{formatDate(selectedDate)}</Text>
              <Text style={styles.dayPanelSub}>{t(lang, 'selectedDayEvents')}</Text>
            </View>
          </View>
        }
        footer={
          <View style={styles.dayModalFooter}>
            <View style={styles.dayQuickRow}>
              <PrimaryButton
                label={selLoggedCycle ? t(lang, 'updatePeriodEntry') : t(lang, 'logPeriodShort')}
                tone="outline"
                onPress={() => {
                  setDayModalOpen(false);
                  if (selLoggedCycle) openEditPeriodModal(selLoggedCycle);
                  else openAddPeriodModal(selectedDate);
                }}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label={t(lang, 'addApptShort')}
                onPress={() => {
                  setDayModalOpen(false);
                  setEditingAppt(null);
                  setApptModalOpen(true);
                }}
                style={{ flex: 1 }}
              />
            </View>
            <PrimaryButton
              label={t(lang, 'close')}
              tone="cancel"
              onPress={() => setDayModalOpen(false)}
            />
          </View>
        }
      >

        {!hasAnyEventOnSelectedDate ? (
          <EmptyState icon="calendar-outline" title={t(lang, 'noEventsOnDate')} compact />
        ) : (
          <View style={styles.dayEventsList}>
            {/* Logged Period */}
            {visLoggedCycle ? (
              <View style={styles.eventCard}>
                <View style={styles.rowBetween}>
                  <PillBadge label={t(lang, 'loggedPeriodLabel')} tone="pink" />
                  <TouchableOpacity
                    onPress={() => {
                      setDayModalOpen(false);
                      openEditPeriodModal(visLoggedCycle);
                    }}
                    accessibilityRole="button"
                    style={styles.inlineBtn}
                  >
                    <Text style={styles.inlineBtnTxt}>{t(lang, 'edit')}</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.eventTitle}>
                  {formatDate(visLoggedCycle.startDate)} → {visLoggedCycle.endDate ? formatDate(visLoggedCycle.endDate) : t(lang, 'endDateNotSet')}
                </Text>
                {visLoggedCycle.notes ? <Text style={styles.eventMeta}>{visLoggedCycle.notes}</Text> : null}
              </View>
            ) : null}

            {/* Predicted Period / Ovulation / Fertile */}
            {visPredictedPeriod ? (
              <View style={styles.eventCard}>
                <PillBadge label={t(lang, 'predictedPeriodLabel')} tone="pink" />
                <Text style={styles.eventMeta}>{t(lang, 'estimatesNotMedical')}</Text>
              </View>
            ) : null}

            {visOvulation ? (
              <View style={styles.eventCard}>
                <PillBadge label={t(lang, 'legendOvulationEst')} tone="cobalt" />
                <Text style={styles.eventMeta}>{t(lang, 'estimatesNotMedical')}</Text>
              </View>
            ) : visFertile ? (
              <View style={styles.eventCard}>
                <PillBadge label={t(lang, 'legendFertileEst')} tone="blue" />
                <Text style={styles.eventMeta}>{t(lang, 'estimatesNotMedical')}</Text>
              </View>
            ) : null}

            {/* Doctor Appointments */}
            {visAppts.map((a) => (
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
            {visVaccines.map((v) => (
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
                  <PillBadge label={t(lang, 'legendVaccination')} tone="purple" />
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

            {/* Pregnancy / IVF / IUI / Child Birth Milestones */}
            {visMilestones.map((m, idx) => (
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
                <PillBadge label={m.badge} tone="slate" />
                <Text style={styles.eventTitle}>{m.title}</Text>
                {m.subtitle ? <Text style={styles.eventMeta}>{m.subtitle}</Text> : null}
              </TouchableOpacity>
            ))}

            {/* Medicines (persisted doses for selectedDate) */}
            {visDateDoses.map((d) => (
              <View key={d.id} style={styles.eventCard}>
                <View style={styles.rowBetween}>
                  <PillBadge label={t(lang, 'legendMedicine')} tone="success" />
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
            {visScheduledFallback.map((item, idx) => (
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
                  <PillBadge label={t(lang, 'medicineScheduledLabel')} tone="success" />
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
            <PrimaryButton
              label={t(lang, 'cancel')}
              tone="cancel"
              onPress={() => setLogMenuOpen(false)}
            />
          </View>
        }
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
  todayRingDark: {
    borderWidth: 1.5,
    borderColor: COLORS.ink,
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
  eventDot: { width: 5, height: 5, borderRadius: 2.5 },
  legendWrapper: {
    marginTop: 10,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: RADII.md,
    backgroundColor: PALETTE.grey[100],
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    gap: 6,
  },
  legendContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  legendColLeft: {
    flex: 1,
    gap: 3,
    alignItems: 'flex-start',
  },
  legendColRight: {
    flex: 1,
    gap: 3,
    alignItems: 'flex-start',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    maxWidth: '100%',
  },
  legendItemSelected: {
    backgroundColor: '#FFFFFF',
    borderColor: COLORS.aquaBorder,
  },
  legendItemDimmed: {
    opacity: 0.42,
  },
  legendSwatch: { width: 12, height: 12, borderRadius: 4, flexShrink: 0 },
  legendDot: { width: 9, height: 9, borderRadius: 4.5, flexShrink: 0 },
  legendTxt: { fontFamily: FONT_FAMILY.regular, fontSize: 11.5, color: PALETTE.grey[700], flexShrink: 1 },
  legendTxtSelected: { fontFamily: FONT_FAMILY.bold, color: COLORS.ink },
  calCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerDatePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.softAqua,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    borderRadius: RADII.pill,
    paddingLeft: 10,
    paddingRight: 7,
    paddingVertical: 6,
    flexShrink: 0,
  },
  headerDateTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12,
    color: COLORS.ink,
  },
  headerCountBadge: {
    backgroundColor: COLORS.deepTeal,
    borderRadius: RADII.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
    minWidth: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCountTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  selectedBar: {
    marginTop: 12,
  },
  dayModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  dayModalFooter: {
    gap: 10,
  },
  dayQuickRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dayPanelDate: { fontFamily: FONT_FAMILY.extraBold, fontSize: 17, color: COLORS.deepTeal },
  dayPanelSub: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: PALETTE.grey[700] },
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
