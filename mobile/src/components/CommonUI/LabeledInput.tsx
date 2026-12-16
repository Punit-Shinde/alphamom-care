import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type TextInputProps, type TextStyle } from 'react-native';
import { HelperText, TextInput as PaperTextInput } from 'react-native-paper';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';

export function LabeledInput({
  label,
  error,
  style,
  contentStyle,
  rightAccessory,
  rightAccessoryPadding = 112,
  ...props
}: TextInputProps & {
  label: string;
  error?: string;
  contentStyle?: StyleProp<TextStyle>;
  rightAccessory?: ReactNode;
  rightAccessoryPadding?: number;
}) {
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
            rightAccessory ? { paddingRight: rightAccessoryPadding } : null,
            contentStyle,
          ]}
          style={[styles.paperInput, error ? styles.paperInputError : null, style]}
          {...(props as any)}
        />
        {rightAccessory ? <View style={styles.rightAccessoryWrap}>{rightAccessory}</View> : null}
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
  rightAccessoryWrap: {
    position: 'absolute',
    right: 8,
    top: 6,
    height: 50,
    justifyContent: 'center',
  },
});
