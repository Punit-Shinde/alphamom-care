import { PermissionsAndroid, Platform } from 'react-native';
import { requireOptionalNativeModule, type EventSubscription } from 'expo';
import { t, type Language } from '../../i18n/translations';

interface CareAssistNativeModule {
  isVoiceAvailable(): boolean;
  recognizeTextFromImage(uri: string): Promise<string>;
  startListening(locale: string): Promise<boolean>;
  startListeningWith?(locale: string, preferOffline: boolean): Promise<boolean>;
  /** Newer builds: every speech event carries this session id. */
  startListeningFor?(locale: string, preferOffline: boolean, sessionId: string): Promise<boolean>;
  /** Newer builds: ends the current session at once, no more events from it. */
  cancelListening?(): Promise<boolean>;
  recognizeTextLayout?(uri: string): Promise<OcrLayout>;
  renderPdfPages?(uri: string, maxPages: number): Promise<string[]>;
  takeSharedFiles?(): string[];
  savePhotoRedacted?(uri: string, boxes: number[][], maxSide: number, quality: number): Promise<string>;
  isOfflineVoiceAvailable?(): boolean;
  downloadOfflineVoice?(locale: string): Promise<boolean>;
  stopListening(): Promise<boolean>;
  isAppInstalled?(packageName: string): boolean;
  sendFileToApp?(fileUri: string, mimeType: string, packageName: string, title: string): Promise<boolean>;
  addListener(
    event: 'onSpeechResult' | 'onSpeechError' | 'onSpeechEnd' | 'onShareIntent',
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

/** One word read from a photo, with its box in the photo's pixels [left, top, right, bottom]. */
export interface OcrWord {
  text: string;
  box: [number, number, number, number];
}
/** One printed row: its words left to right. */
export interface OcrRow {
  text: string;
  box: [number, number, number, number];
  words: OcrWord[];
}
/** What the reader found on a photo, and the photo size the boxes are measured against. */
export interface OcrLayout {
  width: number;
  height: number;
  rows: OcrRow[];
}

/**
 * Browser tests only (development web build): a page sets window.__fakeOcrLayout to the text a
 * photo should read as, since the phone's text reader does not run in a browser.
 */
function fakeOcr(): OcrLayout | null {
  if (!__DEV__ || Platform.OS !== 'web') return null;
  return ((globalThis as any).__fakeOcrLayout as OcrLayout | undefined) ?? null;
}

/** Reads a photo into rows of words with their boxes (the scan screen draws them over the photo). */
export async function recognizeImageLayout(uri: string): Promise<OcrLayout> {
  const fake = fakeOcr();
  if (fake) return fake;
  if (!native) throw new Error('On-device image OCR requires the native Android development build.');
  if (native.recognizeTextLayout) return await native.recognizeTextLayout(uri);
  // An older native build: plain text only, one row per line without boxes
  const text = await native.recognizeTextFromImage(uri);
  return { width: 0, height: 0, rows: text.split('\n').filter(Boolean).map((line) => ({ text: line, box: [0, 0, 0, 0], words: [] })) };
}

/** PDF pages as PNG files (Android); [] when this build cannot. */
export async function renderPdfPages(uri: string, maxPages = 5): Promise<string[]> {
  if (!native?.renderPdfPages) return [];
  return await native.renderPdfPages(uri, maxPages);
}

/** Saves a photo to keep with a record, hidden parts painted black, shrunk; '' when this build cannot. */
export async function savePhotoRedacted(uri: string, boxes: number[][], maxSide = 1600, quality = 70): Promise<string> {
  if (!native?.savePhotoRedacted) return '';
  return await native.savePhotoRedacted(uri, boxes, maxSide, quality);
}

/** Photos or PDFs shared into the app ("Share > AlphaMom Care"); each is handed over once. */
export function takeSharedFiles(): string[] {
  try {
    return native?.takeSharedFiles?.() ?? [];
  } catch {
    return [];
  }
}

/** Called when a photo or PDF is shared into the app while it is open. */
export function onShareIntent(listener: () => void): () => void {
  if (!native?.takeSharedFiles) return () => {};
  const sub = native.addListener('onShareIntent', listener);
  return () => sub.remove();
}

/** Whether this phone can recognise speech offline (Android 12+). */
export function isOfflineVoiceAvailable(): boolean {
  try {
    return Boolean(native?.isOfflineVoiceAvailable?.());
  } catch {
    return false;
  }
}

/** Asks Android to download the offline speech pack for a language. False when this phone cannot. */
export async function downloadOfflineVoice(locale: string): Promise<boolean> {
  try {
    return Boolean(await native?.downloadOfflineVoice?.(locale));
  } catch {
    return false;
  }
}

export function isOnDeviceOcrSupported(): boolean {
  return native != null || fakeOcr() != null;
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

/** Ends the dictation running now (another field's mic), right away. */
let abortActive: (() => void) | null = null;
let dictationSeq = 0;

/**
 * Starts dictation; returns the function that stops it. Stopping waits a moment for the last
 * words; `{ now: true }` ends it at once and drops words still on the way. Starting a new
 * dictation ends the one before it at once, so one field's words never land in another.
 */
export function startVoiceDictation(
  lang: Language,
  handlers: {
    onTranscript: (text: string, isFinal: boolean) => void;
    onEnd: () => void;
    onError: (msg: string) => void;
  },
  opts: { speechLang?: Language; preferOffline?: boolean } = {}
): (o?: { now?: boolean }) => void {
  // The language she speaks can differ from the app's (the mic's EN / हिं / मरा switch)
  const locale = langToSpeechLocale(opts.speechLang ?? lang);
  /** Offline first when the phone can; a language with no offline pack falls back to online once. */
  let offline = Boolean(opts.preferOffline && native?.startListeningWith);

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
    rec.continuous = true; // keeps listening through pauses until the user taps the mic again
    rec.maxAlternatives = 1;
    rec.onresult = (event: any) => {
      // Whole text so far: every result of this session, finished and in progress
      const parts: string[] = [];
      for (let i = 0; i < (event.results?.length ?? 0); i++) parts.push(event.results[i]?.[0]?.transcript || '');
      handlers.onTranscript(parts.join(' ').replace(/\s+/g, ' ').trim(), false);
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

  // The phone has one recognizer: the session before this one ends now, before this one starts
  abortActive?.();
  const sessionId = `dictation-${++dictationSeq}`;
  /** Events from a newer build carry the session they belong to; others' are ignored. */
  const mine = (p: { sessionId?: string } | undefined) => p?.sessionId == null || p.sessionId === '' || p.sessionId === sessionId;

  const subs: EventSubscription[] = [];
  // Every way a session ends removes its listeners exactly once, or they pile up across sessions
  let finished = false;
  /** Set when the user pressed stop: the last words still arrive, but no error is shown. */
  let stoppedByUser = false;
  let stopTimer: ReturnType<typeof setTimeout> | null = null;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * Android's recognizer ends after every pause. To keep listening until the user taps the mic
   * again, each ended round is restarted and its words are kept: `committed` holds the finished
   * rounds, the current round's words are shown after them.
   */
  let committed = '';
  let lastShown = '';
  /** Rounds in a row that heard nothing: after about a minute of silence the mic turns itself off. */
  let silentRounds = 0;
  let busyRetries = 0;
  const MAX_SILENT_ROUNDS = 10;
  const join = (a: string, b: string) => [a, b].map((x) => x.trim()).filter(Boolean).join(' ');
  const show = (text: string) => {
    lastShown = text;
    handlers.onTranscript(text, false);
  };
  const finish = (error?: string) => {
    if (finished) return;
    finished = true;
    if (abortActive === abort) abortActive = null;
    if (stopTimer) clearTimeout(stopTimer);
    if (restartTimer) clearTimeout(restartTimer);
    subs.forEach((s) => s.remove());
    // Keep what was said before an error; the error is only shown when nothing was heard
    if (lastShown) handlers.onTranscript(lastShown, true);
    if (error && !stoppedByUser && !lastShown) handlers.onError(error);
    handlers.onEnd();
  };
  const start = async () => {
    try {
      if (native.startListeningFor) await native.startListeningFor(locale, offline, sessionId);
      else if (native.startListeningWith) await native.startListeningWith(locale, offline);
      else await native.startListening(locale);
    } catch (e: any) {
      finish(e?.message || t(lang, 'voiceMicBusy'));
    }
  };
  /** Starts the next round after a short gap (the recognizer needs a moment to free up). */
  const nextRound = () => {
    if (finished || stoppedByUser) return finish();
    if (silentRounds >= MAX_SILENT_ROUNDS) return finish();
    if (restartTimer) clearTimeout(restartTimer);
    restartTimer = setTimeout(() => {
      restartTimer = null;
      if (!finished && !stoppedByUser) void start();
    }, 250);
  };
  subs.push(
    native.addListener('onSpeechResult', (p: { text?: string; isFinal?: boolean; sessionId?: string }) => {
      if (finished || !p?.text || !mine(p)) return;
      busyRetries = 0; // the recognizer is working again
      if (p.isFinal) {
        committed = join(committed, p.text);
        silentRounds = 0;
        show(committed);
      } else {
        show(join(committed, p.text));
      }
    })
  );
  subs.push(native.addListener('onSpeechEnd', (p: { sessionId?: string }) => mine(p) && nextRound()));
  subs.push(
    native.addListener('onSpeechError', (p: { code?: number; sessionId?: string }) => {
      if (finished || !mine(p)) return;
      if (stoppedByUser) return finish();
      // Recognizer still busy with the last round: try again shortly
      if ((p?.code === 8 || p?.code === 5) && busyRetries < 3) {
        busyRetries++;
        if (restartTimer) clearTimeout(restartTimer);
        restartTimer = setTimeout(() => {
          restartTimer = null;
          if (!finished && !stoppedByUser) void start();
        }, 400);
        return;
      }
      // No offline pack for this language (12, 13): try once more online
      if ((p?.code === 12 || p?.code === 13) && offline) {
        offline = false;
        return nextRound();
      }
      // A pause with nothing new heard: keep listening (the user stops with the mic)
      if (p?.code === 6 || p?.code === 7) {
        silentRounds++;
        // Words heard in the round before the error are kept
        if (lastShown && lastShown !== committed) committed = lastShown;
        return nextRound();
      }
      finish(speechErrorMessage(lang, p?.code));
    })
  );

  /** Ends this session at once: listeners off, the recognizer stopped, late words dropped. */
  function abort() {
    if (finished) return;
    stoppedByUser = true;
    // Words already shown stay in their field; nothing more is sent to it
    lastShown = '';
    finish();
    if (native?.cancelListening) void native.cancelListening().catch(() => {});
    else void native?.stopListening().catch(() => {});
  }
  abortActive = abort;

  void (async () => {
    const ok = await requestMicPermission();
    if (finished || stoppedByUser) return finish(); // stopped while the permission prompt was open
    if (!ok) return finish(t(lang, 'voiceNoPermission'));
    await start();
  })();

  return (o) => {
    if (o?.now) return abort();
    if (finished || stoppedByUser) return;
    stoppedByUser = true;
    if (restartTimer) {
      // Between rounds: nothing is listening, end now
      clearTimeout(restartTimer);
      restartTimer = null;
      return finish();
    }
    void native.stopListening().catch(() => {});
    // Keep listening for the final words for a moment, then let go regardless
    stopTimer = setTimeout(() => finish(), 3000);
  };
}
