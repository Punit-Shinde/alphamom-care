import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { decryptJson, decryptText, encryptJson, encryptText } from '../security.js';
import { getTodayIstDate } from './dateUtils.js';
import { syncMedicineDoses } from './medicineScheduler.js';

/**
 * Portable backup format: camelCase keys and plaintext values, the same shape the offline
 * (on-device) mode stores. `_encrypted` columns map to their base name (notes_encrypted -> notes)
 * and `_json` columns to parsed values (reminder_times_json -> reminderTimes).
 * Restore also accepts the older server backups that used raw snake_case rows.
 */

const BOOLEAN_COLUMNS = new Set(['is_irregular', 'is_active', 'is_je_endemic_district', 'follow_up_sent', 'irregular_cycles']);
const SKIP_EXPORT_COLUMNS = new Set(['user_id']);

const toCamel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

function baseName(col: string): { kind: 'encrypted' | 'json' | 'plain'; key: string } {
  if (col.endsWith('_encrypted')) return { kind: 'encrypted', key: toCamel(col.slice(0, -'_encrypted'.length)) };
  if (col.endsWith('_json')) return { kind: 'json', key: toCamel(col.slice(0, -'_json'.length)) };
  return { kind: 'plain', key: toCamel(col) };
}

function decryptAny(val: string): unknown {
  const text = decryptText(val);
  if (text === null) return null;
  const trimmed = text.trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return text;
    }
  }
  return text;
}

export function rowToPortable(row: Record<string, unknown> | undefined | null): Record<string, unknown> | null {
  if (!row) return null;
  const out: Record<string, unknown> = {};
  for (const [col, val] of Object.entries(row)) {
    if (SKIP_EXPORT_COLUMNS.has(col)) continue;
    const { kind, key } = baseName(col);
    if (kind === 'encrypted') {
      try {
        out[key] = typeof val === 'string' ? decryptAny(val) : null;
      } catch {
        out[key] = null;
      }
    } else if (kind === 'json') {
      if (typeof val !== 'string') {
        out[key] = val ?? null;
      } else {
        try {
          out[key] = JSON.parse(val);
        } catch {
          out[key] = decryptJson<unknown>(val, null);
        }
      }
    } else if (BOOLEAN_COLUMNS.has(col)) {
      out[key] = Number(val) === 1;
    } else {
      out[key] = val;
    }
  }
  return out;
}

type Column = { name: string; notnull: number; dflt_value: unknown; pk: number };

function tableColumns(db: DatabaseSync, table: string): Column[] {
  return db.prepare(`PRAGMA table_info(${table})`).all() as unknown as Column[];
}

/** Reads one column's value from either a portable (camelCase) or legacy (snake_case) row. */
function readColumn(raw: Record<string, unknown>, col: string): unknown {
  if (Object.prototype.hasOwnProperty.call(raw, col)) {
    const v = raw[col];
    // Legacy rows store the value exactly as the database does
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (v !== null && typeof v === 'object') return col.endsWith('_json') ? JSON.stringify(v) : undefined;
    return v;
  }
  const { kind, key } = baseName(col);
  if (!Object.prototype.hasOwnProperty.call(raw, key)) return undefined;
  const v = raw[key];
  if (kind === 'encrypted') {
    if (v === null || v === undefined || v === '') return null;
    return typeof v === 'string' ? encryptText(v) : encryptJson(v);
  }
  if (kind === 'json') {
    if (v === null || v === undefined) return undefined;
    return typeof v === 'string' ? v : JSON.stringify(v);
  }
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v !== null && typeof v === 'object') return undefined;
  return v;
}

function insertPortableRow(
  db: DatabaseSync,
  table: string,
  columns: Column[],
  raw: Record<string, unknown>,
  forced: Record<string, unknown>
): number {
  const now = new Date().toISOString();
  const names: string[] = [];
  const values: unknown[] = [];
  for (const c of columns) {
    let v: unknown;
    if (Object.prototype.hasOwnProperty.call(forced, c.name)) v = forced[c.name];
    else if (c.name === 'updated_at') v = now;
    else v = readColumn(raw, c.name);
    if ((v === undefined || v === null) && c.name === 'created_at') v = now;
    if (c.pk && c.name === 'id' && (v === undefined || v === null || v === '')) v = crypto.randomUUID();
    if (v === undefined) continue;
    if (v === null && c.notnull && c.dflt_value !== null) continue; // let the column default apply
    names.push(c.name);
    values.push(v);
  }
  const placeholders = names.map(() => '?').join(', ');
  const info = db
    .prepare(`INSERT OR IGNORE INTO ${table} (${names.join(', ')}) VALUES (${placeholders})`)
    .run(...(values as Array<string | number | null>));
  return Number(info.changes);
}

function restoreTable(
  db: DatabaseSync,
  table: string,
  rows: unknown,
  forced: (raw: Record<string, unknown>) => Record<string, unknown> | null,
  onInserted?: (raw: Record<string, unknown>) => void
): number {
  if (!Array.isArray(rows)) return 0;
  const columns = tableColumns(db, table);
  let count = 0;
  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, unknown>;
    const f = forced(raw);
    if (!f) continue;
    try {
      const changes = insertPortableRow(db, table, columns, raw, f);
      if (changes > 0) {
        count += changes;
        onInserted?.(raw);
      }
    } catch {
      // Row is missing required fields or is otherwise invalid: skip it
    }
  }
  return count;
}

export function buildPortableBackup(db: DatabaseSync, uid: string) {
  const all = (sql: string) => (db.prepare(sql).all(uid) as Array<Record<string, unknown>>).map((r) => rowToPortable(r));
  return {
    fertilityProfile: rowToPortable(db.prepare('SELECT * FROM fertility_profiles WHERE user_id = ?').get(uid) as Record<string, unknown> | undefined),
    periodCycles: all('SELECT * FROM period_cycles WHERE user_id = ?'),
    ivfCycles: all('SELECT * FROM ivf_cycles WHERE user_id = ?'),
    iuiCycles: all('SELECT * FROM iui_cycles WHERE user_id = ?'),
    pregnancies: all('SELECT * FROM pregnancies WHERE user_id = ?'),
    medicines: all('SELECT * FROM medicines WHERE user_id = ?'),
    medicineDoses: all('SELECT * FROM medicine_doses WHERE user_id = ?'),
    children: all('SELECT * FROM children WHERE user_id = ?'),
    vaccineRecords: all('SELECT * FROM vaccine_records WHERE user_id = ?'),
    growthRecords: all('SELECT * FROM growth_records WHERE user_id = ?'),
    appointments: all('SELECT * FROM appointments WHERE user_id = ?'),
  };
}

export function restorePortableBackup(db: DatabaseSync, uid: string, b: Record<string, any>) {
  const counts = {
    fertilityProfile: 0,
    periodCycles: 0,
    ivfCycles: 0,
    iuiCycles: 0,
    pregnancies: 0,
    children: 0,
    medicines: 0,
    medicineDoses: 0,
    vaccineRecords: 0,
    growthRecords: 0,
    appointments: 0,
  };
  const pick = (raw: Record<string, unknown>, camel: string, snake: string) =>
    raw[camel] !== undefined ? raw[camel] : raw[snake];

  const ownsChild = (childId: unknown) =>
    typeof childId === 'string' &&
    !!db.prepare('SELECT id FROM children WHERE id = ? AND user_id = ?').get(childId, uid);
  const ownsMedicine = (medId: unknown) =>
    typeof medId === 'string' &&
    !!db.prepare('SELECT id FROM medicines WHERE id = ? AND user_id = ?').get(medId, uid);

  const restoredMedicineIds: string[] = [];

  db.exec('BEGIN');
  try {
    if (b.fertilityProfile && typeof b.fertilityProfile === 'object') {
      counts.fertilityProfile = restoreTable(db, 'fertility_profiles', [b.fertilityProfile], () => ({ user_id: uid }));
    }
    const userOnly = () => ({ user_id: uid });
    counts.periodCycles = restoreTable(db, 'period_cycles', b.periodCycles, userOnly);
    counts.ivfCycles = restoreTable(db, 'ivf_cycles', b.ivfCycles, userOnly);
    counts.iuiCycles = restoreTable(db, 'iui_cycles', b.iuiCycles, userOnly);
    counts.pregnancies = restoreTable(db, 'pregnancies', b.pregnancies, userOnly);
    counts.children = restoreTable(db, 'children', b.children, userOnly);
    counts.medicines = restoreTable(db, 'medicines', b.medicines, userOnly, (raw) => {
      if (typeof raw.id === 'string') restoredMedicineIds.push(raw.id);
    });
    counts.medicineDoses = restoreTable(db, 'medicine_doses', b.medicineDoses, (raw) => {
      const medId = pick(raw, 'medicineId', 'medicine_id');
      return ownsMedicine(medId) ? { user_id: uid, medicine_id: medId } : null;
    });
    counts.vaccineRecords = restoreTable(db, 'vaccine_records', b.vaccineRecords, (raw) => {
      const childId = pick(raw, 'childId', 'child_id');
      return ownsChild(childId) ? { user_id: uid, child_id: childId } : null;
    });
    counts.growthRecords = restoreTable(db, 'growth_records', b.growthRecords, (raw) => {
      const childId = pick(raw, 'childId', 'child_id');
      return ownsChild(childId) ? { user_id: uid, child_id: childId } : null;
    });
    counts.appointments = restoreTable(db, 'appointments', b.appointments, (raw) => {
      const childId = pick(raw, 'childId', 'child_id');
      return { user_id: uid, child_id: childId && ownsChild(childId) ? childId : null };
    });

    // Restored medicines need their future doses generated, or they never remind
    const today = getTodayIstDate();
    for (const id of restoredMedicineIds) {
      const med = db.prepare('SELECT start_date FROM medicines WHERE id = ? AND user_id = ?').get(id, uid) as
        | { start_date: string }
        | undefined;
      if (!med) continue;
      try {
        syncMedicineDoses(db, id, med.start_date > today ? med.start_date : today);
      } catch {
        // Invalid schedule in the backup: keep the medicine, skip dose generation
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return counts;
}
