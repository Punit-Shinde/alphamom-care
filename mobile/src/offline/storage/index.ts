import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COLLECTIONS } from './schema';
import {
  clearSqlite,
  countRows,
  findUserIdByToken,
  getMeta,
  loadFromSqlite,
  saveToSqlite,
  setMeta,
} from './sqliteStore';
import { createEmptyDatabase, type OfflineDatabase } from './types';

export type { OfflineDatabase, OfflineUserData } from './types';

/** Where offline mode kept everything before SQLite. Left in place after import as a backup. */
const LEGACY_BLOB_KEY = 'alphamom_offline_db_v1';
/** Set once the blob is safely in SQLite; from then on SQLite is the only store. */
const STORAGE_FLAG_KEY = 'alphamom_offline_storage';
const IMPORT_META_KEY = 'legacy_blob_imported_at';
/** How long the old blob is kept as a backup after a successful import. */
const LEGACY_BACKUP_DAYS = 30;

let ready: Promise<'sqlite' | 'blob'> | null = null;

async function readLegacyBlob(): Promise<OfflineDatabase | null> {
  const raw = await AsyncStorage.getItem(LEGACY_BLOB_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return { ...createEmptyDatabase(), ...parsed };
  } catch {
    return null;
  }
}

/** Unique records per table in the blob, to check the import wrote every one of them. */
function expectedCounts(blob: OfflineDatabase): Record<string, number> {
  const userIds = Object.keys(blob.userData);
  const counts: Record<string, number> = {
    users: userIds.length,
    auth_tokens: Object.values(blob.tokens).filter((uid) => blob.userData[uid]).length,
  };
  for (const spec of COLLECTIONS) {
    let n = 0;
    for (const uid of userIds) {
      const list: any[] = Array.isArray(blob.userData[uid][spec.key]) ? blob.userData[uid][spec.key] : [];
      // Records without an id get one on import; duplicates collapse into one row
      n += new Set(list.map((r, i) => (r?.id ? String(r.id) : `new-${i}`))).size;
    }
    counts[spec.table] = n;
  }
  return counts;
}

/**
 * One-time move of the AsyncStorage blob into SQLite, in a single transaction, then checked
 * table by table. Until it succeeds, offline mode keeps using the blob, so a failed import
 * never loses or hides data.
 */
async function importLegacyBlob(): Promise<void> {
  const importedAt = await getMeta(IMPORT_META_KEY);
  if (importedAt) {
    if (Date.now() - new Date(importedAt).getTime() > LEGACY_BACKUP_DAYS * 86_400_000) {
      await AsyncStorage.removeItem(LEGACY_BLOB_KEY);
    }
    return;
  }
  const blob = await readLegacyBlob();
  if (blob) await copyBlobIntoSqlite(blob);
  await setMeta(IMPORT_META_KEY, new Date().toISOString());
}

async function copyBlobIntoSqlite(blob: OfflineDatabase): Promise<void> {
  // Start clean, in case an earlier attempt stopped part way
  await clearSqlite();
  // Tokens of deleted accounts would break the users foreign key
  for (const [token, uid] of Object.entries(blob.tokens)) {
    if (!blob.userData[uid]) delete blob.tokens[token];
  }
  for (const [mobile, uid] of Object.entries(blob.usersByMobile)) {
    if (!blob.userData[uid]) delete blob.usersByMobile[mobile];
  }
  const expected = expectedCounts(blob);
  await saveToSqlite(blob);
  const actual = await countRows();
  const mismatched = Object.keys(expected).filter((t) => actual[t] !== expected[t]);
  if (mismatched.length) {
    await clearSqlite();
    throw new Error(`Offline data import check failed for: ${mismatched.join(', ')}`);
  }
}

function chooseStore(): Promise<'sqlite' | 'blob'> {
  if (!ready) {
    ready = (async () => {
      if (Platform.OS === 'web') return 'blob';
      const flag = await AsyncStorage.getItem(STORAGE_FLAG_KEY);
      try {
        await importLegacyBlob();
        if (flag !== 'sqlite') await AsyncStorage.setItem(STORAGE_FLAG_KEY, 'sqlite');
        return 'sqlite';
      } catch (err) {
        // Once data lives in SQLite, falling back would show stale blob data: surface the error
        if (flag === 'sqlite') throw err;
        console.warn('Offline storage stays on AsyncStorage:', err);
        return 'blob';
      }
    })();
    ready.catch(() => {
      ready = null;
    });
  }
  return ready;
}

/** Loads the store; with the request's token, only that account is read from SQLite. */
export async function loadDb(token?: string | null): Promise<OfflineDatabase> {
  if ((await chooseStore()) === 'sqlite') {
    const userId = token ? await findUserIdByToken(token) : null;
    return loadFromSqlite(userId ?? undefined);
  }
  return (await readLegacyBlob()) ?? createEmptyDatabase();
}

export async function saveDb(db: OfflineDatabase): Promise<void> {
  if ((await chooseStore()) === 'sqlite') return saveToSqlite(db);
  await AsyncStorage.setItem(LEGACY_BLOB_KEY, JSON.stringify(db));
}

/** Tester tools: empties the store (every account) and keeps the old blob from being imported again. */
export async function wipeOfflineData(): Promise<void> {
  if ((await chooseStore()) === 'sqlite') {
    await clearSqlite();
    await setMeta(IMPORT_META_KEY, new Date().toISOString());
  }
  await AsyncStorage.removeItem(LEGACY_BLOB_KEY);
}

/** Tester tools: replaces the whole store (every account) with a saved copy. */
export async function replaceOfflineData(copy: OfflineDatabase): Promise<void> {
  const next: OfflineDatabase = { ...createEmptyDatabase(), ...copy };
  // Tokens or numbers of accounts not in the copy would break the users foreign key
  for (const [token, uid] of Object.entries(next.tokens)) if (!next.userData[uid]) delete next.tokens[token];
  for (const [mobile, uid] of Object.entries(next.usersByMobile)) if (!next.userData[uid]) delete next.usersByMobile[mobile];
  await wipeOfflineData();
  await saveDb(next);
}

/** Tester tools: rows per table; on web (no SQLite) counted from the stored blob. */
export async function countOfflineRows(): Promise<Record<string, number>> {
  if ((await chooseStore()) === 'sqlite') return countRows();
  return expectedCounts((await readLegacyBlob()) ?? createEmptyDatabase());
}
