import { useMutation } from '../../stores/useMutation';
import { StyleSheet, type ViewStyle } from 'react-native';
import { Button as PaperButton } from 'react-native-paper';
import { t, useLanguage } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';
import { splitPaddingStyle } from './helpers';
import { showAppAlert } from './appAlertStore';

export function PrimaryButton({
  label,
  onPress,
  disabled,
  tone = 'teal',
  style,
}: {
  label: string;
  onPress: () => void | Promise<unknown>;
  disabled?: boolean;
  tone?: 'teal' | 'peach' | 'pink' | 'danger' | 'outline' | 'cancel';
  style?: ViewStyle;
}) {
  const lang = useLanguage();
  const { busy, submit } = useMutation();
  const handlePress = () => submit(onPress, message => {
    showAppAlert({ title: t(lang, 'actionFailed'), message });
  });
  const isOutlined = tone === 'outline' || tone === 'cancel';
  const bg =
    tone === 'teal'
      ? COLORS.deepTeal
      : tone === 'peach'
      ? COLORS.peachDeep
      : tone === 'pink'
      ? COLORS.pinkDeep
      : tone === 'danger'
      ? PALETTE.error.dark
      : 'transparent';
  const textColor =
    tone === 'cancel'
      ? COLORS.ink
      : tone === 'outline'
      ? COLORS.deepTeal
      : '#FFFFFF';
  const borderColor =
    tone === 'cancel'
      ? PALETTE.grey[400]
      : tone === 'outline'
      ? COLORS.deepTeal
      : bg;
  const { outerStyle } = splitPaddingStyle(style);
  // Paper paints a disabled button a near-transparent grey, which left our white label unreadable.
  // Disabled: solid grey with dark text. Busy (saving): keeps its colour so the spinner shows.
  const off = !!disabled && !busy;
  const shownText = off ? (isOutlined ? PALETTE.grey[600] : PALETTE.grey[700]) : textColor;
  const shownBg = off ? (isOutlined ? 'transparent' : PALETTE.grey[300]) : bg;
  const shownBorder = off ? PALETTE.grey[400] : borderColor;

  return (
    <PaperButton
      mode={isOutlined ? 'outlined' : 'contained'}
      theme={{ roundness: 2.5 }}
      buttonColor={isOutlined ? 'transparent' : bg}
      textColor={textColor}
      disabled={disabled || busy}
      loading={busy}
      onPress={handlePress}
      style={[
        styles.button,
        { backgroundColor: shownBg },
        isOutlined && { borderColor: shownBorder, borderWidth: 1.5 },
        busy && { opacity: 0.85 },
        outerStyle,
      ]}
      contentStyle={styles.buttonContent}
      labelStyle={[styles.buttonText, { color: shownText }]}
    >
      {label}
    </PaperButton>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: RADII.sm,
    justifyContent: 'center',
  },
  buttonContent: {
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  buttonText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 14.5,
    lineHeight: 20,
    marginVertical: 0,
    marginHorizontal: 0,
    letterSpacing: 0,
  },
});
