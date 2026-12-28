import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import type { OfflineDatabase } from '../offline/storage';

/**
 * Tester tools: named copies of the whole offline store. The list lives in AsyncStorage; each copy
 * is a JSON file in the app's documents folder (on web, an AsyncStorage entry, i.e. localStorage).
 */
export interface SnapshotInfo {
  id: string;
  name: string;
  savedAt: string;
  /** Bytes of the saved JSON. */
  size: number;
}

const INDEX_KEY = 'devtools_snapshots_v1';
const WEB_KEY = (id: string) => `devtools_snapshot_${id}`;
const DIR = `${FileSystem.documentDirectory ?? ''}dev-snapshots/`;
const fileOf = (id: string) => `${DIR}${id}.json`;
const isWeb = Platform.OS === 'web';

export async function listSnapshots(): Promise<SnapshotInfo[]> {
  try {
    const raw = await AsyncStorage.getItem(INDEX_KEY);
    const list = raw ? (JSON.parse(raw) as SnapshotInfo[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

async function writeIndex(list: SnapshotInfo[]): Promise<void> {
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(list));
}

export async function saveSnapshot(name: string, db: OfflineDatabase): Promise<SnapshotInfo> {
  const id = String(Date.now());
  const json = JSON.stringify(db);
  if (isWeb) {
    await AsyncStorage.setItem(WEB_KEY(id), json);
  } else {
    await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => undefined);
    await FileSystem.writeAsStringAsync(fileOf(id), json);
  }
  const info: SnapshotInfo = { id, name: name.trim() || `Snapshot ${new Date().toLocaleString()}`, savedAt: new Date().toISOString(), size: json.length };
  await writeIndex([info, ...(await listSnapshots())]);
  return info;
}

export async function readSnapshot(id: string): Promise<OfflineDatabase> {
  const raw = isWeb ? await AsyncStorage.getItem(WEB_KEY(id)) : await FileSystem.readAsStringAsync(fileOf(id));
  if (!raw) throw new Error('Snapshot file is missing');
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || !parsed.userData) throw new Error('Snapshot file is not a database copy');
  return parsed as OfflineDatabase;
}

export async function deleteSnapshot(id: string): Promise<void> {
  if (isWeb) await AsyncStorage.removeItem(WEB_KEY(id));
  else await FileSystem.deleteAsync(fileOf(id), { idempotent: true });
  await writeIndex((await listSnapshots()).filter((s) => s.id !== id));
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
