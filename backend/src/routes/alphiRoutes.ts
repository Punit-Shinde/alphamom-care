import crypto from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { decryptText, encryptText } from '../security.js';
import { rowToPortable } from '../services/backupPortable.js';
import { syncMedicineDoses } from '../services/medicineScheduler.js';
import { medicineWithDoses } from './medicineRoutes.js';

/** How long a copy is kept. The app's Undo lasts 2 minutes; the rest is slack for a slow network. */
const SNAPSHOT_TTL_MS = 10 * 60 * 1000;
/** Most row ids one restore may name (a medicine has at most a few hundred doses in its window). */
const MAX_RESTORE_IDS = 5000;

/**
 * The only tables Undo may write, keyed by the names the app uses, in the order they are put
 * back (a medicine before its doses).
 */
const RESTORE_TABLES = [
  ['medicines', 'medicines'],
  ['medicineDoses', 'medicine_doses'],
  ['notifications', 'notification_logs'],
  ['careNotes', 'care_notes'],
  ['appointments', 'appointments'],
] as const;
type RestoreKey = (typeof RESTORE_TABLES)[number][0];
type RestoreTable = (typeof RESTORE_TABLES)[number][1];
const RESTORE_KEYS = new Set<string>(RESTORE_TABLES.map(([k]) => k));

type StoredRows = Partial<Record<RestoreTable, Array<Record<string, unknown>>>>;

const snapshotSchema = z.object({
  kind: z.enum(['medicine', 'note', 'appointment']),
  id: z.string().min(1).max(100),
});

/**
 * Alphi's Undo for a delete from chat. Snapshot copies the rows the delete will remove and keeps
 * that copy on the server; restore puts back only rows from this user's own copies (same ids, so
 * reminders and history line up again). Rows the app sends are used only to say which ids to put
 * back: their contents, ids of rows never copied and user ids in them are ignored.
 */
export function createAlphiRouter(db: DatabaseSync) {
  const router = Router();
  router.use(requireAuth(db));

  router.post('/alphi/snapshot', (req: AuthenticatedRequest, res) => {
    const parsed = snapshotSchema.safeParse(req.body ?? {});
    if (!parsed.success) return res.status(400).json({ error: 'Nothing to copy' });
    const { kind, id } = parsed.data;
    const uid = req.userId!;
    const all = (sql: string, ...args: string[]) => db.prepare(sql).all(...args) as Array<Record<string, unknown>>;

    let rows: StoredRows;
    if (kind === 'medicine') {
      rows = {
        medicines: all('SELECT * FROM medicines WHERE id = ? AND user_id = ?', id, uid),
        medicine_doses: all('SELECT * FROM medicine_doses WHERE medicine_id = ? AND user_id = ?', id, uid),
        notification_logs: all(`SELECT * FROM notification_logs WHERE ref_id = ? AND category = 'medicine' AND user_id = ?`, id, uid),
      };
      if (!rows.medicines!.length) return res.status(404).json({ error: 'Medicine not found' });
    } else if (kind === 'note') {
      rows = { care_notes: all('SELECT * FROM care_notes WHERE id = ? AND user_id = ?', id, uid) };
      if (!rows.care_notes!.length) return res.status(404).json({ error: 'Note not found' });
    } else {
      rows = {
        appointments: all('SELECT * FROM appointments WHERE id = ? AND user_id = ?', id, uid),
        notification_logs: all(`SELECT * FROM notification_logs WHERE ref_id = ? AND category = 'appointment' AND user_id = ?`, id, uid),
      };
      if (!rows.appointments!.length) return res.status(404).json({ error: 'Appointment not found' });
    }

    const now = Date.now();
    db.prepare('DELETE FROM alphi_snapshots WHERE expires_at < ?').run(new Date(now).toISOString());
    db.prepare(
      `INSERT INTO alphi_snapshots (id, user_id, kind, ref_id, rows_encrypted, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      uid,
      kind,
      id,
      encryptText(JSON.stringify(rows))!,
      new Date(now).toISOString(),
      new Date(now + SNAPSHOT_TTL_MS).toISOString()
    );

    // The app keeps this only to name the rows on Undo; notifications are sent as /notifications lists them
    const out: Partial<Record<RestoreKey, unknown[]>> = {};
    for (const [key, table] of RESTORE_TABLES) {
      const list = rows[table];
      if (list) out[key] = table === 'notification_logs' ? list : list.map((r) => rowToPortable(r));
    }
    return res.json({ rows: out });
  });

  router.post('/alphi/restore', (req: AuthenticatedRequest, res) => {
    const body = req.body?.rows;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return res.status(400).json({ error: 'Nothing to restore' });
    const unknownKey = Object.keys(body).find((k) => !RESTORE_KEYS.has(k));
    if (unknownKey) return res.status(400).json({ error: 'Unknown record type' });

    // Which ids to put back, per table
    const wanted = new Map<RestoreTable, Set<string>>();
    let count = 0;
    for (const [key, table] of RESTORE_TABLES) {
      const list = (body as Record<string, unknown>)[key];
      if (list === undefined) continue;
      if (!Array.isArray(list)) return res.status(400).json({ error: 'Nothing to restore' });
      const ids = new Set<string>();
      for (const item of list) {
        const id = typeof item === 'string' ? item : item && typeof item === 'object' ? (item as { id?: unknown }).id : undefined;
        if (typeof id === 'string' && id) ids.add(id);
      }
      count += ids.size;
      wanted.set(table, ids);
    }
    if (count > MAX_RESTORE_IDS) return res.status(400).json({ error: 'Too many records to restore' });

    // This user's unexpired copies: the only source of what is written
    const uid = req.userId!;
    const snaps = db
      .prepare('SELECT rows_encrypted FROM alphi_snapshots WHERE user_id = ? AND expires_at >= ? ORDER BY created_at DESC')
      .all(uid, new Date().toISOString()) as Array<{ rows_encrypted: string }>;
    const stored = new Map<RestoreTable, Map<string, Record<string, unknown>>>();
    for (const s of snaps) {
      let rows: StoredRows;
      try {
        rows = JSON.parse(decryptText(s.rows_encrypted) || '{}') as StoredRows;
      } catch {
        continue;
      }
      for (const [, table] of RESTORE_TABLES) {
        const byId = stored.get(table) ?? new Map<string, Record<string, unknown>>();
        for (const r of rows[table] ?? []) {
          // Newest copy wins
          if (r && typeof r.id === 'string' && !byId.has(r.id)) byId.set(r.id, r);
        }
        stored.set(table, byId);
      }
    }

    const matched: Array<[RestoreTable, Record<string, unknown>]> = [];
    for (const [, table] of RESTORE_TABLES) {
      for (const id of wanted.get(table) ?? []) {
        const row = stored.get(table)?.get(id);
        if (row) matched.push([table, row]);
      }
    }
    if (!matched.length) return res.status(404).json({ error: 'Nothing to restore. The time to undo has passed.' });

    const ownsMedicine = db.prepare('SELECT id FROM medicines WHERE id = ? AND user_id = ?');
    const ownsChild = db.prepare('SELECT id FROM children WHERE id = ? AND user_id = ?');
    const restored: Record<string, number> = {};
    const restoredMedicines: string[] = [];
    const medicinesWithDoses = new Set<string>();
    db.exec('BEGIN');
    try {
      for (const [table, raw] of matched) {
        const row: Record<string, unknown> = { ...raw, user_id: uid };
        if (table === 'medicine_doses' && !ownsMedicine.get(String(row.medicine_id), uid)) continue;
        if (table === 'appointments' && row.child_id && !ownsChild.get(String(row.child_id), uid)) row.child_id = null;
        const changes = insertRow(db, table, row);
        if (changes > 0) {
          restored[table] = (restored[table] ?? 0) + changes;
          if (table === 'medicines') restoredMedicines.push(String(row.id));
          if (table === 'medicine_doses') medicinesWithDoses.add(String(row.medicine_id));
        }
      }
      // Its doses came back with their own ids (the copy is minutes old; the reminder tick tops
      // the window up later). A medicine copied without doses gets them generated now.
      for (const id of restoredMedicines) if (!medicinesWithDoses.has(id)) syncMedicineDoses(db, id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('[AlphaMom Care] Alphi restore failed', err);
      return res.status(500).json({ error: 'Could not undo. Please try again.' });
    }

    // The medicine as it is now (also on a second call, when nothing new was written)
    const medId = [...(wanted.get('medicines') ?? [])].find((id) => ownsMedicine.get(id, uid));
    const med = medId ? medicineWithDoses(db, medId) : null;
    return res.json({ ok: true, restored, medicine: med?.medicine ?? null, upcomingDoses: med?.upcomingDoses ?? [] });
  });

  return router;
}

const columnCache = new WeakMap<DatabaseSync, Map<string, Set<string>>>();

/** Inserts a stored row as it was; columns are checked against the table, a row already there is left alone. */
function insertRow(db: DatabaseSync, table: RestoreTable, row: Record<string, unknown>): number {
  let perDb = columnCache.get(db);
  if (!perDb) columnCache.set(db, (perDb = new Map()));
  let cols = perDb.get(table);
  if (!cols) {
    cols = new Set((db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((c) => c.name));
    perDb.set(table, cols);
  }
  const names = Object.keys(row).filter((k) => cols!.has(k));
  const values = names.map((k) => row[k] as string | number | null);
  const info = db
    .prepare(`INSERT OR IGNORE INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`)
    .run(...values);
  return Number(info.changes);
}
