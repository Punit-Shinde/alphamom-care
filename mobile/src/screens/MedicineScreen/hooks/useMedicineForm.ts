import { showAppAlert } from '../../../components/CommonUI/appAlertStore';
import { useFields, field } from '../../../stores/useFields';

import { apiRequest } from '../../../api/client';
import {
  cancelMedicineLocalNotifications,
  scheduleUpcomingMedicineDoses,
} from '../../../services/localNotifications';
import { addDays, getDayOfWeek, getTodayIstDate } from '@shared/dateUtils';
import { checkMedicineEntry, inputErrorCodeFor, quantityOf, type InputErrorCode } from '@shared/inputRules';
import {
  ALLOWED_ROUTES_OF_ADMINISTRATION,
  LEGACY_ROUTES_OF_ADMINISTRATION,
  validateFrequencyAndTimes,
  type FrequencyType,
} from '@shared/medicineSchedule';
import { OTHER_UNITS, TABLET_QUANTITIES, UNIT_FOR_FORM, journeyToMedContext } from '../utils';
import { ONGOING_DAYS, TAB_DEFAULT, dailyFrequencyFor, defaultTimesFor, tabOfFrequency, type ScheduleTab } from '../formPresets';
import { doseUnitKey } from '../doseUnits';
import { t, useLanguage, type Language } from '../../../i18n/translations';

/** A number field as typed: text that is not a whole number stays NaN so the save is refused, not changed. */
function numberOrNaN(text: string): number {
  const s = String(text ?? '').trim();
  return /^\d+$/.test(s) ? Number(s) : NaN;
}

/** Form field that shows an error, and the translation key of the message. */
type FieldError = { field: string; key: string; n?: number };

/** Input-rule codes (shared/inputRules) and the field each one belongs to. */
const INPUT_ERROR_FIELDS: Partial<Record<InputErrorCode, string>> = {
  inputQuantityInvalid: 'quantity',
  inputChildRequired: 'forMember',
  inputOnceWeekOneDay: 'weekdays',
  inputOnceMonthOneDay: 'monthDays',
  inputMonthDaysInvalid: 'monthDays',
  inputRepeatInterval: 'interval',
  inputIntervalInvalid: 'interval',
};

/** The English messages of shared/medicineSchedule.ts validateFrequencyAndTimes, mapped to a field and a translation key. */
const SCHEDULE_ERRORS: [RegExp, FieldError][] = [
  [/^Two Times a Week requires/, { field: 'weekdays', key: 'medErrTwoWeekdays' }],
  [/^Custom Times Per Week requires/, { field: 'weekdays', key: 'medErrWeekdayOne' }],
  [/^Custom day interval/, { field: 'interval', key: 'inputRepeatInterval' }],
  [/^Custom Times Per Month requires/, { field: 'monthDays', key: 'inputMonthDaysInvalid' }],
  [/^Custom Date-Based Schedule requires/, { field: 'customDates', key: 'medErrCustomDates' }],
  [/^End date must be on or after/, { field: 'endDate', key: 'errEndBeforeStart' }],
  [/^At least one reminder time/, { field: 'reminderTimes', key: 'errReminderTimeOne' }],
  [/^At most \d+ reminder times/, { field: 'reminderTimes', key: 'medErrTooManyTimes' }],
  [/^Invalid time/, { field: 'reminderTimes', key: 'medErrTimeInvalid' }],
  [/^Twice Daily requires/, { field: 'reminderTimes', key: 'errReminderTimesMin', n: 2 }],
  [/^Three Times Daily requires/, { field: 'reminderTimes', key: 'errReminderTimesMin', n: 3 }],
];

/** A save error (from the form's own check, the phone's data layer or the server) as a field error, when it is one. */
export function medicineFieldError(message: string): FieldError | null {
  const code = inputErrorCodeFor(message);
  if (code && INPUT_ERROR_FIELDS[code]) return { field: INPUT_ERROR_FIELDS[code]!, key: code };
  const hit = SCHEDULE_ERRORS.find(([re]) => re.test(message));
  return hit ? hit[1] : null;
}

function fieldErrorText(lang: Language, e: FieldError): string {
  const text = t(lang, e.key as any);
  return e.n ? text.replace('{n}', String(e.n)) : text;
}

/** The message a rule throws, or null when it passes. */
function ruleMessage(rule: () => void): string | null {
  try {
    rule();
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

const ROUTE_KEYS = [...ALLOWED_ROUTES_OF_ADMINISTRATION, ...LEGACY_ROUTES_OF_ADMINISTRATION] as readonly string[];

export function useMedicineForm({
  activeJourney,
  loadAll,
}: {
  activeJourney?: string;
  loadAll: () => Promise<void>;
}) {
  const lang = useLanguage();
  // Add / Edit Manual Medicine Form Modal
  const [{ formOpen, editingId, medicineName, brandName, category }, {
    formOpen: setFormOpen,
    editingId: setEditingId,
    medicineName: setMedicineName,
    brandName: setBrandName,
    category: setCategory,
  }] = useFields(() => ({
    formOpen: false,
    editingId: field<string | null>(null),
    medicineName: '',
    brandName: '',
    category: '',
  }));
  // Strength is optional: left empty when she does not know it
  const [{
    strength,
    form,
    customForm,
    routeOfAdministration,
    tabletChoice,
    quantityValue,
    quantityUnit,
  }, {
    strength: setStrength,
    form: setForm,
    customForm: setCustomForm,
    routeOfAdministration: setRouteOfAdministration,
    tabletChoice: setTabletChoice,
    quantityValue: setQuantityValue,
    quantityUnit: setQuantityUnit,
  }] = useFields(() => ({
    strength: '',
    form: field<string>('Tablet'),
    customForm: '',
    routeOfAdministration: '',
    tabletChoice: field<string>('1 Tablet'),
    quantityValue: '1',
    quantityUnit: 'Tablet',
  }));
  /** The unit is typed by the user (Custom Units / Other), so typing "ml" there does not switch the choice */
  const [{ customUnit }, { customUnit: setCustomUnit }] = useFields(() => ({ customUnit: false }));
  /** "Other way" chosen for How to Take: the text box stays even when the typed text matches a route word */
  const [{ routeOtherMode, startDate, endDate }, { routeOtherMode: setRouteOtherMode, startDate: setStartDate, endDate: setEndDate }] = useFields(() => ({
    routeOtherMode: false,
    startDate: getTodayIstDate(),
    endDate: addDays(getTodayIstDate(), 6),
  }));
  /** No end date for her: saved with an end a year ahead that renews itself */
  const [{ ongoing }, { ongoing: setOngoing }] = useFields(() => ({ ongoing: false }));
  // Food Instruction starts unselected so she picks it herself
  const [{ foodInstruction, frequencyType }, { foodInstruction: setFoodInstruction, frequencyType: setFrequencyType }] = useFields(() => ({
    foodInstruction: field<'before_food' | 'after_food' | 'no_instruction' | null>(null),
    frequencyType: field<string>('once_daily'),
  }));
  // Reminder times start filled for the number of doses, shown as "check these" until she touches one
  const [{ reminderTimes, timesAutoFilled, clockAddOpen }, {
    reminderTimes: setReminderTimesState,
    timesAutoFilled: setTimesAutoFilled,
    clockAddOpen: setClockAddOpen,
  }] = useFields(() => ({
    reminderTimes: field<string[]>(defaultTimesFor(1)),
    timesAutoFilled: true,
    clockAddOpen: false,
  }));
  /** The reminder time being changed on the clock (null: the clock adds a new one) */
  const [{
    timeEditIndex,
    customCalOpen,
    selectedWeekdays,
    intervalDays,
    customIntervalMode,
    intervalHours,
    activeDays,
    restDays,
    monthDaysText,
    customDatesText,
    doctorName,
    notes,
    journeyContext,
    forMemberType,
    forMemberId,
    forMemberName,
    formError,
    fieldErrors,
  }, {
    timeEditIndex: setTimeEditIndex,
    customCalOpen: setCustomCalOpen,
    selectedWeekdays: setSelectedWeekdays,
    intervalDays: setIntervalDays,
    customIntervalMode: setCustomIntervalMode,
    intervalHours: setIntervalHours,
    activeDays: setActiveDays,
    restDays: setRestDays,
    monthDaysText: setMonthDaysText,
    customDatesText: setCustomDatesText,
    doctorName: setDoctorName,
    notes: setNotes,
    journeyContext: setJourneyContext,
    forMemberType: setForMemberType,
    forMemberId: setForMemberId,
    forMemberName: setForMemberName,
    formError: setFormError,
    fieldErrors: setFieldErrors,
  }] = useFields(() => ({
    timeEditIndex: field<number | null>(null),
    customCalOpen: false,
    selectedWeekdays: field<number[]>([1, 4]),
    intervalDays: '3',
    customIntervalMode: field<'days' | 'hours' | 'cycle'>('days'),
    intervalHours: '12',
    activeDays: '21',
    restDays: '7',
    monthDaysText: '1,15',
    customDatesText: '',
    doctorName: '',
    notes: '',
    journeyContext: journeyToMedContext(activeJourney),
    forMemberType: field<'self' | 'child'>(activeJourney === 'child_care' ? 'child' : 'self'),
    forMemberId: '',
    forMemberName: '',
    formError: '',
    fieldErrors: field<Record<string, string>>({}),
  }));

  /** A time she set or removed herself: the times are hers now, not the filled-in ones */
  const setReminderTimes = (next: string[]) => {
    setReminderTimesState(next);
    setTimesAutoFilled(false);
  };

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
    setForm('Tablet');
    setCustomForm('');
    setRouteOfAdministration('');
    setRouteOtherMode(false);
    setTabletChoice('1 Tablet');
    setQuantityValue('1');
    setQuantityUnit('Tablet');
    setCustomUnit(false);
    setStartDate(getTodayIstDate());
    setEndDate(addDays(getTodayIstDate(), 6));
    setOngoing(false);
    setFoodInstruction(null);
    setFrequencyType('once_daily');
    setReminderTimesState(defaultTimesFor(1));
    setTimesAutoFilled(true);
    setTimeEditIndex(null);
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
    // An older "Don't know" shows as an empty (optional) strength
    const isUnknown = String(m.strength || '').toLowerCase() === "don't know" || String(m.strength || '').toLowerCase() === 'not sure';
    setStrength(isUnknown ? '' : m.strength || '');
    setForm(m.form);
    setCustomForm(m.customForm || '');
    const route = String(m.routeOfAdministration || '');
    setRouteOfAdministration(route);
    setRouteOtherMode(Boolean(route) && (route === 'other' || !ROUTE_KEYS.includes(route)));
    setQuantityValue(m.quantityValue);
    // A known unit picks its choice in the list (old rows may say "Capsule" for "Capsules"); anything else is typed
    const unitChoice =
      m.form === 'Tablet' ? null : OTHER_UNITS.find((u) => u !== 'Custom Units' && doseUnitKey(u) === doseUnitKey(m.quantityUnit));
    setQuantityUnit(unitChoice ?? m.quantityUnit);
    setCustomUnit(m.form !== 'Tablet' && !unitChoice);
    const presetTablet = TABLET_QUANTITIES.find((tq) => tq !== 'Custom Quantity' && tq.split(' ')[0] === String(m.quantityValue));
    setTabletChoice(presetTablet ?? 'Custom Quantity');
    setStartDate(m.startDate);
    setEndDate(m.endDate);
    setOngoing(Boolean(m.ongoing));
    setFoodInstruction(m.foodInstruction);
    setFrequencyType(m.frequencyType);
    setReminderTimesState(m.reminderTimes || []);
    setTimesAutoFilled(false);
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

  /**
   * Each frequency starts with days that fit it: Once a Week / Once a Month take the start date's
   * weekday / day of month (one day only), Two Times a Week Mon + Thu.
   */
  const onSelectFrequency = (freq: string) => {
    setFrequencyType(freq);
    if (reminderTimes.length === 0) setReminderTimesState(defaultTimesFor(1));
    const start = /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : getTodayIstDate();
    if (freq === 'once_a_week' && selectedWeekdays.length !== 1) setSelectedWeekdays([getDayOfWeek(start)]);
    if (freq === 'two_times_a_week' && selectedWeekdays.length !== 2) setSelectedWeekdays([1, 4]);
    if (freq === 'once_a_month' && monthDaysText.split(',').filter((x) => x.trim()).length !== 1) {
      setMonthDaysText(String(Number(start.slice(8, 10))));
    }
  };

  /** Daily 1× to 4×: the frequency and its usual times, unless she already set that many herself. */
  const setTimesPerDay = (n: number) => {
    setFrequencyType(dailyFrequencyFor(n));
    clearFieldError('reminderTimes');
    if (timesAutoFilled || reminderTimes.length !== n) {
      setReminderTimesState(defaultTimesFor(n));
      setTimesAutoFilled(true);
    }
  };

  /** A schedule tab: keeps the current schedule if it already belongs to the tab. */
  const onSelectScheduleTab = (tab: ScheduleTab) => {
    if (tabOfFrequency(frequencyType) === tab) return;
    if (tab === 'daily') setTimesPerDay(1);
    else onSelectFrequency(TAB_DEFAULT[tab]);
    if (tab === 'dates') setCustomCalOpen(true);
  };

  /**
   * Once a Week keeps a single day: picking another day replaces it, and the last day cannot be
   * unticked. Two Times a Week takes at most 2 days: a third is refused with a message.
   */
  const setWeekdaysForFrequency = (next: number[]) => {
    if (frequencyType === 'once_a_week') {
      if (next.length === 0) return;
      if (next.length > 1) {
        setSelectedWeekdays(next.filter((d) => !selectedWeekdays.includes(d)).slice(-1));
        clearFieldError('weekdays');
        return;
      }
    }
    if (frequencyType === 'two_times_a_week' && next.length > 2) {
      setFieldErrors((prev) => ({ ...prev, weekdays: t(lang, 'medErrTwoWeekdays' as any) }));
      return;
    }
    clearFieldError('weekdays');
    setSelectedWeekdays(next);
  };

  /** Each Medicine Form starts with its own unit (Powder: scoops; Other: typed by the user). */
  const onSelectForm = (f: string) => {
    setForm(f);
    if (f === 'Tablet') {
      setTabletChoice('1 Tablet');
      setQuantityValue('1');
    }
    setQuantityUnit(UNIT_FOR_FORM[f] ?? '');
    setCustomUnit(f === 'Other');
    clearFieldError('quantity');
  };

  /** A unit from the list, or "Custom Units" (the user types it). */
  const onSelectUnit = (u: string) => {
    if (u === 'Custom Units') {
      setCustomUnit(true);
      setQuantityUnit('');
    } else {
      setCustomUnit(false);
      setQuantityUnit(u);
    }
  };

  /** How to Take: a choice from the list; "Other way" opens the text box. */
  const onSelectRoute = (r: string) => {
    setRouteOtherMode(r === 'other');
    setRouteOfAdministration(r);
  };

  /** Text typed for "Other way" (empty keeps the plain "Other way" choice). */
  const onRouteOtherText = (v: string) => {
    setRouteOfAdministration(v.trim() ? v.slice(0, 80) : 'other');
  };

  const buildFrequencyConfig = () => {
    const frequencyConfig: any = {};
    if (['once_a_week', 'two_times_a_week', 'custom_times_per_week'].includes(frequencyType)) {
      frequencyConfig.weekdays = selectedWeekdays;
    }
    if (['custom_alternate_day_interval', 'custom_number_of_days'].includes(frequencyType)) {
      frequencyConfig.intervalDays = numberOrNaN(intervalDays);
    }
    if (frequencyType === 'custom_interval_based') {
      if (customIntervalMode === 'hours') {
        frequencyConfig.intervalHours = numberOrNaN(intervalHours);
      } else if (customIntervalMode === 'cycle') {
        frequencyConfig.activeDays = numberOrNaN(activeDays);
        frequencyConfig.restDays = numberOrNaN(restDays);
      } else {
        frequencyConfig.intervalDays = numberOrNaN(intervalDays);
      }
    }
    if (['custom_times_per_month', 'once_a_month'].includes(frequencyType)) {
      // Sent as typed: a day that is not 1-31 is refused with a message, not dropped without a word
      frequencyConfig.monthDays = monthDaysText
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
        .map(numberOrNaN);
    }
    if (frequencyType === 'custom_date_based') {
      frequencyConfig.customDates = customDatesText
        .split(',')
        .map((x) => x.trim())
        .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s));
    }
    return frequencyConfig;
  };

  const enteredEndDate = endDate;

  const saveMedicine = async () => {
    setFormError('');
    const errs: Record<string, string> = {};
    const addError = (e: FieldError | null) => {
      if (e && !errs[e.field]) errs[e.field] = fieldErrorText(lang, e);
    };
    if (!medicineName.trim()) {
      errs.medicineName = t(lang, 'errMedicineNameRequired');
    }
    if (form === 'Other' && !customForm.trim()) {
      errs.customForm = t(lang, 'errCustomFormRequired');
    }
    if (!startDate) {
      errs.startDate = t(lang, 'errStartDateRequired');
    }
    // Ongoing: an end date a year ahead, renewed by the data layer before it is reached
    const endDate = ongoing && startDate ? addDays(startDate, ONGOING_DAYS - 1) : enteredEndDate;
    if (!endDate) {
      errs.endDate = t(lang, 'errEndDateRequired');
    } else if (startDate && endDate < startDate) {
      errs.endDate = t(lang, 'errEndBeforeStart');
    }
    if (!foodInstruction) {
      errs.foodInstruction = t(lang, 'errFoodInstruction');
    }
    const minTimes = frequencyType === 'twice_daily' ? 2 : frequencyType === 'three_times_daily' ? 3 : 1;
    if (reminderTimes.length < minTimes) {
      errs.reminderTimes =
        minTimes > 1
          ? t(lang, 'errReminderTimesMin').replace('{n}', String(minTimes))
          : t(lang, 'errReminderTimeOne');
    }

    // The same rules the data layer applies, checked here so each message shows next to its field
    const frequencyConfig = buildFrequencyConfig();
    const q = quantityOf(quantityValue.trim() || '1');
    if (q === null || !Number.isFinite(q) || q <= 0 || q > 1000) addError({ field: 'quantity', key: 'inputQuantityInvalid' });
    if (forMemberType === 'child' && !forMemberId.trim() && !forMemberName.trim()) {
      addError({ field: 'forMember', key: 'inputChildRequired' });
    }
    if (frequencyType === 'once_a_week' && selectedWeekdays.length !== 1) {
      addError({ field: 'weekdays', key: 'inputOnceWeekOneDay' });
    }
    const entryMsg = ruleMessage(() => checkMedicineEntry({ frequencyType, frequencyConfig }));
    if (entryMsg) addError(medicineFieldError(entryMsg));
    if (startDate && endDate && endDate >= startDate && reminderTimes.length >= minTimes) {
      const schedMsg = ruleMessage(() =>
        validateFrequencyAndTimes({
          startDate,
          endDate,
          frequencyType: frequencyType as FrequencyType,
          frequencyConfig,
          reminderTimes,
        })
      );
      if (schedMsg) {
        const fe = medicineFieldError(schedMsg);
        if (fe) addError(fe);
        else setFormError(schedMsg);
      }
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});

    // Text typed for "Other way" that happens to be a route word stays typed text, not that choice
    const routeText = routeOfAdministration.trim();
    const route =
      routeOtherMode && routeText !== 'other' && ROUTE_KEYS.includes(routeText)
        ? routeText.charAt(0).toUpperCase() + routeText.slice(1)
        : routeText;

    try {
      const payload = {
        medicineName: medicineName.trim(),
        brandName: brandName.trim(),
        category: category.trim(),
        strength: strength.trim(),
        form,
        customForm: form === 'Other' ? customForm.trim() : '',
        routeOfAdministration: route,
        quantityValue: quantityValue.trim() || '1',
        quantityUnit: quantityUnit.trim() || (form === 'Other' ? customForm.trim() : form),
        startDate: startDate.trim(),
        endDate: endDate.trim(),
        ongoing,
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

      let incomplete = false;
      const warn = () => { incomplete = true; };
      if (editingId) {
        const res = await apiRequest<{ upcomingDoses: any[]; medicine: any }>(`/medicines/${editingId}`, {
          method: 'PUT',
          body: payload,
        });
        await cancelMedicineLocalNotifications(editingId).catch(warn);
        await scheduleUpcomingMedicineDoses(res.medicine, res.upcomingDoses).catch(warn);
      } else {
        const res = await apiRequest<{ upcomingDoses: any[]; medicine: any }>('/medicines', {
          method: 'POST',
          body: payload,
        });
        await scheduleUpcomingMedicineDoses(res.medicine, res.upcomingDoses).catch(warn);
      }
      setFormOpen(false);
      resetForm();
      if (incomplete) showAppAlert({ title: t(lang, 'reminderUpdateFailed') });
      await loadAll();
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      const fe = msg ? medicineFieldError(msg) : null;
      if (fe) setFieldErrors({ [fe.field]: fieldErrorText(lang, fe) });
      else setFormError(msg || t(lang, 'errSaveMedicine'));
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
    form,
    setForm,
    customForm,
    setCustomForm,
    routeOfAdministration,
    routeOtherMode,
    onSelectRoute,
    onRouteOtherText,
    tabletChoice,
    setTabletChoice,
    quantityValue,
    setQuantityValue,
    quantityUnit,
    setQuantityUnit,
    customUnit,
    onSelectForm,
    onSelectUnit,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    ongoing,
    setOngoing,
    foodInstruction,
    setFoodInstruction,
    frequencyType,
    reminderTimes,
    setReminderTimes,
    timesAutoFilled,
    setTimesPerDay,
    onSelectScheduleTab,
    timeEditIndex,
    setTimeEditIndex,
    clockAddOpen,
    setClockAddOpen,
    customCalOpen,
    setCustomCalOpen,
    selectedWeekdays,
    setSelectedWeekdays: setWeekdaysForFrequency,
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
