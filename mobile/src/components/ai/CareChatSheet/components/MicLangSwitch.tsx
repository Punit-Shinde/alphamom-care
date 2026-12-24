import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { isVoiceInputSupported } from '../../../../ai/native/CareAssistNative';
import { ai } from '../../../../ai/i18n';
import type { Language } from '../../../../i18n/translations';
import { setSpeechLang, useVoicePrefs } from '../../../../preferences/voicePrefs';
import { COLORS, FONT_FAMILY } from '../../../../theme';

const ORDER: Language[] = ['en', 'hi', 'mr'];
const LABEL: Record<Language, string> = { en: 'EN', hi: 'हिं', mr: 'मरा' };

/**
 * The language she speaks into the mic: EN / हिं / मरा. Tapping moves to the next one. It can
 * differ from the app's language (English app, Hindi speech); it starts as the app's language.
 */
export function MicLangSwitch({ lang }: { lang: Language }) {
  const prefs = useVoicePrefs();
  if (!isVoiceInputSupported()) return null;
  const current = prefs.speechLang || lang;
  const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length];
  return (
    <TouchableOpacity
      onPress={() => void setSpeechLang(next === lang ? '' : next)}
      accessibilityRole="button"
      accessibilityLabel={`${ai(lang, 'micLang')}: ${LABEL[current]}`}
      hitSlop={4}
      style={styles.btn}
      testID="alphi-mic-lang"
    >
      <Text style={styles.txt}>{LABEL[current]}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    minWidth: 30,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    alignSelf: 'center',
  },
  txt: { fontFamily: FONT_FAMILY.bold, fontSize: 11, color: COLORS.deepTeal },
});
