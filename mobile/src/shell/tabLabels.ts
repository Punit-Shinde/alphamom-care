import { getVisibleTabs, type PhaseProfile } from '@shared/phaseProfile';
import { t, type Language } from '../i18n/translations';
import type { MainTab } from '../screens/DashboardScreen';
import { showAllTabsOn } from '../devTools/navOverride';

/** Home, Medicines and Account are always there; the others follow her phase (getVisibleTabs). */
export function isTabVisible(profile: PhaseProfile, tab: MainTab): boolean {
  if (tab === 'home' || tab === 'medicines' || tab === 'settings') return true;
  // Tester tools: every tab reachable
  if (showAllTabsOn()) return true;
  return (getVisibleTabs(profile) as MainTab[]).includes(tab);
}

/**
 * A tab's name as the bottom nav shows it. The middle tab is Periods, IVF or IUI (her treatment),
 * or Pregnancy, by her phase.
 */
export function tabLabel(lang: Language, tab: MainTab, profile: PhaseProfile): string {
  switch (tab) {
    case 'home':
      return t(lang, 'tab_home');
    case 'fertility':
      return t(lang, 'tab_periods');
    case 'pregnancy':
      if (profile.middleView === 'treatment') {
        return profile.method === 'iui' ? t(lang, 'tab_iui') : profile.method === 'ivf' ? t(lang, 'tab_ivf') : t(lang, 'tab_treatment');
      }
      return t(lang, 'tab_pregnancy');
    case 'children':
      return t(lang, 'nav_children');
    case 'medicines':
      return t(lang, 'tab_medicines');
    default:
      return t(lang, 'tab_settings');
  }
}
