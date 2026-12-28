import { useFields } from '../../../../stores/useFields';
import React, { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import * as Speech from 'expo-speech';
import { Ionicons } from '@expo/vector-icons';
import { ai } from '../../../../ai/i18n';
import type { Language } from '../../../../i18n/translations';
import { COLORS, FONT_FAMILY } from '../../../../theme';

const VOICE: Record<Language, string> = { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' };

/** Only one answer speaks at a time: every button listens for which one it is. */
let speakingId = '';
const listeners = new Set<(id: string) => void>();
function setSpeaking(id: string) {
  speakingId = id;
  listeners.forEach((l) => l(id));
}

function finished(id: string) {
  if (speakingId === id) setSpeaking('');
}

/** Markdown and emoji read badly aloud: keep the words only. */
export function speakableText(text: string): string {
  return text
    .replace(/\*\*|__|`+/g, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/^#+\s*/gm, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+\n/g, '\n')
    .trim();
}

/** Reads an Alphi answer aloud with the phone's own offline voice; tap again to stop. */
export function SpeakButton({ id, text, lang, compact = false }: {
  id: string;
  text: string;
  lang: Language;
  /** Icon only, in the row of actions under an answer */
  compact?: boolean;
}) {
  const [{ on }, { on: setOn }] = useFields(() => ({ on: speakingId === id }));
  useEffect(() => {
    const l = (now: string) => setOn(now === id);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, [id, setOn]);
  // Closing the chat (unmounting the answer that is speaking) stops it
  useEffect(
    () => () => {
      if (speakingId === id) {
        Speech.stop();
        setSpeaking('');
      }
    },
    [id],
  );

  const toggle = () => {
    if (on) {
      Speech.stop();
      setSpeaking('');
      return;
    }
    Speech.stop();
    setSpeaking(id);
    Speech.speak(speakableText(text), {
      language: VOICE[lang],
      rate: 0.95,
      onDone: () => finished(id),
      onStopped: () => finished(id),
      onError: () => finished(id),
    });
  };

  return (
    <TouchableOpacity
      onPress={toggle}
      style={compact ? s.iconBtn : s.btn}
      accessibilityRole="button"
      accessibilityLabel={ai(lang, on ? 'speakStop' : 'speak')}
      hitSlop={8}
      testID="alphi-speak"
    >
      <Ionicons name={on ? 'stop-circle-outline' : 'volume-medium-outline'} size={compact ? 17 : 15} color={COLORS.deepTeal} />
      {compact ? null : <Text style={s.txt}>{ai(lang, on ? 'speakStop' : 'speak')}</Text>}
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 6, paddingVertical: 2 },
  iconBtn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  txt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: COLORS.deepTeal },
});
