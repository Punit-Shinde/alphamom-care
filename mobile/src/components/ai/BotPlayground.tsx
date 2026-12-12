import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { BotMood } from '../../ai/store';
import { t, type Language } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';
import { CareBotVector } from './CareBotVector';

const MOODS: BotMood[] = ['idle', 'waving', 'thinking', 'analyzing', 'alert', 'medReminder', 'milestone', 'question', 'sleeping'];

/** Full-screen page (Settings > Advanced & Demo Tools) to see every bot pose large and animated. */
export function BotPlayground({ lang, visible, onClose }: { lang: Language; visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [mood, setMood] = useState<BotMood>('idle');
  // Big, but leave room for the effects drawn around the body and for the picker
  const botSize = Math.round(Math.min(width * 0.6, height * 0.34, 320));
  const next = () => setMood((m) => MOODS[(MOODS.indexOf(m) + 1) % MOODS.length]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.page, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{t(lang, 'botPlayTitle')}</Text>
            <Text style={styles.sub}>{t(lang, 'botPlaySub')}</Text>
          </View>
          <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel={t(lang, 'close')} style={styles.closeBtn}>
            <Ionicons name="close" size={22} color={COLORS.deepTeal} />
          </TouchableOpacity>
        </View>

        <Pressable onPress={next} accessibilityRole="button" accessibilityLabel={t(lang, 'botPlayHint')} style={styles.stage}>
          <CareBotVector mood={mood} size={botSize} />
          <Text style={styles.moodName}>{t(lang, `botMood_${mood}` as any)}</Text>
          <Text style={styles.moodWhen}>{t(lang, `botWhen_${mood}` as any)}</Text>
          <Text style={styles.hint}>{t(lang, 'botPlayHint')}</Text>
        </Pressable>

        <ScrollView style={styles.pickerScroll} contentContainerStyle={styles.picker} showsVerticalScrollIndicator={false}>
          {MOODS.map((m) => {
            const active = m === mood;
            return (
              <TouchableOpacity
                key={m}
                onPress={() => setMood(m)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipTxt, active && styles.chipTxtActive]} numberOfLines={1}>
                  {t(lang, `botMood_${m}` as any)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: COLORS.appBg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 8 },
  title: { fontFamily: FONT_FAMILY.extraBold, fontSize: 20, color: COLORS.deepTeal },
  sub: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: PALETTE.grey[700] },
  closeBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.softAqua },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 6 },
  moodName: { fontFamily: FONT_FAMILY.extraBold, fontSize: 22, color: COLORS.ink, marginTop: 18, textAlign: 'center' },
  moodWhen: { fontFamily: FONT_FAMILY.regular, fontSize: 14, lineHeight: 21, color: PALETTE.grey[700], textAlign: 'center' },
  hint: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: PALETTE.grey[500], marginTop: 4 },
  pickerScroll: { flexGrow: 0 },
  picker: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: 8, justifyContent: 'center' },
  chip: {
    borderWidth: 1.5,
    borderColor: COLORS.aquaBorder,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    minHeight: 40,
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
  chipTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 13, color: COLORS.deepTeal },
  chipTxtActive: { color: '#FFFFFF' },
});
