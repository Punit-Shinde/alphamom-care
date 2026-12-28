import { Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CareBotButton } from '../../../components/ai/CareBotButton';
import { ProfileAvatar } from '../../../components/AvatarMedia';
import { AlphaMomLogo, ILLUSTRATIONS, MarqueeText } from '../../../components/CommonUI';
import { TourTarget } from '../../../components/Tour';
import { t, type Language } from '../../../i18n/translations';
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
  onAccountPress,
  onLogoPress,
}: {
  lang: Language;
  user: any;
  topInset: number;
  unreadCount: number;
  accountActive: boolean;
  refreshNotifications: () => Promise<void>;
  setDrawerOpen: (open: boolean) => void;
  /** Opens Settings, or takes it back to its main page when it is already open. */
  onAccountPress: () => void;
  /** Admin tools on: the logo opens Advanced & Demo Tools straight away. */
  onLogoPress?: () => void;
}) {
  // Small phones (360 wide): a smaller logo and title so "AlphaMom Care" fits next to the three
  // buttons, and no tagline (it could only show cut off there)
  const narrow = useWindowDimensions().width < 380;
  return (
    <View style={[styles.topHeader, narrow && styles.topHeaderNarrow, { paddingTop: topInset + 10 }]}>
      <View style={[styles.headerBrand, narrow && styles.headerBrandNarrow]}>
        {onLogoPress ? (
          <TouchableOpacity
            onPress={onLogoPress}
            accessibilityRole="button"
            accessibilityLabel="Open Advanced & Demo Tools"
            testID="header-logo-devtools"
            hitSlop={6}
          >
            <AlphaMomLogo size={narrow ? 34 : 44} variant="mark" />
          </TouchableOpacity>
        ) : (
          <AlphaMomLogo size={narrow ? 34 : 44} variant="mark" />
        )}
        <View style={styles.headerTitles}>
          <Text style={[styles.topTitle, narrow && styles.topTitleNarrow]} numberOfLines={1}>
            {t(lang, 'appName')}
          </Text>
          {narrow ? null : <MarqueeText text={t(lang, 'tagline')} style={styles.topSub} />}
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
            onPress={onAccountPress}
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
