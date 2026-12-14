import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { setAiState } from '../../../ai/store';
import { CareBotButton } from '../../../components/ai/CareBotButton';
import { ProfileAvatar } from '../../../components/AvatarMedia';
import { AlphaMomLogo, ILLUSTRATIONS } from '../../../components/CommonUI';
import { TourTarget } from '../../../components/Tour';
import { t, type Language } from '../../../i18n/translations';
import type { MainTab } from '../../../screens/DashboardScreen';
import { COLORS } from '../../../theme';
import { styles } from '../styles';

/** Top bar: logo and title, the care bot, the notification bell and the account button. */
export function AppHeader({
  lang,
  user,
  topInset,
  unreadCount,
  accountActive,
  refreshNotifications,
  setDrawerOpen,
  setPharmacyOpen,
  setActiveTab,
}: {
  lang: Language;
  user: any;
  topInset: number;
  unreadCount: number;
  accountActive: boolean;
  refreshNotifications: () => Promise<void>;
  setDrawerOpen: (open: boolean) => void;
  setPharmacyOpen: (open: boolean) => void;
  setActiveTab: (t: MainTab) => void;
}) {
  return (
    <View style={[styles.topHeader, { paddingTop: topInset + 10 }]}>
      <View style={styles.headerBrand}>
        <AlphaMomLogo size={36} variant="mark" />
        <View style={styles.headerTitles}>
          <Text style={styles.topTitle} numberOfLines={1}>
            {t(lang, 'appName')}
          </Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {t(lang, 'tagline')}
          </Text>
        </View>
      </View>
      <View style={styles.headerActions}>
        <TourTarget id="header.alphi">
          <CareBotButton lang={lang} />
        </TourTarget>
        <TourTarget id="header.bell">
          <TouchableOpacity
            onPress={() => {
              void refreshNotifications();
              setDrawerOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={t(lang, 'notificationsTitle')}
            style={styles.bellBtn}
          >
            <Ionicons name="notifications-outline" size={22} color={COLORS.deepTeal} />
            {unreadCount > 0 ? (
              <View style={styles.badgeDot}>
                <Text style={styles.badgeDotText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </TourTarget>
        <TourTarget id="header.account">
          <TouchableOpacity
            onPress={() => {
              setPharmacyOpen(false);
              setAiState({ insightsOpen: false });
              setActiveTab('settings');
            }}
            accessibilityRole="button"
            accessibilityLabel={t(lang, 'tab_settings')}
            style={[styles.profileBtn, accountActive && styles.profileBtnActive]}
          >
            {user?.avatarUrl ? (
              <ProfileAvatar
                value={user.avatarUrl}
                size={38}
                borderRadius={19}
                fallback={ILLUSTRATIONS.heroMotherBaby}
              />
            ) : (
              <Ionicons
                name={accountActive ? 'person' : 'person-outline'}
                size={20}
                color={accountActive ? '#FFFFFF' : COLORS.deepTeal}
              />
            )}
          </TouchableOpacity>
        </TourTarget>
      </View>
    </View>
  );
}
