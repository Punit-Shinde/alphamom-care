import { Ionicons } from '@expo/vector-icons';
import { ILLUSTRATIONS } from '../../components/CommonUI';
import type { MainTab } from '../../screens/DashboardScreen';

/** The Medicines tab's sub tabs. */
export type MedSubTab = 'today' | 'list' | 'history' | 'family' | 'appointments';

export const navItems: Array<{
  key: MainTab;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  labelKey: any;
}> = [
  { key: 'home', icon: 'home-outline', activeIcon: 'home', labelKey: 'tab_home' },
  { key: 'fertility', icon: 'flower-outline', activeIcon: 'flower', labelKey: 'tab_fertility' },
  { key: 'pregnancy', icon: 'heart-outline', activeIcon: 'heart', labelKey: 'tab_pregnancy' },
  { key: 'children', icon: 'happy-outline', activeIcon: 'happy', labelKey: 'nav_children' },
  { key: 'medicines', icon: 'medkit-outline', activeIcon: 'medkit', labelKey: 'tab_medicines' },
];

/** Picks the illustration shown beside a notification, by its category. */
export function notificationIllustration(category?: string) {
  switch (String(category || '').toLowerCase()) {
    case 'medicine':
      return ILLUSTRATIONS.medicine;
    case 'vaccination':
      return ILLUSTRATIONS.childCare;
    case 'appointment':
      return ILLUSTRATIONS.doctorAvatar;
    default:
      return ILLUSTRATIONS.heroMotherBaby;
  }
}
