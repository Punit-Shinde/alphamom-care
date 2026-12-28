import React from 'react';
import { Image, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { PendingDraft } from '../../../../ai/actions/draftTypes';
import type { ChatMessage } from '../../../../ai/chat/useCareChat';
import { ai, type AiKey } from '../../../../ai/i18n';
import { openAppPage } from '../../../../ai/store';
import { sourcesLine } from '../../../../ai/chat/instantAnswers';
import { Ionicons } from '@expo/vector-icons';
import type { Language } from '../../../../i18n/translations';
import { FONT_FAMILY, PALETTE, RADII } from '../../../../theme';
import { styles } from '../styles';
import { ActionPreviewCard } from './ActionPreviewCard';
import { ClarifyCard } from './ClarifyCard';
import { DraftQuestionCard } from './DraftQuestionCard';
import { ManageCard } from './ManageCard';
import { PregScanCard } from './PregScanCard';
import { RedirectCard } from './RedirectCard';
import { ScanStepperCard } from './ScanStepperCard';
import { SimpleMarkdown } from './SimpleMarkdown';
import { MessageActions, TypingDots } from './MessageActions';
import { AnswerPathLabel } from '../../../../devTools/aiDebugLabel';

/**
 * Memoized: a streamed reply or a keystroke in one card re-renders only that bubble, not the
 * whole chat (the chat keeps the same object for every message that did not change).
 */
export const Bubble = React.memo(function Bubble({
  message,
  lang,
  onUpdateDraft,
  onClarify,
}: {
  message: ChatMessage;
  lang: Language;
  onUpdateDraft?: (messageId: string, nextDraft: PendingDraft) => void;
  onClarify?: (messageId: string, label: string, question: string) => void;
}) {
  const mine = message.role === 'user';
  // Several medicines from one scan go through one step-by-step card instead of a stack of cards
  const meds = (message.drafts || []).filter((d) => d.kind === 'medicine' && d.medicine);
  const stepper = meds.length >= 2;
  if (message.pending && !message.text) {
    return (
      <View style={[styles.bubble, styles.botBubble]}>
        <TypingDots label={ai(lang, 'thinking')} />
      </View>
    );
  }
  // A bot bubble sizes to its content. Cards have no fixed width, so without this a card with
  // no text above it collapses to a sliver (one letter per line).
  const hasCard = Boolean(message.clarify) || (message.drafts?.length ?? 0) > 0;
  return (
    <View
      style={[
        styles.bubble,
        mine ? styles.userBubble : styles.botBubble,
        !mine && hasCard && styles.cardBubble,
        (message.error || message.urgent) && styles.errBubble,
      ]}
    >
      {message.imageUri ? (
        <Image source={{ uri: message.imageUri }} style={styles.msgImage} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : null}
      {mine ? <Text style={styles.userTxt}>{message.text}</Text> : message.text ? <SimpleMarkdown text={message.text} /> : null}
      {!mine && message.urgent ? <UrgentActions kind={message.urgent} lang={lang} /> : null}
      {/* Copy, read aloud and the source under a finished answer; cards have their own buttons */}
      {!mine && !message.pending && !message.error && !hasCard && !message.urgent && message.text ? (
        <MessageActions
          id={message.id}
          text={message.text}
          lang={lang}
          speak={message.text.length > 12}
          sources={message.sources?.length ? sourcesLine(lang, message.sources) : undefined}
        />
      ) : null}
      {/* Tester tools only: which step answered (renders nothing unless switched on) */}
      {!mine && !message.pending ? <AnswerPathLabel messageId={message.id} /> : null}
      {message.clarify ? <ClarifyCard message={message} lang={lang} onChoose={onClarify} /> : null}
      {stepper ? (
        <ScanStepperCard drafts={meds} lang={lang} onUpdate={(next) => onUpdateDraft?.(message.id, next)} />
      ) : null}
      {(message.drafts || []).filter((d) => !(stepper && meds.includes(d))).map((draft) =>
        // Questions first (one at a time), then the card to confirm
        draft.kind === 'redirect' && draft.redirect ? (
          <RedirectCard key={draft.id} draft={draft} lang={lang} />
        ) : draft.kind === 'manage' && draft.manage && !(draft.status === 'pending' && draft.asks?.length) ? (
          <ManageCard key={draft.id} draft={draft} lang={lang} onUpdate={(next) => onUpdateDraft?.(message.id, next)} />
        ) : draft.kind === 'pregScan' && draft.pregScan ? (
          <PregScanCard key={draft.id} draft={draft} lang={lang} onUpdate={(next) => onUpdateDraft?.(message.id, next)} />
        ) : draft.status === 'pending' && draft.asks?.length ? (
          <DraftQuestionCard
            key={`${draft.id}-q${draft.asks.length}`}
            draft={draft}
            lang={lang}
            onUpdate={(next) => onUpdateDraft?.(message.id, next)}
          />
        ) : (
          <ActionPreviewCard
            key={draft.id}
            draft={draft}
            lang={lang}
            onUpdate={(next) => onUpdateDraft?.(message.id, next)}
          />
        )
      )}
    </View>
  );
});

/**
 * Buttons under a danger-sign reply: call an ambulance (108) or emergency (112), or the free
 * mental health line (Tele-MANAS 14416), and her saved doctors' numbers.
 */
function UrgentActions({ kind, lang }: { kind: 'medical' | 'mind'; lang: Language }) {
  const calls: { key: AiKey; tel: string }[] =
    kind === 'mind'
      ? [
          { key: 'ch_callHelpline', tel: '14416' },
          { key: 'ch_call112', tel: '112' },
        ]
      : [
          { key: 'ch_call108', tel: '108' },
          { key: 'ch_call112', tel: '112' },
        ];
  return (
    <View style={urgent.row}>
      {calls.map((c) => (
        <TouchableOpacity
          key={c.tel}
          onPress={() => void Linking.openURL(`tel:${c.tel}`).catch(() => undefined)}
          style={[urgent.btn, urgent.call]}
          accessibilityRole="button"
        >
          <Ionicons name="call" size={14} color="#FFFFFF" />
          <Text style={urgent.callTxt}>{ai(lang, c.key)}</Text>
        </TouchableOpacity>
      ))}
      <TouchableOpacity onPress={() => openAppPage('doctors')} style={[urgent.btn, urgent.doctors]} accessibilityRole="button">
        <Ionicons name="medkit-outline" size={14} color={PALETTE.error.main} />
        <Text style={urgent.doctorsTxt}>{ai(lang, 'ch_myDoctors')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const urgent = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: 12, borderRadius: RADII.pill },
  call: { backgroundColor: PALETTE.error.main },
  callTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 13, color: '#FFFFFF' },
  doctors: { borderWidth: 1.5, borderColor: PALETTE.error.main, backgroundColor: '#FFFFFF' },
  doctorsTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 13, color: PALETTE.error.main },
});
