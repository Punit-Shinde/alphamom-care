import React, { useCallback, useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiRequest } from '../api/client';
import {
  Card,
  ConfirmDialog,
  FormModal,
  InfoNotice,
  KeyboardAwareScrollView,
  LabeledInput,
  PillBadge,
  PrimaryButton,
  SectionTitle,
} from '../components/CommonUI';
import {
  CalendarPickerModal,
  ClockPickerModal,
  DatePickerField,
} from '../components/DateTimePickers';
import { t, type Language } from '../i18n/translations';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { scheduleMedicineLocalNotification } from '../services/localNotifications';
import { COLORS, RADII } from '../theme';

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

type MedSubTab = 'today' | 'list' | 'history' | 'family';

export function MedicineScreen({
  lang,
  initialSubTab = 'today',
}: {
  lang: Language;
  initialSubTab?: MedSubTab;
}) {
  const { formatDate, formatTime } = useDateTimePrefs();
  const [subTab, setSubTab] = useState<MedSubTab>(initialSubTab);
  const [listFilter, setListFilter] = useState<'active' | 'paused' | 'completed'>('active');

  const [todayDoses, setTodayDoses] = useState<any[]>([]);
  const [medicines, setMedicines] = useState<{ active: any[]; paused: any[]; completedOrDiscontinued: any[] }>({
    active: [],
    paused: [],
    completedOrDiscontinued: [],
  });
  const [history, setHistory] = useState<any[]>([]);
  const [familyData, setFamilyData] = useState<any>({ caregivers: [], monitoringPatients: [], alerts: [] });
  const [safetyMsg, setSafetyMsg] = useState<string | null>(null);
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
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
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
  const [journeyContext, setJourneyContext] = useState('general');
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

  // Family invite form
  const [famMobile, setFamMobile] = useState('');
  const [famName, setFamName] = useState('');
  const [famRel, setFamRel] = useState('Husband');
  const [famConsent, setFamConsent] = useState(false);
  const [famShareNames, setFamShareNames] = useState(false);
  const [inviteResult, setInviteResult] = useState<string | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const loadAll = useCallback(async () => {
    try {
      const [tRes, mRes, hRes, fRes] = await Promise.all([
        apiRequest<{ doses: any[] }>('/medicines/doses/today'),
        apiRequest<{ active: any[]; paused: any[]; completedOrDiscontinued: any[] }>('/medicines'),
        apiRequest<{ history: any[] }>('/medicines/history'),
        apiRequest('/family'),
      ]);
      setTodayDoses(tRes.doses || []);
      setMedicines(mRes);
      setHistory(hRes.history || []);
      setFamilyData(fRes);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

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
    setStartDate(new Date().toISOString().slice(0, 10));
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
    setJourneyContext('general');
    setFormError('');
    setFieldErrors({});
  };

  const openEditMedicine = (m: any) => {
    setEditingId(m.id);
    setMedicineName(m.medicineName);
    setBrandName(m.brandName || '');
    setCategory(m.category || '');
    setStrength(m.strength);
    setForm(m.form);
    setCustomForm(m.customForm || '');
    setQuantityValue(m.quantityValue);
    setQuantityUnit(m.quantityUnit);
    setStartDate(m.startDate);
    setEndDate(m.endDate);
    setFoodInstruction(m.foodInstruction);
    setFrequencyType(m.frequencyType);
    setReminderTimes(m.reminderTimes || ['08:00']);
    if (m.frequencyConfig?.weekdays) setSelectedWeekdays(m.frequencyConfig.weekdays);
    if (m.frequencyConfig?.intervalDays) setIntervalDays(String(m.frequencyConfig.intervalDays));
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
        await apiRequest(`/medicines/${editingId}`, { method: 'PUT', body: payload });
      } else {
        const res = await apiRequest<{ upcomingDoses: any[]; medicine: any }>('/medicines', {
          method: 'POST',
          body: payload,
        });
        for (const occ of res.upcomingDoses || []) {
          scheduleMedicineLocalNotification({
            id: occ.id,
            medicineName: res.medicine.medicineName,
            quantity: `${res.medicine.quantityValue} ${res.medicine.quantityUnit}`,
            form: res.medicine.displayForm,
            scheduledDate: occ.scheduled_date,
            scheduledTime: occ.scheduled_time,
            foodInstructionLabel: res.medicine.foodInstructionLabel,
          }).catch(() => {});
        }
      }
      setFormOpen(false);
      resetForm();
      await loadAll();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Failed to save medicine');
    }
  };

  const handleDoseAction = async (doseId: string, action: 'taken' | 'snooze' | 'skip' | 'missed') => {
    setSafetyMsg(null);
    const res = await apiRequest<{ safetyGuidance?: string }>(`/medicines/doses/${doseId}/action`, {
      method: 'POST',
      body: { action, snoozeMinutes: 15 },
    });
    if (res.safetyGuidance) setSafetyMsg(res.safetyGuidance);
    await loadAll();
  };

  const confirmDeleteMedicine = (id: string, name: string) => {
    setDeleteMedTarget({ id, name });
  };

  const executeDeleteMedicine = async () => {
    if (!deleteMedTarget) return;
    await apiRequest(`/medicines/${deleteMedTarget.id}`, { method: 'DELETE' });
    setDeleteMedTarget(null);
    await loadAll();
  };

  const inviteFamily = async () => {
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
      await loadAll();
    } catch (e) {
      setInviteResult(e instanceof Error ? e.message : 'Failed to invite');
    }
  };

  const displayedList =
    listFilter === 'active'
      ? medicines.active
      : listFilter === 'paused'
      ? medicines.paused
      : medicines.completedOrDiscontinued;

  return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      <InfoNotice text={t(lang, 'manualMedicineNotice')} tone="aqua" />

      <PrimaryButton
        label={`+ ${t(lang, 'addMedicine')}`}
        onPress={() => {
          resetForm();
          setFormOpen(true);
        }}
        style={{ marginBottom: 14 }}
      />

      {/* Sub-navigation */}
      <View style={styles.tabBar}>
        {(
          [
            { k: 'today', l: t(lang, 'todaysMedicines') },
            { k: 'list', l: 'All Medicines' },
            { k: 'history', l: t(lang, 'quickMedicineHistory') },
            { k: 'family', l: 'Family Alerts' },
          ] as Array<{ k: MedSubTab; l: string }>
        ).map((tb) => (
          <TouchableOpacity
            key={tb.k}
            onPress={() => setSubTab(tb.k)}
            style={[styles.tabPill, subTab === tb.k && styles.tabPillActive]}
          >
            <Text style={[styles.tabText, subTab === tb.k && styles.tabTextActive]}>{tb.l}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {safetyMsg ? <InfoNotice text={safetyMsg} tone="warning" /> : null}

      {/* TODAY'S DOSES */}
      {subTab === 'today' ? (
        <Card>
          <SectionTitle title={t(lang, 'todaysMedicines')} />
          {todayDoses.length === 0 ? (
            <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
          ) : (
            todayDoses.map((d) => (
              <View key={d.id} style={styles.doseCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.bold}>{d.medicineName}</Text>
                  <PillBadge
                    label={d.status.toUpperCase()}
                    tone={d.status === 'taken' ? 'success' : d.status === 'missed' ? 'danger' : 'teal'}
                  />
                </View>
                <Text style={styles.meta}>
                  {d.quantity} ({d.form}) • {formatTime(d.scheduledTime)} • {d.foodInstructionLabel}
                </Text>
                <View style={styles.actRow}>
                  <TouchableOpacity onPress={() => handleDoseAction(d.id, 'taken')} style={[styles.actBtn, { backgroundColor: COLORS.successBg }]}>
                    <Text style={[styles.actTxt, { color: COLORS.success }]}>{t(lang, 'taken')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDoseAction(d.id, 'snooze')} style={[styles.actBtn, { backgroundColor: COLORS.warningBg }]}>
                    <Text style={[styles.actTxt, { color: COLORS.warning }]}>{t(lang, 'snooze')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDoseAction(d.id, 'skip')} style={[styles.actBtn, { backgroundColor: '#F2F5F5' }]}>
                    <Text style={[styles.actTxt, { color: COLORS.inkMuted }]}>{t(lang, 'skip')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDoseAction(d.id, 'missed')} style={[styles.actBtn, { backgroundColor: COLORS.dangerBg }]}>
                    <Text style={[styles.actTxt, { color: COLORS.danger }]}>{t(lang, 'missed')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
          <Text style={styles.safetyFootnote}>{t(lang, 'neverDoubleDose')}</Text>
        </Card>
      ) : null}

      {/* MEDICINES LIST (ACTIVE / PAUSED / COMPLETED) */}
      {subTab === 'list' ? (
        <Card>
          <View style={styles.filterRow}>
            {(
              [
                { k: 'active', l: `${t(lang, 'activeMedicines')} (${medicines.active.length})` },
                { k: 'paused', l: `${t(lang, 'pausedMedicines')} (${medicines.paused.length})` },
                { k: 'completed', l: `${t(lang, 'completedMedicines')} (${medicines.completedOrDiscontinued.length})` },
              ] as const
            ).map((f) => (
              <TouchableOpacity
                key={f.k}
                onPress={() => setListFilter(f.k)}
                style={[styles.filterChip, listFilter === f.k && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, listFilter === f.k && styles.filterTextActive]}>{f.l}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {displayedList.length === 0 ? (
            <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
          ) : (
            displayedList.map((m) => (
              <View key={m.id} style={styles.doseCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.bold}>{m.medicineName} ({m.strength})</Text>
                  <PillBadge label={m.foodInstructionLabel} tone="peach" />
                </View>
                <Text style={styles.meta}>
                  {m.quantityValue} {m.quantityUnit} • {m.displayForm} • {m.frequencyType.replace(/_/g, ' ')}
                </Text>
                <Text style={styles.meta}>
                  {formatDate(m.startDate)} → {formatDate(m.endDate)} • Times: {(m.reminderTimes || []).map((rt: string) => formatTime(rt)).join(', ')}
                </Text>
                {m.doctorName ? <Text style={styles.meta}>Doctor: {m.doctorName}</Text> : null}
                <View style={styles.actRow}>
                  <TouchableOpacity onPress={() => openEditMedicine(m)} style={[styles.actBtn, { backgroundColor: COLORS.softAqua }]}>
                    <Text style={[styles.actTxt, { color: COLORS.deepTeal }]}>{t(lang, 'edit')}</Text>
                  </TouchableOpacity>
                  {m.status === 'active' ? (
                    <TouchableOpacity
                      onPress={async () => {
                        await apiRequest(`/medicines/${m.id}/pause`, { method: 'POST' });
                        loadAll();
                      }}
                      style={[styles.actBtn, { backgroundColor: COLORS.warningBg }]}
                    >
                      <Text style={[styles.actTxt, { color: COLORS.warning }]}>{t(lang, 'pauseReminders')}</Text>
                    </TouchableOpacity>
                  ) : m.status === 'paused' ? (
                    <TouchableOpacity
                      onPress={async () => {
                        await apiRequest(`/medicines/${m.id}/resume`, { method: 'POST' });
                        loadAll();
                      }}
                      style={[styles.actBtn, { backgroundColor: COLORS.successBg }]}
                    >
                      <Text style={[styles.actTxt, { color: COLORS.success }]}>{t(lang, 'resumeReminders')}</Text>
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity
                    onPress={() => confirmDeleteMedicine(m.id, m.medicineName)}
                    style={[styles.actBtn, { backgroundColor: COLORS.dangerBg }]}
                  >
                    <Text style={[styles.actTxt, { color: COLORS.danger }]}>{t(lang, 'delete')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </Card>
      ) : null}

      {/* MEDICINE HISTORY */}
      {subTab === 'history' ? (
        <Card>
          <SectionTitle title={t(lang, 'quickMedicineHistory')} />
          {history.length === 0 ? (
            <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
          ) : (
            history.map((h) => (
              <View key={h.id} style={styles.histRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.bold}>{h.medicineName} • {h.quantity}</Text>
                  <Text style={styles.meta}>
                    {formatDate(h.scheduledDate)} {formatTime(h.scheduledTime)} • {h.foodInstructionLabel}
                  </Text>
                </View>
                <PillBadge
                  label={h.status.toUpperCase()}
                  tone={h.status === 'taken' ? 'success' : h.status === 'missed' ? 'danger' : 'warning'}
                />
              </View>
            ))
          )}
        </Card>
      ) : null}

      {/* FAMILY MEDICINE REMINDERS */}
      {subTab === 'family' ? (
        <>
          <Card>
            <SectionTitle
              title={t(lang, 'inviteFamilyMember')}
              subtitle="Only shared with explicit patient permission; revoke access anytime."
            />
            {inviteResult ? <InfoNotice text={inviteResult} tone="aqua" /> : null}
            <LabeledInput label={t(lang, 'familyMobile')} value={famMobile} onChangeText={setFamMobile} keyboardType="phone-pad" placeholder="9876543210" />
            <LabeledInput label="Family Member Name" value={famName} onChangeText={setFamName} placeholder="e.g., Rahul Sharma" />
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
              <Text style={styles.checkText}>Include medicine names in alerts (optional; off = private alert only)</Text>
            </TouchableOpacity>

            <PrimaryButton label={t(lang, 'inviteFamilyMember')} onPress={inviteFamily} />
          </Card>

          <Card>
            <SectionTitle title="Authorized Family Members" />
            {(familyData.caregivers || []).length === 0 ? (
              <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
            ) : (
              familyData.caregivers.map((cg: any) => (
                <View key={cg.id} style={styles.doseCard}>
                  <Text style={styles.bold}>{cg.familyName} ({cg.relationship})</Text>
                  <Text style={styles.meta}>
                    {cg.familyMobileMasked} • Status: {cg.status.toUpperCase()}
                  </Text>
                  <PrimaryButton
                    label={t(lang, 'revokeAccess')}
                    tone="danger"
                    onPress={async () => {
                      await apiRequest(`/family/${cg.id}`, { method: 'DELETE' });
                      loadAll();
                    }}
                    style={{ marginTop: 8, paddingVertical: 8 }}
                  />
                </View>
              ))
            )}
          </Card>

          {(familyData.monitoringPatients || []).length > 0 ? (
            <Card>
              <SectionTitle title="Patients You Support" />
              {familyData.monitoringPatients.map((mp: any) => (
                <View key={mp.id} style={styles.doseCard}>
                  <Text style={styles.bold}>{mp.patientName} ({mp.relationship})</Text>
                  <Text style={styles.meta}>Status: {mp.status}</Text>
                  {mp.status === 'pending' ? (
                    <PrimaryButton
                      label="Accept Invitation"
                      onPress={async () => {
                        await apiRequest(`/family/${mp.id}/accept`, { method: 'POST', body: {} });
                        loadAll();
                      }}
                      style={{ marginTop: 8, paddingVertical: 8 }}
                    />
                  ) : null}
                </View>
              ))}
              {(familyData.alerts || []).map((al: any) => (
                <InfoNotice key={al.id} text={al.message} tone="peach" />
              ))}
            </Card>
          ) : null}
        </>
      ) : null}

      {/* ADD / EDIT MEDICINE MANUAL MODAL */}
      <FormModal visible={formOpen} onRequestClose={() => setFormOpen(false)}>
        <Text style={styles.modalTitle}>{editingId ? 'Edit Medicine' : t(lang, 'addMedicine')}</Text>
              {formError ? <InfoNotice text={formError} tone="pink" /> : null}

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
              <LabeledInput label={`2. ${t(lang, 'brandName')}`} value={brandName} onChangeText={setBrandName} placeholder="Optional" />
              <LabeledInput label={`3. ${t(lang, 'medicineCategory')}`} value={category} onChangeText={setCategory} placeholder="e.g., Prenatal / Hormone" />
              <LabeledInput
                label={`4. ${t(lang, 'medicineStrength')} *`}
                value={strength}
                onChangeText={(val) => {
                  setStrength(val);
                  if (val.trim()) clearFieldError('strength');
                }}
                error={fieldErrors.strength}
                placeholder="e.g., 5 mg / 200 mg"
              />

              {/* 5. Medicine Form */}
              <Text style={styles.fieldLabel}>5. {t(lang, 'medicineForm')} *</Text>
              <View style={styles.chipWrap}>
                {MEDICINE_FORMS.map((f) => (
                  <TouchableOpacity
                    key={f}
                    onPress={() => {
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
                    style={[styles.chip, form === f && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, form === f && styles.chipTextActive]}>{f}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {form === 'Other' ? (
                <LabeledInput
                  label={`${t(lang, 'customForm')} *`}
                  value={customForm}
                  onChangeText={(val) => {
                    setCustomForm(val);
                    if (val.trim()) clearFieldError('customForm');
                  }}
                  error={fieldErrors.customForm}
                  placeholder="Enter custom form"
                />
              ) : null}

              {/* 6. Quantity per Dose */}
              <Text style={styles.fieldLabel}>6. {t(lang, 'quantityPerDose')} *</Text>
              {form === 'Tablet' ? (
                <>
                  <View style={styles.chipWrap}>
                    {TABLET_QUANTITIES.map((tq) => (
                      <TouchableOpacity
                        key={tq}
                        onPress={() => {
                          setTabletChoice(tq);
                          if (tq !== 'Custom Quantity') {
                            const num = tq.split(' ')[0];
                            setQuantityValue(num);
                            setQuantityUnit(num === '1' ? 'Tablet' : 'Tablets');
                          }
                        }}
                        style={[styles.chip, tabletChoice === tq && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, tabletChoice === tq && styles.chipTextActive]}>{tq}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {tabletChoice === 'Custom Quantity' ? (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <LabeledInput label="Value" value={quantityValue} onChangeText={setQuantityValue} placeholder="e.g., 0.5 or 5" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <LabeledInput label="Unit" value={quantityUnit} onChangeText={setQuantityUnit} placeholder="Tablets" />
                      </View>
                    </View>
                  ) : null}
                </>
              ) : (
                <>
                  <View style={styles.chipWrap}>
                    {OTHER_UNITS.map((u) => (
                      <TouchableOpacity
                        key={u}
                        onPress={() => {
                          if (u !== 'Custom Units') setQuantityUnit(u);
                          else setQuantityUnit('');
                        }}
                        style={[styles.chip, quantityUnit === u && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, quantityUnit === u && styles.chipTextActive]}>{u}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <LabeledInput label="Quantity" value={quantityValue} onChangeText={setQuantityValue} placeholder="e.g., 5" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <LabeledInput label="Unit" value={quantityUnit} onChangeText={setQuantityUnit} placeholder="ml / Drops / etc." />
                    </View>
                  </View>
                </>
              )}

              {/* 7 & 8. Start and End Dates */}
              <DatePickerField
                label={`7. ${t(lang, 'startDate')} *`}
                value={startDate}
                error={fieldErrors.startDate}
                onChange={(val) => {
                  setStartDate(val);
                  if (val) clearFieldError('startDate');
                  if (endDate && val && endDate < val) setEndDate('');
                }}
              />
              <DatePickerField
                label={`8. ${t(lang, 'endDate')} *`}
                value={endDate}
                initialFocusDate={startDate}
                minDate={startDate || undefined}
                error={fieldErrors.endDate}
                onChange={(val) => {
                  setEndDate(val);
                  if (val) clearFieldError('endDate');
                }}
              />

              {/* 9. FOOD INSTRUCTION – ONE-TAP SELECTION (NO PRE-SELECTION!) */}
              <Text style={[styles.fieldLabel, fieldErrors.foodInstruction ? { color: COLORS.danger } : null]}>
                9. {t(lang, 'foodInstruction')} *
              </Text>
              <View style={[styles.foodCol, fieldErrors.foodInstruction ? { marginBottom: 6 } : null]}>
                {(
                  [
                    { k: 'before_food', l: t(lang, 'beforeFood') },
                    { k: 'after_food', l: t(lang, 'afterFood') },
                    { k: 'no_instruction', l: t(lang, 'noFoodInstruction') },
                  ] as const
                ).map((opt) => {
                  const selected = foodInstruction === opt.k;
                  return (
                    <TouchableOpacity
                      key={opt.k}
                      onPress={() => {
                        setFoodInstruction(opt.k);
                        clearFieldError('foodInstruction');
                      }}
                      style={[
                        styles.foodBtn,
                        fieldErrors.foodInstruction && !selected ? styles.foodBtnError : null,
                        selected && styles.foodBtnSelected,
                      ]}
                    >
                      <Text style={[styles.foodBtnText, selected && styles.foodBtnTextSelected]}>
                        {selected ? '● ' : '○ '}
                        {opt.l}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {fieldErrors.foodInstruction ? (
                <Text style={styles.fieldErrorText}>{fieldErrors.foodInstruction}</Text>
              ) : null}

              {/* 10. Reminder Frequency (15 predefined options; NO Every 15 Days) */}
              <Text style={styles.fieldLabel}>10. {t(lang, 'reminderFrequency')} *</Text>
              <View style={styles.chipWrap}>
                {FREQUENCY_OPTIONS.map((fr) => (
                  <TouchableOpacity
                    key={fr.key}
                    onPress={() => onSelectFrequency(fr.key)}
                    style={[styles.chip, frequencyType === fr.key && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, frequencyType === fr.key && styles.chipTextActive]}>{fr.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {['once_a_week', 'two_times_a_week', 'custom_times_per_week'].includes(frequencyType) ? (
                <View style={{ marginBottom: 10 }}>
                  <Text style={styles.fieldLabel}>Select Days of Week</Text>
                  <View style={styles.chipWrap}>
                    {WEEKDAYS.map((wd, idx) => {
                      const active = selectedWeekdays.includes(idx);
                      return (
                        <TouchableOpacity
                          key={wd}
                          onPress={() =>
                            setSelectedWeekdays((prev) =>
                              prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
                            )
                          }
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>{wd}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {['custom_alternate_day_interval', 'custom_number_of_days'].includes(frequencyType) ? (
                <LabeledInput label="Repeat Every N Days (e.g., 3, 5, 10)" value={intervalDays} onChangeText={setIntervalDays} keyboardType="numeric" />
              ) : null}

              {frequencyType === 'custom_interval_based' ? (
                <View style={{ marginBottom: 10 }}>
                  <Text style={styles.fieldLabel}>Interval Mode</Text>
                  <View style={styles.chipWrap}>
                    {(
                      [
                        { k: 'days', l: 'Every N Days' },
                        { k: 'hours', l: 'Every N Hours' },
                        { k: 'cycle', l: 'Active / Rest Days' },
                      ] as const
                    ).map((im) => (
                      <TouchableOpacity
                        key={im.k}
                        onPress={() => setCustomIntervalMode(im.k)}
                        style={[styles.chip, customIntervalMode === im.k && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, customIntervalMode === im.k && styles.chipTextActive]}>{im.l}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {customIntervalMode === 'days' ? (
                    <LabeledInput label="Repeat Every N Days" value={intervalDays} onChangeText={setIntervalDays} keyboardType="numeric" />
                  ) : customIntervalMode === 'hours' ? (
                    <LabeledInput label="Repeat Every N Hours (e.g., 8, 12, 36)" value={intervalHours} onChangeText={setIntervalHours} keyboardType="numeric" />
                  ) : (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <LabeledInput label="Active Days (e.g., 21)" value={activeDays} onChangeText={setActiveDays} keyboardType="numeric" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <LabeledInput label="Rest Days (e.g., 7)" value={restDays} onChangeText={setRestDays} keyboardType="numeric" />
                      </View>
                    </View>
                  )}
                </View>
              ) : null}

              {['once_a_month', 'custom_times_per_month'].includes(frequencyType) ? (
                <LabeledInput label="Day(s) of Month (comma separated, e.g., 1,15)" value={monthDaysText} onChangeText={setMonthDaysText} />
              ) : null}

              {frequencyType === 'custom_date_based' ? (
                <View style={{ marginBottom: 12 }}>
                  <Text style={styles.fieldLabel}>Custom Dates (Pick on Calendar)</Text>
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
                    label="+ Add Date (Calendar)"
                    tone="outline"
                    onPress={() => setCustomCalOpen(true)}
                    style={{ paddingVertical: 10 }}
                  />
                </View>
              ) : null}

              {/* 11. Reminder Times */}
              <Text style={styles.fieldLabel}>11. {t(lang, 'reminderTimes')} *</Text>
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
                    <Text style={styles.chipTextActive}>{formatTime(rt)} ✕</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <PrimaryButton
                label={`+ ${t(lang, 'addTime')}`}
                tone="outline"
                onPress={() => setClockAddOpen(true)}
                style={{ marginBottom: 12, paddingVertical: 10 }}
              />

              {/* 12 & 13 */}
              <Text style={styles.fieldLabel}>{t(lang, 'journeyContextLabel')}</Text>
              <View style={styles.chipWrap}>
                {(
                  [
                    { k: 'general', l: 'General' },
                    { k: 'pre_pregnancy', l: 'Period / Fertility' },
                    { k: 'ivf', l: 'IVF' },
                    { k: 'post_transfer', l: 'Post-Transfer' },
                    { k: 'iui', l: 'IUI' },
                    { k: 'pregnancy', l: 'Pregnancy' },
                    { k: 'child_care', l: 'Child Care' },
                  ] as const
                ).map((jc) => (
                  <TouchableOpacity
                    key={jc.k}
                    onPress={() => setJourneyContext(jc.k)}
                    style={[styles.chip, journeyContext === jc.k && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, journeyContext === jc.k && styles.chipTextActive]}>{jc.l}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <LabeledInput label={`12. ${t(lang, 'doctorName')} (${t(lang, 'optional')})`} value={doctorName} onChangeText={setDoctorName} />
              <LabeledInput label={`13. ${t(lang, 'notes')}`} value={notes} onChangeText={setNotes} multiline />

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                <PrimaryButton label={t(lang, 'cancel')} tone="outline" onPress={() => setFormOpen(false)} style={{ flex: 1 }} />
                <PrimaryButton label={t(lang, 'save')} onPress={saveMedicine} style={{ flex: 1 }} />
              </View>
      </FormModal>

      <ConfirmDialog
        visible={Boolean(deleteMedTarget)}
        title={t(lang, 'confirmDelete')}
        message={deleteMedTarget ? `Delete ${deleteMedTarget.name} and stop all future reminders?` : ''}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteMedTarget(null)}
        onConfirm={executeDeleteMedicine}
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
        title="Add Custom Medicine Date"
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
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.cream },
  content: { padding: 16, paddingBottom: 32 },
  tabBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabPillActive: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
  tabText: { fontSize: 12.5, fontWeight: '700', color: COLORS.inkMuted },
  tabTextActive: { color: '#FFF' },
  doseCard: {
    backgroundColor: COLORS.cream,
    borderRadius: RADII.md,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  bold: { fontSize: 14.5, fontWeight: '700', color: COLORS.ink, flexShrink: 1 },
  meta: { fontSize: 12.5, color: COLORS.inkMuted, marginTop: 3 },
  actRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  actBtn: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: RADII.sm },
  actTxt: { fontSize: 12, fontWeight: '700' },
  safetyFootnote: { fontSize: 12, color: COLORS.warning, fontWeight: '600', marginTop: 6 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  filterChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADII.pill, backgroundColor: COLORS.cream },
  filterChipActive: { backgroundColor: COLORS.softAqua },
  filterText: { fontSize: 12, fontWeight: '600', color: COLORS.inkMuted },
  filterTextActive: { color: COLORS.deepTeal, fontWeight: '800' },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 10 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: COLORS.pastelTeal, alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
  checkText: { flex: 1, fontSize: 12.5, color: COLORS.ink },
  muted: { fontSize: 13, color: COLORS.inkMuted },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(30,52,59,0.5)', justifyContent: 'center', padding: 14 },
  modalCard: { backgroundColor: '#FFF', borderRadius: RADII.lg, padding: 16, maxHeight: '92%' },
  modalTitle: { fontSize: 19, fontWeight: '800', color: COLORS.ink, marginBottom: 12 },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: COLORS.ink, marginBottom: 6, marginTop: 4 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: RADII.pill, backgroundColor: COLORS.cream, borderWidth: 1, borderColor: COLORS.border },
  chipActive: { backgroundColor: COLORS.softAqua, borderColor: COLORS.pastelTeal },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.inkMuted },
  chipTextActive: { fontSize: 12, fontWeight: '800', color: COLORS.deepTeal },
  foodCol: { gap: 8, marginBottom: 14 },
  foodBtn: { padding: 12, borderRadius: RADII.md, borderWidth: 1.5, borderColor: COLORS.aquaBorder, backgroundColor: '#FCFDFD' },
  foodBtnError: { borderColor: COLORS.danger, backgroundColor: '#FFF9FA' },
  foodBtnSelected: { backgroundColor: COLORS.peach, borderColor: COLORS.peachDeep },
  foodBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.ink },
  foodBtnTextSelected: { color: COLORS.peachDeep },
  fieldErrorText: { fontSize: 12, fontWeight: '600', color: COLORS.danger, marginBottom: 12 },
});
