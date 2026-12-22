import { Ionicons } from '@expo/vector-icons';
import { ILLUSTRATIONS } from '../../components/CommonUI';
import type { MainTab } from '../../screens/DashboardScreen';
import { isModuleVisible, type PhaseModule, type PhaseProfile } from '@shared/phaseProfile';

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

/**
 * The module an in-app notification belongs to, when it belongs to one that can be hidden
 * (vaccines: the Child module; IVF / IUI / pregnancy / period reminders: theirs).
 */
export function notificationModule(n: any): PhaseModule | null {
  const kind = String(n?.category || n?.meta?.kind || n?.meta?.type || '').toLowerCase();
  if (kind === 'vaccination' || kind === 'vaccine') return 'children';
  if (kind === 'ivf' || kind === 'transfer' || kind === 'embryo_transfer') return 'ivf';
  if (kind === 'iui') return 'iui';
  if (kind === 'pregnancy') return 'pregnancy';
  if (kind === 'period' || kind === 'fertility') return 'fertility';
  return null;
}

/** Notifications of a hidden module are not listed, shown as a live alert or opened. */
export function isNotificationShown(n: any, profile: PhaseProfile): boolean {
  const mod = notificationModule(n);
  return mod === null || isModuleVisible(profile, mod);
}
