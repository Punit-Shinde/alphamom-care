import { ActivityIndicator, Text, View } from 'react-native';
import type { PendingDraft } from '../../../../ai/actions/draftTypes';
import type { ChatMessage } from '../../../../ai/chat/useCareChat';
import { ai } from '../../../../ai/i18n';
import type { Language } from '../../../../i18n/translations';
import { COLORS } from '../../../../theme';
import { styles } from '../styles';
import { ActionPreviewCard } from './ActionPreviewCard';
import { ClarifyCard } from './ClarifyCard';
import { DraftQuestionCard } from './DraftQuestionCard';
import { RedirectCard } from './RedirectCard';
import { SaveAllMedicinesBar } from './SaveAllMedicinesBar';
import { SimpleMarkdown } from './SimpleMarkdown';

export function Bubble({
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
  if (message.pending && !message.text) {
    return (
      <View style={[styles.bubble, styles.botBubble, styles.pendingRow]}>
        <ActivityIndicator size="small" color={COLORS.deepTeal} />
        <Text style={styles.botTxt}>{ai(lang, 'thinking')}</Text>
      </View>
    );
  }
  return (
    <View style={[styles.bubble, mine ? styles.userBubble : styles.botBubble, message.error && styles.errBubble]}>
      {mine ? <Text style={styles.userTxt}>{message.text}</Text> : message.text ? <SimpleMarkdown text={message.text} /> : null}
      {message.clarify ? <ClarifyCard message={message} lang={lang} onChoose={onClarify} /> : null}
      {(message.drafts || []).map((draft) =>
        // Questions first (one at a time), then the card to confirm
        draft.kind === 'redirect' && draft.redirect ? (
          <RedirectCard key={draft.id} draft={draft} lang={lang} />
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
      {/* Several scanned medicines: save them together, only once every card is ready */}
      <SaveAllMedicinesBar drafts={message.drafts} lang={lang} onUpdate={(next) => onUpdateDraft?.(message.id, next)} />
    </View>
  );
}
