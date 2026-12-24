import { useEffect, useState } from 'react';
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

let prefs: VoicePrefs = { speechLang: '', offered: [] };
let loaded = false;
const listeners = new Set<(p: VoicePrefs) => void>();

async function load() {
  if (loaded) return;
  try {
    const raw = await getStoredValue(KEY);
    if (raw) prefs = { ...prefs, ...(JSON.parse(raw) as Partial<VoicePrefs>) };
  } catch {
    // keep defaults
  }
  loaded = true;
  listeners.forEach((l) => l(prefs));
}
void load();

async function save(next: VoicePrefs) {
  prefs = next;
  listeners.forEach((l) => l(prefs));
  await setStoredValue(KEY, JSON.stringify(prefs)).catch(() => {});
}

export function getVoicePrefs(): VoicePrefs {
  return prefs;
}

export function setSpeechLang(lang: Language | ''): Promise<void> {
  return save({ ...prefs, speechLang: lang });
}

export function markVoiceOffered(locale: string): Promise<void> {
  return save({ ...prefs, offered: [...new Set([...prefs.offered, locale])] });
}

export function useVoicePrefs(): VoicePrefs {
  const [p, setP] = useState(prefs);
  useEffect(() => {
    listeners.add(setP);
    void load();
    return () => {
      listeners.delete(setP);
    };
  }, []);
  return p;
}
