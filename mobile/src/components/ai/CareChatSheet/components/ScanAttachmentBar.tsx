import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ai } from '../../../../ai/i18n';
import type { Language } from '../../../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../../../theme';

/**
 * A photo waiting above the message box: one tap says what it is for (medicines or a note), or
 * she types what to do with it ("add these for 2 weeks, morning and night after food") and sends.
 */
export function ScanAttachmentBar({
  lang,
  uri,
  onMedicines,
  onNote,
  onRemove,
}: {
  lang: Language;
  uri: string;
  onMedicines: () => void;
  onNote: () => void;
  onRemove: () => void;
}) {
  return (
    <View style={styles.bar}>
      <View style={styles.top}>
        <Image source={{ uri }} style={styles.thumb} resizeMode="cover" accessibilityIgnoresInvertColors />
        <Text style={styles.txt}>{ai(lang, 'scanPhotoReady')}</Text>
        <TouchableOpacity onPress={onRemove} accessibilityRole="button" accessibilityLabel={ai(lang, 'removePhoto')} hitSlop={8}>
          <Ionicons name="close-circle" size={22} color={PALETTE.grey[600]} />
        </TouchableOpacity>
      </View>
      <View style={styles.row}>
        <TouchableOpacity onPress={onMedicines} accessibilityRole="button" style={[styles.chip, styles.chipPrimary]}>
          <Ionicons name="medkit-outline" size={15} color="#FFFFFF" />
          <Text style={[styles.chipTxt, { color: '#FFFFFF' }]}>{ai(lang, 'scanIntentMeds')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onNote} accessibilityRole="button" style={styles.chip}>
          <Ionicons name="document-text-outline" size={15} color={COLORS.deepTeal} />
          <Text style={styles.chipTxt}>{ai(lang, 'scanIntentNote')}</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.hint}>{ai(lang, 'scanAttachHint')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginHorizontal: 12,
    marginBottom: 6,
    padding: 10,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    backgroundColor: COLORS.softAqua,
    gap: 8,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 48, height: 48, borderRadius: 8, backgroundColor: '#00000010' },
  txt: { flex: 1, fontFamily: FONT_FAMILY.semiBold, fontSize: 13, color: COLORS.deepTeal },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    minHeight: 36,
    borderRadius: RADII.pill,
    borderWidth: 1.5,
    borderColor: COLORS.deepTeal,
    backgroundColor: '#FFFFFF',
  },
  chipPrimary: { backgroundColor: COLORS.deepTeal },
  chipTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 13, color: COLORS.deepTeal },
  hint: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: PALETTE.grey[700] },
});
