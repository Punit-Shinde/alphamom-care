import React from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, ILLUSTRATIONS } from '../../../components/CommonUI';
import { PHARMACY_INFO } from '../../../constants/pharmacy';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import { styles } from '../styles';

export function PharmacyCard({
  lang,
  onOpenPharmacy,
  setPharmacyOpen,
}: {
  lang: Language;
  onOpenPharmacy: (() => void) | undefined;
  setPharmacyOpen: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  return (
    <Card>
      <TouchableOpacity
        activeOpacity={0.78}
        onPress={() => {
          if (onOpenPharmacy) {
            onOpenPharmacy();
          } else {
            setPharmacyOpen(true);
          }
        }}
        accessibilityRole="button"
        style={styles.pharmacyRow}
      >
        <Image source={ILLUSTRATIONS.pharmacy} style={styles.pharmacyIllus} resizeMode="cover" />
        <View style={{ flex: 1 }}>
          <Text style={styles.pharmacyLabel}>{t(lang, 'yourPharmacyTitle')}</Text>
          <Text style={styles.pharmacyName}>{PHARMACY_INFO.storeName}</Text>
          <Text style={styles.pharmacySub}>{t(lang, 'yourPharmacySub')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={COLORS.deepTeal} />
      </TouchableOpacity>
    </Card>
  );
}
