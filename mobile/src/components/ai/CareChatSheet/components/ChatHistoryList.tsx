import { useFields, field } from '../../../../stores/useFields';

import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MAX_TITLE_LENGTH, type ChatSummary } from '../../../../ai/chat/history';
import { ai } from '../../../../ai/i18n';
import type { Language } from '../../../../i18n/translations';
import { PALETTE } from '../../../../theme';
import { styles } from '../styles';

/** Saved chats, newest first. Tap to open; the pencil renames in place; the bin asks once inline before deleting. */
export function ChatHistoryList({
  lang,
  chats,
  currentId,
  onOpen,
  onDelete,
  onRename,
}: {
  lang: Language;
  chats: ChatSummary[];
  currentId: string;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
}) {
  const [{ confirmId, editId, draft }, { confirmId: setConfirmId, editId: setEditId, draft: setDraft }] = useFields(() => ({ confirmId: field<string | null>(null), editId: field<string | null>(null), draft: '' }));
  const startRename = (c: ChatSummary) => {
    setConfirmId(null);
    setEditId(c.id);
    setDraft(c.title);
  };
  const saveRename = () => {
    if (editId) onRename(editId, draft);
    setEditId(null);
  };
  if (chats.length === 0) {
    return (
      <View style={styles.setup}>
        <Ionicons name="chatbubbles-outline" size={34} color={PALETTE.grey[500]} />
        <Text style={styles.setupBody}>{ai(lang, 'noChats')}</Text>
      </View>
    );
  }
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.msgList} keyboardShouldPersistTaps="handled">
      <Text style={styles.historyHeading}>{ai(lang, 'chatHistory')}</Text>
      {chats.map((c) => {
        const confirming = confirmId === c.id;
        const editing = editId === c.id;
        const when = new Date(c.updatedAt);
        return (
          <View key={c.id} style={[styles.historyRow, c.id === currentId && styles.historyRowOn]}>
            {editing ? (
              <>
                <TextInput
                  style={styles.historyInput}
                  value={draft}
                  onChangeText={setDraft}
                  placeholder={ai(lang, 'chatNamePlaceholder')}
                  placeholderTextColor={PALETTE.grey[500]}
                  maxLength={MAX_TITLE_LENGTH}
                  autoFocus
                  selectTextOnFocus
                  returnKeyType="done"
                  onSubmitEditing={saveRename}
                  accessibilityLabel={ai(lang, 'renameChat')}
                />
                <TouchableOpacity onPress={() => setEditId(null)} accessibilityRole="button" style={styles.historyBtn}>
                  <Text style={styles.historyBtnTxt}>{ai(lang, 'cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={saveRename} accessibilityRole="button" style={[styles.historyBtn, styles.historyBtnSave]}>
                  <Text style={[styles.historyBtnTxt, { color: '#FFFFFF' }]}>{ai(lang, 'saveBtn')}</Text>
                </TouchableOpacity>
              </>
            ) : confirming ? (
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
                  onPress={() => startRename(c)}
                  accessibilityRole="button"
                  accessibilityLabel={ai(lang, 'renameChat')}
                  style={styles.binBtn}
                >
                  <Ionicons name="create-outline" size={18} color={PALETTE.grey[700]} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setEditId(null);
                    setConfirmId(c.id);
                  }}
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
