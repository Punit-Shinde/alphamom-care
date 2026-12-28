import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { renderPdfPages } from '../../../ai/native/CareAssistNative';
import { ai } from '../../../ai/i18n';
import { t, type Language } from '../../../i18n/translations';
import { showAppAlert } from '../../CommonUI';

/** Up to this many pages in one scan (a report of several pages, a long bill). */
export const MAX_PAGES = 10;

/** Turns picked files into page images: photos as they are, each PDF page as its own image. */
export async function filesToPages(uris: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const uri of uris) {
    if (/\.pdf($|\?)/i.test(uri) || uri.startsWith('data:application/pdf')) {
      out.push(...(await renderPdfPages(uri, MAX_PAGES - out.length).catch(() => [])));
    } else out.push(uri);
    if (out.length >= MAX_PAGES) break;
  }
  return out.slice(0, MAX_PAGES);
}

/** A PDF page the native reader rendered into the cache ("pdf-<stamp>-<page>.png"). */
export function isPdfPageImage(uri: string): boolean {
  return /\/pdf-\d+-\d+\.png$/.test(uri);
}

/** Deletes the PDF page images among these uris: they are only needed while the scan is open. */
export async function discardPdfPages(uris: Iterable<string>): Promise<void> {
  const pages = [...new Set(uris)].filter(isPdfPageImage);
  await Promise.all(pages.map((u) => FileSystem.deleteAsync(u, { idempotent: true }).catch(() => undefined)));
}

async function fromCamera(lang: Language): Promise<string[]> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    showAppAlert({ title: t(lang, 'scanBillBtn'), message: t(lang, 'scanPermissionNeeded') });
    return [];
  }
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
  return res.canceled ? [] : res.assets.map((a) => a.uri);
}

async function fromGallery(lang: Language): Promise<string[]> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    showAppAlert({ title: t(lang, 'scanBillBtn'), message: t(lang, 'scanPermissionNeeded') });
    return [];
  }
  // Several photos at once: the pages of one report
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9, allowsMultipleSelection: true, selectionLimit: MAX_PAGES });
  return res.canceled ? [] : res.assets.map((a) => a.uri);
}

async function fromPdf(): Promise<string[]> {
  const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.[0]) return [];
  return filesToPages([res.assets[0].uri.endsWith('.pdf') ? res.assets[0].uri : `${res.assets[0].uri}#.pdf`]);
}

export type ScanSource = 'camera' | 'gallery' | 'pdf';

/** Pages from one source the user already chose (the chat's "+" menu); [] when cancelled. */
export function pickScanPagesFrom(lang: Language, source: ScanSource): Promise<string[]> {
  const fn = source === 'camera' ? () => fromCamera(lang) : source === 'gallery' ? () => fromGallery(lang) : fromPdf;
  return fn().catch(() => []);
}

/** Asks camera, gallery or PDF, and returns the page images picked ([] when cancelled). */
export function pickScanPages(lang: Language): Promise<string[]> {
  return new Promise((resolve) => {
    const run = (fn: () => Promise<string[]>) => () => void fn().then(resolve, () => resolve([]));
    showAppAlert({
      title: t(lang, 'scanBillBtn'),
      message: t(lang, 'selectOptionSub'),
      buttons: [
        { label: t(lang, 'scanTakePhoto'), onPress: run(() => fromCamera(lang)) },
        { label: t(lang, 'scanChooseGallery'), onPress: run(() => fromGallery(lang)) },
        { label: ai(lang, 'sc_pickPdf'), onPress: run(fromPdf) },
        { label: t(lang, 'cancel'), tone: 'cancel', onPress: () => resolve([]) },
      ],
    });
  });
}
