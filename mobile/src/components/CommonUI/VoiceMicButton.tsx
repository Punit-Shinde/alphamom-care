import { StyleSheet, TouchableOpacity, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { t, useLanguage } from '../../i18n/translations';
import { COLORS, PALETTE } from '../../theme';

/** Mic end icon for plain text boxes (LabeledInput draws its own inside the outline). */
export function VoiceMicButton({
  listening,
  onPress,
  size = 20,
  style,
}: {
  listening: boolean;
  onPress: () => void;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const lang = useLanguage();
  return (
    <TouchableOpacity
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={listening ? t(lang, 'voiceListening') : t(lang, 'voiceInputBtn')}
      accessibilityState={{ selected: listening }}
      style={[styles.btn, listening && styles.btnActive, style]}
    >
      <Ionicons name={listening ? 'mic' : 'mic-outline'} size={size} color={listening ? '#FFFFFF' : COLORS.deepTeal} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  btnActive: { backgroundColor: PALETTE.error.main },
});
