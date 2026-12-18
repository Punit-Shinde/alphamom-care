import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { getSqliteDb } from './sqliteStore';

/**
 * Key-value storage for private app data (Alphi chat history) inside the encrypted SQLite file.
 * Same calls as AsyncStorage. On web, or if SQLite can't open, it falls back to AsyncStorage
 * so the feature still works.
 */
async function db() {
  if (Platform.OS === 'web') return null;
  try {
    return await getSqliteDb();
  } catch {
    return null;
  }
}

export const secureKv = {
  async getItem(key: string): Promise<string | null> {
    const d = await db();
    if (!d) return AsyncStorage.getItem(key);
    const row = await d.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
    return row?.value ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    const d = await db();
    if (!d) return AsyncStorage.setItem(key, value);
    await d.runAsync(
      'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      key,
      value
    );
  },
  async removeItem(key: string): Promise<void> {
    const d = await db();
    if (!d) return AsyncStorage.removeItem(key);
    await d.runAsync('DELETE FROM kv WHERE key = ?', key);
  },
  async multiRemove(keys: string[]): Promise<void> {
    const d = await db();
    if (!d) return AsyncStorage.multiRemove(keys);
    for (const k of keys) await d.runAsync('DELETE FROM kv WHERE key = ?', k);
  },
  /** Moves keys still in plain AsyncStorage into the encrypted store, then removes the plain copies. */
  async adoptFromAsyncStorage(match: (key: string) => boolean): Promise<void> {
    const d = await db();
    if (!d) return;
    const keys = (await AsyncStorage.getAllKeys()).filter(match);
    if (!keys.length) return;
    for (const [k, v] of await AsyncStorage.multiGet(keys)) {
      if (v != null) await this.setItem(k, v);
    }
    await AsyncStorage.multiRemove(keys);
  },
};
