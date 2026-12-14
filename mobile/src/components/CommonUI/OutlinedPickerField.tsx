import { StyleSheet, TouchableOpacity, View, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HelperText, TextInput as PaperTextInput } from 'react-native-paper';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';

/**
 * Shared Paper outlined field trigger for Dropdowns, Date pickers, and Time pickers
 * so labels float cleanly on the top border identically to LabeledInput.
 */
export function OutlinedPickerField({
  label,
  value,
  icon,
  error,
  onPress,
  onClear,
  style,
}: {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  error?: string;
  onPress: () => void;
  onClear?: () => void;
  style?: ViewStyle;
}) {
  const hasClear = Boolean(onClear && value);
  return (
    <View style={[{ marginBottom: 12 }, style]}>
      <View style={{ position: 'relative' }}>
        <TouchableOpacity activeOpacity={0.78} onPress={onPress}>
          <View pointerEvents="none">
            <PaperTextInput
              mode="outlined"
              label={label}
              value={value}
              editable={false}
              error={Boolean(error)}
              outlineColor={COLORS.aquaBorder}
              activeOutlineColor={error ? PALETTE.error.dark : COLORS.deepTeal}
              textColor={COLORS.ink}
              outlineStyle={[styles.paperOutline, error ? styles.inputErrorOutline : null]}
              style={[styles.paperInput, error ? styles.paperInputError : null]}
              contentStyle={hasClear ? { paddingRight: 32 } : undefined}
              right={
                <PaperTextInput.Icon
                  icon={icon}
                  color={error ? PALETTE.error.dark : COLORS.deepTeal}
                />
              }
            />
          </View>
        </TouchableOpacity>
        {hasClear ? (
          <TouchableOpacity
            onPress={onClear}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={styles.pickerClearBtn}
            accessibilityLabel={`Clear ${label}`}
          >
            <Ionicons name="close-circle" size={18} color={PALETTE.grey[500]} />
          </TouchableOpacity>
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
  pickerClearBtn: {
    position: 'absolute',
    right: 40,
    top: 6,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    zIndex: 3,
  },
});
