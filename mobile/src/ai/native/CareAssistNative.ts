import { PermissionsAndroid, Platform } from 'react-native';
import { requireOptionalNativeModule, type EventSubscription } from 'expo';
import type { Language } from '../../i18n/translations';

interface CareAssistNativeModule {
  isVoiceAvailable(): boolean;
  recognizeTextFromImage(uri: string): Promise<string>;
  startListening(locale: string): Promise<boolean>;
  stopListening(): Promise<boolean>;
  addListener(
    event: 'onSpeechResult' | 'onSpeechError' | 'onSpeechEnd',
    listener: (payload: any) => void
  ): EventSubscription;
}

const native: CareAssistNativeModule | null =
  Platform.OS === 'android' ? requireOptionalNativeModule<CareAssistNativeModule>('CareAssist') : null;

export function isOnDeviceOcrSupported(): boolean {
  return native != null;
}

export function isVoiceInputSupported(): boolean {
  if (Platform.OS === 'web') {
    const w = globalThis as any;
    return Boolean(w?.SpeechRecognition || w?.webkitSpeechRecognition);
  }
  return Boolean(native?.isVoiceAvailable());
}

export function langToSpeechLocale(lang: Language): string {
  if (lang === 'hi') return 'hi-IN';
  if (lang === 'mr') return 'mr-IN';
  return 'en-IN';
}

export async function recognizeImageText(uri: string): Promise<string> {
  if (!native) {
    throw new Error('On-device image OCR requires the native Android development build.');
  }
  return await native.recognizeTextFromImage(uri);
}

export async function requestMicPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
  return granted === PermissionsAndroid.RESULTS.GRANTED;
}

export function startVoiceDictation(
  lang: Language,
  handlers: {
    onTranscript: (text: string, isFinal: boolean) => void;
    onEnd: () => void;
    onError: (msg: string) => void;
  }
): () => void {
  const locale = langToSpeechLocale(lang);

  if (Platform.OS === 'web') {
    const w = globalThis as any;
    const SpeechRec = w?.SpeechRecognition || w?.webkitSpeechRecognition;
    if (!SpeechRec) {
      handlers.onError('Voice input is not supported in this browser.');
      return () => {};
    }
    const rec = new SpeechRec();
    rec.lang = locale;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (event: any) => {
      const res = event.results?.[event.results.length - 1];
      if (!res) return;
      const transcript = res[0]?.transcript || '';
      handlers.onTranscript(transcript, Boolean(res.isFinal));
    };
    rec.onerror = (e: any) => handlers.onError(String(e?.error || 'Voice error'));
    rec.onend = () => handlers.onEnd();
    rec.start();
    return () => {
      try {
        rec.stop();
      } catch {}
    };
  }

  if (!native) {
    handlers.onError('Voice input requires a native development build.');
    return () => {};
  }

  const subs: EventSubscription[] = [];
  subs.push(
    native.addListener('onSpeechResult', (p: { text?: string; isFinal?: boolean }) => {
      if (p?.text) handlers.onTranscript(p.text, Boolean(p.isFinal));
    })
  );
  subs.push(
    native.addListener('onSpeechEnd', () => {
      handlers.onEnd();
    })
  );
  subs.push(
    native.addListener('onSpeechError', (p: { code?: number }) => {
      handlers.onError(`Speech error (${p?.code ?? 'unknown'})`);
      handlers.onEnd();
    })
  );

  void (async () => {
    const ok = await requestMicPermission();
    if (!ok) {
      handlers.onError('Microphone permission denied.');
      handlers.onEnd();
      return;
    }
    try {
      await native.startListening(locale);
    } catch (e: any) {
      handlers.onError(e?.message || 'Could not start microphone.');
      handlers.onEnd();
    }
  })();

  return () => {
    void native.stopListening().catch(() => {});
    subs.forEach((s) => s.remove());
  };
}
