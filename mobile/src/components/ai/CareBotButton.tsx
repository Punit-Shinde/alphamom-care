import React, { useEffect } from 'react';
import { AppState, StyleSheet, TouchableOpacity } from 'react-native';
import { deriveBotMood, istMinutesNow, openCareChat, setAiState, useAiState } from '../../ai/store';
import { ai } from '../../ai/i18n';
import type { Language } from '../../i18n/translations';
import { CareBotVector } from './CareBotVector';

const GREET_MS = 4000;

/**
 * Header bot (36px vector in a 40px touch target, no background circle) left of the notification bell.
 * Its face follows the app state: waving on open, thinking/analysing while the AI works,
 * med reminder / alert / milestone from today's records, sleeping at night, idle otherwise.
 * See deriveBotMood for the order.
 */
export function CareBotButton({ lang }: { lang: Language }) {
  const mood = useAiState(deriveBotMood);

  useEffect(() => {
    let greetTimer: ReturnType<typeof setTimeout> | undefined;
    const greet = () => {
      setAiState({ greetUntil: Date.now() + GREET_MS, nowMinutes: istMinutesNow() });
      // Re-render once the greeting ends so the next mood shows.
      if (greetTimer) clearTimeout(greetTimer);
      greetTimer = setTimeout(() => setAiState({ nowMinutes: istMinutesNow() }), GREET_MS + 50);
    };
    greet();
    // Time-based moods (dose due soon, night) change without any user action.
    const tick = setInterval(() => setAiState({ nowMinutes: istMinutesNow() }), 60_000);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') greet();
    });
    return () => {
      clearInterval(tick);
      if (greetTimer) clearTimeout(greetTimer);
      sub.remove();
    };
  }, []);

  return (
    <TouchableOpacity
      onPress={() => openCareChat()}
      accessibilityRole="button"
      accessibilityLabel={ai(lang, 'botLabel')}
      style={styles.btn}
    >
      <CareBotVector mood={mood} size={36} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  // No circle behind the bot: it stands on the header by itself.
  btn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
