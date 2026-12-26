import { useFields } from '../../stores/useFields';
import { useCallback, useEffect, useRef } from 'react';
import {
  downloadOfflineVoice,
  isOfflineVoiceAvailable,
  isVoiceInputSupported,
  langToSpeechLocale,
  startVoiceDictation,
} from '../../ai/native/CareAssistNative';
import { getVoicePrefs, markVoiceOffered } from '../../preferences/voicePrefs';
import { t, useLanguage } from '../../i18n/translations';
import { showAppAlert } from './appAlertStore';

/** The one field dictating right now: the phone has a single recognizer, so starting another stops it. */
let activeSession: { stop: () => void } | null = null;

/**
 * Speech-to-text for one text field: the mic end icon in LabeledInput, Alphi's chat box and its save cards.
 * The mic stays on through pauses until it is tapped again (or about a minute of silence).
 * Dictated words go after what was already typed (or replace it with `replace`). Each result
 * repeats the whole text dictated so far, so it replaces the previous one instead of being appended.
 */
export function useVoiceDictation() {
  const lang = useLanguage();
  const [{ listening, supported }, { listening: setListening }] = useFields(() => ({
    listening: false,
    supported: isVoiceInputSupported(),
  }));
  const stopRef = useRef<((o?: { now?: boolean }) => void) | null>(null);
  /** Text from the current session is still wanted (false after cancel: sent or typed over). */
  const liveRef = useRef(false);
  const session = useRef({ stop: () => {} });

  // Closing the form or leaving the screen turns the microphone off
  useEffect(() => {
    const mine = session.current;
    return () => {
      liveRef.current = false;
      stopRef.current?.({ now: true });
      stopRef.current = null;
      if (activeSession === mine) activeSession = null;
    };
  }, []);

  /** Turns the mic off; the session's onEnd clears `listening` once the last words are in. Safe in effects. */
  const stop = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
  }, []);

  /** Turns the mic off and drops any words still arriving: the text was sent or typed over. */
  const cancel = useCallback(() => {
    liveRef.current = false;
    stopRef.current?.({ now: true });
    stopRef.current = null;
    setListening(false);
  }, [setListening]);

  const toggle = useCallback(
    (current: string, onText: (text: string) => void, opts?: { replace?: boolean; maxLength?: number }) => {
      if (stopRef.current) {
        stop();
        setListening(false);
        return;
      }
      if (!isVoiceInputSupported()) {
        showAppAlert({ title: t(lang, 'voiceInputBtn'), message: t(lang, 'voiceUnsupported') });
        return;
      }
      const before = opts?.replace ? '' : current.trim();
      // Another field's mic is on: end it at once, so none of these words reach that field
      if (activeSession && activeSession !== session.current) activeSession.stop();
      session.current.stop = cancel;
      activeSession = session.current;
      setListening(true);
      liveRef.current = true;
      // The language she speaks (the chat mic's switch); offline first when the phone can
      const speechLang = getVoicePrefs().speechLang || lang;
      const offlineOk = isOfflineVoiceAvailable();
      const locale = langToSpeechLocale(speechLang);
      if (offlineOk && !getVoicePrefs().offered.includes(locale)) {
        // Once per language: offer the offline voice pack, so the mic works without internet
        void markVoiceOffered(locale);
        showAppAlert({
          title: t(lang, 'voiceInputBtn'),
          message: t(lang, 'voiceOfflineOffer'),
          buttons: [
            { label: t(lang, 'voiceOfflineDownload'), onPress: () => void downloadOfflineVoice(locale) },
            { label: t(lang, 'cancel'), tone: 'cancel' },
          ],
        });
      }
      stopRef.current = startVoiceDictation(lang, {
        onTranscript: (txt) => {
          if (!liveRef.current) return;
          const next = before ? `${before} ${txt}` : txt;
          onText(opts?.maxLength ? next.slice(0, opts.maxLength) : next);
        },
        onEnd: () => {
          liveRef.current = false;
          setListening(false);
          stopRef.current = null;
          if (activeSession === session.current) activeSession = null;
        },
        onError: (msg) => {
          liveRef.current = false;
          setListening(false);
          stopRef.current = null;
          if (activeSession === session.current) activeSession = null;
          showAppAlert({ title: t(lang, 'voiceInputBtn'), message: msg });
        },
      }, { speechLang, preferOffline: offlineOk });
    },
    [lang, stop, cancel, setListening]
  );

  return { supported, listening, toggle, stop, cancel };
}
