import { create } from 'zustand';
import { getStoredValue, setStoredValue } from '../api/client';
import type { Language } from '../i18n/translations';

/**
 * The language she speaks into the mic, which can differ from the app's language (English app,
 * Hindi speech). Empty means "same as the app". Also which offline voice packs were offered, so
 * the download prompt is shown once per language. Saved on the phone.
 */
const KEY = 'alphamom_voice_prefs';

export interface VoicePrefs {
  speechLang: Language | '';
  offered: string[];
}

export const useVoicePrefs = create<VoicePrefs>(() => ({ speechLang: '', offered: [] }));

async function load() {
  const initial = useVoicePrefs.getState();
  try {
    const raw = await getStoredValue(KEY);
    if (raw && initial === useVoicePrefs.getState()) useVoicePrefs.setState(JSON.parse(raw) as Partial<VoicePrefs>);
  } catch {
    // keep defaults
  }
}
void load();

async function save(next: VoicePrefs) {
  useVoicePrefs.setState(next, true);
  await setStoredValue(KEY, JSON.stringify(next)).catch(() => {});
}

export function getVoicePrefs(): VoicePrefs {
  return useVoicePrefs.getState();
}

export function setSpeechLang(lang: Language | ''): Promise<void> {
  return save({ ...getVoicePrefs(), speechLang: lang });
}

export function markVoiceOffered(locale: string): Promise<void> {
  return save({ ...getVoicePrefs(), offered: [...new Set([...getVoicePrefs().offered, locale])] });
}
