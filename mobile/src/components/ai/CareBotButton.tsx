import { useFields, field } from '../../stores/useFields';
import React, { useEffect } from 'react';
import { AppState, StyleSheet, TouchableOpacity, View } from 'react-native';
import { deriveBotMood, istMinutesNow, openCareChat, setAiState, useAiState } from '../../ai/store';
import { ai } from '../../ai/i18n';
import type { Language } from '../../i18n/translations';
import { CareBotVector } from './CareBotVector';
import { usePhaseProfile } from '../../state/useActiveMode';
import { recountUnreadAlerts } from '../../ai/botFlags';

const GREET_MS = 4000;
const LIVELY_MS = 8000;

/**
 * Header bot (36px vector in a 40px touch target, no background circle) left of the notification bell.
 * Its face follows the app state: waving on open, thinking/analysing while the AI works,
 * med reminder / alert / milestone from today's records, sleeping at night, idle otherwise.
 * See deriveBotMood for the order.
 */
export function CareBotButton({ lang }: { lang: Language }) {
  const mood = useAiState(deriveBotMood);
  const chatOpen = useAiState((s) => s.chatOpen);
  // The header bot moves for a few seconds after its face changes, then stands still: it is on
  // every screen, and endless loops kept the UI thread busy for nothing.
  const [{ quietMood }, { quietMood: setQuietMood }] = useFields(() => ({ quietMood: field<string | null>(null) }));
  useEffect(() => {
    const t = setTimeout(() => setQuietMood(mood), LIVELY_MS);
    return () => clearTimeout(t);
  }, [mood, setQuietMood]);

  // Poses follow her stage: milestone only in pregnancy, vaccine alerts only with a child
  const profile = usePhaseProfile();
  const pregnancy = profile.stage === 'pregnancy';
  const hasChildren = profile.hasChildren;
  useEffect(() => {
    setAiState({ phase: { pregnancy, hasChildren }, unreadAlerts: recountUnreadAlerts(hasChildren) });
  }, [pregnancy, hasChildren]);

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

  // While the chat is open Alphi stands above the chat instead; keep the space so the header does not shift.
  if (chatOpen) return <View style={styles.btn} />;

  return (
    <TouchableOpacity
      // Always the chat: where Alphi cannot run, the chat explains why and links to Health Insights
      onPress={() => openCareChat()}
      // Press and hold: Alphi's play page
      onLongPress={() => setAiState({ playgroundOpen: true })}
      delayLongPress={450}
      accessibilityRole="button"
      accessibilityLabel={ai(lang, 'botLabel')}
      // The face it shows, for tests (web: data-testid)
      testID={`alphi-mood-${mood}`}
      style={styles.btn}
    >
      <CareBotVector mood={mood} size={36} still={quietMood === mood} />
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
