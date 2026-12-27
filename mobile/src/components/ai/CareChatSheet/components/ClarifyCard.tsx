import { useFields } from '../../../../stores/useFields';
import React from 'react';
import { Keyboard, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ChatMessage } from '../../../../ai/chat/useCareChat';
import { t, type Language } from '../../../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../../../theme';
import { draftCardStyles as card } from './ActionPreviewCard';

/** Choices for an unclear question. After one is picked the card shows it and locks. */
export function ClarifyCard({
  message,
  lang,
  onChoose,
}: {
  message: ChatMessage;
  lang: Language;
  onChoose?: (messageId: string, label: string, question: string) => void;
}) {
  const c = message.clarify!;
  const asIs = t(lang, 'clarifyAsIs');
  const options = [...c.options, { label: asIs, question: c.original }];
  const [{ typing, text }, { typing: setTyping, text: setText }] = useFields(() => ({ typing: false, text: '' }));
  const locked = Boolean(c.chosen);
  /** Own words: added to the original question, so Alphi still knows what was asked. */
  const sendOwn = () => {
    const v = text.trim();
    if (!v || locked) return;
    Keyboard.dismiss();
    setTyping(false);
    onChoose?.(message.id, v, `${c.original} (${v})`);
  };
  const ownPicked = locked && !options.some((o) => o.label === c.chosen);
  return (
    <View style={card.card}>
      <View style={styles.titleRow}>
        <Ionicons name="help-circle-outline" size={18} color={COLORS.deepTeal} />
        <Text style={styles.title}>{c.title}</Text>
      </View>
      <Text style={card.meta}>{c.chosen || t(lang, 'selectOptionSub')}</Text>
      <View style={card.headerDivider} />
      {options.map((o) => {
        const picked = c.chosen === o.label;
        return (
          <TouchableOpacity
            key={o.label}
            disabled={locked}
            onPress={() => onChoose?.(message.id, o.label, o.question)}
            style={[styles.option, o.label === asIs && styles.optionPlain, picked && styles.optionPicked, locked && !picked && styles.optionDim]}
            accessibilityRole="button"
            accessibilityState={{ selected: picked, disabled: locked }}
          >
            <Text style={[styles.optionTxt, picked && styles.optionTxtPicked]}>{o.label}</Text>
            <Ionicons name={picked ? 'checkmark' : 'chevron-forward'} size={16} color={picked ? '#FFFFFF' : COLORS.deepTeal} />
          </TouchableOpacity>
        );
      })}

      {ownPicked ? (
        <View style={[styles.option, styles.optionPicked]}>
          <Text style={[styles.optionTxt, styles.optionTxtPicked]}>{c.chosen}</Text>
          <Ionicons name="checkmark" size={16} color="#FFFFFF" />
        </View>
      ) : null}

      {!locked && typing ? (
        <View style={card.inlineRow}>
          <TextInput
            value={text}
            onChangeText={setText}
            autoFocus
            placeholder={t(lang, 'askTypeAnswer')}
            onSubmitEditing={sendOwn}
            returnKeyType="send"
            style={[card.input, card.rowInput]}
          />
          <TouchableOpacity
            disabled={!text.trim()}
            onPress={sendOwn}
            style={[card.btn, card.btnPrimary, styles.doneBtn, !text.trim() && { opacity: 0.5 }]}
            accessibilityRole="button"
          >
            <Text style={card.btnPrimaryTxt}>{t(lang, 'done')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
      {!locked && !typing ? (
        <View style={card.actions}>
          <TouchableOpacity onPress={() => setTyping(true)} style={[card.btn, card.btnOutline]} accessibilityRole="button">
            <Text style={card.btnOutlineTxt}>{t(lang, 'askOther')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  title: { flex: 1, fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    backgroundColor: COLORS.softAqua,
  },
  // Sized to its label: "flex: 0" would be a zero-width basis on web and cut "Done"
  doneBtn: { flexGrow: 0, flexShrink: 0 },
  optionPlain: { backgroundColor: '#FFFFFF' },
  optionPicked: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
  optionDim: { opacity: 0.45 },
  optionTxt: { flex: 1, fontFamily: FONT_FAMILY.semiBold, fontSize: 13, color: PALETTE.grey[800] },
  optionTxtPicked: { color: '#FFFFFF' },
});
