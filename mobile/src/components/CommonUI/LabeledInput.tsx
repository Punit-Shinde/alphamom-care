import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type TextInputProps, type TextStyle } from 'react-native';
import { HelperText, TextInput as PaperTextInput } from 'react-native-paper';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';
import { useVoiceDictation } from './useVoiceDictation';
import { VoiceMicButton } from './VoiceMicButton';

export function LabeledInput({
  label,
  error,
  style,
  contentStyle,
  rightAccessory,
  rightAccessoryPadding = 112,
  voice,
  ...props
}: TextInputProps & {
  label: string;
  error?: string;
  contentStyle?: StyleProp<TextStyle>;
  rightAccessory?: ReactNode;
  rightAccessoryPadding?: number;
  /** Mic end icon for speech-to-text. On by default for multi-line (notes) fields; pass false to hide it. */
  voice?: boolean;
}) {
  const dictation = useVoiceDictation();
  const onChangeText = props.onChangeText;
  const showMic =
    (voice ?? Boolean(props.multiline)) &&
    !rightAccessory &&
    typeof onChangeText === 'function' &&
    props.editable !== false;
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={{ position: 'relative' }}>
        <PaperTextInput
          mode="outlined"
          label={label}
          error={Boolean(error)}
          outlineColor={COLORS.aquaBorder}
          activeOutlineColor={error ? PALETTE.error.dark : COLORS.deepTeal}
          textColor={COLORS.ink}
          placeholderTextColor={PALETTE.grey[500]}
          outlineStyle={[
            styles.paperOutline,
            error ? styles.inputErrorOutline : null,
          ]}
          contentStyle={[
            rightAccessory ? { paddingRight: rightAccessoryPadding } : showMic ? { paddingRight: 44 } : null,
            contentStyle,
          ]}
          style={[styles.paperInput, error ? styles.paperInputError : null, style]}
          {...(props as any)}
          // Typing while the mic is on takes over from it
          onChangeText={(v: string) => {
            if (dictation.listening) dictation.cancel();
            onChangeText?.(v);
          }}
        />
        {rightAccessory ? <View style={styles.rightAccessoryWrap}>{rightAccessory}</View> : null}
        {/* Mic sits level with the first line of text, in single-line and multi-line fields alike.
            Drawn with the app's own icon set, so it never shows as a "?" box. */}
        {showMic ? (
          <View style={styles.micWrap}>
            <VoiceMicButton
              listening={dictation.listening}
              onPress={() =>
                dictation.toggle(String(props.value ?? ''), (text) => onChangeText?.(text), {
                  maxLength: props.maxLength,
                })
              }
            />
          </View>
        ) : null}
      </View>
      {error ? (
        <HelperText type="error" visible padding="none" style={styles.inputErrorText}>
          {error}
        </HelperText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  paperInput: {
    backgroundColor: PALETTE.grey[50],
    fontSize: 15,
    fontFamily: FONT_FAMILY.regular,
  },
  paperInputError: {
    backgroundColor: '#FFF9FA',
  },
  paperOutline: {
    borderRadius: RADII.sm,
    borderWidth: 1.2,
  },
  inputErrorOutline: {
    borderWidth: 1.5,
  },
  inputErrorText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
    color: PALETTE.error.dark,
    marginTop: 4,
  },
  micWrap: {
    position: 'absolute',
    right: 6,
    top: 6,
    height: 50,
    justifyContent: 'center',
  },
  rightAccessoryWrap: {
    position: 'absolute',
    right: 8,
    top: 6,
    height: 50,
    justifyContent: 'center',
  },
});
