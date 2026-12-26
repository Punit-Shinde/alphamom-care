import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { APPOINTMENT_TYPES } from '../routes/appointmentRoutes.js';
import { decryptText, encryptJson, encryptText } from '../security.js';
import { formatDateOnly, parseDateOnly } from '../../../shared/src/dateUtils.js';
import {
  ALLOWED_FOOD_INSTRUCTIONS,
  ALLOWED_FREQUENCY_TYPES,
  validateFrequencyAndTimes,
  type FrequencyConfig,
  type FrequencyType,
} from '../../../shared/src/medicineSchedule.js';
import { syncMedicineDoses } from './medicineScheduler.js';
import { formatDailyLogRow } from '../routes/dailyLogRoutes.js';
import { checkDailyLogValue } from '../../../shared/src/inputRules.js';
import { checkPregnancyTestValue } from '../../../shared/src/phaseProfile.js';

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
          out[key] = null;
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

function isValidDate(v: unknown): boolean {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  try {
    return formatDateOnly(parseDateOnly(v)) === v;
  } catch {
    return false;
  }
}

function isValidTime(v: unknown): boolean {
  if (typeof v !== 'string' || !/^\d{2}:\d{2}$/.test(v)) return false;
  const [h, m] = v.split(':').map(Number);
  return h <= 23 && m <= 59;
}

function parseJsonColumn(v: unknown): unknown {
  if (typeof v !== 'string') throw new Error('JSON column is not a string');
  return JSON.parse(v);
}

/**
 * Rejects a restored row that would later break the app or the reminder tick for everyone
 * (bad dates, times or JSON, invalid schedules). Throws to skip the row.
 */
function validateRow(table: string, row: Record<string, unknown>): void {
  for (const [col, v] of Object.entries(row)) {
    if (v === null) continue;
    if ((col.endsWith('_date') || col === 'dob') && !isValidDate(v)) throw new Error(`Invalid ${col}`);
    if (col.endsWith('_time') && !isValidTime(v)) throw new Error(`Invalid ${col}`);
    if (col.endsWith('_json')) parseJsonColumn(v);
    if (col.endsWith('_encrypted')) {
      // Legacy rows carry ciphertext: keep it only if this server can read it
      try {
        if (decryptText(String(v)) === null) row[col] = null;
      } catch {
        row[col] = null;
      }
    }
  }

  if (table === 'medicines') {
    if (!ALLOWED_FREQUENCY_TYPES.includes(row.frequency_type as FrequencyType)) throw new Error('Invalid frequency');
    if (!ALLOWED_FOOD_INSTRUCTIONS.includes(row.food_instruction as (typeof ALLOWED_FOOD_INSTRUCTIONS)[number])) {
      throw new Error('Invalid food instruction');
    }
    const config = parseJsonColumn(row.frequency_config_json ?? '{}');
    const times = parseJsonColumn(row.reminder_times_json ?? '[]');
    if (!config || typeof config !== 'object' || !Array.isArray(times)) throw new Error('Invalid schedule');
    validateFrequencyAndTimes({
      startDate: String(row.start_date),
      endDate: String(row.end_date),
      frequencyType: row.frequency_type as FrequencyType,
      frequencyConfig: config as FrequencyConfig,
      reminderTimes: times as string[],
    });
  }
  if (table === 'appointments') {
    if (!APPOINTMENT_TYPES.includes(row.appointment_type as (typeof APPOINTMENT_TYPES)[number])) {
      throw new Error('Invalid appointment type');
    }
    const offsets = parseJsonColumn(row.reminder_offsets_json ?? '[5,4,3,0]');
    if (!Array.isArray(offsets) || offsets.some((o) => !Number.isInteger(o) || o < 0 || o > 30)) {
      throw new Error('Invalid reminder offsets');
    }
  }
  if (table === 'daily_logs') {
    for (const [col, kind] of [
      ['sleep_hours', 'sleepHours'],
      ['water_glasses', 'waterGlasses'],
      ['kick_count', 'kickCount'],
    ] as const) {
      if (row[col] !== undefined) row[col] = checkDailyLogValue(kind, row[col]);
    }
    if (row.pregnancy_test !== undefined) row.pregnancy_test = checkPregnancyTestValue(row.pregnancy_test);
  }
  if (table === 'medicine_doses' && !['taken', 'skipped', 'missed'].includes(String(row.status))) {
    // Pending doses are regenerated from the schedule; restoring old ones would mark them all missed
    throw new Error('Only dose history is restored');
  }
}

function insertPortableRow(
  db: DatabaseSync,
  table: string,
  columns: Column[],
  raw: Record<string, unknown>,
  forced: Record<string, unknown>
): number {
  const now = new Date().toISOString();
  const row: Record<string, unknown> = {};
  for (const c of columns) {
    let v: unknown;
    if (Object.prototype.hasOwnProperty.call(forced, c.name)) v = forced[c.name];
    else if (c.name === 'updated_at') v = now;
    else v = readColumn(raw, c.name);
    if ((v === undefined || v === null) && c.name === 'created_at') v = now;
    if (c.pk && c.name === 'id' && (v === undefined || v === null || v === '')) v = crypto.randomUUID();
    if (v === undefined) continue;
    if (v === null && c.notnull && c.dflt_value !== null) continue; // let the column default apply
    // An empty value where the column's own default is empty means "none" (skip_until_date on a
    // medicine that was never paused): keep the default instead of failing date checks
    if (v === '' && c.dflt_value === "''") continue;
    row[c.name] = v;
  }
  validateRow(table, row);
  const names = Object.keys(row);
  const placeholders = names.map(() => '?').join(', ');
  const info = db
    .prepare(`INSERT OR IGNORE INTO ${table} (${names.join(', ')}) VALUES (${placeholders})`)
    .run(...(Object.values(row) as Array<string | number | null>));
  return Number(info.changes);
}

function derivedId(uid: string, oldId: string): string {
  const h = crypto.createHash('sha256').update(`${uid}:${oldId}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

/** Most rows one restore may bring per table; dose history is the only table that grows daily. */
const DEFAULT_MAX_RESTORE_ROWS = 2000;
const MAX_RESTORE_ROWS: Record<string, number> = { medicines: 300, medicine_doses: 50000 };

function restoreTable(
  db: DatabaseSync,
  uid: string,
  table: string,
  rows: unknown,
  forced: (raw: Record<string, unknown>) => Record<string, unknown> | null,
  onInserted?: (id: string) => void,
  idMap?: Map<string, string>
): number {
  if (!Array.isArray(rows)) return 0;
  const limit = MAX_RESTORE_ROWS[table] ?? DEFAULT_MAX_RESTORE_ROWS;
  if (rows.length > limit) {
    // A real backup stays far below these; a huge one would block the server while it inserts
    throw new Error(`Backup has too many ${table.replace(/_/g, ' ')} (${rows.length}, limit ${limit}).`);
  }
  const columns = tableColumns(db, table);
  const hasId = columns.some((c) => c.pk && c.name === 'id');
  const ownerOf = hasId ? db.prepare(`SELECT user_id FROM ${table} WHERE id = ?`) : null;
  let count = 0;
  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, unknown>;
    const f = forced(raw);
    if (!f) continue;
    try {
      // Ids are unique across all users: a row whose id another account holds (an export from an
      // old account on this server) gets a new id, so it is restored instead of silently skipped.
      const oldId = hasId ? readColumn(raw, 'id') : undefined;
      if (typeof oldId === 'string' && oldId) {
        const owner = ownerOf!.get(oldId) as { user_id: string } | undefined;
        if (owner?.user_id === uid) continue; // already have it
        if (owner) {
          // Same old id always maps to the same new id for this account, so restoring twice adds nothing
          const newId = derivedId(uid, oldId);
          idMap?.set(oldId, newId);
          const mine = ownerOf!.get(newId) as { user_id: string } | undefined;
          if (mine) continue;
          f.id = newId;
        }
      }
      const changes = insertPortableRow(db, table, columns, raw, f);
      if (changes > 0) {
        count += changes;
        const finalId = typeof f.id === 'string' ? f.id : oldId;
        if (typeof finalId === 'string') onInserted?.(finalId);
      }
    } catch {
      // Row is missing required fields or is otherwise invalid: skip it
    }
  }
  return count;
}

/**
 * IVF / IUI cycles logged without a start date keep a stand-in date for ordering
 * (start_date_known = 0). A backup carries startDate: null for them, as the app does.
 */
function portableStart(row: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!row) return row;
  const { startDateKnown, ...rest } = row;
  return startDateKnown === 0 || startDateKnown === '0' ? { ...rest, startDate: null } : rest;
}

/** On restore: a cycle with no start date gets the same stand-in the routes use, marked unknown. */
function cycleStart(raw: Record<string, unknown>, fallbacks: string[]): Record<string, unknown> {
  const get = (camel: string) => {
    const snake = camel.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
    const v = raw[camel] !== undefined ? raw[camel] : raw[snake];
    return typeof v === 'string' && isValidDate(v) ? v : '';
  };
  const known = raw.startDateKnown ?? raw.start_date_known;
  const start = get('startDate');
  if (start && known !== 0 && known !== false && known !== '0') return { start_date: start, start_date_known: 1 };
  const standIn = start || fallbacks.map(get).find(Boolean) || new Date().toISOString().slice(0, 10);
  return { start_date: standIn, start_date_known: 0 };
}

export function buildPortableBackup(db: DatabaseSync, uid: string) {
  const all = (sql: string) => (db.prepare(sql).all(uid) as Array<Record<string, unknown>>).map((r) => rowToPortable(r));
  return {
    fertilityProfile: rowToPortable(db.prepare('SELECT * FROM fertility_profiles WHERE user_id = ?').get(uid) as Record<string, unknown> | undefined),
    periodCycles: all('SELECT * FROM period_cycles WHERE user_id = ?'),
    ivfCycles: all('SELECT * FROM ivf_cycles WHERE user_id = ?').map(portableStart),
    iuiCycles: all('SELECT * FROM iui_cycles WHERE user_id = ?').map(portableStart),
    pregnancies: all('SELECT * FROM pregnancies WHERE user_id = ?'),
    medicines: all('SELECT * FROM medicines WHERE user_id = ?'),
    medicineDoses: all('SELECT * FROM medicine_doses WHERE user_id = ?'),
    children: all('SELECT * FROM children WHERE user_id = ?'),
    vaccineRecords: all('SELECT * FROM vaccine_records WHERE user_id = ?'),
    growthRecords: all('SELECT * FROM growth_records WHERE user_id = ?'),
    appointments: all('SELECT * FROM appointments WHERE user_id = ?'),
    motherHealthRecords: all('SELECT * FROM mother_health_records WHERE user_id = ?'),
    careNotes: all('SELECT * FROM care_notes WHERE user_id = ?'),
    doctorContacts: all('SELECT * FROM doctor_contacts WHERE user_id = ?'),
    familyCareProfiles: all('SELECT * FROM family_care_profiles WHERE user_id = ?'),
    // Same shape as the app's daily log (date, not log_date)
    dailyLogs: (db.prepare('SELECT * FROM daily_logs WHERE user_id = ?').all(uid) as Array<Record<string, unknown>>).map(formatDailyLogRow),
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
    motherHealthRecords: 0,
    careNotes: 0,
    doctorContacts: 0,
    familyCareProfiles: 0,
    dailyLogs: 0,
  };
  const pick = (raw: Record<string, unknown>, camel: string, snake: string) =>
    raw[camel] !== undefined ? raw[camel] : raw[snake];
  // Old id -> new id, for children and medicines that had to take a new id
  const childIds = new Map<string, string>();
  const medicineIds = new Map<string, string>();
  const remap = (map: Map<string, string>, v: unknown) => (typeof v === 'string' && map.has(v) ? map.get(v) : v);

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
      counts.fertilityProfile = restoreTable(db, uid, 'fertility_profiles', [b.fertilityProfile], () => ({ user_id: uid }));
    }
    const userOnly = () => ({ user_id: uid });
    counts.periodCycles = restoreTable(db, uid, 'period_cycles', b.periodCycles, userOnly);
    counts.ivfCycles = restoreTable(db, uid, 'ivf_cycles', b.ivfCycles, (raw) => ({
      user_id: uid,
      ...cycleStart(raw, ['stimulationStartDate', 'eggRetrievalDate', 'embryoTransferDate']),
    }));
    counts.iuiCycles = restoreTable(db, uid, 'iui_cycles', b.iuiCycles, (raw) => ({
      user_id: uid,
      ...cycleStart(raw, ['triggerInjectionDate', 'iuiProcedureDate']),
    }));
    // Only one pregnancy may be active: a restored one becomes history if the account already has one
    const hasActivePregnancy = () =>
      !!db.prepare('SELECT id FROM pregnancies WHERE user_id = ? AND is_active = 1').get(uid);
    counts.pregnancies = restoreTable(db, uid, 'pregnancies', b.pregnancies, () =>
      hasActivePregnancy() ? { user_id: uid, is_active: 0 } : userOnly()
    );
    counts.children = restoreTable(db, uid, 'children', b.children, userOnly, undefined, childIds);
    counts.medicines = restoreTable(
      db,
      uid,
      'medicines',
      b.medicines,
      userOnly,
      (id) => restoredMedicineIds.push(id),
      medicineIds
    );
    counts.medicineDoses = restoreTable(db, uid, 'medicine_doses', b.medicineDoses, (raw) => {
      const medId = remap(medicineIds, pick(raw, 'medicineId', 'medicine_id'));
      return ownsMedicine(medId) ? { user_id: uid, medicine_id: medId } : null;
    });
    counts.vaccineRecords = restoreTable(db, uid, 'vaccine_records', b.vaccineRecords, (raw) => {
      const childId = remap(childIds, pick(raw, 'childId', 'child_id'));
      return ownsChild(childId) ? { user_id: uid, child_id: childId } : null;
    });
    counts.growthRecords = restoreTable(db, uid, 'growth_records', b.growthRecords, (raw) => {
      const childId = remap(childIds, pick(raw, 'childId', 'child_id'));
      return ownsChild(childId) ? { user_id: uid, child_id: childId } : null;
    });
    counts.appointments = restoreTable(db, uid, 'appointments', b.appointments, (raw) => {
      const childId = remap(childIds, pick(raw, 'childId', 'child_id'));
      return { user_id: uid, child_id: childId && ownsChild(childId) ? childId : null };
    });
    counts.motherHealthRecords = restoreTable(db, uid, 'mother_health_records', b.motherHealthRecords, userOnly);
    counts.careNotes = restoreTable(db, uid, 'care_notes', b.careNotes, userOnly);
    counts.doctorContacts = restoreTable(db, uid, 'doctor_contacts', b.doctorContacts, userOnly);
    counts.familyCareProfiles = restoreTable(db, uid, 'family_care_profiles', b.familyCareProfiles, userOnly);
    // One log per date: a date the account already has is left as it is
    counts.dailyLogs = restoreTable(
      db,
      uid,
      'daily_logs',
      Array.isArray(b.dailyLogs)
        ? b.dailyLogs.map((l: unknown) => (l && typeof l === 'object' ? { ...l, logDate: (l as any).date ?? (l as any).logDate } : l))
        : undefined,
      userOnly
    );

    // Restored medicines need their future doses generated, or they never remind
    for (const id of restoredMedicineIds) {
      syncMedicineDoses(db, id);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return counts;
}
