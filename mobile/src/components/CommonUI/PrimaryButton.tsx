import { useRef, useState } from 'react';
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
  const [busy, setBusy] = useState(false);
  /** Set on the first tap: `busy` only disables the button after a re-render, so a quick double tap would save twice. */
  const busyRef = useRef(false);
  const handlePress = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await onPress();
    } catch (err: any) {
      showAppAlert({ title: t(lang, 'actionFailed'), message: err?.message || '' });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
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
        isOutlined && { borderColor, borderWidth: 1.5 },
        (disabled || busy) && { opacity: 0.6 },
        outerStyle,
      ]}
      contentStyle={styles.buttonContent}
      labelStyle={[styles.buttonText, { color: textColor }]}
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
