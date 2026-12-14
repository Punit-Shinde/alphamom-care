import { ActivityIndicator, Text, View } from 'react-native';
import type { ChatMessage } from '../../../../ai/chat/useCareChat';
import { ai } from '../../../../ai/i18n';
import type { Language } from '../../../../i18n/translations';
import { COLORS } from '../../../../theme';
import { styles } from '../styles';
import { SimpleMarkdown } from './SimpleMarkdown';

export function Bubble({ message, lang }: { message: ChatMessage; lang: Language }) {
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
      {mine ? <Text style={styles.userTxt}>{message.text}</Text> : <SimpleMarkdown text={message.text} />}
    </View>
  );
}
