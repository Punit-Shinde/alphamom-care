import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { ai } from '../../../../ai/i18n';
import type { Language } from '../../../../i18n/translations';
import { useFields } from '../../../../stores/useFields';
import { COLORS, FONT_FAMILY, PALETTE } from '../../../../theme';
import { useMotionAllowed } from '../../CareBotVector/hooks/useMotionAllowed';
import { SpeakButton, speakableText } from './SpeakButton';

/** Small icons under an answer, as in other chat apps: copy, read aloud, and where it came from. */
export function MessageActions({ id, text, lang, sources, speak }: {
  id: string;
  text: string;
  lang: Language;
  /** "From: medicines, appointments", already worded */
  sources?: string;
  speak: boolean;
}) {
  const [{ copied }, { copied: setCopied }] = useFields(() => ({ copied: false }));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const copy = () => {
    void Clipboard.setStringAsync(speakableText(text)).catch(() => undefined);
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  };
  return (
    <View style={s.row}>
      <TouchableOpacity onPress={copy} style={s.btn} hitSlop={6} accessibilityRole="button"
        accessibilityLabel={ai(lang, copied ? 'copiedMsg' : 'copyMsg')}>
        <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={16} color={COLORS.deepTeal} />
      </TouchableOpacity>
      {speak ? <SpeakButton id={id} text={text} lang={lang} compact /> : null}
      {sources ? (
        <View style={s.sources}>
          <Ionicons name="document-text-outline" size={12} color={COLORS.inkMuted} />
          <Text style={s.sourcesTxt} numberOfLines={1}>{sources}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** "Thinking" as three dots that fade in turn; still dots when the phone asks for less motion. */
export function TypingDots({ label }: { label: string }) {
  const motion = useMotionAllowed();
  const [{ dots }] = useFields(() => ({ dots: [0, 1, 2].map(() => new Animated.Value(0.35)) }));
  useEffect(() => {
    if (!motion) return;
    const loop = Animated.loop(
      Animated.stagger(
        160,
        dots.map((d) =>
          Animated.sequence([
            Animated.timing(d, { toValue: 1, duration: 280, useNativeDriver: true }),
            Animated.timing(d, { toValue: 0.35, duration: 280, useNativeDriver: true }),
          ]),
        ),
      ),
    );
    loop.start();
    return () => loop.stop();
  }, [motion, dots]);
  return (
    <View style={s.typing} accessibilityLabel={label} accessibilityRole="progressbar">
      {dots.map((d, i) => (
        <Animated.View key={i} style={[s.dot, { opacity: d }]} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8, marginLeft: -6 },
  btn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  sources: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, marginLeft: 4 },
  sourcesTxt: { flexShrink: 1, fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: COLORS.inkMuted },
  typing: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 2 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: PALETTE.grey[600] },
});
