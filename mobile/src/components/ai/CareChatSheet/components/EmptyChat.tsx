import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ai } from '../../../../ai/i18n';
import type { Language } from '../../../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../../../theme';

/**
 * A new chat, laid out like other AI apps: one question in the middle (Alphi is already in the
 * header, so not again here), and a few ready questions just above the box to start with a tap.
 */
export function EmptyChat({ lang, prompts, busy, onPick }: {
  lang: Language;
  prompts: string[];
  busy: boolean;
  onPick: (prompt: string) => void;
}) {
  return (
    <View style={s.wrap}>
      <View style={s.center}>
        <Text style={s.title} accessibilityRole="header">{ai(lang, 'emptyTitle')}</Text>
        <Text style={s.sub}>{ai(lang, 'emptySub')}</Text>
      </View>
      <View style={s.grid}>
        {prompts.map((label) => (
          <TouchableOpacity
            key={label}
            onPress={() => onPick(label)}
            disabled={busy}
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            style={[s.card, busy && { opacity: 0.5 }]}
          >
            <Text style={s.cardTxt} numberOfLines={3}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flexGrow: 1, justifyContent: 'space-between', gap: 16 },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16 },
  title: { fontFamily: FONT_FAMILY.extraBold, fontSize: 20, color: COLORS.ink, textAlign: 'center', },
  sub: { fontFamily: FONT_FAMILY.regular, fontSize: 13.5, lineHeight: 19, color: COLORS.inkMuted, textAlign: 'center', paddingHorizontal: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: {
    flexBasis: '48%',
    flexGrow: 1,
    minHeight: 56,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADII.md,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
  },
  cardTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 13.5, lineHeight: 18, color: COLORS.ink },
});
