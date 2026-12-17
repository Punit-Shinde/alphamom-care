import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { setAiState } from '../../../ai/store';
import { forgetScroll } from '../../../components/CommonUI';
import { TourTarget } from '../../../components/Tour';
import { t, type Language } from '../../../i18n/translations';
import type { MainTab } from '../../../screens/DashboardScreen';
import { COLORS } from '../../../theme';
import { styles } from '../styles';
import { navItems, type MedSubTab } from '../utils';

/** The floating bottom tab bar. */
export function BottomNav({
  lang,
  activeTab,
  pharmacyOpen,
  hideDock,
  bottomInset,
  setPharmacyOpen,
  setHomeResetKey,
  setMedSubTab,
  setMedResetKey,
  setActiveTab,
}: {
  lang: Language;
  activeTab: MainTab;
  pharmacyOpen: boolean;
  hideDock: boolean;
  bottomInset: number;
  setPharmacyOpen: (open: boolean) => void;
  setHomeResetKey: React.Dispatch<React.SetStateAction<number>>;
  setMedSubTab: (s: MedSubTab) => void;
  setMedResetKey: React.Dispatch<React.SetStateAction<number>>;
  setActiveTab: (t: MainTab) => void;
}) {
  return (
    <View style={[styles.bottomDock, hideDock && { display: 'none' }]} pointerEvents="box-none">
      <TourTarget id="nav" style={[styles.bottomNav, { marginBottom: bottomInset }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bottomNavContent}>
          {navItems.map((item) => {
            const active = !pharmacyOpen && activeTab === item.key;
            return (
              <TourTarget key={item.key} id={`nav.${item.key}` as const} style={styles.navTarget}>
                <TouchableOpacity
                  onPress={() => {
                    setPharmacyOpen(false);
                    setAiState({ insightsOpen: false });
                    // Tapping the tab you are on goes back to its top, not to where it was left
                    if (item.key === activeTab) forgetScroll(`tab:${item.key}`);
                    if (item.key === 'home' && activeTab === 'home') {
                      setHomeResetKey((k) => k + 1);
                    }
                    if (item.key === 'medicines' && activeTab === 'medicines') {
                      setMedSubTab('today');
                      setMedResetKey((k) => k + 1);
                    }
                    setActiveTab(item.key);
                  }}
                  style={styles.navBtn}
                  accessibilityRole="button"
                  accessibilityLabel={t(lang, item.labelKey)}
                  accessibilityState={{ selected: active }}
                >
                  <View style={[styles.navIconWrap, active && styles.navIconActive]}>
                    <Ionicons
                      name={active ? item.activeIcon : item.icon}
                      size={20}
                      color={active ? COLORS.deepTeal : COLORS.inkMuted}
                    />
                  </View>
                  <Text style={[styles.navText, active && styles.navTextActive]} numberOfLines={1}>
                    {t(lang, item.labelKey)}
                  </Text>
                </TouchableOpacity>
              </TourTarget>
            );
          })}
        </ScrollView>
      </TourTarget>
    </View>
  );
}
