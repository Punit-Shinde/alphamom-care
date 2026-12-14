import { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ChatSummary } from '../../../../ai/chat/history';
import { ai } from '../../../../ai/i18n';
import type { Language } from '../../../../i18n/translations';
import { PALETTE } from '../../../../theme';
import { styles } from '../styles';

/** Saved chats, newest first. Tap to open; the bin asks once inline before deleting. */
export function ChatHistoryList({
  lang,
  chats,
  currentId,
  onOpen,
  onDelete,
}: {
  lang: Language;
  chats: ChatSummary[];
  currentId: string;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  if (chats.length === 0) {
    return (
      <View style={styles.setup}>
        <Ionicons name="chatbubbles-outline" size={34} color={PALETTE.grey[500]} />
        <Text style={styles.setupBody}>{ai(lang, 'noChats')}</Text>
      </View>
    );
  }
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.msgList}>
      <Text style={styles.historyHeading}>{ai(lang, 'chatHistory')}</Text>
      {chats.map((c) => {
        const confirming = confirmId === c.id;
        const when = new Date(c.updatedAt);
        return (
          <View key={c.id} style={[styles.historyRow, c.id === currentId && styles.historyRowOn]}>
            {confirming ? (
              <>
                <Text style={[styles.historyTitle, { flex: 1 }]}>{ai(lang, 'deleteChatConfirm')}</Text>
                <TouchableOpacity onPress={() => setConfirmId(null)} accessibilityRole="button" style={styles.historyBtn}>
                  <Text style={styles.historyBtnTxt}>{ai(lang, 'cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setConfirmId(null);
                    onDelete(c.id);
                  }}
                  accessibilityRole="button"
                  style={[styles.historyBtn, styles.historyBtnDanger]}
                >
                  <Text style={[styles.historyBtnTxt, { color: '#FFFFFF' }]}>{ai(lang, 'deleteBtn')}</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <TouchableOpacity style={{ flex: 1, gap: 2 }} onPress={() => onOpen(c.id)} accessibilityRole="button">
                  <Text style={styles.historyTitle} numberOfLines={2}>
                    {c.title || ai(lang, 'newChat')}
                  </Text>
                  <Text style={styles.historyMeta}>
                    {when.toLocaleDateString()} · {when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ·{' '}
                    {ai(lang, 'msgCount', { n: c.count })}
                    {c.id === currentId ? ` · ${ai(lang, 'currentChat')}` : ''}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setConfirmId(c.id)}
                  accessibilityRole="button"
                  accessibilityLabel={ai(lang, 'deleteChat')}
                  style={styles.binBtn}
                >
                  <Ionicons name="trash-outline" size={18} color={PALETTE.error.main} />
                </TouchableOpacity>
              </>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}
