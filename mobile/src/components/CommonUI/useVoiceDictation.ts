import { useCallback, useEffect, useRef, useState } from 'react';
import { } from 'react-native';
import { isVoiceInputSupported, startVoiceDictation } from '../../ai/native/CareAssistNative';
import { t, useLanguage } from '../../i18n/translations';
import { showAppAlert } from './appAlertStore';

/** The one field dictating right now: the phone has a single recognizer, so starting another stops it. */
let activeSession: { stop: () => void } | null = null;

/**
 * Speech-to-text for one text field: the mic end icon in LabeledInput, Alphi's chat box and its save cards.
 * Dictated words go after what was already typed (or replace it with `replace`). Each partial result
 * repeats the whole phrase so far, so it replaces the previous partial instead of being appended.
 */
export function useVoiceDictation() {
  const lang = useLanguage();
  const [listening, setListening] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const session = useRef({ stop: () => {} });
  const [supported] = useState(() => isVoiceInputSupported());

  // Closing the form or leaving the screen turns the microphone off
  useEffect(() => {
    const mine = session.current;
    return () => {
      stopRef.current?.();
      stopRef.current = null;
      if (activeSession === mine) activeSession = null;
    };
  }, []);

  /** Turns the mic off; the session's onEnd clears `listening` once the last words are in. Safe in effects. */
  const stop = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
  }, []);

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
      // Another field's mic is on: turn it off first
      if (activeSession && activeSession !== session.current) activeSession.stop();
      session.current.stop = () => {
        stop();
        setListening(false);
      };
      activeSession = session.current;
      setListening(true);
      stopRef.current = startVoiceDictation(lang, {
        onTranscript: (txt, isFinal) => {
          const next = before ? `${before} ${txt}` : txt;
          onText(opts?.maxLength ? next.slice(0, opts.maxLength) : next);
          if (isFinal) setListening(false);
        },
        onEnd: () => {
          setListening(false);
          stopRef.current = null;
          if (activeSession === session.current) activeSession = null;
        },
        onError: (msg) => {
          setListening(false);
          stopRef.current = null;
          if (activeSession === session.current) activeSession = null;
          showAppAlert({ title: t(lang, 'voiceInputBtn'), message: msg });
        },
      });
    },
    [lang, stop]
  );

  return { supported, listening, toggle, stop };
}
