import { Text, View } from 'react-native';
import { FONT_FAMILY } from '../../../../theme';
import { styles } from '../styles';

/** Bullets and **bold** only: enough for the short answers the prompt asks for. */
export function SimpleMarkdown({ text }: { text: string }) {
  const lines = text.split('\n').filter((l, i, all) => l.trim() || (i > 0 && all[i - 1].trim()));
  return (
    <View style={{ gap: 4 }}>
      {lines.map((line, i) => {
        const bullet = /^\s*([-*•]|\d+\.)\s+/.exec(line);
        const body = bullet ? line.slice(bullet[0].length) : line.replace(/^#+\s*/, '');
        const parts = body.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
        const rendered = parts.map((p, j) =>
          p.startsWith('**') && p.endsWith('**') ? (
            <Text key={j} style={{ fontFamily: FONT_FAMILY.bold }}>
              {p.slice(2, -2)}
            </Text>
          ) : (
            p
          )
        );
        return bullet ? (
          <View key={i} style={{ flexDirection: 'row', gap: 6 }}>
            <Text style={styles.botTxt}>•</Text>
            {/* flexShrink, not flex: 1. The bubble sizes to its content, and a zero-basis text
                inside it gets measured too short, so streamed lines spill out of the bubble. */}
            <Text style={[styles.botTxt, { flexShrink: 1 }]}>{rendered}</Text>
          </View>
        ) : (
          <Text key={i} style={styles.botTxt}>
            {rendered}
          </Text>
        );
      })}
    </View>
  );
}
