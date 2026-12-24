import React from 'react';
import { ActivityIndicator, Image, Text, View } from 'react-native';
import type { PendingDraft } from '../../../../ai/actions/draftTypes';
import type { ChatMessage } from '../../../../ai/chat/useCareChat';
import { ai } from '../../../../ai/i18n';
import { sourcesLine } from '../../../../ai/chat/instantAnswers';
import { Ionicons } from '@expo/vector-icons';
import type { Language } from '../../../../i18n/translations';
import { COLORS } from '../../../../theme';
import { styles } from '../styles';
import { ActionPreviewCard } from './ActionPreviewCard';
import { ClarifyCard } from './ClarifyCard';
import { DraftQuestionCard } from './DraftQuestionCard';
import { ManageCard } from './ManageCard';
import { PregScanCard } from './PregScanCard';
import { RedirectCard } from './RedirectCard';
import { ScanStepperCard } from './ScanStepperCard';
import { SimpleMarkdown } from './SimpleMarkdown';
import { SpeakButton } from './SpeakButton';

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
      <View style={[styles.bubble, styles.botBubble, styles.pendingRow]}>
        <ActivityIndicator size="small" color={COLORS.deepTeal} />
        <Text style={styles.botTxt}>{ai(lang, 'thinking')}</Text>
      </View>
    );
  }
  // A bot bubble sizes to its content. Cards have no fixed width, so without this a card with
  // no text above it collapses to a sliver (one letter per line).
  const hasCard = Boolean(message.clarify) || (message.drafts?.length ?? 0) > 0;
  return (
    <View style={[styles.bubble, mine ? styles.userBubble : styles.botBubble, !mine && hasCard && styles.cardBubble, message.error && styles.errBubble]}>
      {message.imageUri ? (
        <Image source={{ uri: message.imageUri }} style={styles.msgImage} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : null}
      {mine ? <Text style={styles.userTxt}>{message.text}</Text> : message.text ? <SimpleMarkdown text={message.text} /> : null}
      {!mine && message.sources?.length && !message.pending ? (
        <View style={styles.sourcesRow}>
          <Ionicons name="document-text-outline" size={12} color={COLORS.inkMuted} />
          <Text style={styles.sourcesTxt}>{sourcesLine(lang, message.sources)}</Text>
        </View>
      ) : null}
      {!mine && !message.pending && !message.error && !hasCard && message.text && message.text.length > 12 ? (
        <SpeakButton id={message.id} text={message.text} lang={lang} />
      ) : null}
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
