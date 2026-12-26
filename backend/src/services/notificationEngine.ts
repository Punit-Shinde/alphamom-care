import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { addDays, diffDays, getNowIstTime, getTodayIstDate } from '../../../shared/src/dateUtils.js';
import {
  formatFoodInstructionLabel,
  MISSED_DOSE_OVERDUE_MINUTES,
  type FoodInstruction,
} from '../../../shared/src/medicineSchedule.js';
import { topUpMedicineDoses } from './medicineScheduler.js';
import { moduleVisibleFor } from './activeMode.js';

export interface NotificationTickResult {
  queuedMedicines: number;
  followUpAlerts: number;
  missedMarked: number;
  familyAlertsCreated: number;
  appointmentAlerts: number;
  vaccinationAlerts: number;
}

/** Runs fn for every row; one bad row is logged and skipped instead of stopping the tick for every user. */
function eachSafely<T>(rows: T[], label: string, fn: (row: T) => void): void {
  for (const row of rows) {
    try {
      fn(row);
    } catch (err) {
      console.error(`[Notification tick] ${label}`, err);
    }
  }
}

export function runNotificationTick(
  db: DatabaseSync,
  nowDate = getTodayIstDate(),
  nowTime = getNowIstTime()
): NotificationTickResult {
  const nowIso = new Date().toISOString();
  const result: NotificationTickResult = {
    queuedMedicines: 0,
    followUpAlerts: 0,
    missedMarked: 0,
    familyAlertsCreated: 0,
    appointmentAlerts: 0,
    vaccinationAlerts: 0,
  };

  // 0. Keep a rolling dose horizon so long courses never run out of doses
  try {
    topUpMedicineDoses(db, nowDate);
  } catch (err) {
    console.error('[Notification tick] dose top-up', err);
  }

  // A snoozed dose gets a 60 minute grace after its snooze ends: its reminder fires inside that window,
  // and it is only marked missed after it, so a late-night snooze is not marked missed at midnight.
  const snoozeGraceIso = new Date(Date.parse(nowIso) - 60 * 60_000).toISOString();

  // 1. Due medicine doses for today at or before nowTime, plus snoozed doses whose snooze just ended
  const dueDoses = db
    .prepare(
      `SELECT d.*, m.medicine_name, m.quantity_value, m.quantity_unit, m.form, m.custom_form, m.food_instruction, m.status AS med_status
       FROM medicine_doses d
       JOIN medicines m ON m.id = d.medicine_id
       WHERE m.status = 'active'
         AND (
           (d.scheduled_date = ? AND d.scheduled_time <= ? AND d.status IN ('pending', 'snoozed'))
           OR (d.status = 'snoozed' AND d.snooze_until <= ? AND d.snooze_until > ?)
         )`
    )
    .all(nowDate, nowTime, nowIso, snoozeGraceIso) as Array<Record<string, unknown>>;

  const insertNotif = db.prepare(`
    INSERT OR IGNORE INTO notification_logs (
      id, user_id, category, ref_id, dedupe_key, title, body, payload_json, scheduled_for, delivered_at, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sent', ?)
  `);

  eachSafely(dueDoses, 'due dose', (dose) => {
    if (dose.status === 'snoozed' && dose.snooze_until && String(dose.snooze_until) > nowIso) {
      return;
    }
    const formLabel = dose.form === 'Other' && dose.custom_form ? String(dose.custom_form) : String(dose.form);
    const foodLabel = formatFoodInstructionLabel(String(dose.food_instruction) as FoodInstruction);
    const title = `Medicine Reminder: ${String(dose.medicine_name)}`;
    const body = `${String(dose.quantity_value)} ${String(dose.quantity_unit)} (${formLabel}) • ${String(dose.scheduled_time)} • ${foodLabel}`;
    // A snoozed dose gets its own reminder per snooze, so it is not swallowed by the earlier :due entry
    const dedupe =
      dose.status === 'snoozed' && dose.snooze_until
        ? `med:${String(dose.id)}:snooze:${String(dose.snooze_until)}`
        : `med:${String(dose.id)}:due`;

    const info = insertNotif.run(
      crypto.randomUUID(),
      String(dose.user_id),
      'medicine',
      String(dose.medicine_id),
      dedupe,
      title,
      body,
      JSON.stringify({
        doseId: dose.id,
        medicineId: dose.medicine_id,
        medicineName: dose.medicine_name,
        quantity: `${dose.quantity_value} ${dose.quantity_unit}`,
        form: formLabel,
        scheduledTime: dose.scheduled_time,
        foodInstruction: foodLabel,
        actions: ['taken', 'snooze', 'skip', 'missed'],
      }),
      String(dose.scheduled_at),
      nowIso,
      nowIso
    );
    if (info.changes > 0) result.queuedMedicines += 1;

    // Follow-up alert if unconfirmed > 30 mins after scheduled_time
    const [sh, sm] = String(dose.scheduled_time).split(':').map(Number);
    const [nh, nm] = nowTime.split(':').map(Number);
    const dayOffset = diffDays(String(dose.scheduled_date), nowDate) * 24 * 60;
    const minutesLate = dayOffset + nh * 60 + nm - (sh * 60 + sm);
    if (minutesLate >= 30 && Number(dose.follow_up_sent) === 0) {
      const followDedupe = `med:${String(dose.id)}:followup`;
      const fInfo = insertNotif.run(
        crypto.randomUUID(),
        String(dose.user_id),
        'medicine',
        String(dose.medicine_id),
        followDedupe,
        `Unconfirmed Dose: ${String(dose.medicine_name)}`,
        `Scheduled at ${String(dose.scheduled_time)} (${foodLabel}). Tap Taken, Snooze, or Skip. Never double dose.`,
        JSON.stringify({ doseId: dose.id, medicineId: dose.medicine_id, isFollowUp: true }),
        nowIso,
        nowIso,
        nowIso
      );
      if (fInfo.changes > 0) {
        result.followUpAlerts += 1;
        db.prepare('UPDATE medicine_doses SET follow_up_sent = 1, updated_at = ? WHERE id = ?').run(nowIso, String(dose.id));
        result.familyAlertsCreated += dispatchFamilyAlertIfAuthorized(
          db,
          String(dose.user_id),
          String(dose.medicine_id),
          String(dose.id),
          'unconfirmed_dose',
          `Unconfirmed medicine dose (${String(dose.scheduled_time)}): ${String(dose.medicine_name)}`
        );
      }
    }
  });

  // 2. Mark past days' pending/snoozed doses AND same-day overdue pending doses (> 2h late) as missed.
  const [nhNow, nmNow] = nowTime.split(':').map(Number);
  const overdueTotalMin = nhNow * 60 + nmNow - MISSED_DOSE_OVERDUE_MINUTES;
  const overdueCutoffTime =
    overdueTotalMin >= 0
      ? `${String(Math.floor(overdueTotalMin / 60)).padStart(2, '0')}:${String(overdueTotalMin % 60).padStart(2, '0')}`
      : null;

  const pastPending = (
    overdueCutoffTime
      ? db
          .prepare(
            `SELECT d.id, d.user_id, d.medicine_id, d.scheduled_date, d.scheduled_time, m.medicine_name
             FROM medicine_doses d
             JOIN medicines m ON m.id = d.medicine_id
             WHERE m.status = 'active'
               AND (
                 (d.scheduled_date < ? AND (d.status = 'pending' OR (d.status = 'snoozed' AND (d.snooze_until IS NULL OR d.snooze_until <= ?))))
                 OR (d.scheduled_date = ? AND d.scheduled_time <= ? AND d.status = 'pending')
                 OR (d.scheduled_date = ? AND d.status = 'snoozed' AND d.snooze_until IS NOT NULL AND d.snooze_until <= ?)
               )`
          )
          .all(nowDate, snoozeGraceIso, nowDate, overdueCutoffTime, nowDate, snoozeGraceIso)
      : db
          .prepare(
            `SELECT d.id, d.user_id, d.medicine_id, d.scheduled_date, d.scheduled_time, m.medicine_name
             FROM medicine_doses d
             JOIN medicines m ON m.id = d.medicine_id
             WHERE m.status = 'active'
               AND (
                 (d.scheduled_date < ? AND (d.status = 'pending' OR (d.status = 'snoozed' AND (d.snooze_until IS NULL OR d.snooze_until <= ?))))
                 OR (d.scheduled_date = ? AND d.status = 'snoozed' AND d.snooze_until IS NOT NULL AND d.snooze_until <= ?)
               )`
          )
          .all(nowDate, snoozeGraceIso, nowDate, snoozeGraceIso)
  ) as Array<Record<string, unknown>>;

  eachSafely(pastPending, 'missed dose', (pd) => {
    db.prepare(`UPDATE medicine_doses SET status = 'missed', updated_at = ? WHERE id = ?`).run(nowIso, String(pd.id));
    result.missedMarked += 1;
    result.familyAlertsCreated += dispatchFamilyAlertIfAuthorized(
      db,
      String(pd.user_id),
      String(pd.medicine_id),
      String(pd.id),
      'missed_dose',
      `Missed medicine dose on ${String(pd.scheduled_date)} at ${String(pd.scheduled_time)}: ${String(pd.medicine_name)}. Do not double dose.`
    );
  });

  // No vaccine reminders (nor a child's visits) while her Child module is hidden; they come back when it is turned on
  const childModuleOn = new Map<string, boolean>();
  const childModuleVisible = (uid: string) => {
    if (!childModuleOn.has(uid)) childModuleOn.set(uid, moduleVisibleFor(db, uid, 'children'));
    return childModuleOn.get(uid)!;
  };

  // 3. Appointment reminders (5, 4, 3, 0 days before)
  const appointments = db
    .prepare(`SELECT * FROM appointments WHERE status = 'scheduled' AND appointment_date >= ?`)
    .all(nowDate) as Array<Record<string, unknown>>;

  eachSafely(appointments, 'appointment', (appt) => {
    // A child's visit needs the Child module, like its vaccines
    if (appt.child_id && !childModuleVisible(String(appt.user_id))) return;
    // An appointment earlier today has passed: no "Today" reminder for it
    if (String(appt.appointment_date) === nowDate && String(appt.appointment_time || '') < nowTime) return;
    const daysUntil = diffDays(nowDate, String(appt.appointment_date));
    const offsets = JSON.parse(String(appt.reminder_offsets_json || '[5,4,3,0]')) as number[];
    if (offsets.includes(daysUntil)) {
      const label = daysUntil === 0 ? 'Today' : `In ${daysUntil} day${daysUntil > 1 ? 's' : ''}`;
      const dedupe = `appt:${String(appt.id)}:d${daysUntil}`;
      const info = insertNotif.run(
        crypto.randomUUID(),
        String(appt.user_id),
        'appointment',
        String(appt.id),
        dedupe,
        `Doctor Appointment (${label}): Dr. ${String(appt.doctor_name)}`,
        `${String(appt.appointment_type)} • ${String(appt.appointment_date)} at ${String(appt.appointment_time)}${appt.clinic_or_hospital ? ` • ${String(appt.clinic_or_hospital)}` : ''}`,
        // Full details, so the app shows it in her language and date format ("26-12-2026 at 10:30 AM")
        JSON.stringify({
          kind: 'appointment',
          appointmentId: appt.id,
          daysUntil,
          doctorName: String(appt.doctor_name || ''),
          appointmentType: String(appt.appointment_type || ''),
          appointmentDate: String(appt.appointment_date || ''),
          appointmentTime: String(appt.appointment_time || ''),
        }),
        nowIso,
        nowIso,
        nowIso
      );
      if (info.changes > 0) result.appointmentAlerts += 1;
    }
  });

  // 4. Vaccination reminders (upcoming in 7 days, due today, or missed)
  const vaccines = db
    .prepare(
      `SELECT v.*, c.name AS child_name
       FROM vaccine_records v
       JOIN children c ON c.id = v.child_id
       WHERE v.actual_date IS NULL`
    )
    .all() as Array<Record<string, unknown>>;


  eachSafely(vaccines, 'vaccination', (v) => {
    if (!childModuleVisible(String(v.user_id))) return;
    const targetDate = String(v.reminder_date || v.recommended_date);
    const daysUntil = diffDays(nowDate, targetDate);
    let kind: string | null = null;
    if (daysUntil === 7 || daysUntil === 3) kind = 'upcoming';
    else if (daysUntil === 0) kind = 'due';
    else if (daysUntil < -14 && daysUntil >= -30) kind = 'missed';

    if (kind) {
      const dedupe = `vax:${String(v.id)}:${kind}:${nowDate}`;
      const title =
        kind === 'missed'
          ? `Missed Vaccination Alert: ${String(v.vaccine_name)}`
          : kind === 'due'
          ? `Vaccination Due Today: ${String(v.vaccine_name)}`
          : `Upcoming Vaccination: ${String(v.vaccine_name)}`;
      const body = `Child: ${String(v.child_name)} • Recommended date: ${String(v.recommended_date)} (${String(v.recommended_age_label || 'Custom')})`;
      const info = insertNotif.run(
        crypto.randomUUID(),
        String(v.user_id),
        'vaccination',
        String(v.id),
        dedupe,
        title,
        body,
        JSON.stringify({ vaccineId: v.id, childId: v.child_id, sourceType: v.source_type, kind }),
        nowIso,
        nowIso,
        nowIso
      );
      if (info.changes > 0) result.vaccinationAlerts += 1;
    }
  });

  return result;
}

export function dispatchFamilyAlertIfAuthorized(
  db: DatabaseSync,
  patientUserId: string,
  medicineId: string,
  doseId: string,
  alertType: 'missed_dose' | 'unconfirmed_dose',
  message: string
): number {
  const links = db
    .prepare(
      `SELECT * FROM family_links
       WHERE patient_user_id = ?
         AND status = 'accepted'
         AND patient_permission_granted = 1`
    )
    .all(patientUserId) as Array<Record<string, unknown>>;

  let count = 0;
  const now = new Date().toISOString();
  const insertAlert = db.prepare(`
    INSERT INTO family_alerts (id, family_link_id, patient_user_id, medicine_id, dose_id, alert_type, message, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `);

  for (const link of links) {
    const perms = JSON.parse(String(link.permissions_json || '{}')) as {
      missedMedicineAlerts?: boolean;
      unconfirmedDoseAlerts?: boolean;
      shareMedicineNames?: boolean;
    };
    if (alertType === 'missed_dose' && !perms.missedMedicineAlerts) continue;
    if (alertType === 'unconfirmed_dose' && !perms.unconfirmedDoseAlerts) continue;

    const existing = db
      .prepare('SELECT id FROM family_alerts WHERE family_link_id = ? AND dose_id = ? AND alert_type = ?')
      .get(String(link.id), doseId, alertType);
    if (existing) continue;

    const safeMessage = perms.shareMedicineNames
      ? message
      : alertType === 'missed_dose'
      ? 'A scheduled medicine dose was missed. Please check in gently (medicine name hidden per patient privacy).'
      : 'A scheduled medicine dose is still unconfirmed. Please check in gently (medicine name hidden per patient privacy).';

    insertAlert.run(
      crypto.randomUUID(),
      String(link.id),
      patientUserId,
      medicineId,
      doseId,
      alertType,
      safeMessage,
      now
    );
    count += 1;
  }
  return count;
}

export function getUpcomingDashboardDates(baseDate = getTodayIstDate()) {
  return {
    today: baseDate,
    nextSevenDays: addDays(baseDate, 7),
  };
}
