import { ApiError } from '../api/errors';
import {
  formatLocalizedNotification,
  type Language,
} from '../i18n/translations';
import { getNotificationPrefs, type NotificationPrefs } from '../preferences/notificationPrefs';
import { addDays, diffDays, getNowIstTime, getTodayIstDate } from '@shared/dateUtils';
import { makeId } from './ids';
import {
  buildIuiTimeline,
  buildIvfTimeline,
  calculateFertilityEstimates,
  calculateLmpFromEdd,
  calculateLmpFromWeekDay,
  calculatePregnancyProgress,
  computeEffectiveCycleLength,
  isPositiveTestResult,
  lmpFromPositiveTreatment,
} from '@shared/pregnancyEngine';
import { classifyVaccineStatus, computeDueDateFromDob, DEVELOPMENTAL_MILESTONES_INFO, GOVERNMENT_SCHEDULE_METADATA, MOHFW_MAHARASHTRA_NIS_SCHEDULE, WHO_GROWTH_REFERENCE } from '@shared/vaccinationData';
import {
  formatFoodInstructionLabel,
  generateScheduledOccurrences,
  MISSED_DOSE_OVERDUE_MINUTES,
  MISSED_DOSE_SAFETY_MESSAGE,
  type FoodInstruction,
  type FrequencyType,
} from '@shared/medicineSchedule';
import { MEDICAL_DISCLAIMER_TEXT, MEDICAL_DISCLAIMER_TITLE } from '@shared/disclaimer';
import {
  checkDailyLogValue,
  checkDoctorContact,
  checkChildProfile,
  checkGrowthReading,
  checkIuiCycle,
  checkIvfCycle,
  checkMedicineEntry,
  checkPastDate,
  checkPeriodEntry,
  checkPersonName,
  checkPregnancyDates,
  checkVaccineReminder,
  checkVitals,
  normalizeIndianMobileOrNull,
} from '@shared/inputRules';
import { loadDb, saveDb, type OfflineUserData } from './storage';
import { deriveActiveMode, journeyAfterClose, modeToJourney, predictionsPausedFor } from '../state/activeMode';
import { backfillPhaseFields, checkPregnancyTestValue, getPhaseProfile, isConceptionMethod, isModuleVisible, type ConceptionMethod } from '@shared/phaseProfile';

/** Phase fields a new account starts with: onboarding still to do, nothing chosen yet. */
const NEW_ACCOUNT_PHASE_FIELDS = { onboardingCompleted: false, hasChildren: false, tryingToConceive: false, conceptionMethod: null };

/**
 * An account from before onboarding existed has no onboardingCompleted: it skips onboarding and
 * gets a profile taken from its data (same rule as the server's start-up backfill).
 */
function ensurePhaseFieldsLocal(ud: OfflineUserData): boolean {
  if (!ud?.user || typeof ud.user.onboardingCompleted === 'boolean') return false;
  ud.user = { ...ud.user, ...backfillPhaseFields(ud.user, ud) };
  return true;
}

const phaseProfileLocal = (ud: OfflineUserData) => getPhaseProfile(ud.user, ud);

/** How an activated pregnancy was conceived: as asked, else from the open treatment, else natural. */
function conceptionMethodFor(ud: OfflineUserData, body: any): ConceptionMethod {
  if (isConceptionMethod(body?.conceptionMethod)) return body.conceptionMethod;
  if (body?.embryoTransferDate) return 'ivf';
  const mode = deriveActiveMode(ud, ud.user?.activeJourney);
  if (mode === 'ivf' || mode === 'transfer') return 'ivf';
  if (mode === 'iui') return 'iui';
  return 'natural';
}

/** An optional boolean field of a profile update; anything but true / false is refused. */
function optionalBool(body: any, key: string): boolean | undefined {
  if (body[key] === undefined) return undefined;
  if (typeof body[key] !== 'boolean') throw new Error(`Invalid ${key}.`);
  return body[key];
}

/** A date of birth the app accepts: YYYY-MM-DD, not in the future, not before 1900. '' clears it. */
function cleanDateOfBirth(v: unknown): string | undefined {
  if (v === undefined || v === null) return undefined;
  const s = String(v).trim();
  if (!s) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s < '1900-01-01' || s > getTodayIstDate()) {
    throw new Error('Invalid date of birth.');
  }
  return s;
}

/** Only an Indian mobile (6-9 then 9 digits, optional +91 / 0 in front), same rule as the server. */
function normalizeMobile(raw: string): string {
  const mobile = normalizeIndianMobileOrNull(raw);
  if (!mobile) throw new Error('Invalid mobile number format. Please enter a valid 10-digit Indian mobile number.');
  return mobile;
}

function maskMobile(m: string): string {
  if (m.length <= 4) return '****';
  return `${m.slice(0, 3)}******${m.slice(-4)}`;
}

function createEmptyUserData(user: any): OfflineUserData {
  return {
    user,
    fertilityProfile: null,
    periodCycles: [],
    ivfCycles: [],
    iuiCycles: [],
    pregnancies: [],
    medicines: [],
    medicineDoses: [],
    familyLinks: [],
    familyAlerts: [],
    children: [],
    vaccineRecords: [],
    growthRecords: [],
    appointments: [],
    notifications: [],
    motherHealthRecords: [],
    careNotes: [],
    doctorContacts: [],
    familyCareProfiles: [],
    dailyLogs: [],
  };
}

/**
 * Rebuilds a medicine's pending doses from now on (mirrors the server's syncMedicineDoses).
 * Today's doses whose time already passed are kept only if that time is still on the schedule,
 * so an edited time never leaves a second dose for the same day.
 */
function syncMedicineDosesLocal(ud: OfflineUserData, medicineId: string, includeEarlierToday = false) {
  const med = ud.medicines.find((m) => m.id === medicineId);
  if (!med) return;

  const today = getTodayIstDate();
  const nowTime = getNowIstTime();
  const isOpen = (d: any) => d.medicineId === medicineId && (d.status === 'pending' || d.status === 'snoozed');
  ud.medicineDoses = ud.medicineDoses.filter(
    (d) => !(isOpen(d) && (d.scheduledDate > today || (d.scheduledDate === today && d.scheduledTime > nowTime)))
  );

  if (med.status !== 'active') return;

  const occs = generateScheduleLocal(med, today);
  const todaysTimes = new Set(occs.filter((o) => o.scheduledDate === today).map((o) => o.scheduledTime));
  ud.medicineDoses = ud.medicineDoses.filter(
    (d) => !(isOpen(d) && d.scheduledDate === today && !todaysTimes.has(d.scheduledTime))
  );
  insertUpcomingDosesLocal(ud, med, occs, includeEarlierToday);
}

const DOSE_HORIZON_DAYS = 60;
const DOSE_TOP_UP_THRESHOLD_DAYS = 30;

/** Keeps a rolling dose horizon for active medicines so long courses never run out of doses. */
function topUpMedicineDosesLocal(ud: OfflineUserData, today = getTodayIstDate()) {
  const threshold = addDays(today, DOSE_TOP_UP_THRESHOLD_DAYS);
  const lastByMed = new Map<string, string>();
  for (const d of ud.medicineDoses) {
    const prev = lastByMed.get(d.medicineId);
    if (!prev || d.scheduledDate > prev) lastByMed.set(d.medicineId, d.scheduledDate);
  }
  for (const med of ud.medicines) {
    if (med.status !== 'active' || !med.endDate || med.endDate < today) continue;
    const last = lastByMed.get(med.id);
    if (last && (last >= threshold || last >= med.endDate)) continue;
    if (last && med.frequencyType === 'custom_date_based') {
      // Nothing left to generate once the last custom date has a dose
      const lastCustom = [...(med.frequencyConfig?.customDates || [])].sort().pop();
      if (!lastCustom || last >= lastCustom) continue;
    }
    const candidate = last ? addDays(last, 1) : today;
    try {
      insertUpcomingDosesLocal(ud, med, generateScheduleLocal(med, candidate > today ? candidate : today));
    } catch {
      // invalid schedule: skip
    }
  }
}

function generateScheduleLocal(med: any, fromDate: string) {
  return generateScheduledOccurrences(
    {
      startDate: med.startDate,
      endDate: med.endDate,
      frequencyType: med.frequencyType as FrequencyType,
      frequencyConfig: med.frequencyConfig || {},
      reminderTimes: med.reminderTimes || [],
    },
    fromDate,
    DOSE_HORIZON_DAYS
  );
}

/**
 * Adds doses still ahead of now; a dose whose time already passed today is never created overdue,
 * except on restore (`includeEarlierToday`), where today's earlier doses come back pending so she
 * can still mark them, as on the phone the backup came from.
 */
function insertUpcomingDosesLocal(
  ud: OfflineUserData,
  med: any,
  occs: ReturnType<typeof generateScheduleLocal>,
  includeEarlierToday = false
) {
  const today = getTodayIstDate();
  const nowTime = getNowIstTime();
  const now = new Date().toISOString();
  const existingKeys = new Set(
    ud.medicineDoses.filter((d) => d.medicineId === med.id).map((d) => `${d.scheduledDate}|${d.scheduledTime}`)
  );
  // A dose inside a "skip until" window the user already chose is born skipped, so it never reminds
  const skipUntil: string = med.skipUntilDate || '';
  for (const occ of occs) {
    if (occ.scheduledDate < today) continue;
    if (!includeEarlierToday && occ.scheduledDate === today && occ.scheduledTime <= nowTime) continue;
    const key = `${occ.scheduledDate}|${occ.scheduledTime}`;
    if (existingKeys.has(key)) continue;
    ud.medicineDoses.push({
      id: makeId(),
      medicineId: med.id,
      scheduledDate: occ.scheduledDate,
      scheduledTime: occ.scheduledTime,
      scheduledAt: occ.scheduledAt,
      status: skipUntil && occ.scheduledDate <= skipUntil ? 'skipped' : 'pending',
      actionAt: null,
      snoozeUntil: null,
      followUpSent: false,
      notes: '',
      createdAt: now,
    });
  }
}

/** Next pending doses of a medicine, used by the app to schedule on-device reminders. */
function upcomingDosesLocal(ud: OfflineUserData, medicineId: string) {
  const today = getTodayIstDate();
  const nowTime = getNowIstTime();
  return ud.medicineDoses
    .filter(
      (d) =>
        d.medicineId === medicineId &&
        d.status === 'pending' &&
        (d.scheduledDate > today || (d.scheduledDate === today && d.scheduledTime > nowTime))
    )
    .sort((a, b) => `${a.scheduledDate}${a.scheduledTime}`.localeCompare(`${b.scheduledDate}${b.scheduledTime}`))
    .slice(0, 20)
    .map((d) => ({ ...d, scheduled_date: d.scheduledDate, scheduled_time: d.scheduledTime }));
}

const BACKUP_BOOLEAN_KEYS = new Set(['isIrregular', 'isActive', 'isJeEndemicDistrict', 'followUpSent', 'irregularCycles']);

/**
 * Accepts rows from an offline backup (camelCase) or a server backup. Old server backups used raw
 * snake_case rows: keys are converted, `_json` columns parsed, and `_encrypted` columns dropped
 * because they can only be decrypted by the server that wrote them.
 */
function normalizeBackupRow(raw: any): any {
  if (!raw || typeof raw !== 'object') return null;
  const isSnake = Object.keys(raw).some((k) => k.includes('_'));
  if (!isSnake) return withoutStandInStart(raw);
  const toCamel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
  const out: any = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k.endsWith('_encrypted') || k === 'user_id') continue;
    if (k.endsWith('_json')) {
      const key = toCamel(k.slice(0, -'_json'.length));
      try {
        out[key] = typeof v === 'string' ? JSON.parse(v) : v;
      } catch {
        // unreadable value: skip
      }
      continue;
    }
    const key = toCamel(k);
    out[key] = BACKUP_BOOLEAN_KEYS.has(key) && typeof v === 'number' ? v === 1 : v;
  }
  return withoutStandInStart(out);
}

/**
 * Older server backups carry an IVF / IUI cycle's stand-in start date with startDateKnown 0.
 * The app keeps "no start date" as null, so drop the stand-in instead of showing it.
 */
function withoutStandInStart(row: any): any {
  if (!row || !('startDateKnown' in row)) return row;
  const { startDateKnown, ...rest } = row;
  return startDateKnown === 0 || startDateKnown === false || startDateKnown === '0' ? { ...rest, startDate: null } : rest;
}

/** An ongoing medicine's end date is kept at least this far ahead, and pushed a year ahead when it gets closer. */
const ONGOING_RENEW_WITHIN_DAYS = 180;
const ONGOING_DAYS = 365;

/** Marks active medicines past their end date as completed; returns true if any changed. */
function completeEndedMedicines(ud: OfflineUserData): boolean {
  const today = getTodayIstDate();
  let changed = false;
  for (const m of ud.medicines) {
    // "Ongoing" has no end for her: its stored end date moves ahead before it is reached
    if (m.ongoing && m.status !== 'completed' && m.status !== 'discontinued' && m.endDate < addDays(today, ONGOING_RENEW_WITHIN_DAYS)) {
      m.endDate = addDays(today, ONGOING_DAYS - 1);
      changed = true;
    }
    if (m.status === 'active' && m.endDate < today) {
      m.status = 'completed';
      changed = true;
    }
  }
  return changed;
}

/** A new medicine row from a form or Alphi card. Throws on an entry that cannot be saved. */
function buildMedicineLocal(b: any, now: string) {
  if (b.form === 'Other' && !String(b.customForm || '').trim()) {
    throw new Error('Please specify the custom medicine form when selecting Other.');
  }
  if (!String(b.medicineName || '').trim()) throw new Error('Medicine name is required');
  checkMedicineEntry(b);
  const med = {
    id: makeId(),
    medicineName: String(b.medicineName).trim(),
    brandName: String(b.brandName || '').trim(),
    category: String(b.category || '').trim(),
    strength: String(b.strength ?? '').trim(),
    form: b.form,
    customForm: String(b.customForm || '').trim(),
    displayForm: b.form === 'Other' && b.customForm ? b.customForm : b.form,
    routeOfAdministration: String(b.routeOfAdministration || ''),
    quantityValue: String(b.quantityValue || '1'),
    quantityUnit: String(b.quantityUnit || b.form),
    startDate: b.startDate,
    endDate: b.endDate,
    ongoing: Boolean(b.ongoing),
    foodInstruction: b.foodInstruction as FoodInstruction,
    foodInstructionLabel: formatFoodInstructionLabel(b.foodInstruction as FoodInstruction),
    frequencyType: b.frequencyType,
    frequencyConfig: b.frequencyConfig || {},
    reminderTimes: [...new Set((b.reminderTimes || []) as string[])].sort(),
    doctorName: String(b.doctorName || ''),
    notes: String(b.notes || ''),
    status: 'active',
    statusReason: '',
    journeyContext: b.journeyContext || 'general',
    forMemberType: b.forMemberType || 'self',
    forMemberId: String(b.forMemberId || ''),
    forMemberName: String(b.forMemberName || ''),
    // The prescription photo it was scanned from, kept with it ("photos/scan-1.jpg")
    photoUri: String(b.photoUri || ''),
    createdAt: now,
    updatedAt: now,
  };
  return med;
}

/**
 * Keeps the in-app notification list in step with the records it points to, whatever changed
 * them: a dose taken or skipped (in the app or on the phone notification), a medicine paused or
 * deleted, a vaccine given or removed, an appointment cancelled, completed, moved or deleted.
 * Settled cards are marked read; cards whose record is gone are removed.
 */
/** Adds the JE-district doses a child lacks, or removes the ones not given yet. Returns true if anything changed. */
function syncJeVaccinesLocal(ud: OfflineUserData, child: { id: string; dob: string }, isJe: boolean): boolean {
  const jeTemplates = MOHFW_MAHARASHTRA_NIS_SCHEDULE.filter((tpl) => tpl.maharashtraEndemicOnly);
  const isJeRecord = (v: { childId: string; govVaccineId?: string | null }) =>
    v.childId === child.id && jeTemplates.some((tpl) => tpl.govVaccineId === v.govVaccineId);
  if (!isJe) {
    const before = ud.vaccineRecords.length;
    ud.vaccineRecords = ud.vaccineRecords.filter((v) => !(isJeRecord(v) && v.sourceType === 'government' && !v.actualDate));
    return ud.vaccineRecords.length !== before;
  }
  let changed = false;
  for (const tpl of jeTemplates) {
    if (ud.vaccineRecords.some((v) => v.childId === child.id && v.govVaccineId === tpl.govVaccineId)) continue;
    const dueDate = computeDueDateFromDob(child.dob, tpl);
    ud.vaccineRecords.push({
      id: makeId(),
      childId: child.id,
      sourceType: 'government',
      govVaccineId: tpl.govVaccineId,
      vaccineName: tpl.vaccineName,
      brandName: '',
      doseNumber: tpl.doseNumber,
      recommendedAgeLabel: tpl.recommendedAgeLabel,
      recommendedDate: dueDate,
      reminderDate: dueDate,
      actualDate: null,
      hospitalOrClinic: '',
      doctorName: '',
      notes: tpl.notes,
    });
    changed = true;
  }
  return changed;
}

function tidyNotificationsLocal(ud: OfflineUserData) {
  const doses = new Map(ud.medicineDoses.map((d) => [d.id, d]));
  const meds = new Map(ud.medicines.map((m) => [m.id, m]));
  const vax = new Map(ud.vaccineRecords.map((v) => [v.id, v]));
  const appts = new Map(ud.appointments.map((a) => [a.id, a]));
  const keep: typeof ud.notifications = [];
  for (const n of ud.notifications) {
    let gone = false;
    let settled = false;
    if (n.category === 'medicine') {
      const med = meds.get(n.ref_id);
      const dose = n.meta?.doseId ? doses.get(n.meta.doseId) : undefined;
      if (!med || (n.meta?.doseId && !dose)) gone = true;
      else if (med.status !== 'active') settled = true;
      else if (dose && (dose.status === 'taken' || dose.status === 'skipped')) settled = true;
    } else if (n.category === 'vaccination') {
      const v = vax.get(n.ref_id);
      if (!v) gone = true;
      else if (v.actualDate) settled = true;
    } else if (n.category === 'appointment') {
      const a = appts.get(n.ref_id);
      if (!a) gone = true;
      else if (a.status !== 'scheduled') settled = true;
      // Moved to another day: the old "in N days" card is wrong, a new one is made for the new date
      else if (n.meta?.appointmentDate && n.meta.appointmentDate !== a.appointmentDate) gone = true;
    }
    if (gone) continue;
    if (settled && n.status !== 'read') n.status = 'read';
    keep.push(n);
  }
  ud.notifications = keep;
}

/** In-app cards of a hidden module are not listed (vaccines and a child's visits need the Child module). */
function isNotificationVisible(n: any, profile: ReturnType<typeof getPhaseProfile>, childApptIds?: Set<string>): boolean {
  if (n?.category === 'vaccination' || n?.meta?.kind === 'vaccination') return isModuleVisible(profile, 'children');
  if (n?.category === 'appointment' && childApptIds?.has(String(n.ref_id))) return isModuleVisible(profile, 'children');
  return true;
}

/** `notifPrefs`: her saved switches, loaded first (the cache holds all-on defaults until then). */
function runNotificationTickLocal(
  ud: OfflineUserData,
  notifPrefs: NotificationPrefs,
  nowDate = getTodayIstDate(),
  nowTime = getNowIstTime()
) {
  completeEndedMedicines(ud);
  const nowIso = new Date().toISOString();
  const existingKeys = new Set(ud.notifications.map((n) => n.dedupeKey));
  const summary = {
    queuedMedicines: 0,
    followUpAlerts: 0,
    missedMarked: 0,
    familyAlertsCreated: 0,
    appointmentAlerts: 0,
    vaccinationAlerts: 0,
  };

  topUpMedicineDosesLocal(ud, nowDate);
  tidyNotificationsLocal(ud);

  const activeMeds = new Map(ud.medicines.filter((m) => m.status === 'active').map((m) => [m.id, m]));
  // A snoozed dose reminds once its snooze ends (within a 60 minute grace) and is marked missed after it
  const snoozeGraceIso = new Date(Date.parse(nowIso) - 60 * 60_000).toISOString();
  const userLang: Language = ud.user?.language === 'hi' || ud.user?.language === 'mr' ? ud.user.language : 'en';
  const idFmt = (v?: string | null) => String(v || '');

  for (const dose of ud.medicineDoses) {
    const med = activeMeds.get(dose.medicineId);
    if (!med) continue;

    const dueToday =
      dose.scheduledDate === nowDate && dose.scheduledTime <= nowTime && (dose.status === 'pending' || dose.status === 'snoozed');
    const snoozeEnded =
      dose.status === 'snoozed' && !!dose.snoozeUntil && dose.snoozeUntil <= nowIso && dose.snoozeUntil > snoozeGraceIso;
    if (notifPrefs.medicineAlarms && (dueToday || snoozeEnded)) {
      if (dose.status === 'snoozed' && dose.snoozeUntil && dose.snoozeUntil > nowIso) continue;
      // A snoozed dose gets its own reminder per snooze, so it is not swallowed by the earlier :due entry
      const dedupe = dose.status === 'snoozed' && dose.snoozeUntil ? `med:${dose.id}:snooze:${dose.snoozeUntil}` : `med:${dose.id}:due`;
      if (!existingKeys.has(dedupe)) {
        existingKeys.add(dedupe);
        // A new snooze reminder replaces the dose's earlier card instead of stacking a second one
        ud.notifications = ud.notifications.filter((n) => !(n.category === 'medicine' && n.meta?.doseId === dose.id));
        const meta = {
          kind: 'medicine_due',
          doseId: dose.id,
          medicineName: med.medicineName,
          strength: med.strength || '',
          forMemberName: med.forMemberType === 'child' ? med.forMemberName || '' : '',
          quantity: `${med.quantityValue} ${med.quantityUnit}`,
          displayForm: med.displayForm,
          scheduledTime: dose.scheduledTime,
          foodInstruction: med.foodInstruction,
          foodInstructionLabel: med.foodInstructionLabel,
        };
        const loc = formatLocalizedNotification({ meta }, userLang, idFmt, idFmt);
        ud.notifications.unshift({
          id: makeId(),
          category: 'medicine',
          ref_id: med.id,
          dedupeKey: dedupe,
          title: loc.title,
          body: loc.body,
          meta,
          status: 'sent',
          created_at: nowIso,
        });
        summary.queuedMedicines += 1;
      }

      const [sh, sm] = String(dose.scheduledTime).split(':').map(Number);
      const [nh, nm] = nowTime.split(':').map(Number);
      const dayOffset = diffDays(dose.scheduledDate, nowDate) * 24 * 60;
      if (dayOffset + nh * 60 + nm - (sh * 60 + sm) >= 30 && !dose.followUpSent) {
        const fKey = `med:${dose.id}:followup`;
        if (!existingKeys.has(fKey)) {
          existingKeys.add(fKey);
          const meta = {
            kind: 'medicine_followup',
            doseId: dose.id,
            medicineName: med.medicineName,
            scheduledTime: dose.scheduledTime,
            foodInstruction: med.foodInstruction,
            foodInstructionLabel: med.foodInstructionLabel,
          };
          const loc = formatLocalizedNotification({ meta }, userLang, idFmt, idFmt);
          // One card per dose: the reminder card becomes the "unconfirmed" card instead of a second
          // card. Its dedupe key is kept so the reminder is not created again.
          const existing = ud.notifications.find((n) => n.category === 'medicine' && n.meta?.doseId === dose.id);
          ud.notifications = ud.notifications.filter((n) => n !== existing);
          ud.notifications.unshift({
            id: existing?.id || makeId(),
            category: 'medicine',
            ref_id: med.id,
            dedupeKey: existing?.dedupeKey || fKey,
            title: loc.title,
            body: loc.body,
            meta,
            status: 'sent',
            created_at: nowIso,
          });
          dose.followUpSent = true;
          summary.followUpAlerts += 1;
        }
      }
    }
    const [nhNow, nmNow] = nowTime.split(':').map(Number);
    const [dh, dm] = String(dose.scheduledTime || '00:00').split(':').map(Number);
    const sameDayOverdue =
      dose.scheduledDate === nowDate &&
      dose.status === 'pending' &&
      nhNow * 60 + nmNow - (dh * 60 + dm) >= MISSED_DOSE_OVERDUE_MINUTES;
    const snoozeExpiredToday =
      dose.scheduledDate === nowDate &&
      dose.status === 'snoozed' &&
      Boolean(dose.snoozeUntil && dose.snoozeUntil <= snoozeGraceIso);
    if (
      sameDayOverdue ||
      snoozeExpiredToday ||
      (dose.scheduledDate < nowDate &&
        (dose.status === 'pending' || (dose.status === 'snoozed' && (!dose.snoozeUntil || dose.snoozeUntil <= snoozeGraceIso))))
    ) {
      dose.status = 'missed';
      summary.missedMarked += 1;
    }
  }

  // The Child module: its vaccines and a child's visits
  const vaccinesVisible = isModuleVisible(phaseProfileLocal(ud), 'children');
  for (const appt of ud.appointments) {
    if (!notifPrefs.appointmentAlerts) break;
    if (appt.status !== 'scheduled' || appt.appointmentDate < nowDate) continue;
    // A child's visit needs the Child module, like its vaccines
    if (appt.childId && !vaccinesVisible) continue;
    // An appointment earlier today has passed: no "Today" reminder for it
    if (appt.appointmentDate === nowDate && String(appt.appointmentTime || '') < nowTime) continue;
    const daysUntil = diffDays(nowDate, appt.appointmentDate);
    if ((appt.reminderOffsets || [5, 4, 3, 0]).includes(daysUntil)) {
      const dedupe = `appt:${appt.id}:d${daysUntil}`;
      if (!existingKeys.has(dedupe)) {
        existingKeys.add(dedupe);
        const meta = {
          kind: 'appointment',
          daysUntil,
          doctorName: appt.doctorName,
          appointmentType: appt.appointmentType,
          appointmentDate: appt.appointmentDate,
          appointmentTime: appt.appointmentTime,
        };
        const loc = formatLocalizedNotification({ meta }, userLang, idFmt, idFmt);
        // One card per appointment: today's reminder replaces the one from an earlier day
        ud.notifications = ud.notifications.filter((n) => !(n.category === 'appointment' && n.ref_id === appt.id));
        ud.notifications.unshift({
          id: makeId(),
          category: 'appointment',
          ref_id: appt.id,
          dedupeKey: dedupe,
          title: loc.title,
          body: loc.body,
          meta,
          status: 'sent',
          created_at: nowIso,
        });
        summary.appointmentAlerts += 1;
      }
    }
  }

  const childNames = new Map(ud.children.map((c) => [c.id, c.name]));
  for (const v of ud.vaccineRecords) {
    if (!notifPrefs.vaccinationAlerts || !vaccinesVisible) break;
    if (v.actualDate) continue;
    const target = v.reminderDate || v.recommendedDate;
    const daysUntil = diffDays(nowDate, target);
    let kind: string | null = null;
    if (daysUntil === 7 || daysUntil === 3) kind = 'upcoming';
    else if (daysUntil === 0) kind = 'due';
    else if (daysUntil < -14 && daysUntil >= -30) kind = 'missed';
    if (kind) {
      const dedupe = `vax:${v.id}:${kind}:${nowDate}`;
      if (!existingKeys.has(dedupe)) {
        existingKeys.add(dedupe);
        const meta = {
          kind: 'vaccination',
          vaxKind: kind,
          vaccineId: v.id,
          childId: v.childId,
          vaccineName: v.vaccineName,
          childName: childNames.get(v.childId) || 'Child',
          recommendedDate: v.recommendedDate,
        };
        const loc = formatLocalizedNotification({ meta }, userLang, idFmt, idFmt);
        // One card per vaccine: the newest reminder replaces the earlier ones
        ud.notifications = ud.notifications.filter((n) => !(n.category === 'vaccination' && n.ref_id === v.id));
        ud.notifications.unshift({
          id: makeId(),
          category: 'vaccination',
          ref_id: v.id,
          dedupeKey: dedupe,
          title: loc.title,
          body: loc.body,
          meta,
          status: 'sent',
          created_at: nowIso,
        });
        summary.vaccinationAlerts += 1;
      }
    }
  }

  ud.notifications = ud.notifications.slice(0, 80);
  return summary;
}

function formatDose(dose: any, med: any) {
  return {
    id: dose.id,
    medicineId: med.id,
    medicineName: med.medicineName,
    brandName: med.brandName || '',
    strength: med.strength || '',
    form: med.displayForm,
    routeOfAdministration: med.routeOfAdministration || '',
    quantity: `${med.quantityValue} ${med.quantityUnit}`,
    foodInstruction: med.foodInstruction,
    foodInstructionLabel: med.foodInstructionLabel,
    scheduledDate: dose.scheduledDate,
    scheduledTime: dose.scheduledTime,
    scheduledAt: dose.scheduledAt,
    status: dose.status,
    actionAt: dose.actionAt,
    snoozeUntil: dose.snoozeUntil,
    notes: dose.notes || '',
    medicineStatus: med.status,
    journeyContext: med.journeyContext || 'general',
    forMemberType: med.forMemberType || 'self',
    forMemberId: med.forMemberId || '',
    forMemberName: med.forMemberName || '',
  };
}

function formatVaccine(v: any) {
  const status = classifyVaccineStatus(v.recommendedDate, v.actualDate || null);
  const isCatchUp = status === 'missed' || Boolean(v.actualDate && diffDays(v.recommendedDate, v.actualDate) > 14);
  return { ...v, status, isCatchUp };
}

const MEDICINE_CHECKED_KEYS = ['quantityValue', 'forMemberType', 'forMemberId', 'forMemberName', 'frequencyType', 'frequencyConfig'];
const IVF_CHECKED_KEYS = ['startDate', 'stimulationStartDate', 'eggRetrievalDate', 'embryoTransferDate', 'transferType', 'eggsRetrieved', 'embryosFrozen'];
const IUI_CHECKED_KEYS = ['startDate', 'triggerInjectionDate', 'iuiProcedureDate'];

let dbOpQueue: Promise<any> = Promise.resolve();

function serializeDbOp<R>(fn: () => Promise<R>): Promise<R> {
  const run = dbOpQueue.then(fn, fn);
  dbOpQueue = run.catch(() => undefined);
  return run;
}

export async function handleOfflineRequest<T = any>(
  rawPath: string,
  options: { method?: string; body?: any; token?: string | null } = {}
): Promise<T> {
  return serializeDbOp(() => executeOfflineRequest<T>(rawPath, options));
}

async function executeOfflineRequest<T = any>(
  rawPath: string,
  options: { method?: string; body?: any; token?: string | null } = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const [pathname, queryString] = rawPath.split('?');
  const query = new URLSearchParams(queryString || '');
  const body = options.body || {};

  // Public routes
  if (pathname === '/health') {
    return { status: 'ok', mode: 'offline', app: 'AlphaMom Care' } as T;
  }
  if (pathname === '/disclaimer') {
    return {
      title: MEDICAL_DISCLAIMER_TITLE,
      text: MEDICAL_DISCLAIMER_TEXT,
      version: '2026.1',
    } as T;
  }

  const db = await loadDb(options.token);

  if (pathname === '/auth/request-otp' && method === 'POST') {
    const mobile = normalizeMobile(String(body.mobile || ''));
    const existingId = db.usersByMobile[mobile];
    if (body.purpose === 'register' && existingId) {
      throw new Error('This mobile number is already registered on this device. Please log in instead.');
    }
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const sessionId = makeId();
    db.otpSessions[sessionId] = {
      mobile,
      otp,
      purpose: body.purpose || 'login',
      expiresAt: Date.now() + 10 * 60_000,
    };
    await saveDb(db);
    return {
      sessionId,
      maskedMobile: maskMobile(mobile),
      isExistingUser: Boolean(existingId),
      deliveryMode: 'offline-on-device',
      devOtp: otp,
    } as T;
  }

  // Local-only login: signs back into an existing account on this device by mobile number.
  if (pathname === '/auth/local-login' && method === 'POST') {
    const mobile = normalizeMobile(String(body.mobile || ''));
    const userId = db.usersByMobile[mobile];
    if (!userId || !db.userData[userId]) {
      throw new ApiError('No account found on this device for this mobile number. Please sign up first.', 404);
    }
    ensurePhaseFieldsLocal(db.userData[userId]);
    const token = `offline_${makeId()}`;
    db.tokens[token] = userId;
    await saveDb(db);
    return { token, user: db.userData[userId].user } as T;
  }

  // Local-only account count check (non-sensitive): lets Welcome know whether accounts exist on device.
  if (pathname === '/auth/local-status' && method === 'GET') {
    return { hasLocalAccounts: Object.keys(db.usersByMobile || {}).length > 0 } as T;
  }

  // Local-only registration: name, mobile and consent, no OTP. A mobile already registered on
  // this phone signs back in to its own records instead of creating a second account.
  if (pathname === '/auth/local-register' && method === 'POST') {
    const mobile = normalizeMobile(String(body.mobile || '')); // throws on a bad number
    let userId = db.usersByMobile[mobile];
    const now = new Date().toISOString();
    if (!userId) {
      if (!body.acceptDpdpConsent || !body.acceptDisclaimer) {
        throw new Error('Explicit DPDP data consent and Terms and Conditions acceptance are required to register.');
      }
      userId = makeId();
      const user = {
        id: userId,
        mobile,
        mobileMasked: maskMobile(mobile),
        fullName: String(body.fullName || '').trim() || 'AlphaMom Care User',
        dateOfBirth: cleanDateOfBirth(body.dateOfBirth) || '',
        email: '',
        language: body.language || 'en',
        activeJourney: body.activeJourney || 'planning',
        ...NEW_ACCOUNT_PHASE_FIELDS,
        dpdpConsentAt: now,
        disclaimerAcceptedAt: now,
        privacySettings: { allowFamilyAlerts: true, hideSensitiveConditionsInDashboard: false },
        createdAt: now,
      };
      db.usersByMobile[mobile] = userId;
      db.userData[userId] = createEmptyUserData(user);
    }
    ensurePhaseFieldsLocal(db.userData[userId]);
    const token = `offline_${makeId()}`;
    db.tokens[token] = userId;
    await saveDb(db);
    return { token, user: db.userData[userId].user } as T;
  }

  if (pathname === '/auth/verify-otp' && method === 'POST') {
    const mobile = normalizeMobile(String(body.mobile || ''));
    const sess = db.otpSessions[body.sessionId];
    if (!sess || sess.mobile !== mobile) throw new Error('OTP session not found.');
    if (sess.expiresAt < Date.now()) throw new Error('OTP expired.');
    if (sess.otp !== String(body.otp || '').trim()) throw new Error('Incorrect OTP.');
    delete db.otpSessions[body.sessionId];

    let userId = db.usersByMobile[mobile];
    const now = new Date().toISOString();
    if (!userId) {
      if (!body.acceptDpdpConsent || !body.acceptDisclaimer) {
        throw new Error('Explicit DPDP data consent and Terms and Conditions acceptance are required to register.');
      }
      userId = makeId();
      const user = {
        id: userId,
        mobile,
        mobileMasked: maskMobile(mobile),
        fullName: (body.fullName || 'AlphaMom Care User').trim(),
        dateOfBirth: cleanDateOfBirth(body.dateOfBirth) || '',
        email: '',
        language: body.language || 'en',
        activeJourney: body.activeJourney || 'planning',
        ...NEW_ACCOUNT_PHASE_FIELDS,
        dpdpConsentAt: now,
        disclaimerAcceptedAt: now,
        privacySettings: { allowFamilyAlerts: true, hideSensitiveConditionsInDashboard: false },
        createdAt: now,
      };
      db.usersByMobile[mobile] = userId;
      db.userData[userId] = createEmptyUserData(user);
    }

    ensurePhaseFieldsLocal(db.userData[userId]);
    const token = `offline_${makeId()}`;
    db.tokens[token] = userId;
    await saveDb(db);
    return { token, user: db.userData[userId].user } as T;
  }

  // Authenticated routes
  const token = options.token;
  if (!token || !db.tokens[token] || !db.userData[db.tokens[token]]) {
    throw new ApiError('Authentication required.', 401);
  }
  const userId = db.tokens[token];
  const ud = db.userData[userId];
  const now = new Date().toISOString();
  if (ensurePhaseFieldsLocal(ud)) await saveDb(db);

  if (pathname === '/auth/logout' && method === 'POST') {
    delete db.tokens[token];
    await saveDb(db);
    return { ok: true } as T;
  }

  if (pathname === '/account/profile') {
    if (method === 'GET') return { user: ud.user } as T;
    if (method === 'PUT') {
      const dateOfBirth = cleanDateOfBirth(body.dateOfBirth);
      const fullName = body.fullName !== undefined ? checkPersonName(body.fullName) : undefined;
      const JOURNEYS = ['planning', 'ivf', 'iui', 'embryo_transfer', 'pregnancy', 'child_care'];
      if (body.activeJourney !== undefined && !JOURNEYS.includes(body.activeJourney)) throw new Error('Invalid activeJourney.');
      if (body.conceptionMethod !== undefined && body.conceptionMethod !== null && !isConceptionMethod(body.conceptionMethod)) {
        throw new Error('Invalid conceptionMethod.');
      }
      const phaseFields: Record<string, unknown> = {};
      for (const k of ['onboardingCompleted', 'hasChildren', 'tryingToConceive'] as const) {
        const v = optionalBool(body, k);
        if (v !== undefined) phaseFields[k] = v;
      }
      if (body.conceptionMethod !== undefined) phaseFields.conceptionMethod = body.conceptionMethod;
      ud.user = {
        ...ud.user,
        ...(dateOfBirth !== undefined ? { dateOfBirth } : {}),
        ...(fullName !== undefined ? { fullName } : {}),
        ...(body.email !== undefined ? { email: body.email } : {}),
        ...(body.language !== undefined ? { language: body.language } : {}),
        ...(body.activeJourney !== undefined ? { activeJourney: body.activeJourney } : {}),
        ...(body.avatarUrl !== undefined ? { avatarUrl: body.avatarUrl } : {}),
        ...phaseFields,
      };
      await saveDb(db);
      return { user: ud.user } as T;
    }
  }

  if (pathname === '/account/backup' && method === 'GET') {
    return {
      exportedAt: now,
      schemaVersion: '1.0',
      mode: 'offline',
      ...ud,
    } as T;
  }

  if (pathname === '/account/restore' && method === 'POST') {
    const mergeById = (target: any[], incoming: any[], onAdd?: (item: any) => void) => {
      if (!Array.isArray(incoming)) return 0;
      const ids = new Set(target.map((x) => x.id));
      let count = 0;
      for (const raw of incoming) {
        const item = normalizeBackupRow(raw);
        if (item?.id && !ids.has(item.id)) {
          target.push(item);
          ids.add(item.id);
          onAdd?.(item);
          count += 1;
        }
      }
      return count;
    };
    const incomingProfile = normalizeBackupRow(body.fertilityProfile);
    if (incomingProfile && (!ud.fertilityProfile || !ud.fertilityProfile.lmpDate)) {
      ud.fertilityProfile = { ...incomingProfile, updatedAt: now };
    }
    const restoredMedicines: any[] = [];
    // One active pregnancy at a time: a restored one stays as history if this phone has one
    const hadActivePregnancy = ud.pregnancies.some((p) => p.isActive);
    // One daily log per day: skip days this phone already logged
    const loggedDays = new Set((ud.dailyLogs ?? []).map((l: any) => l.date));
    // Doses: the history (taken / skipped / missed) and today's still-open doses, so a dose due
    // earlier today can still be marked. Older open doses are not restored (they would all turn
    // missed); future ones are regenerated. A dose already on this phone for the same medicine,
    // day and time is not added twice: an open one takes the backup's answer instead.
    const today = getTodayIstDate();
    const SETTLED = ['taken', 'skipped', 'missed'];
    const OPEN = ['pending', 'snoozed'];
    const doseKey = (d: any) => `${d.medicineId}|${d.scheduledDate}|${d.scheduledTime}`;
    const phoneDoses = new Map(ud.medicineDoses.map((d) => [doseKey(d), d]));
    const newDoses: any[] = [];
    let settledFromBackup = 0;
    for (const raw of Array.isArray(body.medicineDoses) ? body.medicineDoses : []) {
      const d = normalizeBackupRow(raw);
      if (!d?.id || !(SETTLED.includes(d.status) || (OPEN.includes(d.status) && d.scheduledDate === today))) continue;
      const mine = phoneDoses.get(doseKey(d));
      if (!mine) {
        phoneDoses.set(doseKey(d), d);
        newDoses.push(d);
      } else if (OPEN.includes(mine.status) && SETTLED.includes(d.status)) {
        mine.status = d.status;
        mine.actionAt = d.actionAt ?? null;
        mine.snoozeUntil = null;
        if (typeof d.notes === 'string' && d.notes) mine.notes = d.notes;
        settledFromBackup += 1;
      }
    }
    const restoredCounts = {
      periodCycles: mergeById(ud.periodCycles, body.periodCycles),
      medicines: mergeById(ud.medicines, body.medicines, (m) => {
        m.displayForm = m.displayForm || (m.form === 'Other' && m.customForm ? m.customForm : m.form);
        m.foodInstructionLabel = m.foodInstructionLabel || formatFoodInstructionLabel(m.foodInstruction as FoodInstruction);
        m.frequencyConfig = m.frequencyConfig || {};
        m.reminderTimes = m.reminderTimes || [];
        restoredMedicines.push(m);
      }),
      children: mergeById(ud.children, body.children),
      appointments: mergeById(ud.appointments, body.appointments),
      pregnancies: mergeById(ud.pregnancies, body.pregnancies, (p) => {
        if (hadActivePregnancy) p.isActive = false;
      }),
      ivfCycles: mergeById(ud.ivfCycles, body.ivfCycles),
      iuiCycles: mergeById(ud.iuiCycles, body.iuiCycles),
      medicineDoses: mergeById(ud.medicineDoses, newDoses) + settledFromBackup,
      vaccineRecords: mergeById(ud.vaccineRecords, body.vaccineRecords),
      growthRecords: mergeById(ud.growthRecords, body.growthRecords),
      motherHealthRecords: mergeById((ud.motherHealthRecords ??= []), body.motherHealthRecords),
      careNotes: mergeById((ud.careNotes ??= []), body.careNotes),
      doctorContacts: mergeById((ud.doctorContacts ??= []), body.doctorContacts),
      familyCareProfiles: mergeById((ud.familyCareProfiles ??= []), body.familyCareProfiles),
      dailyLogs: mergeById(
        (ud.dailyLogs ??= []),
        Array.isArray(body.dailyLogs)
          ? body.dailyLogs.filter((l: any) => l?.date && !loggedDays.has(l.date) && (loggedDays.add(l.date), true))
          : []
      ),
    };
    // Profile: fill in only what this phone doesn't have yet (the name typed at sign-up wins)
    const bu = body.user && typeof body.user === 'object' ? body.user : null;
    if (bu) {
      const curAvatar = String(ud.user.avatarUrl || '');
      if (typeof bu.avatarUrl === 'string' && bu.avatarUrl && (!curAvatar || curAvatar.startsWith('preset:mom_hero'))) {
        ud.user.avatarUrl = bu.avatarUrl;
      }
      if (!ud.user.fullName && typeof bu.fullName === 'string') ud.user.fullName = bu.fullName;
      if (!ud.user.email && typeof bu.email === 'string') ud.user.email = bu.email;
      if (!ud.user.dateOfBirth && typeof bu.dateOfBirth === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(bu.dateOfBirth)) {
        ud.user.dateOfBirth = bu.dateOfBirth;
      }
      // A finished onboarding stays finished; her stage on this phone is kept
      if (bu.onboardingCompleted === true) ud.user.onboardingCompleted = true;
    }
    // Restored children are children added: the Child tab turns on
    if (restoredCounts.children > 0) ud.user.hasChildren = true;
    // Restored medicines need their doses generated (today's earlier ones too), or they never remind
    for (const m of restoredMedicines) {
      try {
        syncMedicineDosesLocal(ud, m.id, true);
      } catch {
        // invalid schedule in backup: keep the medicine, skip doses
      }
    }
    await saveDb(db);
    return { ok: true, restoredCounts, user: ud.user } as T;
  }

  if (pathname === '/account' && method === 'DELETE') {
    const mobile = ud.user.mobile;
    delete db.usersByMobile[mobile];
    delete db.userData[userId];
    for (const [tk, uid] of Object.entries(db.tokens)) {
      if (uid === userId) delete db.tokens[tk];
    }
    await saveDb(db);
    return { ok: true } as T;
  }

/**
 * Same as the server: a test result that has just turned positive starts Pregnancy Mode
 * (unless one is already active) and completes the treatment cycle.
 */
function startPregnancyFromPositiveTest(
  ud: OfflineUserData,
  cycle: any,
  lmpDate: string,
  testDate: string | null,
  now: string,
  method: 'ivf' | 'iui'
): boolean {
  if (ud.pregnancies.some((p) => p.isActive)) return false;
  const today = getTodayIstDate();
  ud.pregnancies.unshift({
    id: makeId(),
    isActive: true,
    lmpDate,
    pregnancyStartDate: testDate && testDate <= today ? testDate : today,
    eddDate: addDays(lmpDate, 280),
    status: 'active',
    motherHealthRecords: [],
    ultrasoundRecords: [],
    milestones: [],
    notes: '',
    // How she conceived carries into the pregnancy, linked to its cycle
    conceptionMethod: method,
    sourceCycleId: cycle.id,
    createdAt: now,
  });
  ud.user.activeJourney = 'pregnancy';
  ud.user.conceptionMethod = method;
  ud.user.tryingToConceive = false;
  if (cycle.status === 'active') {
    cycle.status = 'completed';
    cycle.closedAt = cycle.closedAt || today;
  }
  return true;
}

/**
 * Closes the active pregnancy (except `exceptId`) with a real outcome. A pregnancy must never
 * stay status 'active' once switched off, or history shows two "Active" pregnancies.
 */
function closeActivePregnanciesLocal(ud: OfflineUserData, outcome: 'delivered' | 'ended', now: string, exceptId = '') {
  for (const p of ud.pregnancies) {
    if (!p.isActive || p.id === exceptId) continue;
    p.isActive = false;
    p.status = outcome;
    p.endedAt = p.endedAt || getTodayIstDate();
    p.updatedAt = now;
  }
}

/** Milestones and scans get an id, so one can be edited or deleted on its own. */
function giveLogItemsIds(ud: OfflineUserData): boolean {
  let changed = false;
  for (const p of ud.pregnancies) {
    for (const key of ['milestones', 'ultrasoundRecords'] as const) {
      for (const item of Array.isArray(p[key]) ? p[key] : []) {
        if (item && typeof item === 'object' && !item.id) {
          item.id = makeId();
          changed = true;
        }
      }
    }
  }
  return changed;
}

/** Older versions switched pregnancies off without ending them: give those a real status. */
function repairPregnancyStatusesLocal(ud: OfflineUserData): boolean {
  let changed = false;
  for (const p of ud.pregnancies) {
    if (!p.isActive && (!p.status || p.status === 'active')) {
      p.status = 'ended';
      changed = true;
    }
  }
  return changed;
}

  // Fertility
  if (pathname === '/fertility' && method === 'GET') {
    const hasActivePregnancy = ud.pregnancies.some((p) => p.isActive);
    // Natural period predictions pause during a pregnancy and during IVF, Transfer and IUI
    const pausedFor = predictionsPausedFor(deriveActiveMode(ud, ud.user.activeJourney));
    const sortedCycles = [...ud.periodCycles]
      .filter((c) => typeof c?.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.startDate))
      .sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')));
    const profileLmp =
      typeof ud.fertilityProfile?.lmpDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ud.fertilityProfile.lmpDate)
        ? ud.fertilityProfile.lmpDate
        : null;
    const lmp = profileLmp || sortedCycles[0]?.startDate || null;
    const avgLen = computeEffectiveCycleLength(sortedCycles, ud.fertilityProfile?.avgCycleLength || 28);
    const irreg = Boolean(ud.fertilityProfile?.irregularCycles);
    return {
      hasActivePregnancy,
      predictionsPausedFor: pausedFor,
      profile: ud.fertilityProfile ? { ...ud.fertilityProfile, avgCycleLength: avgLen } : null,
      estimates: lmp && !pausedFor ? calculateFertilityEstimates(lmp, avgLen, irreg) : null,
      periodHistory: sortedCycles,
    } as T;
  }
  if (pathname === '/fertility/profile' && method === 'PUT') {
    // Logged cycles decide when they give a real gap; otherwise the length she set here
    const autoLen = computeEffectiveCycleLength(ud.periodCycles, Number(body.avgCycleLength) || 28);
    ud.fertilityProfile = {
      lmpDate: body.lmpDate ?? null,
      avgCycleLength: autoLen,
      avgPeriodDuration: Number(body.avgPeriodDuration || 5),
      irregularCycles: Boolean(body.irregularCycles),
      updatedAt: now,
    };
    await saveDb(db);
    return {
      ok: true,
      estimates: body.lmpDate
        ? calculateFertilityEstimates(body.lmpDate, ud.fertilityProfile.avgCycleLength, ud.fertilityProfile.irregularCycles)
        : null,
    } as T;
  }
  if (pathname === '/fertility/cycles' && method === 'POST') {
    checkPeriodEntry({ startDate: body.startDate, endDate: body.endDate }, ud.periodCycles);
    const cycle = {
      id: makeId(),
      startDate: body.startDate,
      endDate: body.endDate || null,
      cycleLength: body.cycleLength || null,
      isIrregular: Boolean(body.isIrregular),
      flowIntensity: body.flowIntensity || '',
      symptoms: Array.isArray(body.symptoms) ? body.symptoms : [],
      notes: body.notes || '',
      createdAt: now,
    };
    ud.periodCycles.unshift(cycle);
    const sorted = [...ud.periodCycles].sort((a, b) => b.startDate.localeCompare(a.startDate));
    const autoLen = computeEffectiveCycleLength(
      sorted,
      Number(body.cycleLength || ud.fertilityProfile?.avgCycleLength || 28)
    );
    ud.fertilityProfile = {
      lmpDate: sorted[0]?.startDate || cycle.startDate,
      avgCycleLength: autoLen,
      avgPeriodDuration: 5,
      irregularCycles: ud.fertilityProfile?.irregularCycles ?? cycle.isIrregular,
      updatedAt: now,
    };
    await saveDb(db);
    return { id: cycle.id, avgCycleLength: autoLen } as T;
  }
  if (pathname.startsWith('/fertility/cycles/') && method === 'PUT') {
    const id = pathname.split('/').pop()!;
    const idx = ud.periodCycles.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('Period record not found');
    checkPeriodEntry(
      {
        id,
        startDate: body.startDate ?? ud.periodCycles[idx].startDate,
        endDate: body.endDate !== undefined ? body.endDate : ud.periodCycles[idx].endDate,
      },
      ud.periodCycles
    );
    ud.periodCycles[idx] = {
      ...ud.periodCycles[idx],
      startDate: body.startDate ?? ud.periodCycles[idx].startDate,
      endDate: body.endDate !== undefined ? body.endDate || null : ud.periodCycles[idx].endDate,
      cycleLength: body.cycleLength !== undefined ? body.cycleLength : ud.periodCycles[idx].cycleLength,
      isIrregular: body.isIrregular !== undefined ? Boolean(body.isIrregular) : ud.periodCycles[idx].isIrregular,
      flowIntensity: body.flowIntensity !== undefined ? body.flowIntensity : (ud.periodCycles[idx].flowIntensity || ''),
      symptoms: body.symptoms !== undefined ? body.symptoms : (ud.periodCycles[idx].symptoms || []),
      notes: body.notes !== undefined ? body.notes : ud.periodCycles[idx].notes,
      updatedAt: now,
    };
    const latest = [...ud.periodCycles].sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
    const autoLen = computeEffectiveCycleLength(
      ud.periodCycles,
      Number(body.cycleLength || ud.fertilityProfile?.avgCycleLength || 28)
    );
    if (latest && ud.fertilityProfile) {
      ud.fertilityProfile.lmpDate = latest.startDate;
      ud.fertilityProfile.avgCycleLength = autoLen;
      ud.fertilityProfile.updatedAt = now;
    }
    await saveDb(db);
    return { ok: true, cycle: ud.periodCycles[idx] } as T;
  }
  if (pathname.startsWith('/fertility/cycles/') && method === 'DELETE') {
    const id = pathname.split('/').pop()!;
    const prevLen = ud.periodCycles.length;
    ud.periodCycles = ud.periodCycles.filter((c) => c.id !== id);
    if (ud.periodCycles.length === prevLen) throw new Error('Period record not found');
    const latest = [...ud.periodCycles].sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
    const autoLen = computeEffectiveCycleLength(ud.periodCycles, ud.fertilityProfile?.avgCycleLength || 28);
    if (ud.fertilityProfile) {
      ud.fertilityProfile.lmpDate = latest ? latest.startDate : null;
      ud.fertilityProfile.avgCycleLength = autoLen;
      ud.fertilityProfile.updatedAt = now;
    }
    await saveDb(db);
    return { ok: true } as T;
  }

  // IVF
  if (pathname === '/ivf' && method === 'GET') {
    return {
      cycles: ud.ivfCycles.map((c) => ({ ...c, timeline: buildIvfTimeline(c) })),
    } as T;
  }
  if (pathname === '/ivf' && method === 'POST') {
    const counts = checkIvfCycle(body);
    const cycle = {
      id: makeId(),
      ...body,
      eggsRetrieved: counts.eggsRetrieved,
      embryosFrozen: counts.embryosFrozen,
      betaHcgDate:
        body.betaHcgDate ||
        (body.embryoTransferDate ? addDays(body.embryoTransferDate, body.embryoAge === 'day3' ? 13 : 11) : null),
      status: body.status || 'active',
      createdAt: now,
      updatedAt: now,
    };
    ud.ivfCycles.unshift(cycle);
    if (!ud.pregnancies.some((p) => p.isActive)) {
      ud.user.activeJourney = body.embryoTransferDate ? 'embryo_transfer' : 'ivf';
    }
    const pregnancyActivated =
      isPositiveTestResult(cycle.betaHcgResult) &&
      startPregnancyFromPositiveTest(
        ud,
        cycle,
        lmpFromPositiveTreatment({ embryoTransferDate: cycle.embryoTransferDate, embryoAge: cycle.embryoAge, testDate: cycle.betaHcgDate }),
        cycle.betaHcgDate,
        now,
        'ivf'
      );
    await saveDb(db);
    return { cycle: { ...cycle, timeline: buildIvfTimeline(cycle) }, pregnancyActivated } as T;
  }
  if (pathname.startsWith('/ivf/') && method === 'PUT') {
    const id = pathname.split('/')[2];
    const idx = ud.ivfCycles.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('IVF cycle not found');
    const wasActive = ud.ivfCycles[idx].status === 'active';
    const wasPositive = isPositiveTestResult(ud.ivfCycles[idx].betaHcgResult);
    const merged = { ...ud.ivfCycles[idx], ...body };
    // Checked when dates or counts change; closing an older cycle (status only) is always allowed
    const touchesData = IVF_CHECKED_KEYS.some((k) => k in body);
    const counts = touchesData ? checkIvfCycle(merged) : {};
    ud.ivfCycles[idx] = { ...merged, ...counts, updatedAt: now };
    // Closing the cycle moves the picked journey on, so the app does not stay in IVF mode
    if (wasActive && ud.ivfCycles[idx].status !== 'active') {
      ud.ivfCycles[idx].closedAt = ud.ivfCycles[idx].closedAt || getTodayIstDate();
      if (ud.user.activeJourney === 'ivf' || ud.user.activeJourney === 'embryo_transfer') {
        ud.user.activeJourney = journeyAfterClose(ud, ud.user);
      }
    }
    const ivfCycle = ud.ivfCycles[idx];
    const pregnancyActivated =
      !wasPositive &&
      isPositiveTestResult(ivfCycle.betaHcgResult) &&
      startPregnancyFromPositiveTest(
        ud,
        ivfCycle,
        lmpFromPositiveTreatment({ embryoTransferDate: ivfCycle.embryoTransferDate, embryoAge: ivfCycle.embryoAge, testDate: ivfCycle.betaHcgDate }),
        ivfCycle.betaHcgDate || null,
        now,
        'ivf'
      );
    await saveDb(db);
    return { cycle: { ...ivfCycle, timeline: buildIvfTimeline(ivfCycle) }, pregnancyActivated } as T;
  }

  // A cycle logged by mistake: an open one that set the journey hands it back to what the records say
  if ((pathname.startsWith('/ivf/') || pathname.startsWith('/iui/')) && pathname.split('/').length === 3 && method === 'DELETE') {
    const isIvf = pathname.startsWith('/ivf/');
    const id = pathname.split('/')[2];
    const list: any[] = isIvf ? ud.ivfCycles : ud.iuiCycles;
    const cycle = list.find((c) => c.id === id);
    if (!cycle) throw new Error(isIvf ? 'IVF cycle not found' : 'IUI cycle not found');
    if (isIvf) ud.ivfCycles = ud.ivfCycles.filter((c) => c.id !== id);
    else ud.iuiCycles = ud.iuiCycles.filter((c) => c.id !== id);
    const journeys = isIvf ? ['ivf', 'embryo_transfer'] : ['iui'];
    if (journeys.includes(ud.user.activeJourney)) ud.user.activeJourney = journeyAfterClose(ud, ud.user);
    await saveDb(db);
    return { ok: true } as T;
  }

  // IUI
  if (pathname === '/iui' && method === 'GET') {
    return {
      cycles: ud.iuiCycles.map((c) => ({ ...c, timeline: buildIuiTimeline(c) })),
    } as T;
  }
  if (pathname === '/iui' && method === 'POST') {
    checkIuiCycle(body);
    const cycle = {
      id: makeId(),
      ...body,
      pregnancyTestDate: body.pregnancyTestDate || (body.iuiProcedureDate ? addDays(body.iuiProcedureDate, 14) : null),
      status: body.status || 'active',
      createdAt: now,
      updatedAt: now,
    };
    ud.iuiCycles.unshift(cycle);
    if (!ud.pregnancies.some((p) => p.isActive)) {
      ud.user.activeJourney = 'iui';
    }
    const pregnancyActivated =
      isPositiveTestResult(cycle.pregnancyTestResult) &&
      startPregnancyFromPositiveTest(
        ud,
        cycle,
        lmpFromPositiveTreatment({ iuiProcedureDate: cycle.iuiProcedureDate, testDate: cycle.pregnancyTestDate }),
        cycle.pregnancyTestDate,
        now,
        'iui'
      );
    await saveDb(db);
    return { cycle: { ...cycle, timeline: buildIuiTimeline(cycle) }, pregnancyActivated } as T;
  }
  if (pathname.startsWith('/iui/') && method === 'PUT') {
    const id = pathname.split('/')[2];
    const idx = ud.iuiCycles.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('IUI cycle not found');
    const wasActive = ud.iuiCycles[idx].status === 'active';
    const wasPositive = isPositiveTestResult(ud.iuiCycles[idx].pregnancyTestResult);
    if (IUI_CHECKED_KEYS.some((k) => k in body)) checkIuiCycle({ ...ud.iuiCycles[idx], ...body });
    ud.iuiCycles[idx] = { ...ud.iuiCycles[idx], ...body, updatedAt: now };
    if (wasActive && ud.iuiCycles[idx].status !== 'active') {
      ud.iuiCycles[idx].closedAt = ud.iuiCycles[idx].closedAt || getTodayIstDate();
      if (ud.user.activeJourney === 'iui') ud.user.activeJourney = journeyAfterClose(ud, ud.user);
    }
    const iuiCycle = ud.iuiCycles[idx];
    const pregnancyActivated =
      !wasPositive &&
      isPositiveTestResult(iuiCycle.pregnancyTestResult) &&
      startPregnancyFromPositiveTest(
        ud,
        iuiCycle,
        lmpFromPositiveTreatment({ iuiProcedureDate: iuiCycle.iuiProcedureDate, testDate: iuiCycle.pregnancyTestDate }),
        iuiCycle.pregnancyTestDate || null,
        now,
        'iui'
      );
    await saveDb(db);
    return { cycle: { ...iuiCycle, timeline: buildIuiTimeline(iuiCycle) }, pregnancyActivated } as T;
  }

  // Pregnancy
  if (pathname === '/pregnancy' && method === 'GET') {
    const repaired = repairPregnancyStatusesLocal(ud);
    if (giveLogItemsIds(ud) || repaired) await saveDb(db);
    const list = ud.pregnancies.map((p) => ({
      ...p,
      progress: calculatePregnancyProgress(p.lmpDate, p.pregnancyStartDate, p.eddDate),
    }));
    return { activePregnancy: list.find((p) => p.isActive) || null, history: list } as T;
  }
  if (pathname === '/pregnancy' && method === 'POST') {
    const today = getTodayIstDate();
    const lmpDate =
      body.lmpDate ||
      (body.currentWeek !== undefined
        ? calculateLmpFromWeekDay(Number(body.currentWeek), Number(body.currentDay || 0), today)
        : body.eddDate
          ? calculateLmpFromEdd(body.eddDate)
          : null);
    if (!lmpDate) throw new Error('Provide LMP date, current week, or Expected Delivery Date.');
    checkPregnancyDates({ lmpDate, eddDate: body.eddDate || null }, today);
    const conceptionMethod = conceptionMethodFor(ud, body);
    const hadActive = ud.pregnancies.some((p) => p.isActive);
    closeActivePregnanciesLocal(ud, body.previousOutcome === 'delivered' ? 'delivered' : 'ended', now);
    if (hadActive && body.previousOutcome === 'delivered') ud.user.hasChildren = true;
    const preg = {
      id: makeId(),
      isActive: true,
      lmpDate,
      pregnancyStartDate: body.pregnancyStartDate || (body.currentWeek !== undefined || body.eddDate ? today : lmpDate),
      eddDate: body.eddDate || addDays(lmpDate, 280),
      status: 'active',
      motherHealthRecords: [],
      ultrasoundRecords: [],
      milestones: [],
      notes: body.notes || '',
      conceptionMethod,
      createdAt: now,
    };
    ud.pregnancies.unshift(preg);
    ud.user.activeJourney = 'pregnancy';
    ud.user.conceptionMethod = conceptionMethod;
    ud.user.tryingToConceive = false;
    await saveDb(db);
    return { pregnancy: { ...preg, progress: calculatePregnancyProgress(preg.lmpDate, preg.pregnancyStartDate, preg.eddDate) } } as T;
  }
  // One milestone or scan on the Pregnancy page: PUT changes it, DELETE removes it
  const logItemMatch = /^\/pregnancy\/([^/]+)\/(milestones|scans)\/([^/]+)$/.exec(pathname);
  if (logItemMatch && (method === 'PUT' || method === 'DELETE')) {
    const [, pregId, kind, itemId] = logItemMatch;
    const preg = ud.pregnancies.find((p) => p.id === pregId);
    if (!preg) throw new Error('Pregnancy record not found');
    giveLogItemsIds(ud);
    const listKey = kind === 'milestones' ? 'milestones' : 'ultrasoundRecords';
    const list: any[] = preg[listKey] || [];
    const idx = list.findIndex((x) => x.id === itemId);
    if (idx === -1) throw new Error(kind === 'milestones' ? 'Milestone not found' : 'Scan not found');
    if (method === 'DELETE') {
      list.splice(idx, 1);
    } else {
      const fields = kind === 'milestones' ? ['date', 'title', 'notes'] : ['date', 'scanType', 'findings'];
      const next = { ...list[idx] };
      for (const f of fields) if (typeof body[f] === 'string') next[f] = body[f].trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(next.date || ''))) throw new Error('Please pick a valid date.');
      if (!String(kind === 'milestones' ? next.title : next.scanType || '').trim()) {
        throw new Error(kind === 'milestones' ? 'Milestone title is required' : 'Scan type is required');
      }
      list[idx] = next;
    }
    preg[listKey] = list;
    preg.updatedAt = now;
    await saveDb(db);
    return { pregnancy: { ...preg, progress: calculatePregnancyProgress(preg.lmpDate, preg.pregnancyStartDate, preg.eddDate) } } as T;
  }

  if (pathname.startsWith('/pregnancy/') && method === 'PUT') {
    const id = pathname.split('/')[2];
    const idx = ud.pregnancies.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Pregnancy record not found');
    const wasActive = Boolean(ud.pregnancies[idx].isActive);
    // Ending it: outcome 'live_birth' | 'ended' (older callers send isActive false + a status)
    const { outcome, ...rest } = body;
    if (outcome !== undefined && outcome !== 'live_birth' && outcome !== 'ended') throw new Error('Invalid outcome.');
    const patch = outcome
      ? { ...rest, isActive: false, status: outcome === 'live_birth' ? 'delivered' : 'ended', endedAt: rest.endedAt || getTodayIstDate() }
      : rest;
    // New dates for a running pregnancy must make sense (history can keep its old dates)
    const staysActive = patch.isActive !== undefined ? Boolean(patch.isActive) : wasActive;
    if (staysActive && (patch.lmpDate || patch.eddDate)) {
      checkPregnancyDates({ lmpDate: patch.lmpDate || (patch.eddDate ? calculateLmpFromEdd(patch.eddDate) : null), eddDate: patch.eddDate || null });
    }
    // Same as the server: a new LMP without a new due date moves the due date with it
    const eddPatch = patch.lmpDate && !patch.eddDate ? { eddDate: addDays(patch.lmpDate, 280) } : {};
    ud.pregnancies[idx] = { ...ud.pregnancies[idx], ...patch, ...eddPatch, updatedAt: now };
    giveLogItemsIds(ud);
    const preg = ud.pregnancies[idx];
    if (preg.isActive) {
      // Restarted (or still running): active and status always agree
      preg.status = 'active';
      preg.endedAt = null;
      if (!wasActive) {
        closeActivePregnanciesLocal(ud, 'ended', now, preg.id);
        ud.user.activeJourney = 'pregnancy';
      }
    } else if (wasActive) {
      // Ending it (baby born or pregnancy ended) moves the picked journey on as well
      preg.status = preg.status && preg.status !== 'active' ? preg.status : 'ended';
      preg.endedAt = preg.endedAt || getTodayIstDate();
      if (ud.user.activeJourney === 'pregnancy') {
        ud.user.activeJourney = journeyAfterClose(ud, ud.user);
      }
      // Back to period tracking; the method stays as history. A live birth turns the Child tab on.
      ud.user.tryingToConceive = false;
      if (preg.status === 'delivered') ud.user.hasChildren = true;
    }
    await saveDb(db);
    const p = ud.pregnancies[idx];
    return { pregnancy: { ...p, progress: calculatePregnancyProgress(p.lmpDate, p.pregnancyStartDate, p.eddDate) } } as T;
  }

  // Medicines
  if (pathname === '/medicines' && method === 'GET') {
    if (completeEndedMedicines(ud)) await saveDb(db);
    return {
      active: ud.medicines.filter((m) => m.status === 'active'),
      paused: ud.medicines.filter((m) => m.status === 'paused'),
      completedOrDiscontinued: ud.medicines.filter((m) => m.status === 'completed' || m.status === 'discontinued'),
      all: ud.medicines,
    } as T;
  }

  if (pathname === '/medicines' && method === 'POST') {
    const med = buildMedicineLocal(body, now);
    ud.medicines.unshift(med);
    syncMedicineDosesLocal(ud, med.id);
    await saveDb(db);
    return { medicine: med, upcomingDoses: upcomingDosesLocal(ud, med.id) } as T;
  }

  // Several medicines saved together (a scanned prescription): all are checked first and
  // written in one save, so a bad entry never leaves half of the list added
  if (pathname === '/medicines/batch' && method === 'POST') {
    const list: any[] = Array.isArray(body.medicines) ? body.medicines : [];
    if (list.length === 0) throw new Error('No medicines to save');
    const meds = list.map((b) => buildMedicineLocal(b, now));
    for (const med of meds) {
      ud.medicines.unshift(med);
      syncMedicineDosesLocal(ud, med.id);
    }
    await saveDb(db);
    return { medicines: meds.map((med) => ({ medicine: med, upcomingDoses: upcomingDosesLocal(ud, med.id) })) } as T;
  }

  // Next pending doses of every active medicine, so the phone can re-arm all their reminders
  // Phone reminders for appointments, vaccines and beta-hCG tests in the next 60 days
  if (pathname === '/reminders/upcoming' && method === 'GET') {
    const today = getTodayIstDate();
    const until = addDays(today, 60);
    const inRange = (d?: string | null) => typeof d === 'string' && d >= today && d <= until;
    const childNames = new Map(ud.children.map((c) => [c.id, c.name]));
    // Hidden modules get no phone reminders; turning one on re-arms them (careReminders rebuilds
    // after every write, the profile update included)
    const profile = phaseProfileLocal(ud);
    const showVaccines = isModuleVisible(profile, 'children');
    const showIvf = isModuleVisible(profile, 'ivf');
    const showIui = isModuleVisible(profile, 'iui');
    return {
      appointments: ud.appointments
        // A child's visit needs the Child module, like its vaccines
        .filter((a) => a.status === 'scheduled' && inRange(a.appointmentDate) && (showVaccines || !a.childId))
        .map((a) => ({
          id: a.id,
          date: a.appointmentDate,
          time: a.appointmentTime || null,
          doctorName: a.doctorName || '',
          appointmentType: a.appointmentType || '',
        })),
      vaccines: ud.vaccineRecords
        .filter((v) => showVaccines && !v.actualDate && inRange(v.reminderDate || v.recommendedDate))
        .map((v) => ({
          id: v.id,
          childId: v.childId,
          childName: childNames.get(v.childId) || '',
          vaccineName: v.vaccineName,
          date: v.reminderDate || v.recommendedDate,
        })),
      // IVF Beta-hCG and IUI pregnancy test (IUI keeps its date as pregnancyTestDate), only
      // while the cycle is open and no result has been entered yet
      betaHcg: [
        ...(showIvf ? ud.ivfCycles : []).map((c: any) => ({ c, date: c.betaHcgDate, result: c.betaHcgResult })),
        ...(showIui ? ud.iuiCycles : []).map((c: any) => ({ c, date: c.pregnancyTestDate, result: c.pregnancyTestResult })),
      ]
        .filter(({ c, date, result }) => c.status !== 'completed' && c.status !== 'cancelled' && !String(result || '').trim() && inRange(date))
        .map(({ c, date }) => ({ id: c.id, date })),
    } as T;
  }

  if (pathname === '/medicines/upcoming-doses' && method === 'GET') {
    const items = ud.medicines
      .filter((m) => m.status === 'active')
      .map((m) => ({ medicine: m, upcomingDoses: upcomingDosesLocal(ud, m.id) }));
    return { items } as T;
  }

  if (pathname === '/medicines/doses/today' && method === 'GET') {
    const targetDate = query.get('date') || getTodayIstDate();
    const medMap = new Map(ud.medicines.map((m) => [m.id, m]));
    const doses = ud.medicineDoses
      .filter((d) => {
        if (d.scheduledDate !== targetDate) return false;
        const m = medMap.get(d.medicineId);
        if (!m) return false;
        return m.status === 'active' || d.status === 'taken' || d.status === 'skipped' || d.status === 'missed';
      })
      .sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime))
      .map((d) => formatDose(d, medMap.get(d.medicineId)));
    return { date: targetDate, doses } as T;
  }

  if (pathname === '/medicines/history' && method === 'GET') {
    const medMap = new Map(ud.medicines.map((m) => [m.id, m]));
    const all = ud.medicineDoses
      .filter((d) => medMap.has(d.medicineId) && ['taken', 'skipped', 'missed'].includes(d.status))
      .sort((a, b) => `${b.scheduledDate}${b.scheduledTime}`.localeCompare(`${a.scheduledDate}${a.scheduledTime}`));
    // Newest first, a page at a time (the list asks for more with ?offset=)
    const limit = Math.min(500, Math.max(10, Number(query.get('limit')) || 100));
    const offset = Math.max(0, Number(query.get('offset')) || 0);
    const history = all.slice(offset, offset + limit).map((d) => formatDose(d, medMap.get(d.medicineId)));
    return { history, total: all.length, offset } as T;
  }

  if (pathname.startsWith('/medicines/doses/') && pathname.endsWith('/action') && method === 'POST') {
    const doseId = pathname.split('/')[3];
    const dose = ud.medicineDoses.find((d) => d.id === doseId);
    if (!dose) throw new Error('Medicine dose not found');
    const med = ud.medicines.find((m) => m.id === dose.medicineId);
    const skippedIds: string[] = [];

    if (body.action === 'snooze') {
      dose.status = 'snoozed';
      dose.snoozeUntil = new Date(Date.now() + Number(body.snoozeMinutes || 15) * 60_000).toISOString();
    } else {
      dose.status = body.action === 'skip' ? 'skipped' : body.action;
      dose.snoozeUntil = null;
      if (dose.status === 'skipped') skippedIds.push(dose.id);
    }
    if (typeof body.notes === 'string') {
      dose.notes = body.notes;
    }
    dose.actionAt = now;
    // Taken late: the time she says she took it (not before the dose was due, never in the future)
    if (dose.status === 'taken' && typeof body.takenAt === 'string') {
      const at = Date.parse(body.takenAt);
      const due = Date.parse(`${dose.scheduledDate}T${dose.scheduledTime}:00+05:30`);
      if (Number.isFinite(at) && at <= Date.now() && (!Number.isFinite(due) || at >= due)) dose.actionAt = new Date(at).toISOString();
    }

    if (dose.status === 'skipped' && body.skipScope && body.skipScope !== 'single') {
      const doseDate = dose.scheduledDate;
      const doseTime = dose.scheduledTime;
      const endDate = body.skipScope === 'today' ? doseDate : body.skipUntilDate || doseDate;
      // Custom time: "until 18:00" on the end date skips the doses before 18:00 that day (no time: the whole day)
      const endTime =
        body.skipScope === 'until_date' && /^\d{2}:\d{2}$/.test(String(body.skipUntilTime || '')) ? String(body.skipUntilTime) : '';
      const beforeEnd = (date: string, time: string) => date < endDate || (date === endDate && (!endTime || time < endTime));
      if (endDate >= doseDate) {
        for (const extra of ud.medicineDoses) {
          if (extra.id === dose.id || extra.medicineId !== dose.medicineId) continue;
          if (!['pending', 'snoozed'].includes(extra.status)) continue;
          const inRange =
            ((extra.scheduledDate === doseDate && extra.scheduledTime >= doseTime) || extra.scheduledDate > doseDate) &&
            beforeEnd(extra.scheduledDate, extra.scheduledTime);
          if (inRange) {
            extra.status = 'skipped';
            extra.snoozeUntil = null;
            extra.actionAt = now;
            if (typeof body.notes === 'string') extra.notes = body.notes;
            skippedIds.push(extra.id);
          }
        }
        // Doses past the generated horizon do not exist yet: remember the window for them
        // (whole days only: with a time, the end date itself is partly skipped, so the day before)
        const lastWholeDay = endTime ? addDays(endDate, -1) : endDate;
        if (body.skipScope === 'until_date' && lastWholeDay > doseDate && med && lastWholeDay > (med.skipUntilDate || '')) {
          med.skipUntilDate = lastWholeDay;
        }
      }
    }

    // The in-app reminder cards for these doses are settled too, wherever the action came from
    // (the app, or Taken / Skip on the phone notification)
    if (dose.status !== 'snoozed') {
      const settled = new Set([dose.id, ...skippedIds]);
      for (const n of ud.notifications) {
        if (n.category === 'medicine' && n.meta?.doseId && settled.has(n.meta.doseId)) {
          n.status = 'read';
          n.meta = { ...n.meta, resolvedAction: dose.status };
        }
      }
    }

    await saveDb(db);
    return {
      dose: formatDose(dose, med),
      ...(skippedIds.length > 0 ? { skippedIds } : {}),
      ...(body.action === 'missed' || body.action === 'skip' ? { safetyGuidance: MISSED_DOSE_SAFETY_MESSAGE } : {}),
    } as T;
  }

  if (pathname.startsWith('/medicines/') && method === 'PUT') {
    const id = pathname.split('/')[2];
    const idx = ud.medicines.findIndex((m) => m.id === id);
    if (idx === -1) throw new Error('Medicine not found');
    const next = { ...ud.medicines[idx], ...body, updatedAt: now };
    if (MEDICINE_CHECKED_KEYS.some((k) => k in body)) checkMedicineEntry(next);
    next.displayForm = next.form === 'Other' && next.customForm ? next.customForm : next.form;
    next.foodInstructionLabel = formatFoodInstructionLabel(next.foodInstruction);
    ud.medicines[idx] = next;
    syncMedicineDosesLocal(ud, id);
    await saveDb(db);
    return { medicine: next, upcomingDoses: upcomingDosesLocal(ud, id) } as T;
  }

  if (pathname.startsWith('/medicines/') && pathname.endsWith('/pause') && method === 'POST') {
    const id = pathname.split('/')[2];
    const med = ud.medicines.find((m) => m.id === id);
    if (!med) throw new Error('Medicine not found');
    med.status = 'paused';
    med.statusReason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    syncMedicineDosesLocal(ud, id);
    await saveDb(db);
    return { medicine: med } as T;
  }

  if (pathname.startsWith('/medicines/') && pathname.endsWith('/resume') && method === 'POST') {
    const id = pathname.split('/')[2];
    const med = ud.medicines.find((m) => m.id === id);
    if (!med) throw new Error('Medicine not found');
    med.status = 'active';
    med.statusReason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    syncMedicineDosesLocal(ud, id);
    await saveDb(db);
    return { medicine: med, upcomingDoses: upcomingDosesLocal(ud, id) } as T;
  }

  if (pathname.startsWith('/medicines/') && method === 'DELETE') {
    const id = pathname.split('/')[2];
    ud.medicines = ud.medicines.filter((m) => m.id !== id);
    ud.medicineDoses = ud.medicineDoses.filter((d) => d.medicineId !== id);
    ud.notifications = ud.notifications.filter((n) => !(n.ref_id === id && n.category === 'medicine'));
    await saveDb(db);
    return { ok: true, cancelledNotifications: true } as T;
  }

  // Family
  if (pathname === '/family' && method === 'GET') {
    return {
      caregivers: ud.familyLinks.filter((l) => l.status !== 'revoked'),
      monitoringPatients: [],
      alerts: ud.familyAlerts,
      careProfiles: ud.familyCareProfiles || [],
    } as T;
  }
  if (pathname === '/family/profiles' && method === 'POST') {
    const list = (ud.familyCareProfiles ??= []);
    const masked = body.mobile ? maskMobile(normalizeMobile(String(body.mobile))) : '';
    const profile = {
      id: makeId(),
      name: String(body.name || '').trim(),
      relationship: String(body.relationship || '').trim(),
      mobileMasked: masked,
      createdAt: now,
    };
    list.unshift(profile);
    await saveDb(db);
    return { profile } as T;
  }
  if (pathname.startsWith('/family/profiles/') && method === 'DELETE') {
    const id = pathname.split('/')[3];
    ud.familyCareProfiles = (ud.familyCareProfiles || []).filter((p) => p.id !== id);
    await saveDb(db);
    return { ok: true } as T;
  }
  if (pathname === '/family/invite' && method === 'POST') {
    if (!body.patientPermissionGranted) {
      throw new Error('Explicit patient permission is required before sharing medicine alerts.');
    }
    const norm = normalizeMobile(String(body.familyMobile || ''));
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const link = {
      id: makeId(),
      familyName: body.familyName,
      relationship: body.relationship,
      familyMobileMasked: maskMobile(norm),
      status: 'pending',
      patientPermissionGranted: true,
      permissions: body.permissions || {},
      createdAt: now,
    };
    ud.familyLinks.unshift(link);
    await saveDb(db);
    return { id: link.id, inviteCode: code, familyMobileMasked: link.familyMobileMasked, status: 'pending' } as T;
  }
  if (pathname.startsWith('/family/') && method === 'DELETE') {
    const id = pathname.split('/')[2];
    const l = ud.familyLinks.find((x) => x.id === id);
    if (l) l.status = 'revoked';
    await saveDb(db);
    return { ok: true, status: 'revoked' } as T;
  }

  // Children & Vaccines & Growth
  if (pathname === '/children' && method === 'GET') {
    return { children: ud.children } as T;
  }
  if (pathname === '/children' && method === 'POST') {
    const childName = checkChildProfile(body) as string;
    const child = {
      id: makeId(),
      name: childName,
      dob: body.dob,
      gender: body.gender || '',
      birthWeightKg: body.birthWeightKg ?? null,
      birthHeightCm: body.birthHeightCm ?? null,
      bloodGroup: body.bloodGroup || '',
      pediatricianName: body.pediatricianName || '',
      hospitalName: body.hospitalName || '',
      medicalHistory: body.medicalHistory || '',
      isJeEndemicDistrict: Boolean(body.isJeEndemicDistrict),
      avatarUrl: body.avatarUrl || '',
      createdAt: now,
    };
    ud.children.unshift(child);
    for (const tpl of MOHFW_MAHARASHTRA_NIS_SCHEDULE) {
      if (tpl.maharashtraEndemicOnly && !child.isJeEndemicDistrict) continue;
      const dueDate = computeDueDateFromDob(child.dob, tpl);
      ud.vaccineRecords.push({
        id: makeId(),
        childId: child.id,
        sourceType: 'government',
        govVaccineId: tpl.govVaccineId,
        vaccineName: tpl.vaccineName,
        brandName: '',
        doseNumber: tpl.doseNumber,
        recommendedAgeLabel: tpl.recommendedAgeLabel,
        recommendedDate: dueDate,
        reminderDate: dueDate,
        actualDate: null,
        hospitalOrClinic: '',
        doctorName: '',
        notes: tpl.notes,
      });
    }
    if (child.birthWeightKg || child.birthHeightCm) {
      ud.growthRecords.push({
        id: makeId(),
        childId: child.id,
        recordedDate: child.dob,
        weightKg: child.birthWeightKg,
        heightCm: child.birthHeightCm,
        milestones: ['Birth measurements'],
        notes: 'Recorded at birth',
      });
    }
    // A child turns the Child tab on; her stage (periods, trying, pregnant) stays as it is
    ud.user.hasChildren = true;
    await saveDb(db);
    return { child } as T;
  }
  if (pathname.startsWith('/children/') && pathname.split('/').length === 3 && method === 'PUT') {
    const childId = pathname.split('/')[2];
    const idx = ud.children.findIndex((c) => c.id === childId);
    if (idx === -1) throw new Error('Child not found');
    const prevDob = ud.children[idx].dob;
    const prevJe = Boolean(ud.children[idx].isJeEndemicDistrict);
    const prevName = ud.children[idx].name;
    const newName = checkChildProfile(body, { partial: true });
    ud.children[idx] = { ...ud.children[idx], ...body, ...(newName !== undefined ? { name: newName } : {}), updatedAt: now };
    // Renamed: her medicines show the new name (it is copied onto each medicine)
    if (newName !== undefined && newName !== prevName) {
      for (const m of ud.medicines) {
        if (m.forMemberType === 'child' && m.forMemberId === childId) m.forMemberName = newName;
      }
    }
    // JE on: add any JE doses missing (also repairs children saved with JE on before the sync
    // existed, who stayed at 34). JE switched off: drop the ones not given yet. Same as the server.
    const nextJe = Boolean(ud.children[idx].isJeEndemicDistrict);
    if (nextJe || prevJe) syncJeVaccinesLocal(ud, ud.children[idx], nextJe);
    if (body.dob && body.dob !== prevDob) {
      for (const v of ud.vaccineRecords) {
        if (v.childId === childId && v.sourceType === 'government' && !v.actualDate) {
          const tpl = MOHFW_MAHARASHTRA_NIS_SCHEDULE.find((t) => t.govVaccineId === v.govVaccineId);
          if (tpl) {
            const nd = computeDueDateFromDob(body.dob, tpl);
            v.recommendedDate = nd;
            v.reminderDate = nd;
          }
        }
      }
    }
    await saveDb(db);
    return { child: ud.children[idx] } as T;
  }

  // A child added by mistake: its vaccines, growth readings and reminders go with it. Its medicines
  // and their dose history stay (health records are never dropped silently): they keep the
  // child's name and lose only the link. Appointments for the child stay, without the child.
  if (pathname.startsWith('/children/') && pathname.split('/').length === 3 && method === 'DELETE') {
    const childId = pathname.split('/')[2];
    const child = ud.children.find((c) => c.id === childId);
    if (!child) throw new Error('Child not found');
    ud.children = ud.children.filter((c) => c.id !== childId);
    ud.vaccineRecords = ud.vaccineRecords.filter((v) => v.childId !== childId);
    ud.growthRecords = ud.growthRecords.filter((g) => g.childId !== childId);
    for (const m of ud.medicines) {
      if (m.forMemberType === 'child' && m.forMemberId === childId) {
        m.forMemberId = '';
        m.forMemberName = m.forMemberName || child.name;
        m.updatedAt = now;
      }
    }
    for (const a of ud.appointments) if (a.childId === childId) a.childId = null;
    tidyNotificationsLocal(ud);
    if (ud.user.activeJourney === 'child_care' && ud.children.length === 0) ud.user.activeJourney = journeyAfterClose(ud, ud.user);
    await saveDb(db);
    return { ok: true } as T;
  }

  if (pathname.endsWith('/vaccines') && method === 'GET') {
    const childId = pathname.split('/')[2];
    // Repair: a child with JE on but no JE doses (saved by an older build) gets them now
    const jeChild = ud.children.find((c) => c.id === childId);
    if (jeChild?.isJeEndemicDistrict && syncJeVaccinesLocal(ud, jeChild, true)) await saveDb(db);
    const list = ud.vaccineRecords
      .filter((v) => v.childId === childId)
      .map(formatVaccine)
      .sort((a, b) => a.recommendedDate.localeCompare(b.recommendedDate));
    return {
      governmentMetadata: GOVERNMENT_SCHEDULE_METADATA,
      governmentSchedule: list.filter((v) => v.sourceType === 'government'),
      customVaccines: list.filter((v) => v.sourceType === 'custom'),
    } as T;
  }

  if (pathname.endsWith('/vaccines/custom') && method === 'POST') {
    const childId = pathname.split('/')[2];
    checkVaccineReminder(body.recommendedDate, body.reminderDate);
    const vax = {
      id: makeId(),
      childId,
      sourceType: 'custom',
      govVaccineId: null,
      vaccineName: body.vaccineName,
      brandName: body.brandName || '',
      doseNumber: body.doseNumber || 'Dose 1',
      recommendedAgeLabel: body.recommendedAgeLabel || '',
      recommendedDate: body.recommendedDate,
      reminderDate: body.reminderDate || body.recommendedDate,
      actualDate: null,
      hospitalOrClinic: body.hospitalOrClinic || '',
      doctorName: body.doctorName || '',
      notes: body.notes || '',
    };
    ud.vaccineRecords.push(vax);
    await saveDb(db);
    return { vaccine: formatVaccine(vax) } as T;
  }

  // Marked done by mistake: back to not done
  if (pathname.includes('/vaccines/') && pathname.endsWith('/uncomplete') && method === 'POST') {
    const vaxId = pathname.split('/')[4];
    const vax = ud.vaccineRecords.find((v) => v.id === vaxId && v.childId === pathname.split('/')[2]);
    if (!vax) throw new Error('Vaccine not found');
    vax.actualDate = null;
    await saveDb(db);
    return { vaccine: formatVaccine(vax) } as T;
  }

  if (pathname.includes('/vaccines/') && pathname.endsWith('/complete') && method === 'POST') {
    const vaxId = pathname.split('/')[4];
    const vax = ud.vaccineRecords.find((v) => v.id === vaxId);
    if (!vax) throw new Error('Vaccine not found');
    // Given on a real day: not in the future, not before the child was born
    vax.actualDate = checkPastDate(body.actualDate, ud.children.find((c) => c.id === vax.childId)?.dob);
    if (body.hospitalOrClinic !== undefined) vax.hospitalOrClinic = body.hospitalOrClinic;
    if (body.doctorName !== undefined) vax.doctorName = body.doctorName;
    await saveDb(db);
    return { vaccine: formatVaccine(vax) } as T;
  }

  if (pathname.includes('/vaccines/') && pathname.split('/').length === 5) {
    const vaxId = pathname.split('/')[4];
    const idx = ud.vaccineRecords.findIndex((v) => v.id === vaxId);
    if (idx === -1) throw new Error('Vaccine not found');
    if (ud.vaccineRecords[idx].sourceType === 'government') {
      throw new Error('Government schedule vaccines cannot be modified or deleted.');
    }
    if (method === 'PUT') {
      const nextVax = { ...ud.vaccineRecords[idx], ...body };
      checkVaccineReminder(nextVax.recommendedDate, nextVax.reminderDate);
      ud.vaccineRecords[idx] = nextVax;
      await saveDb(db);
      return { vaccine: formatVaccine(ud.vaccineRecords[idx]) } as T;
    }
    if (method === 'DELETE') {
      ud.vaccineRecords.splice(idx, 1);
      await saveDb(db);
      return { ok: true } as T;
    }
  }

  if (pathname.endsWith('/growth') && method === 'GET') {
    const childId = pathname.split('/')[2];
    const child = ud.children.find((c) => c.id === childId);
    const records = ud.growthRecords
      .filter((r) => r.childId === childId)
      .sort((a, b) => a.recordedDate.localeCompare(b.recordedDate));
    return {
      child,
      records,
      whoReference: WHO_GROWTH_REFERENCE,
      developmentalMilestonesInfo: DEVELOPMENTAL_MILESTONES_INFO,
      informationalDisclaimer:
        'WHO Child Growth Standards and Indian pediatric growth references are provided strictly as informational tracking tools and are NOT medical diagnoses.',
    } as T;
  }
  if (pathname.endsWith('/growth') && method === 'POST') {
    const childId = pathname.split('/')[2];
    const child = ud.children.find((c) => c.id === childId);
    if (!child) throw new Error('Child not found');
    const reading = checkGrowthReading(body);
    const rec = {
      id: makeId(),
      childId,
      recordedDate: checkPastDate(body.recordedDate, child.dob),
      ...reading,
      milestones: body.milestones || [],
      notes: body.notes || '',
    };
    ud.growthRecords.push(rec);
    await saveDb(db);
    return { id: rec.id } as T;
  }
  // One growth reading: PUT corrects it (same checks as a new one), DELETE removes it
  const growthMatch = /^\/children\/([^/]+)\/growth\/([^/]+)$/.exec(pathname);
  if (growthMatch && (method === 'PUT' || method === 'DELETE')) {
    const [, childId, recId] = growthMatch;
    const idx = ud.growthRecords.findIndex((r) => r.id === recId && r.childId === childId);
    if (idx === -1) throw new Error('Growth record not found');
    if (method === 'DELETE') {
      ud.growthRecords.splice(idx, 1);
      await saveDb(db);
      return { ok: true } as T;
    }
    const child = ud.children.find((c) => c.id === childId);
    const merged = { ...ud.growthRecords[idx], ...body };
    const reading = checkGrowthReading(merged);
    ud.growthRecords[idx] = {
      ...merged,
      ...reading,
      id: recId,
      childId,
      recordedDate: checkPastDate(merged.recordedDate, child?.dob),
      updatedAt: now,
    };
    await saveDb(db);
    return { record: ud.growthRecords[idx] } as T;
  }

  // Appointments
  if (pathname === '/appointments' && method === 'GET') {
    const sorted = [...ud.appointments].sort((a, b) =>
      `${a.appointmentDate}${a.appointmentTime}`.localeCompare(`${b.appointmentDate}${b.appointmentTime}`)
    );
    return { appointments: sorted } as T;
  }
  if (pathname === '/appointments' && method === 'POST') {
    const appt = {
      id: makeId(),
      childId: body.childId ?? null,
      appointmentType: body.appointmentType,
      doctorName: body.doctorName,
      clinicOrHospital: body.clinicOrHospital || '',
      appointmentDate: body.appointmentDate,
      appointmentTime: body.appointmentTime,
      purpose: body.purpose || '',
      notes: body.notes || '',
      reminderOffsets: body.reminderOffsets || [5, 4, 3, 0],
      status: 'scheduled',
      createdAt: now,
    };
    ud.appointments.push(appt);
    await saveDb(db);
    return { appointment: appt } as T;
  }
  if (pathname.startsWith('/appointments/') && method === 'PUT') {
    const id = pathname.split('/')[2];
    const idx = ud.appointments.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error('Appointment not found');
    ud.appointments[idx] = { ...ud.appointments[idx], ...body };
    await saveDb(db);
    return { appointment: ud.appointments[idx] } as T;
  }
  if (pathname.startsWith('/appointments/') && method === 'DELETE') {
    const id = pathname.split('/')[2];
    ud.appointments = ud.appointments.filter((a) => a.id !== id);
    ud.notifications = ud.notifications.filter((n) => !(n.ref_id === id && n.category === 'appointment'));
    await saveDb(db);
    return { ok: true } as T;
  }

  // Notifications & Dashboard
  if (pathname === '/notifications' && method === 'GET') {
    tidyNotificationsLocal(ud);
    // Nothing is deleted when a module is hidden: its cards are only left out of the list
    const profile = phaseProfileLocal(ud);
    const childApptIds = new Set(ud.appointments.filter((a) => a.childId).map((a) => String(a.id)));
    return { notifications: ud.notifications.filter((n) => isNotificationVisible(n, profile, childApptIds)) } as T;
  }
  if (pathname.startsWith('/notifications/') && pathname.endsWith('/read') && method === 'POST') {
    const id = pathname.split('/')[2];
    const n = ud.notifications.find((x) => x.id === id);
    if (n) n.status = 'read';
    await saveDb(db);
    return { ok: true } as T;
  }
  if (pathname === '/notifications/tick' && method === 'POST') {
    const summary = runNotificationTickLocal(ud, await getNotificationPrefs(), body.nowDate, body.nowTime);
    await saveDb(db);
    return { summary } as T;
  }

  if (pathname === '/active-mode' && method === 'GET') {
    const activeMode = deriveActiveMode(ud, ud.user.activeJourney);
    const preg = ud.pregnancies.find((p) => p.isActive);
    return {
      activeMode,
      activeJourney: modeToJourney(activeMode, ud.user.activeJourney),
      storedJourney: ud.user.activeJourney || 'planning',
      pregnancyWeek: preg ? calculatePregnancyProgress(preg.lmpDate, preg.pregnancyStartDate, preg.eddDate).gestationalWeek : null,
      profile: phaseProfileLocal(ud),
    } as T;
  }

  if (pathname === '/dashboard' && method === 'GET') {
    const today = getTodayIstDate();
    const next14 = addDays(today, 14);
    runNotificationTickLocal(ud, await getNotificationPrefs(), today, getNowIstTime());
    await saveDb(db);

    const activeMedsMap = new Map(ud.medicines.filter((m) => m.status === 'active').map((m) => [m.id, m]));
    const todaysMedicines = ud.medicineDoses
      .filter((d) => d.scheduledDate === today && activeMedsMap.has(d.medicineId))
      .sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime))
      .map((d) => formatDose(d, activeMedsMap.get(d.medicineId)));

    const pendingMedicineDoses = todaysMedicines.filter((d) => d.status === 'pending' || d.status === 'snoozed');
    // Every missed dose of an active medicine, newest first (the card previews the first)
    const missedMedicineDoses = ud.medicineDoses
      .filter((d) => d.status === 'missed' && activeMedsMap.has(d.medicineId))
      .sort((a, b) => `${b.scheduledDate}${b.scheduledTime}`.localeCompare(`${a.scheduledDate}${a.scheduledTime}`))
      .map((d) => formatDose(d, activeMedsMap.get(d.medicineId)));

    const upcomingAppointments = ud.appointments
      .filter((a) => a.status === 'scheduled' && a.appointmentDate >= today)
      .sort((a, b) => `${a.appointmentDate}${a.appointmentTime}`.localeCompare(`${b.appointmentDate}${b.appointmentTime}`))
      .slice(0, 5);

    const childNames = new Map(ud.children.map((c) => [c.id, c.name]));
    const upcomingVaccinations = ud.vaccineRecords
      .filter((v) => !v.actualDate)
      .map((v) => ({
        ...formatVaccine(v),
        childName: childNames.get(v.childId) || 'Child',
      }))
      .filter((v) => v.recommendedDate <= next14 || v.status === 'missed' || v.status === 'due')
      // Most urgent first: the longest overdue, then due, then the next ones coming up (all children)
      .sort((a, b) => a.recommendedDate.localeCompare(b.recommendedDate) || String(a.childName).localeCompare(String(b.childName)));
    const vaccinesDueCount = upcomingVaccinations.filter((v) => v.status === 'due' || v.status === 'missed').length;

    const activePreg = ud.pregnancies.find((p) => p.isActive);
    const pregnancySummary = activePreg
      ? calculatePregnancyProgress(activePreg.lmpDate, activePreg.pregnancyStartDate, activePreg.eddDate, today)
      : null;

    // One active mode from the records decides what Home shows (see state/activeMode.ts)
    const activeMode = deriveActiveMode(ud, ud.user.activeJourney);
    const activeJourney = modeToJourney(activeMode, ud.user.activeJourney);
    const ivfSummary =
      activeMode === 'ivf' || activeMode === 'transfer'
        ? ud.ivfCycles.find((c) => c.status === 'active') || null
        : null;
    const iuiSummary = activeMode === 'iui' ? ud.iuiCycles.find((c) => c.status === 'active') || null : null;
    const fertilitySummary =
      activeMode === 'period' && !pregnancySummary && ud.fertilityProfile?.lmpDate
        ? calculateFertilityEstimates(
            ud.fertilityProfile.lmpDate,
            ud.fertilityProfile.avgCycleLength,
            ud.fertilityProfile.irregularCycles
          )
        : null;

    let childSummary = null;
    if (activeJourney === 'child_care') {
      const primaryChild = ud.children[0] || null;
      const nextVax = upcomingVaccinations[0] || null;
      childSummary = {
        childrenCount: ud.children.length,
        childName: primaryChild ? primaryChild.name : null,
        childDob: primaryChild ? primaryChild.dob : null,
        dueVaxCount: upcomingVaccinations.length,
        nextVaccineName: nextVax ? nextVax.vaccineName : null,
        nextVaccineDate: nextVax ? nextVax.recommendedDate : null,
      };
    }

    return {
      date: today,
      activeMode,
      activeJourney,
      storedJourney: ud.user.activeJourney || 'planning',
      todaysMedicines,
      pendingMedicineDoses,
      missedMedicineDoses,
      missedDosesCount: missedMedicineDoses.length,
      upcomingAppointments,
      upcomingVaccinations,
      vaccinesDueCount,
      pregnancySummary,
      ivfSummary: ivfSummary
        ? {
            ...ivfSummary,
            clinic_name: ivfSummary.clinicName,
            start_date: ivfSummary.startDate,
            embryo_transfer_date: ivfSummary.embryoTransferDate,
            embryo_age: ivfSummary.embryoAge,
            beta_hcg_date: ivfSummary.betaHcgDate,
          }
        : null,
      iuiSummary: iuiSummary
        ? {
            ...iuiSummary,
            start_date: iuiSummary.startDate,
            iui_procedure_date: iuiSummary.iuiProcedureDate,
          }
        : null,
      fertilitySummary,
      childSummary,
      unreadNotificationsCount: ud.notifications.filter((n) => n.status !== 'read').length,
    } as T;
  }

  // Global Mother Health Records
  if (pathname === '/health-records' && method === 'GET') {
    const records = [...(ud.motherHealthRecords || [])].sort((a, b) =>
      `${b.date || ''}${b.createdAt || ''}`.localeCompare(`${a.date || ''}${a.createdAt || ''}`)
    );
    return { records } as T;
  }
  if (pathname === '/health-records' && method === 'POST') {
    const list = (ud.motherHealthRecords ??= []);
    const values = checkVitals(body);
    const record = {
      id: makeId(),
      pregnancyId: body.pregnancyId ?? null,
      date: body.date ? checkPastDate(body.date) : getTodayIstDate(),
      ...values,
      createdAt: now,
      updatedAt: now,
    };
    list.unshift(record);
    await saveDb(db);
    return { record } as T;
  }
  if (pathname.startsWith('/health-records/') && method === 'PUT') {
    const id = pathname.split('/')[2];
    const list = (ud.motherHealthRecords ??= []);
    const idx = list.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error('Health record not found');
    const merged = { ...list[idx], ...body };
    list[idx] = { ...merged, ...checkVitals(merged), date: merged.date ? checkPastDate(merged.date) : getTodayIstDate(), updatedAt: now };
    await saveDb(db);
    return { record: list[idx] } as T;
  }
  if (pathname.startsWith('/health-records/') && method === 'DELETE') {
    const id = pathname.split('/')[2];
    ud.motherHealthRecords = (ud.motherHealthRecords || []).filter((r) => r.id !== id);
    await saveDb(db);
    return { ok: true } as T;
  }

  // Daily log: sleep, water and baby kicks, one row per date
  if (pathname === '/daily-logs' && method === 'GET') {
    const days = Math.max(1, Math.min(366, Number(query.get('days')) || 90));
    const from = addDays(getTodayIstDate(), -(days - 1));
    const logs = (ud.dailyLogs || []).filter((l) => l.date >= from).sort((a, b) => a.date.localeCompare(b.date));
    return { logs } as T;
  }
  if (pathname.startsWith('/daily-logs/') && method === 'GET') {
    const date = pathname.split('/')[2];
    return { log: (ud.dailyLogs || []).find((l) => l.date === date) ?? null } as T;
  }
  if (pathname.startsWith('/daily-logs/') && method === 'PUT') {
    const date = pathname.split('/')[2];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Invalid date');
    const list = (ud.dailyLogs ??= []);
    // Out-of-range values are refused, never capped: what she confirmed is what is saved
    const values: Record<string, number | null> = {};
    for (const k of ['sleepHours', 'waterGlasses', 'kickCount'] as const) {
      if (k in body) values[k] = checkDailyLogValue(k, body[k]);
    }
    const pregnancyTest = 'pregnancyTest' in body ? checkPregnancyTestValue(body.pregnancyTest) : undefined;
    let row = list.find((l) => l.date === date);
    if (!row) {
      row = { id: makeId(), date, createdAt: now };
      list.push(row);
    }
    Object.assign(row, values);
    if (pregnancyTest !== undefined) row.pregnancyTest = pregnancyTest;
    row.updatedAt = now;
    await saveDb(db);
    return { log: row } as T;
  }

  // Alphi's Undo for a delete from chat: a copy of the rows is taken before the delete and put
  // back as they were (same ids, so reminders and history line up again).
  if (pathname === '/alphi/snapshot' && method === 'POST') {
    const id = String(body?.id || '');
    if (body?.kind === 'medicine') {
      return {
        rows: {
          medicines: ud.medicines.filter((m) => m.id === id),
          medicineDoses: ud.medicineDoses.filter((d) => d.medicineId === id),
          notifications: ud.notifications.filter((n) => n.ref_id === id && n.category === 'medicine'),
        },
      } as T;
    }
    if (body?.kind === 'note') return { rows: { careNotes: (ud.careNotes || []).filter((n) => n.id === id) } } as T;
    if (body?.kind === 'appointment') {
      return {
        rows: {
          appointments: ud.appointments.filter((a) => a.id === id),
          notifications: ud.notifications.filter((n) => n.ref_id === id && n.category === 'appointment'),
        },
      } as T;
    }
    throw new Error('Nothing to copy');
  }
  if (pathname === '/alphi/restore' && method === 'POST') {
    const rows = (body?.rows || {}) as Record<string, any[]>;
    const putBack = (key: 'medicines' | 'medicineDoses' | 'notifications' | 'careNotes' | 'appointments') => {
      const add = Array.isArray(rows[key]) ? rows[key] : [];
      if (!add.length) return;
      const list = ((ud as any)[key] ??= []) as any[];
      const have = new Set(list.map((x) => x.id));
      list.unshift(...add.filter((x) => x && !have.has(x.id)));
    };
    putBack('medicines');
    putBack('medicineDoses');
    putBack('notifications');
    putBack('careNotes');
    putBack('appointments');
    await saveDb(db);
    const med = Array.isArray(rows.medicines) ? rows.medicines[0] : null;
    return { ok: true, medicine: med ?? null, upcomingDoses: med ? upcomingDosesLocal(ud, med.id) : [] } as T;
  }

  // Categorized Care Notes
  if (pathname === '/notes' && method === 'GET') {
    const cat = query.get('category');
    const list = (ud.careNotes || [])
      .filter((n) => !cat || n.category === cat)
      .sort((a, b) => `${b.date || ''}${b.createdAt || ''}`.localeCompare(`${a.date || ''}${a.createdAt || ''}`));
    return { notes: list } as T;
  }
  if (pathname === '/notes' && method === 'POST') {
    const list = (ud.careNotes ??= []);
    const note = {
      id: makeId(),
      category: body.category || 'general',
      date: body.date || getTodayIstDate(),
      moodTag: String(body.moodTag || '').trim(),
      appointmentId: body.appointmentId ?? null,
      title: String(body.title || '').trim(),
      content: String(body.content || '').trim(),
      photoUri: String(body.photoUri || ''),
      createdAt: now,
      updatedAt: now,
    };
    list.unshift(note);
    await saveDb(db);
    return { note } as T;
  }
  if (pathname.startsWith('/notes/') && method === 'PUT') {
    const id = pathname.split('/')[2];
    const list = (ud.careNotes ??= []);
    const idx = list.findIndex((n) => n.id === id);
    if (idx === -1) throw new Error('Note not found');
    list[idx] = { ...list[idx], ...body, updatedAt: now };
    await saveDb(db);
    return { note: list[idx] } as T;
  }
  if (pathname.startsWith('/notes/') && method === 'DELETE') {
    const id = pathname.split('/')[2];
    ud.careNotes = (ud.careNotes || []).filter((n) => n.id !== id);
    await saveDb(db);
    return { ok: true } as T;
  }

  // Doctor Contacts
  if (pathname === '/doctors' && method === 'GET') {
    const doctors = [...(ud.doctorContacts || [])].sort((a, b) =>
      String(a.doctorName || '').localeCompare(String(b.doctorName || ''))
    );
    return { doctors } as T;
  }
  if (pathname === '/doctors' && method === 'POST') {
    checkDoctorContact(body);
    const list = (ud.doctorContacts ??= []);
    const doctor = {
      id: makeId(),
      doctorName: String(body.doctorName || '').trim(),
      specialty: String(body.specialty || '').trim(),
      clinicOrHospital: String(body.clinicOrHospital || '').trim(),
      phone: String(body.phone || '').trim(),
      whatsapp: String(body.whatsapp || '').trim(),
      email: String(body.email || '').trim(),
      address: String(body.address || '').trim(),
      notes: String(body.notes || '').trim(),
      createdAt: now,
      updatedAt: now,
    };
    list.push(doctor);
    await saveDb(db);
    return { doctor } as T;
  }
  if (pathname.startsWith('/doctors/') && method === 'PUT') {
    const id = pathname.split('/')[2];
    const list = (ud.doctorContacts ??= []);
    const idx = list.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error('Doctor contact not found');
    checkDoctorContact({ ...list[idx], ...body });
    list[idx] = { ...list[idx], ...body, updatedAt: now };
    await saveDb(db);
    return { doctor: list[idx] } as T;
  }
  if (pathname.startsWith('/doctors/') && method === 'DELETE') {
    const id = pathname.split('/')[2];
    ud.doctorContacts = (ud.doctorContacts || []).filter((d) => d.id !== id);
    await saveDb(db);
    return { ok: true } as T;
  }

  throw new Error(`Offline route not handled: ${method} ${pathname}`);
}
