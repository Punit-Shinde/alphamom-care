import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDoseChangeRefresh } from '../services/doseRefresh';
import { apiRequest } from '../api/client';
import {
  AccordionHeaderBar,
  AlphaMomLoader,
  Card,
  CollapsibleSection,
  ConfirmDialog,
  DialogHeader,
  EmptyState,
  FormModal,
  HeaderActionButton,
  ILLUSTRATIONS,
  InfoNotice,
  KeyboardAwareScrollView,
  LabeledInput,
  MultiSelectDropdown,
  PillBadge,
  PrimaryButton,
  SelectDropdown,
  SubPageHeader,
  SummaryLinkCard,
} from '../components/CommonUI';
import {
  CalendarPickerModal,
  ClockPickerModal,
  DatePickerField,
} from '../components/DateTimePickers';
import {
  AppointmentsModals,
  AppointmentsSubPage,
  AppointmentsSummaryCard,
  useAppointmentsManager,
} from '../components/AppointmentsModal';
import { PHARMACY_INFO } from '../constants/pharmacy';
import { t, translateFoodInstruction, translateStatusLabel, type Language } from '../i18n/translations';
import { getNotificationPrefs } from '../preferences/notificationPrefs';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { useSessionState } from '../preferences/tabSessionState';
import { DoseActionModals, TimeOfDayHeader } from '../components/DoseActionModals';
import {
  applyDoseActionToLocalNotification,
  cancelMedicineLocalNotifications,
  scheduleUpcomingMedicineDoses,
} from '../services/localNotifications';
import { COLORS, FONT_FAMILY, PALETTE, RADII, NAV_CLEARANCE } from '../theme';
import { actionableDosesFirst, getDetailedTimeTag, groupDosesByTimeOfDay } from '../utils/listOrder';
import { getTodayIstDate } from '../offline/dateUtils';

const MEDICINE_FORMS = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Injection',
  'Drops',
  'Powder',
  'Sachet',
  'Other',
] as const;

const TABLET_QUANTITIES = ['1 Tablet', '2 Tablets', '3 Tablets', '4 Tablets', 'Custom Quantity'] as const;
const OTHER_UNITS = ['ml', 'Drops', 'Capsules', 'Injections', 'Sachets', 'Custom Units'] as const;

// Strictly 15 predefined frequencies — NO "Every 15 Days" option!
const FREQUENCY_OPTIONS = [
  { key: 'once_daily', label: 'Once Daily' },
  { key: 'twice_daily', label: 'Twice Daily' },
  { key: 'three_times_daily', label: 'Three Times Daily' },
  { key: 'custom_times_per_day', label: 'Custom Times Per Day' },
  { key: 'once_a_week', label: 'Once a Week' },
  { key: 'two_times_a_week', label: 'Two Times a Week' },
  { key: 'custom_times_per_week', label: 'Custom Times Per Week' },
  { key: 'alternate_days', label: 'Alternate Days' },
  { key: 'custom_alternate_day_interval', label: 'Custom Alternate-Day Interval' },
  { key: 'every_21_days', label: 'Every 21 Days' },
  { key: 'custom_number_of_days', label: 'Custom Number of Days' },
  { key: 'once_a_month', label: 'Once a Month' },
  { key: 'custom_times_per_month', label: 'Custom Times Per Month' },
  { key: 'custom_date_based', label: 'Custom Date-Based Schedule' },
  { key: 'custom_interval_based', label: 'Custom Interval-Based Schedule' },
] as const;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const PAUSE_REASON_KEYS = [
  'pauseReason_sideEffects',
  'pauseReason_doctorAdvised',
  'pauseReason_outOfStock',
  'pauseReason_courseDone',
  'pauseReason_feelingBetter',
  'skipReason_other',
] as const;

const RESUME_REASON_KEYS = [
  'resumeReason_doctorAdvised',
  'resumeReason_restocked',
  'resumeReason_newCycle',
  'resumeReason_symptomsReturned',
  'skipReason_other',
] as const;

type MedSubTab = 'today' | 'list' | 'history' | 'family' | 'appointments';

function journeyToMedContext(activeJourney?: string): string {
  switch (activeJourney) {
    case 'planning':
      return 'pre_pregnancy';
    case 'ivf':
      return 'ivf';
    case 'embryo_transfer':
      return 'post_transfer';
    case 'iui':
      return 'iui';
    case 'pregnancy':
      return 'pregnancy';
    case 'child_care':
      return 'child_care';
    default:
      return 'general';
  }
}

let sessionMedCache: {
  todayDoses: any[];
  medicines: { active: any[]; paused: any[]; completedOrDiscontinued: any[] };
  history: any[];
  familyData: any;
} | null = null;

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
  const medAllScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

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

  const [loading, setLoading] = useState(!sessionMedCache);
  const [todayDoses, setTodayDoses] = useState<any[]>(sessionMedCache?.todayDoses ?? []);
  const [medicines, setMedicines] = useState<{ active: any[]; paused: any[]; completedOrDiscontinued: any[] }>(
    sessionMedCache?.medicines ?? {
      active: [],
      paused: [],
      completedOrDiscontinued: [],
    }
  );
  const [history, setHistory] = useState<any[]>(sessionMedCache?.history ?? []);
  const [historyTotal, setHistoryTotal] = useState<number>(sessionMedCache?.history?.length ?? 0);
  const [familyData, setFamilyData] = useState<any>(
    sessionMedCache?.familyData ?? { caregivers: [], monitoringPatients: [], alerts: [] }
  );
  const [safetyMsg, setSafetyMsg] = useState<string | null>(null);
  const [skipTarget, setSkipTarget] = useState<any | null>(null);
  const [missedTarget, setMissedTarget] = useState<any | null>(null);
  const [snoozeTarget, setSnoozeTarget] = useState<any | null>(null);
  const [lateTakenTarget, setLateTakenTarget] = useState<any | null>(null);
  const [statusReasonTarget, setStatusReasonTarget] = useState<{ medicine: any; mode: 'pause' | 'resume' } | null>(null);
  const [statusPreset, setStatusPreset] = useState('');
  const [statusCustomNote, setStatusCustomNote] = useState('');
  const [deleteMedTarget, setDeleteMedTarget] = useState<{ id: string; name: string } | null>(null);

  // Add / Edit Manual Medicine Form Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [medicineName, setMedicineName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [category, setCategory] = useState('');
  const [strength, setStrength] = useState('');
  const [form, setForm] = useState<string>('Tablet');
  const [customForm, setCustomForm] = useState('');
  const [tabletChoice, setTabletChoice] = useState<string>('1 Tablet');
  const [quantityValue, setQuantityValue] = useState('1');
  const [quantityUnit, setQuantityUnit] = useState('Tablet');
  const [startDate, setStartDate] = useState(getTodayIstDate());
  const [endDate, setEndDate] = useState('');
  // IMPORTANT: Food Instruction MUST start unselected (null) so user manually taps one!
  const [foodInstruction, setFoodInstruction] = useState<'before_food' | 'after_food' | 'no_instruction' | null>(null);
  const [frequencyType, setFrequencyType] = useState<string>('once_daily');
  const [reminderTimes, setReminderTimes] = useState<string[]>(['08:00']);
  const [clockAddOpen, setClockAddOpen] = useState(false);
  const [customCalOpen, setCustomCalOpen] = useState(false);
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([1, 4]);
  const [intervalDays, setIntervalDays] = useState('3');
  const [customIntervalMode, setCustomIntervalMode] = useState<'days' | 'hours' | 'cycle'>('days');
  const [intervalHours, setIntervalHours] = useState('12');
  const [activeDays, setActiveDays] = useState('21');
  const [restDays, setRestDays] = useState('7');
  const [monthDaysText, setMonthDaysText] = useState('1,15');
  const [customDatesText, setCustomDatesText] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [notes, setNotes] = useState('');
  const [journeyContext, setJourneyContext] = useState(() => journeyToMedContext(activeJourney));
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  // Family invite form modal
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [famMobile, setFamMobile] = useState('');
  const [famName, setFamName] = useState('');
  const [famRel, setFamRel] = useState('Husband');
  const [famConsent, setFamConsent] = useState(false);
  const [famShareNames, setFamShareNames] = useState(false);
  const [inviteResult, setInviteResult] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<any | null>(null);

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

  const loadAll = useCallback(async () => {
    try {
      const [tRes, mRes, hRes, fRes] = await Promise.all([
        apiRequest<{ doses: any[] }>('/medicines/doses/today'),
        apiRequest<{ active: any[]; paused: any[]; completedOrDiscontinued: any[] }>('/medicines'),
        apiRequest<{ history: any[]; total?: number }>('/medicines/history'),
        apiRequest('/family'),
      ]);
      const nextToday = tRes.doses || [];
      const nextHistory = hRes.history || [];
      setTodayDoses(nextToday);
      setMedicines(mRes);
      setHistory(nextHistory);
      setHistoryTotal(typeof hRes.total === 'number' ? hRes.total : nextHistory.length);
      setFamilyData(fRes);
      sessionMedCache = {
        todayDoses: nextToday,
        medicines: mRes,
        history: nextHistory,
        familyData: fRes,
      };
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Keeps Today in step with Taken / Skip pressed on the alarm notification.
  useDoseChangeRefresh(() => {
    void loadAll();
  });

  const apptCtrl = useAppointmentsManager({ lang, defaultType: 'Other', onChanged: loadAll });

  useEffect(() => {
    if (statusReasonTarget) {
      setStatusPreset('');
      setStatusCustomNote('');
    }
  }, [statusReasonTarget]);

  const resetForm = () => {
    setEditingId(null);
    setMedicineName('');
    setBrandName('');
    setCategory('');
    setStrength('');
    setForm('Tablet');
    setCustomForm('');
    setTabletChoice('1 Tablet');
    setQuantityValue('1');
    setQuantityUnit('Tablet');
    setStartDate(getTodayIstDate());
    setEndDate('');
    setFoodInstruction(null); // Strictly NO automatic selection!
    setFrequencyType('once_daily');
    setReminderTimes(['08:00']);
    setSelectedWeekdays([1, 4]);
    setIntervalDays('3');
    setCustomIntervalMode('days');
    setIntervalHours('12');
    setActiveDays('21');
    setRestDays('7');
    setMonthDaysText('1,15');
    setCustomDatesText('');
    setDoctorName('');
    setNotes('');
    setJourneyContext(journeyToMedContext(activeJourney));
    setFormError('');
    setFieldErrors({});
  };

  const openEditMedicine = (m: any) => {
    // Start from defaults so nothing from a previously opened form leaks into this one
    resetForm();
    setEditingId(m.id);
    setMedicineName(m.medicineName);
    setBrandName(m.brandName || '');
    setCategory(m.category || '');
    setStrength(m.strength);
    setForm(m.form);
    setCustomForm(m.customForm || '');
    setQuantityValue(m.quantityValue);
    setQuantityUnit(m.quantityUnit);
    const presetTablet = TABLET_QUANTITIES.find((tq) => tq !== 'Custom Quantity' && tq.split(' ')[0] === String(m.quantityValue));
    setTabletChoice(presetTablet ?? 'Custom Quantity');
    setStartDate(m.startDate);
    setEndDate(m.endDate);
    setFoodInstruction(m.foodInstruction);
    setFrequencyType(m.frequencyType);
    setReminderTimes(m.reminderTimes || ['08:00']);
    if (m.frequencyConfig?.weekdays) setSelectedWeekdays(m.frequencyConfig.weekdays);
    if (m.frequencyConfig?.intervalDays) setIntervalDays(String(m.frequencyConfig.intervalDays));
    // Restore which custom interval was used, or saving would turn e.g. "every 8 hours" into "every 3 days"
    if (m.frequencyConfig?.intervalHours) {
      setCustomIntervalMode('hours');
      setIntervalHours(String(m.frequencyConfig.intervalHours));
    } else if (m.frequencyConfig?.activeDays && m.frequencyConfig?.restDays) {
      setCustomIntervalMode('cycle');
      setActiveDays(String(m.frequencyConfig.activeDays));
      setRestDays(String(m.frequencyConfig.restDays));
    }
    if (m.frequencyConfig?.monthDays) setMonthDaysText(m.frequencyConfig.monthDays.join(','));
    if (m.frequencyConfig?.customDates) setCustomDatesText(m.frequencyConfig.customDates.join(','));
    setDoctorName(m.doctorName || '');
    setNotes(m.notes || '');
    setJourneyContext(m.journeyContext || 'general');
    setFormError('');
    setFieldErrors({});
    setFormOpen(true);
  };

  const onSelectFrequency = (freq: string) => {
    setFrequencyType(freq);
    if (freq === 'twice_daily' && reminderTimes.length < 2) {
      setReminderTimes(['08:00', '20:00']);
    } else if (freq === 'three_times_daily' && reminderTimes.length < 3) {
      setReminderTimes(['08:00', '14:00', '20:00']);
    }
  };

  const saveMedicine = async () => {
    setFormError('');
    const errs: Record<string, string> = {};
    if (!medicineName.trim()) {
      errs.medicineName = 'Medicine Name is required.';
    }
    if (!strength.trim()) {
      errs.strength = 'Medicine Strength is required (e.g., 500 mg).';
    }
    if (form === 'Other' && !customForm.trim()) {
      errs.customForm = 'Please specify the custom medicine form.';
    }
    if (!startDate) {
      errs.startDate = 'Please select a Start Date.';
    }
    if (!endDate) {
      errs.endDate = 'Please select an End Date.';
    } else if (startDate && endDate < startDate) {
      errs.endDate = 'End Date cannot be earlier than Start Date.';
    }
    if (!foodInstruction) {
      errs.foodInstruction = 'Please tap one option: Before Food, After Food, or No Food Instruction.';
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});

    const frequencyConfig: any = {};
    if (['once_a_week', 'two_times_a_week', 'custom_times_per_week'].includes(frequencyType)) {
      frequencyConfig.weekdays = selectedWeekdays;
    }
    if (['custom_alternate_day_interval', 'custom_number_of_days'].includes(frequencyType)) {
      frequencyConfig.intervalDays = Math.max(2, Number(intervalDays) || 2);
    }
    if (frequencyType === 'custom_interval_based') {
      if (customIntervalMode === 'hours') {
        frequencyConfig.intervalHours = Math.max(1, Number(intervalHours) || 12);
      } else if (customIntervalMode === 'cycle') {
        frequencyConfig.activeDays = Math.max(1, Number(activeDays) || 21);
        frequencyConfig.restDays = Math.max(1, Number(restDays) || 7);
      } else {
        frequencyConfig.intervalDays = Math.max(2, Number(intervalDays) || 3);
      }
    }
    if (['custom_times_per_month', 'once_a_month'].includes(frequencyType)) {
      frequencyConfig.monthDays = monthDaysText
        .split(',')
        .map((x) => Number(x.trim()))
        .filter((n) => n >= 1 && n <= 31);
    }
    if (frequencyType === 'custom_date_based') {
      frequencyConfig.customDates = customDatesText
        .split(',')
        .map((x) => x.trim())
        .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s));
    }

    try {
      const payload = {
        medicineName: medicineName.trim(),
        brandName: brandName.trim(),
        category: category.trim(),
        strength: strength.trim(),
        form,
        customForm: form === 'Other' ? customForm.trim() : '',
        quantityValue: quantityValue.trim() || '1',
        quantityUnit: quantityUnit.trim() || form,
        startDate: startDate.trim(),
        endDate: endDate.trim(),
        foodInstruction,
        frequencyType,
        frequencyConfig,
        reminderTimes,
        doctorName: doctorName.trim(),
        notes: notes.trim(),
        journeyContext,
      };

      if (editingId) {
        const res = await apiRequest<{ upcomingDoses: any[]; medicine: any }>(`/medicines/${editingId}`, {
          method: 'PUT',
          body: payload,
        });
        // Old dose times are gone: drop their phone reminders before scheduling the new ones
        await cancelMedicineLocalNotifications(editingId).catch(() => {});
        await scheduleUpcomingMedicineDoses(res.medicine, res.upcomingDoses);
      } else {
        const res = await apiRequest<{ upcomingDoses: any[]; medicine: any }>('/medicines', {
          method: 'POST',
          body: payload,
        });
        await scheduleUpcomingMedicineDoses(res.medicine, res.upcomingDoses);
      }
      setFormOpen(false);
      resetForm();
      await loadAll();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Failed to save medicine');
    }
  };

  const runSafely = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (err: any) {
      Alert.alert(t(lang, 'actionFailed'), err?.message || '');
    }
  };

  const handleDoseAction = (
    dose: any,
    action: 'taken' | 'snooze' | 'skip' | 'missed',
    opts?: { snoozeMinutes?: number; notes?: string }
  ) =>
    runSafely(async () => {
      setSafetyMsg(null);
      const snoozeMins =
        action === 'snooze'
          ? (opts?.snoozeMinutes ?? (await getNotificationPrefs()).snoozeMinutes)
          : 15;
      const res = await apiRequest<{ safetyGuidance?: string }>(`/medicines/doses/${dose.id}/action`, {
        method: 'POST',
        body: {
          action,
          snoozeMinutes: snoozeMins,
          ...(typeof opts?.notes === 'string' && opts.notes.trim() ? { notes: opts.notes.trim() } : {}),
        },
      });
      if (res.safetyGuidance) setSafetyMsg(res.safetyGuidance);
      await applyDoseActionToLocalNotification(dose, action, snoozeMins).catch(() => {});
      await loadAll();
    });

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

  const inviteFamily = async () => {
    setInviteError(null);
    setInviteResult(null);
    try {
      const res = await apiRequest<{ inviteCode: string; familyMobileMasked: string }>('/family/invite', {
        method: 'POST',
        body: {
          familyMobile: famMobile,
          familyName: famName,
          relationship: famRel,
          patientPermissionGranted: famConsent,
          permissions: {
            missedMedicineAlerts: true,
            unconfirmedDoseAlerts: true,
            shareMedicineNames: famShareNames,
          },
        },
      });
      setInviteResult(`Invitation sent to ${res.familyMobileMasked}. Share invite code: ${res.inviteCode}`);
      setFamMobile('');
      setFamName('');
      setFamConsent(false);
      setInviteModalOpen(false);
      await loadAll();
    } catch (e) {
      setInviteError(e instanceof Error ? e.message : 'Failed to invite');
    }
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

  const renderMedicineCard = (m: any) => {
    const isCompletedOrDone = m.status === 'completed' || m.status === 'discontinued';
    return (
      <View key={m.id} style={styles.subPageItemCard}>
        <View style={styles.rowBetween}>
          <Text style={[styles.bold, { flex: 1 }]}>
            {m.medicineName} ({m.strength})
          </Text>
          <PillBadge label={translateFoodInstruction(lang, m.foodInstruction, m.foodInstructionLabel)} tone="peach" />
        </View>
        <Text style={styles.meta}>
          {m.quantityValue} {m.quantityUnit} •{' '}
          {(MEDICINE_FORMS as readonly string[]).includes(m.displayForm)
            ? t(lang, `medForm_${m.displayForm}` as any)
            : m.displayForm}{' '}
          •{' '}
          {FREQUENCY_OPTIONS.some((fr) => fr.key === m.frequencyType)
            ? t(lang, `freq_${m.frequencyType}` as any)
            : m.frequencyType.replace(/_/g, ' ')}
        </Text>
        <Text style={styles.meta}>
          {formatDate(m.startDate)} → {formatDate(m.endDate)} • {t(lang, 'reminderTimes')}:{' '}
          {(m.reminderTimes || []).map((rt: string) => formatTimeWithTag(rt)).join(', ')}
        </Text>
        {m.doctorName ? (
          <Text style={styles.meta}>
            {t(lang, 'doctorName')}: {m.doctorName}
          </Text>
        ) : null}
        {m.statusReason ? (
          <Text style={styles.meta}>
            {t(lang, 'statusReasonLabel')}: {m.statusReason}
          </Text>
        ) : null}
        <View style={styles.actRow}>
          {!isCompletedOrDone ? (
            <TouchableOpacity
              onPress={() => openEditMedicine(m)}
              accessibilityRole="button"
              style={[styles.actBtn, { backgroundColor: COLORS.softAqua }]}
            >
              <Text style={[styles.actTxt, { color: COLORS.deepTeal }]}>{t(lang, 'edit')}</Text>
            </TouchableOpacity>
          ) : null}
          {m.status === 'active' ? (
            <TouchableOpacity
              onPress={() => setStatusReasonTarget({ medicine: m, mode: 'pause' })}
              accessibilityRole="button"
              style={[styles.actBtn, { backgroundColor: PALETTE.warning.lighter }]}
            >
              <Text style={[styles.actTxt, { color: PALETTE.warning.darker }]}>{t(lang, 'pauseReminders')}</Text>
            </TouchableOpacity>
          ) : m.status === 'paused' ? (
            <TouchableOpacity
              onPress={() => setStatusReasonTarget({ medicine: m, mode: 'resume' })}
              accessibilityRole="button"
              style={[styles.actBtn, { backgroundColor: PALETTE.success.lighter }]}
            >
              <Text style={[styles.actTxt, { color: PALETTE.success.darker }]}>{t(lang, 'resumeReminders')}</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            onPress={() => confirmDeleteMedicine(m.id, m.medicineName)}
            accessibilityRole="button"
            style={[styles.actBtn, { backgroundColor: PALETTE.error.lighter }]}
          >
            <Text style={[styles.actTxt, { color: PALETTE.error.darker }]}>{t(lang, 'delete')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderSubPage = () => {
    if (subPage === 'appointments') {
      return (
        <AppointmentsSubPage
          ctrl={apptCtrl}
          parentBreadcrumb={t(lang, 'bcMedicines')}
          onBack={() => setSubPage('root')}
        />
      );
    }

    if (subPage === 'today') {
      return (
        <View style={styles.container}>
          <SubPageHeader
            onBack={() => setSubPage('root')}
            breadcrumbs={[
              { label: t(lang, 'bcMedicines'), onPress: () => setSubPage('root') },
              { label: t(lang, 'bcToday') },
            ]}
            subtitle={t(lang, 'todayDosesSub')}
            fullWidthAction={{
              label: `+ ${t(lang, 'addMedicineBtn')}`,
              onPress: () => {
                resetForm();
                setFormOpen(true);
              },
            }}
          />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
            {safetyMsg ? <InfoNotice text={safetyMsg} tone="warning" /> : null}
            {todayDoses.length === 0 ? (
              <Card style={{ marginBottom: 0 }}>
                <EmptyState imageSource={ILLUSTRATIONS.medicine} title={t(lang, 'noItemsYet')} compact />
              </Card>
            ) : (
              groupDosesByTimeOfDay(actionableDosesFirst(todayDoses)).map((grp) => (
                <React.Fragment key={grp.slot}>
                  <TimeOfDayHeader slot={grp.slot} lang={lang} count={grp.items.length} />
                  {grp.items.map((d) => (
                    <View key={d.id} style={styles.subPageItemCard}>
                      <View style={styles.rowBetween}>
                        <Text style={[styles.bold, { flex: 1 }]}>{d.medicineName}</Text>
                        <PillBadge
                          label={translateStatusLabel(lang, d.status)}
                          tone={d.status === 'taken' ? 'success' : d.status === 'missed' ? 'danger' : 'teal'}
                        />
                      </View>
                      <Text style={styles.meta}>
                        {d.quantity} (
                        {(MEDICINE_FORMS as readonly string[]).includes(d.form)
                          ? t(lang, `medForm_${d.form}` as any)
                          : d.form}
                        ) • {formatTime(d.scheduledTime)} •{' '}
                        {translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel)}
                      </Text>
                      {d.notes ? <Text style={styles.meta}>{d.notes}</Text> : null}
                      {d.status !== 'taken' ? (
                      <View style={styles.actRow}>
                        {d.status !== 'taken' ? (
                          <TouchableOpacity
                            onPress={() => {
                              if (d.status === 'skipped' || d.status === 'missed') {
                                setLateTakenTarget(d);
                              } else {
                                void handleDoseAction(d, 'taken');
                              }
                            }}
                            accessibilityRole="button"
                            style={[styles.actBtn, { backgroundColor: COLORS.deepTeal }]}
                          >
                            <Text style={[styles.actTxt, { color: '#FFFFFF' }]}>✓ {t(lang, 'taken')}</Text>
                          </TouchableOpacity>
                        ) : null}
                        {(d.status === 'pending' || d.status === 'snoozed') && d.status !== 'snoozed' ? (
                          <TouchableOpacity
                            onPress={() => setSnoozeTarget(d)}
                            accessibilityRole="button"
                            style={[styles.actBtn, { backgroundColor: PALETTE.warning.lighter }]}
                          >
                            <Text style={[styles.actTxt, { color: PALETTE.warning.darker }]}>{t(lang, 'snooze')}</Text>
                          </TouchableOpacity>
                        ) : null}
                        {(d.status === 'pending' || d.status === 'snoozed') && d.status !== 'skipped' ? (
                          <TouchableOpacity
                            onPress={() => setSkipTarget(d)}
                            accessibilityRole="button"
                            style={[styles.actBtn, { backgroundColor: PALETTE.grey[200] }]}
                          >
                            <Text style={[styles.actTxt, { color: PALETTE.grey[700] }]}>{t(lang, 'skip')}</Text>
                          </TouchableOpacity>
                        ) : null}
                        {(d.status === 'pending' || d.status === 'snoozed') && d.status !== 'missed' ? (
                          <TouchableOpacity
                            onPress={() => setMissedTarget(d)}
                            accessibilityRole="button"
                            style={[styles.actBtn, { backgroundColor: PALETTE.error.lighter }]}
                          >
                            <Text style={[styles.actTxt, { color: PALETTE.error.darker }]}>{t(lang, 'missed')}</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                      ) : null}
                    </View>
                  ))}
                </React.Fragment>
              ))
            )}
            {todayDoses.some((d) => d.status === 'missed' || d.status === 'skipped') ? (
              <InfoNotice text={t(lang, 'neverDoubleDose')} tone="warning" />
            ) : null}
          </ScrollView>
        </View>
      );
    }

    if (subPage === 'all') {
      const nodes: React.ReactNode[] = [<InfoNotice key="med-manual" text={t(lang, 'manualMedicineNotice')} tone="info" />];
      const stickyIndices: number[] = [];

      const pushGroup = (
        key: 'active' | 'paused' | 'completed',
        title: string,
        list: any[],
        dotColor: string
      ) => {
        const expanded = expandedMedGroup === key;
        if (expanded) stickyIndices.push(nodes.length);
        nodes.push(
          <AccordionHeaderBar
            key={`mg-hdr-${key}`}
            title={title}
            count={list.length}
            indicator={<View style={[styles.accDot, { backgroundColor: dotColor }]} />}
            expanded={expanded}
            onPress={() => {
              setExpandedMedGroup((prev) => (prev === key ? null : key));
              medAllScrollRef.current?.scrollTo({ y: 0, animated: false });
            }}
          />
        );
        if (expanded) {
          if (list.length === 0) {
            nodes.push(
              <Card key={`mg-empty-${key}`} style={{ marginBottom: 10 }}>
                <EmptyState imageSource={ILLUSTRATIONS.medicine} title={t(lang, 'noItemsYet')} compact />
              </Card>
            );
          } else {
            nodes.push(...list.map(renderMedicineCard));
          }
        }
      };

      pushGroup('active', t(lang, 'activeMedicines'), medicines.active, COLORS.deepTeal);
      pushGroup('paused', t(lang, 'pausedMedicines'), medicines.paused, PALETTE.warning.dark);
      pushGroup('completed', t(lang, 'completedMedicines'), medicines.completedOrDiscontinued, PALETTE.grey[600]);

      return (
        <View style={styles.container}>
          <SubPageHeader
            onBack={() => setSubPage('root')}
            breadcrumbs={[
              { label: t(lang, 'bcMedicines'), onPress: () => setSubPage('root') },
              { label: t(lang, 'bcAllMeds') },
            ]}
            fullWidthAction={{
              label: `+ ${t(lang, 'addMedicineBtn')}`,
              onPress: () => {
                resetForm();
                setFormOpen(true);
              },
            }}
          />
          <ScrollView
            ref={medAllScrollRef}
            style={{ flex: 1 }}
            contentContainerStyle={styles.subPageScrollBody}
            showsVerticalScrollIndicator={false}
            stickyHeaderIndices={stickyIndices.length > 0 ? stickyIndices : undefined}
          >
            {nodes}
          </ScrollView>
        </View>
      );
    }

    if (subPage === 'history') {
      return (
        <View style={styles.container}>
          <SubPageHeader
            onBack={() => setSubPage('root')}
            breadcrumbs={[
              { label: t(lang, 'bcMedicines'), onPress: () => setSubPage('root') },
              { label: t(lang, 'bcHistory') },
            ]}
          />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
            {history.length === 0 ? (
              <Card style={{ marginBottom: 0 }}>
                <EmptyState imageSource={ILLUSTRATIONS.medicine} title={t(lang, 'noItemsYet')} compact />
              </Card>
            ) : (
              history.map((h) => (
                <View key={h.id} style={styles.subPageItemCard}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.bold, { flex: 1 }]}>
                      {h.medicineName} • {h.quantity}
                    </Text>
                    <PillBadge
                      label={translateStatusLabel(lang, h.status)}
                      tone={h.status === 'taken' ? 'success' : h.status === 'missed' ? 'danger' : 'warning'}
                    />
                  </View>
                  <Text style={styles.meta}>
                    {formatDate(h.scheduledDate)} {formatTime(h.scheduledTime)} •{' '}
                    {translateFoodInstruction(lang, h.foodInstruction, h.foodInstructionLabel)}
                  </Text>
                  {h.notes ? (
                    <Text style={styles.meta}>
                      {t(lang, 'statusReasonLabel')}: {h.notes}
                    </Text>
                  ) : null}
                </View>
              ))
            )}
          </ScrollView>
        </View>
      );
    }

    // subPage === 'family'
    return (
      <View style={styles.container}>
        <SubPageHeader
          onBack={() => setSubPage('root')}
          breadcrumbs={[
            { label: t(lang, 'bcMedicines'), onPress: () => setSubPage('root') },
            { label: t(lang, 'bcFamily') },
          ]}
          fullWidthAction={{
            label: `+ ${t(lang, 'inviteFamilyMember')}`,
            onPress: () => {
              setInviteError(null);
              setInviteModalOpen(true);
            },
          }}
        />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
          <InfoNotice text={`${t(lang, 'familyShortSub')}. ${t(lang, 'familyInviteSub')}`} tone="info" />
          {inviteResult ? <InfoNotice text={inviteResult} tone="success" /> : null}
          {(familyData.caregivers || []).length === 0 ? (
            <Card style={{ marginBottom: 10 }}>
              <EmptyState imageSource={ILLUSTRATIONS.familyCare} title={t(lang, 'noItemsYet')} compact />
            </Card>
          ) : (
            familyData.caregivers.map((cg: any) => (
              <View key={cg.id} style={[styles.subPageItemCard, styles.familyMemberCard]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.bold}>
                    {cg.familyName} ({cg.relationship})
                  </Text>
                  <Text style={styles.meta}>
                    {cg.familyMobileMasked} • {t(lang, 'status')}: {translateStatusLabel(lang, cg.status)}
                  </Text>
                </View>
                <TouchableOpacity
                  activeOpacity={0.78}
                  onPress={() => setRevokeTarget(cg)}
                  accessibilityRole="button"
                  style={[styles.actBtn, { backgroundColor: PALETTE.error.lighter }]}
                >
                  <Text style={[styles.actTxt, { color: PALETTE.error.darker }]}>{t(lang, 'revokeAccess')}</Text>
                </TouchableOpacity>
              </View>
            ))
          )}

          {(familyData.monitoringPatients || []).length > 0 ? (
            <>
              {familyData.monitoringPatients.map((mp: any) => (
                <View key={mp.id} style={styles.subPageItemCard}>
                  <Text style={styles.bold}>
                    {mp.patientName} ({mp.relationship})
                  </Text>
                  <Text style={styles.meta}>
                    {t(lang, 'status')}: {translateStatusLabel(lang, mp.status)}
                  </Text>
                  {mp.status === 'pending' ? (
                    <PrimaryButton
                      label={t(lang, 'acceptInvitation')}
                      onPress={async () => {
                        await apiRequest(`/family/${mp.id}/accept`, { method: 'POST', body: {} });
                        loadAll();
                      }}
                      style={{ marginTop: 8, paddingVertical: 8 }}
                    />
                  ) : null}
                </View>
              ))}
              {(familyData.alerts || []).map((al: any, idx: number) => (
                <InfoNotice key={al.id || idx} text={al.message} tone="warning" />
              ))}
            </>
          ) : null}
        </ScrollView>
      </View>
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
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card style={styles.heroCard}>
        <View style={styles.heroRow}>
          <Image source={ILLUSTRATIONS.medicine} style={styles.heroIllus} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{t(lang, 'mod_medicines')}</Text>
            <Text style={styles.muted}>{t(lang, 'medHeaderSub')}</Text>
          </View>
          <HeaderActionButton
            label={`+ ${t(lang, 'add')}`}
            onPress={() => {
              resetForm();
              setFormOpen(true);
            }}
          />
        </View>
      </Card>

      {safetyMsg ? <InfoNotice text={safetyMsg} tone="warning" /> : null}

      <SummaryLinkCard
        title={t(lang, 'todaysMedicines')}
        subtitle={t(lang, 'todayDosesSub')}
        imageSource={ILLUSTRATIONS.medicine}
        count={todayDoses.length}
        onPress={() => setSubPage('today')}
      />
      <SummaryLinkCard
        title={t(lang, 'allMedicinesTab')}
        subtitle={t(lang, 'medHeaderSub')}
        imageSource={ILLUSTRATIONS.medSchedule}
        count={totalMedsCount}
        onPress={() => setSubPage('all')}
      />
      <SummaryLinkCard
        title={t(lang, 'quickMedicineHistory')}
        subtitle={t(lang, 'historyDosesSub')}
        imageSource={ILLUSTRATIONS.medHistory}
        count={historyTotal}
        onPress={() => setSubPage('history')}
      />
      <SummaryLinkCard
        title={t(lang, 'authorizedFamilyTitle')}
        subtitle={t(lang, 'familyShortSub')}
        imageSource={ILLUSTRATIONS.familyCare}
        count={totalFamilyCount}
        onPress={() => setSubPage('family')}
      />
      <AppointmentsSummaryCard ctrl={apptCtrl} onPress={() => setSubPage('appointments')} />
      <SummaryLinkCard
        title={t(lang, 'yourPharmacyTitle')}
        subtitle={PHARMACY_INFO.storeName}
        imageSource={ILLUSTRATIONS.pharmacy}
        onPress={onOpenPharmacy}
      />
    </KeyboardAwareScrollView>
      )}

          <FormModal
            visible={inviteModalOpen}
            onRequestClose={() => setInviteModalOpen(false)}
            header={
              <DialogHeader
                title={t(lang, 'inviteFamilyMember')}
                subtitle={t(lang, 'familyShortSub')}
              />
            }
            footer={
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <PrimaryButton
                  label={t(lang, 'cancel')}
                  tone="cancel"
                  onPress={() => setInviteModalOpen(false)}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  label={t(lang, 'inviteBtn')}
                  onPress={inviteFamily}
                  style={{ flex: 1 }}
                />
              </View>
            }
          >
            {inviteError ? <InfoNotice text={inviteError} tone="error" /> : null}
            <LabeledInput label={t(lang, 'familyMobile')} value={famMobile} onChangeText={setFamMobile} keyboardType="phone-pad" placeholder="9876543210" />
            <LabeledInput label={t(lang, 'familyMemberName')} value={famName} onChangeText={setFamName} />
            <LabeledInput label={t(lang, 'relationship')} value={famRel} onChangeText={setFamRel} />

            <TouchableOpacity onPress={() => setFamConsent(!famConsent)} style={styles.checkRow}>
              <View style={[styles.checkbox, famConsent && styles.checkboxChecked]}>
                {famConsent ? <Text style={{ color: '#FFF', fontWeight: '800' }}>✓</Text> : null}
              </View>
              <Text style={styles.checkText}>{t(lang, 'patientConsentShare')}</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => setFamShareNames(!famShareNames)} style={styles.checkRow}>
              <View style={[styles.checkbox, famShareNames && styles.checkboxChecked]}>
                {famShareNames ? <Text style={{ color: '#FFF', fontWeight: '800' }}>✓</Text> : null}
              </View>
              <Text style={styles.checkText}>{t(lang, 'includeMedNamesOpt')}</Text>
            </TouchableOpacity>
          </FormModal>

      {/* ADD / EDIT MEDICINE MANUAL MODAL */}
      <FormModal
        visible={formOpen}
        onRequestClose={() => setFormOpen(false)}
        header={
          <DialogHeader
            title={editingId ? t(lang, 'editMedicineTitle') : t(lang, 'addMedicine')}
            subtitle={t(lang, 'fillDetailsSub')}
          />
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setFormOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton label={t(lang, 'save')} onPress={saveMedicine} style={{ flex: 1 }} />
          </View>
        }
      >
              {formError ? <InfoNotice text={formError} tone="error" /> : null}

              <LabeledInput
                label={`1. ${t(lang, 'medicineName')} *`}
                value={medicineName}
                onChangeText={(val) => {
                  setMedicineName(val);
                  if (val.trim()) clearFieldError('medicineName');
                }}
                error={fieldErrors.medicineName}
                placeholder="e.g., Folic Acid"
              />
              <LabeledInput
                label={`2. ${t(lang, 'medicineStrength')} *`}
                value={strength}
                onChangeText={(val) => {
                  setStrength(val);
                  if (val.trim()) clearFieldError('strength');
                }}
                error={fieldErrors.strength}
                placeholder="e.g., 5 mg / 200 mg"
              />

              {/* 3. Medicine Form */}
              <SelectDropdown
                label={`3. ${t(lang, 'medicineForm')} *`}
                value={form}
                options={MEDICINE_FORMS.map((f) => ({ value: f, label: t(lang, `medForm_${f}` as any) }))}
                onChange={(f) => {
                  setForm(f);
                  if (f === 'Tablet') {
                    setTabletChoice('1 Tablet');
                    setQuantityValue('1');
                    setQuantityUnit('Tablet');
                  } else if (f === 'Capsule') {
                    setQuantityUnit('Capsules');
                  } else if (f === 'Syrup') {
                    setQuantityUnit('ml');
                  } else if (f === 'Injection') {
                    setQuantityUnit('Injections');
                  } else if (f === 'Drops') {
                    setQuantityUnit('Drops');
                  } else if (f === 'Sachet') {
                    setQuantityUnit('Sachets');
                  }
                }}
              />
              {form === 'Other' ? (
                <LabeledInput
                  label={`${t(lang, 'customForm')} *`}
                  value={customForm}
                  onChangeText={(val) => {
                    setCustomForm(val);
                    if (val.trim()) clearFieldError('customForm');
                  }}
                  error={fieldErrors.customForm}
                  placeholder={t(lang, 'customForm')}
                />
              ) : null}

              {/* 4. Quantity per Dose */}
              {form === 'Tablet' ? (
                <>
                  <SelectDropdown
                    label={`4. ${t(lang, 'quantityPerDose')} *`}
                    value={tabletChoice}
                    options={TABLET_QUANTITIES.map((tq) => ({
                      value: tq,
                      label: tq === 'Custom Quantity' ? t(lang, 'customQuantity') : `${tq.split(' ')[0]} ${t(lang, 'medForm_Tablet')}`,
                    }))}
                    onChange={(tq) => {
                      setTabletChoice(tq);
                      if (tq !== 'Custom Quantity') {
                        const num = tq.split(' ')[0];
                        setQuantityValue(num);
                        setQuantityUnit(num === '1' ? 'Tablet' : 'Tablets');
                      }
                    }}
                  />
                  {tabletChoice === 'Custom Quantity' ? (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <LabeledInput label={t(lang, 'quantityPerDose')} value={quantityValue} onChangeText={setQuantityValue} placeholder="0.5 / 5" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <LabeledInput label={t(lang, 'medicineForm')} value={quantityUnit} onChangeText={setQuantityUnit} placeholder={t(lang, 'medForm_Tablet')} />
                      </View>
                    </View>
                  ) : null}
                </>
              ) : (
                <>
                  <SelectDropdown
                    label={`4. ${t(lang, 'quantityPerDose')} *`}
                    value={(OTHER_UNITS as readonly string[]).includes(quantityUnit) ? quantityUnit : 'Custom Units'}
                    options={OTHER_UNITS.map((u) => ({
                      value: u,
                      label:
                        u === 'Custom Units'
                          ? t(lang, 'customQuantity')
                          : u === 'Drops'
                            ? t(lang, 'medForm_Drops')
                            : u === 'Capsules'
                              ? t(lang, 'medForm_Capsule')
                              : u === 'Injections'
                                ? t(lang, 'medForm_Injection')
                                : u === 'Sachets'
                                  ? t(lang, 'medForm_Sachet')
                                  : u,
                    }))}
                    onChange={(u) => {
                      if (u !== 'Custom Units') setQuantityUnit(u);
                      else setQuantityUnit('');
                    }}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <LabeledInput label={t(lang, 'quantityPerDose')} value={quantityValue} onChangeText={setQuantityValue} placeholder="5" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <LabeledInput label={t(lang, 'medicineForm')} value={quantityUnit} onChangeText={setQuantityUnit} placeholder="ml" />
                    </View>
                  </View>
                </>
              )}

              {/* 5 & 6. Start and End Dates */}
              <DatePickerField
                label={`5. ${t(lang, 'startDate')} *`}
                value={startDate}
                error={fieldErrors.startDate}
                onChange={(val) => {
                  setStartDate(val);
                  if (val) clearFieldError('startDate');
                  if (endDate && val && endDate < val) setEndDate('');
                }}
              />
              <DatePickerField
                label={`6. ${t(lang, 'endDate')} *`}
                value={endDate}
                initialFocusDate={startDate}
                minDate={startDate || undefined}
                error={fieldErrors.endDate}
                onChange={(val) => {
                  setEndDate(val);
                  if (val) clearFieldError('endDate');
                }}
              />

              {/* 7. FOOD INSTRUCTION DROPDOWN (NO PRE-SELECTION) */}
              <SelectDropdown
                label={`7. ${t(lang, 'foodInstruction')} *`}
                value={foodInstruction || ''}
                options={[
                  { value: 'before_food', label: t(lang, 'beforeFood') },
                  { value: 'after_food', label: t(lang, 'afterFood') },
                  { value: 'no_instruction', label: t(lang, 'noFoodInstruction') },
                ]}
                onChange={(val) => {
                  setFoodInstruction(val as 'before_food' | 'after_food' | 'no_instruction');
                  clearFieldError('foodInstruction');
                }}
                error={fieldErrors.foodInstruction}
              />

              {/* 8. Reminder Frequency */}
              <SelectDropdown
                label={`8. ${t(lang, 'reminderFrequency')} *`}
                value={frequencyType}
                options={FREQUENCY_OPTIONS.map((fr) => ({ value: fr.key, label: t(lang, `freq_${fr.key}` as any) }))}
                onChange={onSelectFrequency}
              />

              {['once_a_week', 'two_times_a_week', 'custom_times_per_week'].includes(frequencyType) ? (
                <MultiSelectDropdown
                  label={t(lang, 'selectDaysOfWeek')}
                  values={selectedWeekdays.map(String)}
                  options={WEEKDAYS.map((_, idx) => ({ value: String(idx), label: t(lang, `wd_${idx}` as any) }))}
                  onChange={(next) => setSelectedWeekdays(next.map(Number).sort((a, b) => a - b))}
                />
              ) : null}

              {['custom_alternate_day_interval', 'custom_number_of_days'].includes(frequencyType) ? (
                <LabeledInput label={t(lang, 'repeatEveryNDays')} value={intervalDays} onChangeText={setIntervalDays} keyboardType="numeric" />
              ) : null}

              {frequencyType === 'custom_interval_based' ? (
                <View style={{ marginBottom: 4 }}>
                  <SelectDropdown
                    label={t(lang, 'intervalModeLabel')}
                    value={customIntervalMode}
                    options={[
                      { value: 'days', label: t(lang, 'everyNDays') },
                      { value: 'hours', label: t(lang, 'everyNHours') },
                      { value: 'cycle', label: t(lang, 'activeRestDays') },
                    ]}
                    onChange={(v) => setCustomIntervalMode(v as 'days' | 'hours' | 'cycle')}
                  />
                  {customIntervalMode === 'days' ? (
                    <LabeledInput label={t(lang, 'repeatEveryNDays')} value={intervalDays} onChangeText={setIntervalDays} keyboardType="numeric" />
                  ) : customIntervalMode === 'hours' ? (
                    <LabeledInput label={t(lang, 'repeatEveryNHours')} value={intervalHours} onChangeText={setIntervalHours} keyboardType="numeric" />
                  ) : (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <LabeledInput label={t(lang, 'activeDaysLabel')} value={activeDays} onChangeText={setActiveDays} keyboardType="numeric" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <LabeledInput label={t(lang, 'restDaysLabel')} value={restDays} onChangeText={setRestDays} keyboardType="numeric" />
                      </View>
                    </View>
                  )}
                </View>
              ) : null}

              {['once_a_month', 'custom_times_per_month'].includes(frequencyType) ? (
                <LabeledInput label={t(lang, 'monthDaysLabel')} value={monthDaysText} onChangeText={setMonthDaysText} />
              ) : null}

              {frequencyType === 'custom_date_based' ? (
                <View style={{ marginBottom: 12 }}>
                  <Text style={styles.fieldLabel}>{t(lang, 'customDatesCalendar')}</Text>
                  <View style={styles.chipWrap}>
                    {customDatesText
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .map((d) => (
                        <TouchableOpacity
                          key={d}
                          onPress={() => {
                            const next = customDatesText
                              .split(',')
                              .map((s) => s.trim())
                              .filter((item) => item && item !== d);
                            setCustomDatesText(next.join(', '));
                          }}
                          style={[styles.chip, styles.chipActive]}
                        >
                          <Text style={styles.chipTextActive}>{formatDate(d)} ✕</Text>
                        </TouchableOpacity>
                      ))}
                  </View>
                  <PrimaryButton
                    label={t(lang, 'addDateCalendar')}
                    tone="outline"
                    onPress={() => setCustomCalOpen(true)}
                    style={{ paddingVertical: 10 }}
                  />
                </View>
              ) : null}

              {/* 9. Reminder Times */}
              <Text style={styles.fieldLabel}>9. {t(lang, 'reminderTimes')} *</Text>
              <View style={styles.chipWrap}>
                {reminderTimes.map((rt, i) => (
                  <TouchableOpacity
                    key={`${rt}-${i}`}
                    onPress={() => {
                      if (reminderTimes.length > 1) {
                        setReminderTimes(reminderTimes.filter((_, idx) => idx !== i));
                      }
                    }}
                    style={[styles.chip, styles.chipActive]}
                  >
                    <Text style={styles.chipTextActive}>{formatTimeWithTag(rt)} ✕</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <PrimaryButton
                label={`+ ${t(lang, 'addTime')}`}
                tone="outline"
                onPress={() => setClockAddOpen(true)}
                style={{ marginBottom: 12, paddingVertical: 10 }}
              />

              {/* Advanced Medical & Prescription Details */}
              <CollapsibleSection
                title={t(lang, 'advMedDetails')}
                subtitle={t(lang, 'advMedDetailsSub')}
                badgeText={`${[brandName, category, doctorName, notes].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
              >
                <LabeledInput label={`${t(lang, 'brandName')}`} value={brandName} onChangeText={setBrandName} placeholder={t(lang, 'optional')} />
                <LabeledInput label={`${t(lang, 'medicineCategory')}`} value={category} onChangeText={setCategory} />
                <SelectDropdown
                  label={t(lang, 'journeyContextLabel')}
                  value={journeyContext}
                  options={[
                    { value: 'general', label: t(lang, 'status_all') },
                    { value: 'pre_pregnancy', label: t(lang, 'sub_fertility') },
                    { value: 'ivf', label: t(lang, 'sub_ivf') },
                    { value: 'post_transfer', label: t(lang, 'sub_transfer') },
                    { value: 'iui', label: t(lang, 'sub_iui') },
                    { value: 'pregnancy', label: t(lang, 'sub_pregnancy') },
                    { value: 'child_care', label: t(lang, 'mod_children') },
                  ]}
                  onChange={setJourneyContext}
                />
                <LabeledInput label={`${t(lang, 'doctorName')} (${t(lang, 'optional')})`} value={doctorName} onChangeText={setDoctorName} />
                <LabeledInput label={t(lang, 'notes')} value={notes} onChangeText={setNotes} multiline />
              </CollapsibleSection>
      </FormModal>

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
      <FormModal
        visible={Boolean(statusReasonTarget)}
        onRequestClose={() => setStatusReasonTarget(null)}
        header={
          <DialogHeader
            title={t(lang, statusReasonTarget?.mode === 'pause' ? 'pauseReasonTitle' : 'resumeReasonTitle')}
            subtitle={
              statusReasonTarget?.medicine?.medicineName
                ? `${statusReasonTarget.medicine.medicineName} • ${t(lang, statusReasonTarget.mode === 'pause' ? 'pauseReasonSub' : 'resumeReasonSub')}`
                : t(lang, statusReasonTarget?.mode === 'pause' ? 'pauseReasonSub' : 'resumeReasonSub')
            }
          />
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton
              label={t(lang, 'cancel')}
              tone="cancel"
              onPress={() => setStatusReasonTarget(null)}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label={t(lang, statusReasonTarget?.mode === 'pause' ? 'pauseConfirmBtn' : 'resumeConfirmBtn')}
              onPress={executePauseOrResume}
              style={{ flex: 1 }}
            />
          </View>
        }
      >
        <View style={styles.chipWrap}>
          {(statusReasonTarget?.mode === 'pause' ? PAUSE_REASON_KEYS : RESUME_REASON_KEYS).map((key) => {
            const lbl = t(lang, key);
            const active = statusPreset === lbl;
            return (
              <TouchableOpacity
                key={key}
                activeOpacity={0.78}
                onPress={() => setStatusPreset((prev) => (prev === lbl ? '' : lbl))}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{lbl}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <LabeledInput
          label={t(lang, 'skipReasonLabel')}
          value={statusCustomNote}
          onChangeText={setStatusCustomNote}
          placeholder={t(lang, 'skipReasonPlaceholder')}
          multiline
        />
      </FormModal>

      <AppointmentsModals ctrl={apptCtrl} />
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  content: { padding: 16, paddingBottom: NAV_CLEARANCE },
  subPageScrollBody: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: NAV_CLEARANCE },
  subPageItemCard: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
  },
  accDot: { width: 9, height: 9, borderRadius: 4.5, flexShrink: 0 },
  heroCard: { borderWidth: 1.5, borderColor: COLORS.aquaBorder },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIllus: { width: 54, height: 54, borderRadius: 15, backgroundColor: COLORS.softAqua },
  heroTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.ink },
  familyHeroRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 },
  familyIllus: { width: 52, height: 52, borderRadius: 14, backgroundColor: COLORS.softAqua },
  familyMemberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  doseCard: {
    backgroundColor: PALETTE.grey[50],
    borderRadius: RADII.md,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  bold: { fontFamily: FONT_FAMILY.bold, fontSize: 14.5, color: COLORS.ink, flexShrink: 1 },
  meta: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: PALETTE.grey[700], marginTop: 3 },
  actRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  actBtn: { paddingHorizontal: 12, paddingVertical: 8, minHeight: 38, justifyContent: 'center', borderRadius: RADII.sm },
  actTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12 },
  safetyFootnote: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: PALETTE.warning.darker, marginTop: 6 },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: PALETTE.grey[200] },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 10 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: COLORS.pastelTeal, alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
  checkText: { flex: 1, fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: COLORS.ink },
  muted: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: PALETTE.grey[700] },
  modalTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.deepTeal, marginBottom: 12 },
  fieldLabel: { fontFamily: FONT_FAMILY.bold, fontSize: 13, color: COLORS.ink, marginBottom: 6, marginTop: 4 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: RADII.pill, backgroundColor: PALETTE.grey[50], borderWidth: 1, borderColor: COLORS.border },
  chipActive: { backgroundColor: COLORS.softAqua, borderColor: COLORS.pastelTeal },
  chipText: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: PALETTE.grey[700] },
  chipTextActive: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  loaderCenter: {
    flex: 1,
    backgroundColor: COLORS.appBg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
});
