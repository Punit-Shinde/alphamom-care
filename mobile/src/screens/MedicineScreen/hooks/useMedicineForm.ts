import { useState } from 'react';
import { apiRequest } from '../../../api/client';
import {
  cancelMedicineLocalNotifications,
  scheduleUpcomingMedicineDoses,
} from '../../../services/localNotifications';
import { getTodayIstDate } from '@shared/dateUtils';
import { TABLET_QUANTITIES, journeyToMedContext } from '../utils';

export function useMedicineForm({
  activeJourney,
  loadAll,
}: {
  activeJourney?: string;
  loadAll: () => Promise<void>;
}) {
  // Add / Edit Manual Medicine Form Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [medicineName, setMedicineName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [category, setCategory] = useState('');
  const [strength, setStrength] = useState('');
  const [strengthUnknown, setStrengthUnknown] = useState(false);
  const [form, setForm] = useState<string>('Tablet');
  const [customForm, setCustomForm] = useState('');
  const [routeOfAdministration, setRouteOfAdministration] = useState('');
  const [tabletChoice, setTabletChoice] = useState<string>('1 Tablet');
  const [quantityValue, setQuantityValue] = useState('1');
  const [quantityUnit, setQuantityUnit] = useState('Tablet');
  const [startDate, setStartDate] = useState(getTodayIstDate());
  const [endDate, setEndDate] = useState('');
  // IMPORTANT: Food Instruction & Reminder Times MUST start unselected so user manually picks them!
  const [foodInstruction, setFoodInstruction] = useState<'before_food' | 'after_food' | 'no_instruction' | null>(null);
  const [frequencyType, setFrequencyType] = useState<string>('once_daily');
  const [reminderTimes, setReminderTimes] = useState<string[]>([]);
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
  const [forMemberType, setForMemberType] = useState<'self' | 'child'>(() =>
    activeJourney === 'child_care' ? 'child' : 'self'
  );
  const [forMemberId, setForMemberId] = useState('');
  const [forMemberName, setForMemberName] = useState('');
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

  const resetForm = () => {
    setEditingId(null);
    setMedicineName('');
    setBrandName('');
    setCategory('');
    setStrength('');
    setStrengthUnknown(false);
    setForm('Tablet');
    setCustomForm('');
    setRouteOfAdministration('');
    setTabletChoice('1 Tablet');
    setQuantityValue('1');
    setQuantityUnit('Tablet');
    setStartDate(getTodayIstDate());
    setEndDate('');
    setFoodInstruction(null); // Strictly NO automatic selection!
    setFrequencyType('once_daily');
    setReminderTimes([]); // Strictly NO default time!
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
    setForMemberType(activeJourney === 'child_care' ? 'child' : 'self');
    setForMemberId('');
    setForMemberName('');
    setFormError('');
    setFieldErrors({});
  };

  const openEditMedicine = (m: any) => {
    resetForm();
    setEditingId(m.id);
    setMedicineName(m.medicineName);
    setBrandName(m.brandName || '');
    setCategory(m.category || '');
    const isUnknown = String(m.strength || '').toLowerCase() === "don't know" || String(m.strength || '').toLowerCase() === 'not sure';
    setStrengthUnknown(isUnknown);
    setStrength(isUnknown ? '' : m.strength || '');
    setForm(m.form);
    setCustomForm(m.customForm || '');
    setRouteOfAdministration(m.routeOfAdministration || '');
    setQuantityValue(m.quantityValue);
    setQuantityUnit(m.quantityUnit);
    const presetTablet = TABLET_QUANTITIES.find((tq) => tq !== 'Custom Quantity' && tq.split(' ')[0] === String(m.quantityValue));
    setTabletChoice(presetTablet ?? 'Custom Quantity');
    setStartDate(m.startDate);
    setEndDate(m.endDate);
    setFoodInstruction(m.foodInstruction);
    setFrequencyType(m.frequencyType);
    setReminderTimes(m.reminderTimes || []);
    if (m.frequencyConfig?.weekdays) setSelectedWeekdays(m.frequencyConfig.weekdays);
    if (m.frequencyConfig?.intervalDays) setIntervalDays(String(m.frequencyConfig.intervalDays));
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
    setForMemberType(m.forMemberType === 'child' ? 'child' : 'self');
    setForMemberId(m.forMemberId || '');
    setForMemberName(m.forMemberName || '');
    setFormError('');
    setFieldErrors({});
    setFormOpen(true);
  };

  const onSelectFrequency = (freq: string) => {
    setFrequencyType(freq);
  };

  const saveMedicine = async () => {
    setFormError('');
    const errs: Record<string, string> = {};
    if (!medicineName.trim()) {
      errs.medicineName = 'Medicine Name is required.';
    }
    if (!strengthUnknown && !strength.trim()) {
      errs.strength = 'Enter strength (e.g., 500 mg) or tap "Don\'t know".';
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
    const minTimes = frequencyType === 'twice_daily' ? 2 : frequencyType === 'three_times_daily' ? 3 : 1;
    if (reminderTimes.length < minTimes) {
      errs.reminderTimes =
        minTimes > 1
          ? `Please add at least ${minTimes} reminder times manually.`
          : 'Please add at least 1 reminder time manually.';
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
        strength: strengthUnknown ? "Don't know" : strength.trim(),
        form,
        customForm: form === 'Other' ? customForm.trim() : '',
        routeOfAdministration: routeOfAdministration.trim(),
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
        journeyContext: forMemberType === 'child' ? 'child_care' : journeyContext,
        forMemberType,
        forMemberId: forMemberType === 'self' ? '' : forMemberId,
        forMemberName: forMemberType === 'self' ? '' : forMemberName,
      };

      if (editingId) {
        const res = await apiRequest<{ upcomingDoses: any[]; medicine: any }>(`/medicines/${editingId}`, {
          method: 'PUT',
          body: payload,
        });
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

  return {
    formOpen,
    setFormOpen,
    editingId,
    medicineName,
    setMedicineName,
    brandName,
    setBrandName,
    category,
    setCategory,
    strength,
    setStrength,
    strengthUnknown,
    setStrengthUnknown,
    form,
    setForm,
    customForm,
    setCustomForm,
    routeOfAdministration,
    setRouteOfAdministration,
    tabletChoice,
    setTabletChoice,
    quantityValue,
    setQuantityValue,
    quantityUnit,
    setQuantityUnit,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    foodInstruction,
    setFoodInstruction,
    frequencyType,
    reminderTimes,
    setReminderTimes,
    clockAddOpen,
    setClockAddOpen,
    customCalOpen,
    setCustomCalOpen,
    selectedWeekdays,
    setSelectedWeekdays,
    intervalDays,
    setIntervalDays,
    customIntervalMode,
    setCustomIntervalMode,
    intervalHours,
    setIntervalHours,
    activeDays,
    setActiveDays,
    restDays,
    setRestDays,
    monthDaysText,
    setMonthDaysText,
    customDatesText,
    setCustomDatesText,
    doctorName,
    setDoctorName,
    notes,
    setNotes,
    journeyContext,
    setJourneyContext,
    forMemberType,
    setForMemberType,
    forMemberId,
    setForMemberId,
    forMemberName,
    setForMemberName,
    formError,
    fieldErrors,
    clearFieldError,
    resetForm,
    openEditMedicine,
    onSelectFrequency,
    saveMedicine,
  };
}

export type MedicineFormController = ReturnType<typeof useMedicineForm>;
