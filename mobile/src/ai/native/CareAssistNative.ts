import { PermissionsAndroid, Platform } from 'react-native';
import { requireOptionalNativeModule, type EventSubscription } from 'expo';
import { t, type Language } from '../../i18n/translations';

interface CareAssistNativeModule {
  isVoiceAvailable(): boolean;
  recognizeTextFromImage(uri: string): Promise<string>;
  startListening(locale: string): Promise<boolean>;
  stopListening(): Promise<boolean>;
  isAppInstalled?(packageName: string): boolean;
  sendFileToApp?(fileUri: string, mimeType: string, packageName: string, title: string): Promise<boolean>;
  addListener(
    event: 'onSpeechResult' | 'onSpeechError' | 'onSpeechEnd',
    listener: (payload: any) => void
  ): EventSubscription;
}

const native: CareAssistNativeModule | null =
  Platform.OS === 'android' ? requireOptionalNativeModule<CareAssistNativeModule>('CareAssist') : null;

const GOOGLE_DRIVE_PACKAGE = 'com.google.android.apps.docs';

/** Whether the Google Drive app is installed and this build can hand it a file (Android only). */
export function canSendToGoogleDrive(): boolean {
  if (typeof native?.sendFileToApp !== 'function' || typeof native.isAppInstalled !== 'function') return false;
  try {
    return native.isAppInstalled(GOOGLE_DRIVE_PACKAGE);
  } catch {
    return false;
  }
}

/** Opens Google Drive's "Save to Drive" screen with the file. False if Drive isn't installed. */
export async function sendFileToGoogleDrive(fileUri: string, mimeType: string, title: string): Promise<boolean> {
  if (!native?.sendFileToApp) return false;
  return native.sendFileToApp(fileUri, mimeType, GOOGLE_DRIVE_PACKAGE, title);
}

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

/** Plain words for Android SpeechRecognizer error codes, instead of "Speech error (7)". */
function speechErrorMessage(lang: Language, code: number | string | undefined): string {
  switch (code) {
    case 6: // speech timeout: nothing was said
    case 7: // no match: nothing understood
    case 'no-speech':
    case 'no-match':
      return t(lang, 'voiceNoMatch');
    case 1:
    case 2:
    case 4:
    case 11:
    case 'network':
      return t(lang, 'voiceNetwork');
    case 3:
    case 'audio-capture':
      return t(lang, 'voiceMicBusy');
    case 9:
    case 'not-allowed':
      return t(lang, 'voiceNoPermission');
    case 12:
    case 13:
    case 'language-not-supported':
      return t(lang, 'voiceLangUnavailable');
    default:
      return `${t(lang, 'voiceGenericError')} (${code ?? '?'})`;
  }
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
    rec.onerror = (e: any) => {
      if (e?.error === 'aborted') return; // the user pressed stop
      handlers.onError(speechErrorMessage(lang, e?.error));
    };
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
  // Every way a session ends removes its listeners exactly once, or they pile up across sessions
  let finished = false;
  /** Set when the user pressed stop: the last words still arrive, but no error is shown. */
  let stoppedByUser = false;
  let stopTimer: ReturnType<typeof setTimeout> | null = null;
  let busyRetried = false;
  const finish = (error?: string) => {
    if (finished) return;
    finished = true;
    if (stopTimer) clearTimeout(stopTimer);
    subs.forEach((s) => s.remove());
    if (error && !stoppedByUser) handlers.onError(error);
    handlers.onEnd();
  };
  const start = async () => {
    try {
      await native.startListening(locale);
    } catch (e: any) {
      finish(e?.message || t(lang, 'voiceMicBusy'));
    }
  };
  subs.push(
    native.addListener('onSpeechResult', (p: { text?: string; isFinal?: boolean }) => {
      if (!finished && p?.text) handlers.onTranscript(p.text, Boolean(p.isFinal));
    })
  );
  subs.push(native.addListener('onSpeechEnd', () => finish()));
  subs.push(
    native.addListener('onSpeechError', (p: { code?: number }) => {
      // Recognizer still busy with the last session (quick re-tap): try once more
      if (p?.code === 8 && !busyRetried && !stoppedByUser) {
        busyRetried = true;
        setTimeout(() => !finished && void start(), 400);
        return;
      }
      // After stop, a "client" or "no match" error only means the session closed
      if (stoppedByUser && (p?.code === 5 || p?.code === 7 || p?.code === 6)) return finish();
      finish(speechErrorMessage(lang, p?.code));
    })
  );

  void (async () => {
    const ok = await requestMicPermission();
    if (finished || stoppedByUser) return finish(); // stopped while the permission prompt was open
    if (!ok) return finish(t(lang, 'voiceNoPermission'));
    await start();
  })();

  return () => {
    if (finished || stoppedByUser) return;
    stoppedByUser = true;
    void native.stopListening().catch(() => {});
    // Keep listening for the final words for a moment, then let go regardless
    stopTimer = setTimeout(() => finish(), 3000);
  };
}
