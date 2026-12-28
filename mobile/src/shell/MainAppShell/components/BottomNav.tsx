import React from 'react';
import { Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { forgetScroll } from '../../../components/CommonUI';
import { TourTarget } from '../../../components/Tour';
import { resetTabPages } from '../../../preferences/tabSessionState';
import { t, type Language } from '../../../i18n/translations';
import type { MainTab } from '../../../screens/DashboardScreen';
import { COLORS } from '../../../theme';
import { styles } from '../styles';
import { navItems } from '../utils';
import { usePhaseProfile } from '../../../state/useActiveMode';
import { getVisibleTabs } from '@shared/phaseProfile';
import { tabLabel } from '../../tabLabels';
import { useShowAllTabs } from '../../../devTools/navOverride';

/** The floating bottom tab bar. */
export function BottomNav({
  lang,
  activeTab,
  overlayOpen,
  insightsOpen,
  openInsights,
  hideDock,
  bottomInset,
  closeOverlays,
  setActiveTab,
}: {
  lang: Language;
  activeTab: MainTab;
  /** A full-screen page opened from a tab (Doctors, Pharmacy, Care Notes, Health, Insights). */
  overlayOpen: boolean;
  /** Health Insights is open: its button shows as the selected one */
  insightsOpen: boolean;
  openInsights: () => void;
  hideDock: boolean;
  bottomInset: number;
  closeOverlays: () => void;
  setActiveTab: (t: MainTab) => void;
}) {
  // Home, the middle tab of her phase (Periods / IVF / IUI / Pregnancy), Child with a child, Medicines
  const profile = usePhaseProfile();
  const visible = getVisibleTabs(profile) as MainTab[];
  // Tester tools can show every tab
  const allTabs = useShowAllTabs();
  const items = allTabs ? navItems : navItems.filter((item) => visible.includes(item.key));
  // Every tab shares the bar's width equally (no sideways scroll); small phones get a slimmer bar
  // edge and smaller labels so five tabs, "Meds & Care" and "Insights" included, fit at 360 wide
  const narrow = useWindowDimensions().width < 380;
  const labelStyle = narrow ? styles.navTextNarrow : null;
  return (
    <View style={[styles.bottomDock, hideDock && { display: 'none' }]} pointerEvents="box-none">
      <TourTarget id="nav" style={[styles.bottomNav, narrow && styles.bottomNavNarrow, { marginBottom: bottomInset }]}>
        <View style={[styles.bottomNavContent, narrow && styles.bottomNavContentNarrow]}>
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
                  <Text
                    style={[styles.navText, labelStyle, active && styles.navTextActive]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              </TourTarget>
            );
          })}
          {/* Health Insights & Trends: always there, after the tabs (it opens over them like a page) */}
          <View style={styles.navTarget}>
            <TouchableOpacity
              testID="nav-insights"
              onPress={openInsights}
              style={styles.navBtn}
              accessibilityRole="button"
              accessibilityLabel={t(lang, 'tab_insights' as any)}
              accessibilityState={{ selected: insightsOpen }}
            >
              <View style={[styles.navIconWrap, insightsOpen && styles.navIconActive]}>
                <Ionicons
                  name={insightsOpen ? 'stats-chart' : 'stats-chart-outline'}
                  size={20}
                  color={insightsOpen ? COLORS.deepTeal : COLORS.inkMuted}
                />
              </View>
              <Text
                style={[styles.navText, labelStyle, insightsOpen && styles.navTextActive]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {t(lang, 'tab_insights' as any)}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </TourTarget>
    </View>
  );
}
