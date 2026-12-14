import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AlphaMomLogo, Card } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import { styles } from '../styles';

export function AboutCard({
  lang,
  setAboutOpen,
}: {
  lang: Language;
  setAboutOpen: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  return (
    <Card>
      <TouchableOpacity
        activeOpacity={0.78}
        onPress={() => setAboutOpen(true)}
        accessibilityRole="button"
        style={styles.pharmacyRow}
      >
        <View style={styles.aboutIcon}>
          <AlphaMomLogo size={40} variant="mark" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.pharmacyLabel}>{t(lang, 'aboutTitle')}</Text>
          <Text style={styles.pharmacyName}>{t(lang, 'appName')}</Text>
          <Text style={styles.pharmacySub}>{t(lang, 'aboutSub')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={COLORS.deepTeal} />
      </TouchableOpacity>
    </Card>
  );
}
