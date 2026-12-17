import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  addDays,
  diffDays,
  formatDateOnly,
  getDayOfWeek,
  getNowIstTime,
  getTodayIstDate,
  parseDateOnly,
  toIstIsoTimestamp,
} from '../../../shared/src/dateUtils.js';
import {
  generateScheduledOccurrences,
  type FoodInstruction,
  type FrequencyConfig,
  type FrequencyType,
  type MedicineScheduleInput,
  type ScheduledOccurrence,
} from '../../../shared/src/medicineSchedule.js';

const DOSE_HORIZON_DAYS = 60;
const DOSE_TOP_UP_THRESHOLD_DAYS = 30;

function readScheduleInput(med: Record<string, unknown>): MedicineScheduleInput {
  return {
    startDate: String(med.start_date),
    endDate: String(med.end_date),
    frequencyType: String(med.frequency_type) as FrequencyType,
    frequencyConfig: JSON.parse(String(med.frequency_config_json || '{}')) as FrequencyConfig,
    reminderTimes: JSON.parse(String(med.reminder_times_json || '[]')) as string[],
  };
}

/** Inserts doses that are still ahead of now; a dose whose time already passed today is never created overdue. */
function insertUpcomingDoses(db: DatabaseSync, med: Record<string, unknown>, occurrences: ScheduledOccurrence[]): void {
  const today = getTodayIstDate();
  const nowTime = getNowIstTime();
  const now = new Date().toISOString();
  const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO medicine_doses (
      id, medicine_id, user_id, scheduled_date, scheduled_time, scheduled_at,
      status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  // A dose inside a "skip until" window the user already chose is born skipped, so it never reminds
  const skipUntil = typeof med.skip_until_date === 'string' ? med.skip_until_date : '';
  for (const occ of occurrences) {
    if (occ.scheduledDate < today || (occ.scheduledDate === today && occ.scheduledTime <= nowTime)) continue;
    insertStmt.run(
      crypto.randomUUID(),
      String(med.id),
      String(med.user_id),
      occ.scheduledDate,
      occ.scheduledTime,
      occ.scheduledAt,
      skipUntil && occ.scheduledDate <= skipUntil ? 'skipped' : 'pending',
      now,
      now
    );
  }
}

/**
 * Rebuilds a medicine's pending doses from now on after a create, edit, pause, resume or restore.
 * Today's doses whose time already passed keep their row (their reminder already went out) only if
 * that time is still on the schedule, so an edited time never leaves a second dose for the same day.
 */
export function syncMedicineDoses(db: DatabaseSync, medicineId: string): void {
  const med = db
    .prepare('SELECT * FROM medicines WHERE id = ?')
    .get(medicineId) as Record<string, unknown> | undefined;
  if (!med) return;

  const today = getTodayIstDate();
  const nowTime = getNowIstTime();
  db.prepare(
    `DELETE FROM medicine_doses
     WHERE medicine_id = ?
       AND status IN ('pending', 'snoozed')
       AND (scheduled_date > ? OR (scheduled_date = ? AND scheduled_time > ?))`
  ).run(medicineId, today, today, nowTime);

  if (med.status !== 'active') {
    return;
  }

  const occurrences = generateScheduledOccurrences(readScheduleInput(med), today, DOSE_HORIZON_DAYS);
  const todaysTimes = new Set(occurrences.filter((o) => o.scheduledDate === today).map((o) => o.scheduledTime));
  const passedToday = db
    .prepare(
      `SELECT id, scheduled_time FROM medicine_doses
       WHERE medicine_id = ? AND scheduled_date = ? AND status IN ('pending', 'snoozed')`
    )
    .all(medicineId, today) as Array<{ id: string; scheduled_time: string }>;
  const deleteDose = db.prepare('DELETE FROM medicine_doses WHERE id = ?');
  for (const d of passedToday) {
    if (!todaysTimes.has(d.scheduled_time)) deleteDose.run(d.id);
  }

  insertUpcomingDoses(db, med, occurrences);
}

/**
 * Keeps a rolling dose horizon for active medicines. Called from the notification tick so long
 * courses keep generating doses past the initial sync window.
 */
export function topUpMedicineDoses(db: DatabaseSync, today = getTodayIstDate()): number {
  const threshold = addDays(today, DOSE_TOP_UP_THRESHOLD_DAYS);
  const meds = db
    .prepare(
      `SELECT m.*, (SELECT MAX(d.scheduled_date) FROM medicine_doses d WHERE d.medicine_id = m.id) AS last_dose_date
       FROM medicines m
       WHERE m.status = 'active' AND m.end_date >= ?`
    )
    .all(today) as Array<Record<string, unknown>>;

  let toppedUp = 0;
  for (const med of meds) {
    try {
      const last = med.last_dose_date ? String(med.last_dose_date) : null;
      if (last && (last >= threshold || last >= String(med.end_date))) continue;
      const input = readScheduleInput(med);
      if (last && input.frequencyType === 'custom_date_based') {
        // Nothing left to generate once the last custom date has a dose
        const lastCustom = [...(input.frequencyConfig.customDates || [])].sort().pop();
        if (!lastCustom || last >= lastCustom) continue;
      }
      const candidate = last ? addDays(last, 1) : today;
      insertUpcomingDoses(db, med, generateScheduledOccurrences(input, candidate > today ? candidate : today, DOSE_HORIZON_DAYS));
      toppedUp += 1;
    } catch (err) {
      console.error('[Dose top-up]', String(med.id), err);
    }
  }
  return toppedUp;
}
