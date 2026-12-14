import React from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ILLUSTRATIONS } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS, PALETTE } from '../../../theme';
import type { MainTab } from '../DashboardScreen';
import { styles } from '../styles';

export function UtilitiesFooter({
  lang,
  onNavigateTab,
  onOpenMedicineSubTab,
  onOpenPharmacy,
}: {
  lang: Language;
  onNavigateTab: (tab: MainTab) => void;
  onOpenMedicineSubTab: (sub: 'today' | 'list' | 'history' | 'family') => void;
  onOpenPharmacy: () => void;
}) {
  return (
    <>
      <View style={[styles.shellSection, styles.utilityRow]}>
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={onOpenPharmacy}
          accessibilityRole="button"
          style={styles.utilityCard}
        >
          <Image source={ILLUSTRATIONS.pharmacy} style={styles.utilityThumb} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.utilityTitle} numberOfLines={2}>{t(lang, 'yourPharmacyTitle')}</Text>
            <Text style={styles.utilitySub} numberOfLines={1}>{t(lang, 'contactPageTitle')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={COLORS.deepTeal} />
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.82}
          onPress={() => {
            onOpenMedicineSubTab('family');
            onNavigateTab('medicines');
          }}
          accessibilityRole="button"
          style={styles.utilityCard}
        >
          <Image source={ILLUSTRATIONS.familyCare} style={styles.utilityThumb} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.utilityTitle} numberOfLines={2}>{t(lang, 'familyAlertsShort')}</Text>
            <Text style={styles.utilitySub} numberOfLines={1}>{t(lang, 'quickMedicineHistory')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={COLORS.deepTeal} />
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        activeOpacity={0.75}
        style={[styles.shellSection, styles.privacyLink]}
        onPress={() => onNavigateTab('settings')}
        accessibilityRole="button"
      >
        <Ionicons name="shield-checkmark" size={16} color={PALETTE.success.dark} />
        <Text style={styles.privacyLinkTxt}>{t(lang, 'dpdpShortSub')}</Text>
        <Ionicons name="chevron-forward" size={15} color={PALETTE.grey[600]} />
      </TouchableOpacity>
    </>
  );
}
