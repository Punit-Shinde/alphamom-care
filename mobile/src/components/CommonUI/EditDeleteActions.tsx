import { StyleSheet, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { t, useLanguage } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';
import { IconLabel } from './IconLabel';

/**
 * The Edit and Delete pair on a saved record's card (Notes, Health Vitals, Doctors): compact,
 * icon and word, 44px tall so they are easy to hit. Edit is the normal teal style; Delete uses
 * the danger colours the app uses for Delete everywhere (Medicines included).
 */
export function EditDeleteActions({
  onEdit,
  onDelete,
  editLabel,
  deleteLabel,
  testIDPrefix,
  style,
}: {
  onEdit: () => void;
  onDelete: () => void;
  /** Spoken name for screen readers, e.g. "Edit Dr. Mehta" (the button still shows "Edit") */
  editLabel?: string;
  deleteLabel?: string;
  testIDPrefix?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const lang = useLanguage();
  return (
    <View style={[styles.row, style]}>
      <TouchableOpacity
        onPress={onEdit}
        activeOpacity={0.78}
        accessibilityRole="button"
        accessibilityLabel={editLabel || t(lang, 'edit')}
        testID={testIDPrefix ? `${testIDPrefix}-edit` : undefined}
        style={[styles.btn, styles.editBtn]}
      >
        <IconLabel icon="edit" color={COLORS.deepTeal} size={15} label={t(lang, 'edit')} textStyle={[styles.txt, { color: COLORS.deepTeal }]} />
      </TouchableOpacity>
      <TouchableOpacity
        onPress={onDelete}
        activeOpacity={0.78}
        accessibilityRole="button"
        accessibilityLabel={deleteLabel || t(lang, 'delete')}
        testID={testIDPrefix ? `${testIDPrefix}-delete` : undefined}
        style={[styles.btn, styles.deleteBtn]}
      >
        <IconLabel icon="delete" color={PALETTE.error.darker} size={15} label={t(lang, 'delete')} textStyle={[styles.txt, { color: PALETTE.error.darker }]} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  btn: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBtn: { backgroundColor: COLORS.softAqua },
  deleteBtn: { backgroundColor: PALETTE.error.lighter },
  txt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5 },
});
