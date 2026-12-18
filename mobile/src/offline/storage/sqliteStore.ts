import * as FileSystem from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import { makeId } from '../ids';
import { COLLECTIONS, MIGRATIONS } from './schema';
import { createEmptyDatabase, type OfflineDatabase, type OfflineUserData } from './types';

const DB_NAME = 'alphamom.db';

interface RowState {
  json: string;
  seq: number;
}

/** What SQLite held when a database object was loaded; saves write only the difference. */
interface Snapshot {
  users: Map<string, string>;
  tokens: Map<string, string>;
  otpSessions: Map<string, string>;
  collections: Map<string, Map<string, RowState>>; // table -> "userId|id" -> row
}

const snapshots = new WeakMap<OfflineDatabase, Snapshot>();
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function emptySnapshot(): Snapshot {
  return {
    users: new Map(),
    tokens: new Map(),
    otpSessions: new Map(),
    collections: new Map(COLLECTIONS.map((c) => [c.table, new Map()])),
  };
}

const rowKey = (userId: string, id: string) => `${userId}|${id}`;

// ---------------------------------------------------------------------------------------------
// Encryption at rest (SQLCipher, turned on with expo-sqlite's `useSQLCipher` in app.json).
// A random 256-bit key is kept in the phone's secure keystore (expo-secure-store). A database
// written before encryption is converted once with sqlcipher_export. Builds without SQLCipher
// (Expo Go) keep a plain database, since they cannot read an encrypted one.
// ---------------------------------------------------------------------------------------------
const KEY_NAME = 'alphamom_db_key_v1';
const ENC_TMP = 'alphamom.enc.db';
const fileUri = (name: string) => `file://${SQLite.defaultDatabaseDirectory}/${name}`;

async function canRead(db: SQLite.SQLiteDatabase): Promise<boolean> {
  try {
    await db.getFirstAsync('SELECT count(*) AS n FROM sqlite_master');
    return true;
  } catch {
    return false;
  }
}

async function exists(name: string): Promise<boolean> {
  return (await FileSystem.getInfoAsync(fileUri(name))).exists;
}

async function removeFiles(name: string): Promise<void> {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    await FileSystem.deleteAsync(fileUri(name + suffix), { idempotent: true });
  }
}

/** True when this build's SQLite is SQLCipher (PRAGMA cipher_version answers). */
async function isCipherBuild(): Promise<boolean> {
  const mem = await SQLite.openDatabaseAsync(':memory:');
  try {
    const row = await mem.getFirstAsync<{ cipher_version?: string }>('PRAGMA cipher_version');
    return Boolean(row?.cipher_version);
  } catch {
    return false;
  } finally {
    await mem.closeAsync();
  }
}

/** 32 random bytes as hex, from SQLite's OS-seeded generator (no extra crypto library needed). */
async function newKey(): Promise<string> {
  const mem = await SQLite.openDatabaseAsync(':memory:');
  try {
    const row = await mem.getFirstAsync<{ k: string }>('SELECT lower(hex(randomblob(32))) AS k');
    if (!row?.k || row.k.length !== 64) throw new Error('Could not create the data key');
    await SecureStore.setItemAsync(KEY_NAME, row.k);
    return row.k;
  } finally {
    await mem.closeAsync();
  }
}

const keyPragma = (key: string) => `PRAGMA key = "x'${key}'";`;
/** The key the open database uses (null when this build has no SQLCipher). */
let activeKey: string | null = null;

/**
 * expo-sqlite's withExclusiveTransactionAsync opens a second connection that never gets the
 * key, so SQLCipher answers "file is not a database". This does the same with the key applied.
 */
async function withExclusiveTxn(
  db: SQLite.SQLiteDatabase,
  task: (txn: SQLite.SQLiteDatabase) => Promise<void>
): Promise<void> {
  if (!activeKey) return db.withExclusiveTransactionAsync(task);
  // Open by file name: openDatabaseAsync joins its argument onto the database folder, so the
  // full path would create a second, empty file inside it
  const name = db.databasePath.substring(db.databasePath.lastIndexOf('/') + 1);
  const txn = await SQLite.openDatabaseAsync(name, { useNewConnection: true });
  let error: unknown;
  try {
    await txn.execAsync(keyPragma(activeKey));
    await txn.execAsync('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    await txn.execAsync('BEGIN IMMEDIATE');
    try {
      await task(txn);
      await txn.execAsync('COMMIT');
    } catch (e) {
      await txn.execAsync('ROLLBACK').catch(() => {});
      throw e;
    }
  } catch (e) {
    error = e;
  } finally {
    await txn.closeAsync().catch(() => {});
  }
  if (error) throw error;
}

/**
 * Every connection here is its own (useNewConnection): expo-sqlite otherwise hands back a cached
 * connection for the same file, which may still be open without the key (or with it) from an
 * earlier attempt or a JS reload, and PRAGMA key on it would not take effect.
 */
const openOwn = (name: string) => SQLite.openDatabaseAsync(name, { useNewConnection: true });

/** Opens a connection, runs `fn`, and always closes it. */
async function withConnection<T>(name: string, fn: (db: SQLite.SQLiteDatabase) => Promise<T>): Promise<T> {
  const db = await openOwn(name);
  try {
    return await fn(db);
  } finally {
    await db.closeAsync().catch(() => {});
  }
}

/** Copies a plain database into an encrypted one and swaps the files. */
async function encryptPlainDatabase(key: string): Promise<void> {
  await removeFiles(ENC_TMP);
  await withConnection(DB_NAME, async (plain) => {
    const uv = (await plain.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
    await plain.execAsync('PRAGMA wal_checkpoint(TRUNCATE);');
    await plain.execAsync(`ATTACH DATABASE '${SQLite.defaultDatabaseDirectory}/${ENC_TMP}' AS enc KEY "x'${key}'";`);
    try {
      await plain.getFirstAsync("SELECT sqlcipher_export('enc')");
      await plain.execAsync(`PRAGMA enc.user_version = ${Number(uv) || 0};`);
    } finally {
      await plain.execAsync('DETACH DATABASE enc;').catch(() => {});
    }
  });
  // Check the copy opens with the key before the plain file is removed
  const ok = await withConnection(ENC_TMP, async (check) => {
    await check.execAsync(keyPragma(key));
    return canRead(check);
  });
  if (!ok) {
    await removeFiles(ENC_TMP);
    throw new Error('Encrypting the offline database failed');
  }
  await removeFiles(DB_NAME);
  await FileSystem.moveAsync({ from: fileUri(ENC_TMP), to: fileUri(DB_NAME) });
}

/**
 * The first keyed-transaction version opened transactions by full path, which made an empty
 * copy at <folder>/<full path> and wrote there. Remove that stray folder; the real file is intact.
 */
async function removeStrayNestedCopy(): Promise<void> {
  const top = String(SQLite.defaultDatabaseDirectory).replace(/^\/+/, '').split('/')[0];
  if (!top) return;
  await FileSystem.deleteAsync(`file://${SQLite.defaultDatabaseDirectory}/${top}`, { idempotent: true }).catch(() => {});
}

/** Opens the main file with the key; null if the key doesn't open it (a plain file). */
async function openKeyed(key: string): Promise<SQLite.SQLiteDatabase | null> {
  const db = await openOwn(DB_NAME);
  try {
    await db.execAsync(keyPragma(key));
    if (await canRead(db)) return db;
  } catch {
    // falls through to close
  }
  await db.closeAsync().catch(() => {});
  return null;
}

async function openEncryptedDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!(await isCipherBuild())) return SQLite.openDatabaseAsync(DB_NAME);
  await removeStrayNestedCopy();

  let key = await SecureStore.getItemAsync(KEY_NAME);
  if (!key || !/^[0-9a-f]{64}$/.test(key)) {
    if (await exists(DB_NAME)) {
      const plain = await withConnection(DB_NAME, canRead);
      if (!plain) {
        // Encrypted file whose key is gone (e.g. files restored without the keystore): it can
        // never be read again. Keep it aside and start empty so the app still works.
        await FileSystem.moveAsync({ from: fileUri(DB_NAME), to: fileUri(`${DB_NAME}.unreadable-${Date.now()}`) });
        await removeFiles(DB_NAME);
      }
    }
    key = await newKey();
  }

  activeKey = key;
  const db = await openKeyed(key);
  if (db) return db;

  // Written before encryption was turned on: convert it once
  await encryptPlainDatabase(key);
  const enc = await openKeyed(key);
  if (!enc) throw new Error('Could not open the encrypted offline database');
  return enc;
}

export function getSqliteDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await openEncryptedDatabase();
      try {
        await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
        await migrate(db);
      } catch (e) {
        // Don't leave a half-set-up connection open: the next request opens a fresh one
        await db.closeAsync().catch(() => {});
        throw e;
      }
      return db;
    })();
    dbPromise.catch(() => {
      dbPromise = null;
    });
  }
  return dbPromise;
}

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version];
    const next = version + 1;
    await withExclusiveTxn(db, async (txn) => {
      await txn.execAsync(sql);
      await txn.execAsync(`PRAGMA user_version = ${next}`);
    });
    version = next;
  }
}

export async function getMeta(key: string): Promise<string | null> {
  const db = await getSqliteDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', key);
  return row?.value ?? null;
}

/** The account a session token belongs to, if any. */
export async function findUserIdByToken(token: string): Promise<string | null> {
  const db = await getSqliteDb();
  const row = await db.getFirstAsync<{ user_id: string }>('SELECT user_id FROM auth_tokens WHERE token = ?', token);
  return row?.user_id ?? null;
}

/**
 * Reads accounts into the same in-memory shape the offline API works on. With `onlyUserId`,
 * only that account's records are read (signed-in requests); sign-in reads every account.
 */
export async function loadFromSqlite(onlyUserId?: string): Promise<OfflineDatabase> {
  const db = await getSqliteDb();
  const out = createEmptyDatabase();
  const snap = emptySnapshot();

  for (const u of await db.getAllAsync<{ id: string; mobile: string }>('SELECT id, mobile FROM users')) {
    out.usersByMobile[u.mobile] = u.id;
  }
  const users = onlyUserId
    ? await db.getAllAsync<{ id: string; mobile: string; data: string; fertility_profile: string | null }>(
        'SELECT id, mobile, data, fertility_profile FROM users WHERE id = ?',
        onlyUserId
      )
    : await db.getAllAsync<{ id: string; mobile: string; data: string; fertility_profile: string | null }>(
        'SELECT id, mobile, data, fertility_profile FROM users'
      );
  const byId: Record<string, OfflineUserData> = {};
  for (const u of users) {
    const ud: OfflineUserData = {
      user: JSON.parse(u.data),
      fertilityProfile: u.fertility_profile ? JSON.parse(u.fertility_profile) : null,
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
    byId[u.id] = ud;
    out.userData[u.id] = ud;
    snap.users.set(u.id, userRowJson(u.mobile, ud));
  }

  for (const spec of COLLECTIONS) {
    const rows = onlyUserId
      ? await db.getAllAsync<{ user_id: string; id: string; seq: number; data: string }>(
          `SELECT user_id, id, seq, data FROM ${spec.table} WHERE user_id = ? ORDER BY seq`,
          onlyUserId
        )
      : await db.getAllAsync<{ user_id: string; id: string; seq: number; data: string }>(
          `SELECT user_id, id, seq, data FROM ${spec.table} ORDER BY user_id, seq`
        );
    const tableSnap = snap.collections.get(spec.table)!;
    for (const r of rows) {
      const ud = byId[r.user_id];
      if (!ud) continue;
      ud[spec.key].push(JSON.parse(r.data));
      tableSnap.set(rowKey(r.user_id, r.id), { json: r.data, seq: r.seq });
    }
  }

  for (const t of await db.getAllAsync<{ token: string; user_id: string }>('SELECT token, user_id FROM auth_tokens')) {
    out.tokens[t.token] = t.user_id;
    snap.tokens.set(t.token, t.user_id);
  }
  for (const s of await db.getAllAsync<{ id: string; data: string }>('SELECT id, data FROM otp_sessions')) {
    out.otpSessions[s.id] = JSON.parse(s.data);
    snap.otpSessions.set(s.id, s.data);
  }

  snapshots.set(out, snap);
  return out;
}

function userRowJson(mobile: string, ud: OfflineUserData): string {
  return JSON.stringify([mobile, ud.user, ud.fertilityProfile]);
}

/**
 * Writes what changed since `data` was loaded, in one exclusive transaction, so a crash never
 * leaves half a save and a parallel request's changes to other records are kept.
 */
export async function saveToSqlite(data: OfflineDatabase): Promise<void> {
  const db = await getSqliteDb();
  const before = snapshots.get(data) ?? emptySnapshot();
  const after = emptySnapshot();

  const mobileByUser: Record<string, string> = {};
  for (const [mobile, userId] of Object.entries(data.usersByMobile)) mobileByUser[userId] = mobile;

  await withExclusiveTxn(db, async (txn) => {
    // Users first: collection rows reference them
    for (const [userId, ud] of Object.entries(data.userData)) {
      const mobile = mobileByUser[userId] ?? ud.user?.mobile ?? userId;
      const json = userRowJson(mobile, ud);
      after.users.set(userId, json);
      if (before.users.get(userId) !== json) {
        await txn.runAsync(
          `INSERT INTO users (id, mobile, data, fertility_profile) VALUES (?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET mobile = excluded.mobile, data = excluded.data, fertility_profile = excluded.fertility_profile`,
          userId,
          mobile,
          JSON.stringify(ud.user ?? {}),
          ud.fertilityProfile ? JSON.stringify(ud.fertilityProfile) : null
        );
      }
    }

    for (const spec of COLLECTIONS) {
      const prev = before.collections.get(spec.table)!;
      const next = after.collections.get(spec.table)!;
      for (const [userId, ud] of Object.entries(data.userData)) {
        const raw: any[] = Array.isArray(ud[spec.key]) ? ud[spec.key] : [];
        for (const r of raw) if (r && !r.id) r.id = makeId();
        // A repeated id keeps its first record, the one the offline API's find() returns
        const seen = new Set<string>();
        const list = raw.filter((r) => r && !seen.has(String(r.id)) && seen.add(String(r.id)));
        const seqs = assignSeqs(list.map((r) => prev.get(rowKey(userId, String(r.id)))?.seq));
        for (let i = 0; i < list.length; i++) {
          const id = String(list[i].id);
          const key = rowKey(userId, id);
          const json = JSON.stringify(list[i]);
          next.set(key, { json, seq: seqs[i] });
          const old = prev.get(key);
          if (old && old.json === json && old.seq === seqs[i]) continue;
          await txn.runAsync(
            `INSERT INTO ${spec.table} (user_id, id, seq, data) VALUES (?, ?, ?, ?)
             ON CONFLICT(user_id, id) DO UPDATE SET seq = excluded.seq, data = excluded.data`,
            userId,
            id,
            seqs[i],
            json
          );
        }
      }
      for (const key of prev.keys()) {
        if (next.has(key)) continue;
        const [userId, id] = key.split('|');
        await txn.runAsync(`DELETE FROM ${spec.table} WHERE user_id = ? AND id = ?`, userId, id);
      }
    }

    for (const [token, userId] of Object.entries(data.tokens)) {
      after.tokens.set(token, userId);
      if (before.tokens.get(token) !== userId) {
        await txn.runAsync(
          'INSERT INTO auth_tokens (token, user_id) VALUES (?, ?) ON CONFLICT(token) DO UPDATE SET user_id = excluded.user_id',
          token,
          userId
        );
      }
    }
    for (const token of before.tokens.keys()) {
      if (!after.tokens.has(token)) await txn.runAsync('DELETE FROM auth_tokens WHERE token = ?', token);
    }

    for (const [id, session] of Object.entries(data.otpSessions)) {
      const json = JSON.stringify(session);
      after.otpSessions.set(id, json);
      if (before.otpSessions.get(id) !== json) {
        await txn.runAsync(
          'INSERT INTO otp_sessions (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data',
          id,
          json
        );
      }
    }
    for (const id of before.otpSessions.keys()) {
      if (!after.otpSessions.has(id)) await txn.runAsync('DELETE FROM otp_sessions WHERE id = ?', id);
    }

    // Deleted accounts go last, after their rows were removed above
    for (const userId of before.users.keys()) {
      if (!after.users.has(userId)) await txn.runAsync('DELETE FROM users WHERE id = ?', userId);
    }
  });

  snapshots.set(data, after);
}

/**
 * Gives every record a sort position: kept rows keep theirs, new rows slot between their
 * neighbours, so unshift / push / filter in the offline API keep their order with few writes.
 */
function assignSeqs(known: Array<number | undefined>): number[] {
  const out: number[] = new Array(known.length);
  for (let i = 0; i < known.length; i++) {
    if (known[i] !== undefined) {
      out[i] = known[i]!;
      continue;
    }
    const prev = i > 0 ? out[i - 1] : undefined;
    let next: number | undefined;
    for (let j = i + 1; j < known.length; j++) {
      if (known[j] !== undefined) {
        next = known[j];
        break;
      }
    }
    if (prev !== undefined && next !== undefined && next > prev) out[i] = (prev + next) / 2;
    else if (prev !== undefined) out[i] = prev + 1;
    else if (next !== undefined) out[i] = next - 1;
    else out[i] = 0;
  }
  return out;
}

export async function setMeta(key: string, value: string): Promise<void> {
  const db = await getSqliteDb();
  await db.runAsync(
    'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    value
  );
}

/** Empties every table, so a failed import can start again from a clean file. */
export async function clearSqlite(): Promise<void> {
  const db = await getSqliteDb();
  await withExclusiveTxn(db, async (txn) => {
    for (const spec of COLLECTIONS) await txn.runAsync(`DELETE FROM ${spec.table}`);
    await txn.runAsync('DELETE FROM auth_tokens');
    await txn.runAsync('DELETE FROM otp_sessions');
    await txn.runAsync('DELETE FROM users');
    await txn.runAsync('DELETE FROM meta');
  });
}

/** Row counts per table, used to verify the one-time import. */
export async function countRows(): Promise<Record<string, number>> {
  const db = await getSqliteDb();
  const counts: Record<string, number> = {};
  for (const table of ['users', 'auth_tokens', ...COLLECTIONS.map((c) => c.table)]) {
    const row = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
    counts[table] = row?.n ?? 0;
  }
  return counts;
}
