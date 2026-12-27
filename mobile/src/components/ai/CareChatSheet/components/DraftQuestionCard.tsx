import { useFields, field } from '../../../../stores/useFields';
import React from 'react';
import { Keyboard, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { answerAsk, buildQuestion } from '../../../../ai/actions/draftQuestions';
import { PAST_ONLY_KINDS, type PendingDraft } from '../../../../ai/actions/draftTypes';
import { getTodayIstDate } from '@shared/dateUtils';
import { t, type Language } from '../../../../i18n/translations';
import { useDateTimePrefs } from '../../../../preferences/dateTimePrefs';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../../../theme';
import { CalendarPickerModal, ClockPickerModal } from '../../../DateTimePickers';
import { draftCardStyles as card } from './ActionPreviewCard';

/**
 * One question Alphi could not answer from the message, as tappable choices plus Other and Skip.
 * The save card is shown only after every question is answered or skipped.
 */
export function DraftQuestionCard({
  draft,
  lang,
  onUpdate,
}: {
  draft: PendingDraft;
  lang: Language;
  onUpdate: (next: PendingDraft) => void;
}) {
  const { formatTimeWithSlot } = useDateTimePrefs();
  const ask = draft.asks![0];
  const q = buildQuestion(draft, ask, lang, (hhmm) => formatTimeWithSlot(hhmm, lang));
  // With no choices to tap, the answer box opens straight away
  const [{ typing, picker, text }, { typing: setTyping, picker: setPicker, text: setText }] = useFields(() => ({ typing: q.options.length === 0, picker: field<null | 'time' | 'date'>(null), text: '' }));
  /** For "search" questions: the typed words narrow the list; null shows every choice. */
  const [{ filter, noMatch }, { filter: setFilter, noMatch: setNoMatch }] = useFields(() => ({ filter: field<string | null>(null), noMatch: false }));
  const shown =
    filter === null
      ? q.options
      : q.options.filter((o) => {
          const label = o.label.toLowerCase();
          return filter
            .toLowerCase()
            .split(/\s+/)
            .filter((w) => w.length >= 2)
            .every((w) => label.includes(w));
        });

  /** Typed reply: a search narrows the choices (one left is picked), anything else is the answer. */
  const submitTyped = () => {
    const v = text.trim();
    if (!v) return;
    Keyboard.dismiss();
    if (q.other !== 'search') return answer(v);
    const lowV = v.toLowerCase().split(/\s+/).filter((w) => w.length >= 2);
    const hits = q.options.filter((o) => lowV.every((w) => o.label.toLowerCase().includes(w)));
    if (hits.length === 1) return answer(hits[0].value);
    setNoMatch(hits.length === 0);
    setFilter(hits.length ? v : null);
  };

  const answer = (value: string | null) => {
    setTyping(false);
    setText('');
    // The next question gets a fresh card (keyed by how many are left)
    onUpdate(answerAsk(draft, value));
  };

  const openOther = () => {
    if (q.other === 'time') setPicker('time');
    else if (q.other === 'date') setPicker('date');
    else setTyping(true);
  };

  return (
    <View style={card.card}>
      <View style={styles.titleRow}>
        <Ionicons name="help-circle-outline" size={18} color={COLORS.deepTeal} />
        <Text style={styles.title}>{q.title}</Text>
      </View>
      <Text style={card.meta}>{t(lang, typing ? 'askTypeAnswer' : 'selectOptionSub')}</Text>
      <View style={card.headerDivider} />
      {ask.alreadyGiven ? (
        <Text style={card.warnTxt}>
          {t(lang, 'vaxAlreadyGiven')
            .replace('{vaccine}', ask.alreadyGiven.vaccine)
            .replace('{child}', ask.alreadyGiven.child)
            .replace('{date}', ask.alreadyGiven.date)}
        </Text>
      ) : null}

      {shown.map((o) => (
        <TouchableOpacity
          key={o.value}
          onPress={() => answer(o.value)}
          style={styles.option}
          accessibilityRole="button"
        >
          <Text style={styles.optionTxt}>{o.label}</Text>
          <Ionicons name="chevron-forward" size={16} color={COLORS.deepTeal} />
        </TouchableOpacity>
      ))}

      {typing ? (
        <View style={card.inlineRow}>
          <TextInput
            value={text}
            onChangeText={setText}
            autoFocus
            placeholder={t(lang, q.other === 'search' ? 'askTypeSearch' : 'askTypeAnswer')}
            keyboardType={q.other === 'number' ? 'number-pad' : q.other === 'phone' ? 'phone-pad' : 'default'}
            onSubmitEditing={submitTyped}
            returnKeyType="done"
            style={[card.input, card.rowInput]}
          />
          <TouchableOpacity
            disabled={!text.trim()}
            onPress={submitTyped}
            style={[card.btn, card.btnPrimary, styles.doneBtn, !text.trim() && { opacity: 0.5 }]}
            accessibilityRole="button"
          >
            <Text style={card.btnPrimaryTxt}>{t(lang, 'done')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {noMatch ? <Text style={card.warnTxt}>{t(lang, 'askNoMatch')}</Text> : null}

      <View style={card.actions}>
        {q.other && !typing ? (
          <TouchableOpacity onPress={openOther} style={[card.btn, card.btnOutline]} accessibilityRole="button">
            <Text style={card.btnOutlineTxt}>{t(lang, 'askOther')}</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity onPress={() => answer(null)} style={[card.btn, card.btnOutline]} accessibilityRole="button">
          <Text style={card.btnOutlineTxt}>{t(lang, 'askSkip')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => onUpdate({ ...draft, status: 'cancelled', asks: [] })}
          style={[card.btn, card.btnCancel]}
          accessibilityRole="button"
        >
          <Text style={card.btnCancelTxt}>{t(lang, 'draftCancelBtn')}</Text>
        </TouchableOpacity>
      </View>

      <ClockPickerModal
        visible={picker === 'time'}
        value="09:00"
        title={t(lang, 'askPickTime')}
        onSelect={(hhmm) => answer(hhmm)}
        onClose={() => setPicker(null)}
      />
      <CalendarPickerModal
        visible={picker === 'date'}
        title={t(lang, 'askPickDate')}
        // Things that already happened cannot be in the future, as on the save card
        maxDate={PAST_ONLY_KINDS.includes(draft.kind) ? getTodayIstDate() : undefined}
        onSelect={(iso) => answer(iso)}
        onClose={() => setPicker(null)}
      />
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
  optionTxt: { flex: 1, fontFamily: FONT_FAMILY.semiBold, fontSize: 13, color: PALETTE.grey[800] },
});
