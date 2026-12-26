import crypto from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { checkDailyLogValue, checkPastDate } from '../../../shared/src/inputRules.js';
import { checkPregnancyTestValue } from '../../../shared/src/phaseProfile.js';
import { addDays, formatDateOnly, getTodayIstDate, parseDateOnly } from '../../../shared/src/dateUtils.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const logValue = z.union([z.number(), z.string().max(20), z.null()]).optional();
const dailyLogSchema = z.object({
  sleepHours: logValue,
  waterGlasses: logValue,
  kickCount: logValue,
  pregnancyTest: z.union([z.string().max(20), z.null()]).optional(),
});

/** A calendar date that exists (2026-02-30 does not). */
function isRealDate(v: string): boolean {
  if (!DATE_RE.test(v)) return false;
  try {
    return formatDateOnly(parseDateOnly(v)) === v;
  } catch {
    return false;
  }
}

const VALUE_COLUMNS = { sleepHours: 'sleep_hours', waterGlasses: 'water_glasses', kickCount: 'kick_count' } as const;

/** Daily log: sleep, water, baby kicks and a home pregnancy test, one row per date. */
export function createDailyLogRouter(db: DatabaseSync) {
  const router = Router();
  router.use(requireAuth(db));

  router.get('/daily-logs', (req: AuthenticatedRequest, res) => {
    const days = Math.max(1, Math.min(366, Number(req.query.days) || 90));
    const from = addDays(getTodayIstDate(), -(days - 1));
    const rows = db
      .prepare('SELECT * FROM daily_logs WHERE user_id = ? AND log_date >= ? ORDER BY log_date ASC')
      .all(req.userId!, from) as Array<Record<string, unknown>>;
    return res.json({ logs: rows.map(formatDailyLogRow) });
  });

  router.get('/daily-logs/:date', (req: AuthenticatedRequest, res) => {
    const date = String(req.params.date);
    if (!isRealDate(date)) return res.status(400).json({ error: 'Invalid date' });
    const row = db.prepare('SELECT * FROM daily_logs WHERE user_id = ? AND log_date = ?').get(req.userId!, date) as
      | Record<string, unknown>
      | undefined;
    return res.json({ log: row ? formatDailyLogRow(row) : null });
  });

  // Only the values sent change. Out-of-range values are refused, never capped: what she
  // confirmed is what is saved. A day that has not come yet cannot be logged.
  router.put('/daily-logs/:date', (req: AuthenticatedRequest, res) => {
    try {
      const date = String(req.params.date);
      if (!isRealDate(date)) return res.status(400).json({ error: 'Invalid date' });
      checkPastDate(date);
      const p = dailyLogSchema.parse(req.body ?? {});
      // Only keys she sent change (null clears one); a key left out keeps its value
      const sent = (k: string) => Object.prototype.hasOwnProperty.call(req.body ?? {}, k);
      const values: Partial<Record<keyof typeof VALUE_COLUMNS, number | null>> = {};
      for (const k of Object.keys(VALUE_COLUMNS) as Array<keyof typeof VALUE_COLUMNS>) {
        if (sent(k)) values[k] = checkDailyLogValue(k, p[k]);
      }
      const pregnancyTest = sent('pregnancyTest') ? checkPregnancyTestValue(p.pregnancyTest) : undefined;

      const uid = req.userId!;
      const now = new Date().toISOString();
      db.prepare(
        `INSERT OR IGNORE INTO daily_logs (id, user_id, log_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`
      ).run(crypto.randomUUID(), uid, date, now, now);
      const sets: string[] = ['updated_at = ?'];
      const args: Array<string | number | null> = [now];
      for (const [k, v] of Object.entries(values)) {
        sets.push(`${VALUE_COLUMNS[k as keyof typeof VALUE_COLUMNS]} = ?`);
        args.push(v);
      }
      if (pregnancyTest !== undefined) {
        sets.push('pregnancy_test = ?');
        args.push(pregnancyTest);
      }
      db.prepare(`UPDATE daily_logs SET ${sets.join(', ')} WHERE user_id = ? AND log_date = ?`).run(...args, uid, date);
      const row = db.prepare('SELECT * FROM daily_logs WHERE user_id = ? AND log_date = ?').get(uid, date) as Record<string, unknown>;
      return res.json({ log: formatDailyLogRow(row) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save daily log' });
    }
  });

  return router;
}

const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export function formatDailyLogRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    date: String(row.log_date),
    sleepHours: numOrNull(row.sleep_hours),
    waterGlasses: numOrNull(row.water_glasses),
    kickCount: numOrNull(row.kick_count),
    pregnancyTest: row.pregnancy_test ? String(row.pregnancy_test) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
