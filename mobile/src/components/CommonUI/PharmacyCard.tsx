import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { PHARMACY_INFO } from '../../constants/pharmacy';
import { t, useLanguage } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, RADII, SHADOWS } from '../../theme';
import { ILLUSTRATIONS } from './illustrations';

/** Partner pharmacy banner, shown on the Dashboard and the Medicines page. */
export function PharmacyCard({ onPress }: { onPress: () => void }) {
  const lang = useLanguage();
  return (
    <TouchableOpacity activeOpacity={0.86} style={styles.pharmacyCard} onPress={onPress}>
      <Image source={ILLUSTRATIONS.pharmacy} style={styles.pharmacyIllus} resizeMode="cover" />
      <View style={{ flex: 1 }}>
        <Text style={styles.pharmacyTitle}>{t(lang, 'yourPharmacyTitle')} • {PHARMACY_INFO.storeName}</Text>
        <Text style={styles.pharmacyDesc}>{t(lang, 'yourPharmacySub')}</Text>
      </View>
      <View style={styles.pharmacyPill}>
        <Text style={styles.pharmacyPillTxt}>{t(lang, 'openBtn')} →</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  pharmacyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: RADII.lg,
    padding: 13,
    borderWidth: 1,
    marginBottom: 12,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#F2FBF9',
    borderColor: COLORS.aquaBorder,
    ...SHADOWS.z12,
  },
  pharmacyIllus: { width: 54, height: 54, borderRadius: 15, backgroundColor: '#FFFFFF' },
  pharmacyTitle: { fontFamily: FONT_FAMILY.bold, fontSize: 15, color: COLORS.ink },
  pharmacyDesc: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted, marginTop: 2 },
  pharmacyPill: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: RADII.pill, backgroundColor: COLORS.deepTeal },
  pharmacyPillTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 11.5, color: '#FFFFFF' },
});
