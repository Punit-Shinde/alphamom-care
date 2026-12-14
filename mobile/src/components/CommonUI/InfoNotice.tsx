import { StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Banner } from 'react-native-paper';
import { FONT_FAMILY, PALETTE, RADII } from '../../theme';

export function InfoNotice({
  text,
  tone = 'info',
}: {
  text: string;
  tone?: 'info' | 'warning' | 'error' | 'success' | 'aqua' | 'peach' | 'pink';
}) {
  const semanticTone =
    tone === 'aqua' ? 'info' : tone === 'peach' ? 'warning' : tone === 'pink' ? 'error' : tone;
  const map = {
    info: { bg: PALETTE.info.lightest, fg: PALETTE.info.darker, icon: 'information-circle-outline' as const },
    warning: { bg: PALETTE.warning.lightest, fg: PALETTE.warning.darker, icon: 'warning-outline' as const },
    error: { bg: PALETTE.error.lightest, fg: PALETTE.error.dark, icon: 'alert-circle-outline' as const },
    success: { bg: PALETTE.success.lightest, fg: PALETTE.success.darker, icon: 'checkmark-circle-outline' as const },
  }[semanticTone];

  return (
    <Banner
      visible
      elevation={0}
      actions={[]}
      icon={({ size }) => (
        <Ionicons name={map.icon} size={Math.min(size, 22)} color={map.fg} />
      )}
      style={[styles.notice, { backgroundColor: map.bg }]}
      contentStyle={styles.noticeContent}
    >
      <Text style={[styles.noticeText, { color: map.fg }]}>{text}</Text>
    </Banner>
  );
}

const styles = StyleSheet.create({
  notice: {
    borderRadius: RADII.md,
    marginBottom: 12,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    overflow: 'hidden',
  },
  noticeContent: {
    paddingVertical: 0,
  },
  noticeText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 19,
  },
});
