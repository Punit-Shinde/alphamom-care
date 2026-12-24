import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { savePhotoRedacted } from '../ai/native/CareAssistNative';

/**
 * Prescription and report photos kept with the medicine or note made from them. On the phone a
 * photo is a file under files/photos and the record keeps its name ("photos/scan-1.jpg"), so a
 * restored backup on another phone still finds it. On the web (tests) the record keeps the
 * picture itself as a data URI. Backups carry the pictures (see photosForBackup).
 */

const PREFIX = 'photos/';

/** About 300 KB: long side 1600 px, JPEG quality 70. */
const MAX_SIDE = 1600;

/**
 * Saves a photo to keep. `hide` boxes (in the photo's pixels) are painted black into the saved
 * file itself, so hidden parts never reach a backup. Returns what the record stores.
 */
export async function keepScanPhoto(uri: string, hide: number[][] = []): Promise<string> {
  if (Platform.OS !== 'web') {
    const name = await savePhotoRedacted(uri, hide, MAX_SIDE, 70).catch(() => '');
    if (name) return name;
  }
  // Web, or an older native build: shrunk only (on the web the hidden parts stay covered on screen)
  const full = await ImageManipulator.manipulate(uri).renderAsync();
  const ctx = ImageManipulator.manipulate(uri);
  // Shrunk only when larger than 1600 px on the long side, never stretched
  if (Math.max(full.width, full.height) > MAX_SIDE) ctx.resize(full.width >= full.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  const img = await ctx.renderAsync();
  const saved = await img.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: Platform.OS === 'web' });
  if (Platform.OS === 'web') return `data:image/jpeg;base64,${saved.base64}`;
  const dir = `${FileSystem.documentDirectory}${PREFIX}`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  const name = `scan-${Date.now()}.jpg`;
  await FileSystem.copyAsync({ from: saved.uri, to: `${dir}${name}` });
  return `${PREFIX}${name}`;
}

/** The address to show a kept photo from. */
export function scanPhotoSrc(ref: string | undefined | null): string {
  if (!ref) return '';
  if (ref.startsWith(PREFIX)) return `${FileSystem.documentDirectory}${ref}`;
  return ref;
}

/**
 * Removes kept photos no record points to any more (the medicine or note was deleted). Only
 * files older than a day go, so a photo being saved right now, or one an Undo can still bring
 * back, is never removed.
 */
export async function cleanOrphanPhotos(data: { medicines?: any[]; careNotes?: any[] }): Promise<number> {
  if (Platform.OS === 'web') return 0;
  const dir = `${FileSystem.documentDirectory}${PREFIX}`;
  const names = await FileSystem.readDirectoryAsync(dir).catch(() => [] as string[]);
  if (!names.length) return 0;
  const keep = new Set(photoRefs(data));
  const dayAgo = Date.now() / 1000 - 24 * 3600;
  let n = 0;
  for (const name of names) {
    if (keep.has(`${PREFIX}${name}`)) continue;
    const info = await FileSystem.getInfoAsync(`${dir}${name}`).catch(() => null);
    if (!info?.exists || (info.modificationTime ?? 0) > dayAgo) continue;
    await FileSystem.deleteAsync(`${dir}${name}`, { idempotent: true }).catch(() => {});
    n += 1;
  }
  return n;
}

/** Every photo the records point to. */
export function photoRefs(data: { medicines?: any[]; careNotes?: any[] }): string[] {
  return [...(data.medicines ?? []), ...(data.careNotes ?? [])]
    .map((r) => String(r?.photoUri || ''))
    .filter((r) => r.startsWith(PREFIX));
}

/** The pictures for a backup: { "photos/x.jpg": base64 }. */
export async function photosForBackup(data: { medicines?: any[]; careNotes?: any[] }): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  if (Platform.OS === 'web') return out;
  for (const ref of [...new Set(photoRefs(data))]) {
    try {
      out[ref] = await FileSystem.readAsStringAsync(`${FileSystem.documentDirectory}${ref}`, { encoding: FileSystem.EncodingType.Base64 });
    } catch {
      // the file is gone: the record keeps its other details
    }
  }
  return out;
}

/** Writes the pictures of a restored backup back to files/photos (existing ones are kept). */
export async function restoreBackupPhotos(photos: unknown): Promise<number> {
  if (!photos || typeof photos !== 'object' || Platform.OS === 'web') return 0;
  const dir = `${FileSystem.documentDirectory}${PREFIX}`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  let n = 0;
  for (const [ref, b64] of Object.entries(photos as Record<string, unknown>)) {
    // Only plain names inside photos/: a backup cannot write anywhere else
    if (!/^photos\/[\w.-]+\.(?:jpg|jpeg|png)$/i.test(ref) || typeof b64 !== 'string') continue;
    const path = `${FileSystem.documentDirectory}${ref}`;
    const info = await FileSystem.getInfoAsync(path).catch(() => ({ exists: false }));
    if (info.exists) continue;
    await FileSystem.writeAsStringAsync(path, b64, { encoding: FileSystem.EncodingType.Base64 });
    n += 1;
  }
  return n;
}
