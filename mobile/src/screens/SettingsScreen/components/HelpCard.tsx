import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '../../../components/CommonUI';
import { TourTarget } from '../../../components/Tour';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import { styles } from '../styles';

/** Account card that opens Get help (app tours, ask Alphi), laid out like the About card. */
export function HelpCard({ lang, onOpen }: { lang: Language; onOpen: () => void }) {
  return (
    <TourTarget id="settings.help">
      <Card>
        <TouchableOpacity activeOpacity={0.78} onPress={onOpen} accessibilityRole="button" style={styles.pharmacyRow}>
          <View style={styles.aboutIcon}>
            <Ionicons name="help-buoy-outline" size={26} color={COLORS.deepTeal} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.pharmacyName}>{t(lang, 'helpTitle')}</Text>
            <Text style={styles.pharmacySub}>{t(lang, 'helpSub')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={COLORS.deepTeal} />
        </TouchableOpacity>
      </Card>
    </TourTarget>
  );
}
