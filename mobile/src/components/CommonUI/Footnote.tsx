import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { FONT_FAMILY, PALETTE } from '../../theme';

/**
 * A quiet one-line note under a card (medical disclaimers): small muted text, no box, so it
 * informs without pushing the content down. Tapping is not needed; the full text wraps if long.
 */
export function Footnote({ text, style }: { text: string; style?: any }) {
  return (
    <View style={[styles.row, style]} accessibilityRole="text">
      <Ionicons name="information-circle-outline" size={12} color={PALETTE.grey[500]} style={{ marginTop: 1 }} />
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 5, alignItems: 'flex-start', marginTop: -4, marginBottom: 12, paddingHorizontal: 4 },
  text: { flex: 1, fontFamily: FONT_FAMILY.regular, fontSize: 11, lineHeight: 15, color: PALETTE.grey[600] },
});
