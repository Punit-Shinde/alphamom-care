import { useFields } from '../../stores/useFields';

import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { t, useLanguage } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../../theme';
import { DialogHeader } from './DialogHeader';
import { PrimaryButton } from './PrimaryButton';
import { OutlinedPickerField } from './OutlinedPickerField';

export type SelectOption = {
  value: string;
  label: string;
};

/**
 * Clean single-select dropdown rendered with a Paper outlined floating label trigger
 * and elevated Minimals modal list.
 */
export function SelectDropdown({
  label,
  value,
  options,
  onChange,
  error,
  style,
}: {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  style?: ViewStyle;
}) {
  const lang = useLanguage();
  const [{ open }, { open: setOpen }] = useFields(() => ({ open: false }));
  const selected = options.find((o) => o.value === value);

  return (
    <>
      <OutlinedPickerField
        label={label}
        value={selected ? selected.label : ''}
        icon="chevron-down"
        error={error}
        onPress={() => setOpen(true)}
        style={style}
      />

      <Modal
        visible={open}
        animationType="none"
        transparent
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setOpen(false)}
          style={styles.selectOverlay}
        >
          <View style={styles.selectModalCard} onStartShouldSetResponder={() => true}>
            <View style={styles.selectHeader}>
              <DialogHeader title={label} subtitle={t(lang, 'selectOptionSub')} />
            </View>
            <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
              {options.map((opt) => {
                const isActive = opt.value === value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    onPress={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    style={[styles.selectOptionRow, isActive && styles.selectOptionRowActive]}
                  >
                    <Text
                      style={[
                        styles.selectOptionText,
                        isActive && styles.selectOptionTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                    {isActive ? (
                      <Ionicons name="checkmark" size={18} color={COLORS.deepTeal} />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <View style={styles.dropdownFooter}>
              <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setOpen(false)} />
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

/**
 * Clean multi-select dropdown rendered with a Paper outlined floating label trigger
 * and interactive checkbox modal list.
 */
export function MultiSelectDropdown({
  label,
  values,
  options,
  onChange,
  error,
  style,
}: {
  label: string;
  values: string[];
  options: SelectOption[];
  onChange: (next: string[]) => void;
  error?: string;
  style?: ViewStyle;
}) {
  const lang = useLanguage();
  const [{ open }, { open: setOpen }] = useFields(() => ({ open: false }));
  const selectedLabels = options
    .filter((o) => values.includes(o.value))
    .map((o) => o.label)
    .join(', ');

  const toggleVal = (val: string) => {
    if (values.includes(val)) {
      onChange(values.filter((v) => v !== val));
    } else {
      onChange([...values, val]);
    }
  };

  return (
    <>
      <OutlinedPickerField
        label={label}
        value={selectedLabels}
        icon="chevron-down"
        error={error}
        onPress={() => setOpen(true)}
        style={style}
      />

      <Modal
        visible={open}
        animationType="none"
        transparent
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setOpen(false)}
          style={styles.selectOverlay}
        >
          <View style={styles.selectModalCard} onStartShouldSetResponder={() => true}>
            <View style={styles.selectHeader}>
              <DialogHeader title={label} subtitle={t(lang, 'selectOptionSub')} />
            </View>
            <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
              {options.map((opt) => {
                const checked = values.includes(opt.value);
                return (
                  <TouchableOpacity
                    key={opt.value}
                    onPress={() => toggleVal(opt.value)}
                    style={[styles.selectOptionRow, checked && styles.selectOptionRowActive]}
                  >
                    <View style={[styles.multiBox, checked && styles.multiBoxChecked]}>
                      {checked ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
                    </View>
                    <Text
                      style={[
                        styles.selectOptionText,
                        checked && styles.selectOptionTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <View style={styles.dropdownFooter}>
              <PrimaryButton label={t(lang, 'done')} onPress={() => setOpen(false)} />
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  selectOverlay: {
    flex: 1,
    backgroundColor: 'rgba(20,26,33,0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  selectModalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    ...SHADOWS.dropdown,
  },
  selectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
    gap: 8,
  },
  dropdownFooter: {
    marginTop: 10,
    paddingTop: 6,
  },
  selectOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: RADII.sm,
    marginBottom: 4,
    gap: 10,
  },
  selectOptionRowActive: {
    backgroundColor: COLORS.softAqua,
  },
  selectOptionText: {
    flex: 1,
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14.5,
    color: COLORS.ink,
  },
  selectOptionTextActive: {
    color: COLORS.deepTeal,
    fontFamily: FONT_FAMILY.bold,
  },
  multiBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.pastelTeal,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  multiBoxChecked: {
    backgroundColor: COLORS.deepTeal,
    borderColor: COLORS.deepTeal,
  },
});
