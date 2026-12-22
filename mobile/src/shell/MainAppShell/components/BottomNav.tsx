import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { forgetScroll } from '../../../components/CommonUI';
import { TourTarget } from '../../../components/Tour';
import { resetTabPages } from '../../../preferences/tabSessionState';
import type { Language } from '../../../i18n/translations';
import type { MainTab } from '../../../screens/DashboardScreen';
import { COLORS } from '../../../theme';
import { styles } from '../styles';
import { navItems } from '../utils';
import { usePhaseProfile } from '../../../state/useActiveMode';
import { getVisibleTabs } from '@shared/phaseProfile';
import { tabLabel } from '../../tabLabels';

/** The floating bottom tab bar. */
export function BottomNav({
  lang,
  activeTab,
  overlayOpen,
  hideDock,
  bottomInset,
  closeOverlays,
  setActiveTab,
}: {
  lang: Language;
  activeTab: MainTab;
  /** A full-screen page opened from a tab (Doctors, Pharmacy, Care Notes, Health, Insights). */
  overlayOpen: boolean;
  hideDock: boolean;
  bottomInset: number;
  closeOverlays: () => void;
  setActiveTab: (t: MainTab) => void;
}) {
  // Home, the middle tab of her phase (Periods / IVF / IUI / Pregnancy), Child with a child, Medicines
  const profile = usePhaseProfile();
  const visible = getVisibleTabs(profile) as MainTab[];
  const items = navItems.filter((item) => visible.includes(item.key));
  return (
    <View style={[styles.bottomDock, hideDock && { display: 'none' }]} pointerEvents="box-none">
      <TourTarget id="nav" style={[styles.bottomNav, { marginBottom: bottomInset }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bottomNavContent}>
          {items.map((item) => {
            const label = tabLabel(lang, item.key, profile);
            const active = !overlayOpen && activeTab === item.key;
            return (
              <TourTarget key={item.key} id={`nav.${item.key}` as const} style={styles.navTarget}>
                <TouchableOpacity
                  onPress={() => {
                    // Any page opened over the tabs (Doctors, Care Notes, Health...) closes first
                    closeOverlays();
                    // Tapping the tab you are on goes back to its main page and its top
                    if (item.key === activeTab) {
                      forgetScroll(`tab:${item.key}`);
                      resetTabPages(item.key);
                    }
                    setActiveTab(item.key);
                  }}
                  style={styles.navBtn}
                  accessibilityRole="button"
                  accessibilityLabel={label}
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
                    {label}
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
