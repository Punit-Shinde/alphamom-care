import { Animated, Image, Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ILLUSTRATIONS, PillBadge, PrimaryButton } from '../../../components/CommonUI';
import { PHARMACY_INFO } from '../../../constants/pharmacy';
import {
  formatLocalizedNotification,
  t,
  translateCategoryLabel,
  type Language,
} from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS } from '../../../theme';
import { styles } from '../styles';
import { notificationIllustration } from '../utils';

/** The notification list, sliding in from the right, with the pharmacy shortcut below it. */
export function NotificationDrawer({
  lang,
  drawerOpen,
  closeDrawer,
  fadeAnim,
  slideAnim,
  topInset,
  bottomInset,
  notifications,
  unreadCount,
  openNotification,
  setConfirmMarkAll,
  setPharmacyOpen,
}: {
  lang: Language;
  drawerOpen: boolean;
  closeDrawer: () => void;
  fadeAnim: Animated.Value;
  slideAnim: Animated.Value;
  topInset: number;
  bottomInset: number;
  notifications: any[];
  unreadCount: number;
  openNotification: (n: any) => void;
  setConfirmMarkAll: (open: boolean) => void;
  setPharmacyOpen: (open: boolean) => void;
}) {
  const { formatDate, formatTimeWithSlot, formatDateTime } = useDateTimePrefs();
  return (
    <Modal
      visible={drawerOpen}
      animationType="none"
      transparent
      statusBarTranslucent
      onRequestClose={closeDrawer}
    >
      <Animated.View style={[styles.drawerOverlay, { opacity: fadeAnim }]}>
        <Animated.View
          style={[
            styles.drawerSheet,
            {
              paddingTop: topInset + 14,
              paddingBottom: bottomInset + 14,
              transform: [{ translateX: slideAnim }],
            },
          ]}
        >
          <View style={styles.drawerHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.drawerTitle}>{t(lang, 'notificationsTitle')} ({notifications.length})</Text>
              <Text style={styles.drawerSub}>
                {unreadCount > 0 ? `${unreadCount} ${t(lang, 'unreadSuffix')}` : t(lang, 'allCaughtUp')}
              </Text>
            </View>
            {unreadCount > 0 ? (
              <TouchableOpacity onPress={() => setConfirmMarkAll(true)} style={styles.markAllBtn}>
                <Text style={styles.markAllText}>{t(lang, 'markAllRead')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
            {notifications.length === 0 ? (
              <View style={styles.drawerEmptyWrap}>
                <Image source={ILLUSTRATIONS.heroMotherBaby} style={styles.drawerEmptyIllus} resizeMode="cover" />
                <Text style={styles.drawerEmpty}>{t(lang, 'noNotificationsYet')}</Text>
              </View>
            ) : (
              notifications.map((n) => {
                const isUnread = n.status !== 'read';
                const rawCat = String(n.category || 'alert').toUpperCase();
                const catLabel = translateCategoryLabel(lang, n.category);
                const locN = formatLocalizedNotification(n, lang, formatDate, (tm) => formatTimeWithSlot(tm, lang));
                return (
                  <TouchableOpacity
                    key={n.id}
                    onPress={() => openNotification(n)}
                    style={[styles.drawerItem, isUnread && styles.drawerItemUnread]}
                  >
                    <Image source={notificationIllustration(n.category)} style={styles.drawerItemIllus} resizeMode="cover" />
                    <View style={{ flex: 1 }}>
                      <View style={styles.drawerItemTop}>
                        <PillBadge
                          label={catLabel}
                          tone={rawCat === 'MEDICINE' ? 'teal' : rawCat === 'VACCINATION' ? 'peach' : 'pink'}
                        />
                        <Text style={styles.drawerTime}>
                          {n.created_at ? formatDateTime(String(n.created_at)) : ''}
                        </Text>
                      </View>
                      <Text style={styles.drawerItemTitle}>{locN.title}</Text>
                      <Text style={styles.drawerItemBody}>{locN.body}</Text>
                      {isUnread ? <Text style={styles.unreadHint}>{t(lang, 'tapToMarkRead')}</Text> : null}
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          <TouchableOpacity
            activeOpacity={0.82}
            onPress={() => {
              closeDrawer();
              setPharmacyOpen(true);
            }}
            style={styles.drawerPharmacyBtn}
          >
            <Image source={ILLUSTRATIONS.pharmacy} style={styles.drawerPharmacyIllus} resizeMode="cover" />
            <View style={{ flex: 1 }}>
              <Text style={styles.drawerPharmacyLabel}>{t(lang, 'yourPharmacyTitle')}</Text>
              <Text style={styles.drawerPharmacyTitle}>{PHARMACY_INFO.storeName}</Text>
              <Text style={styles.drawerPharmacySub} numberOfLines={1}>{t(lang, 'yourPharmacySub')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
          </TouchableOpacity>
          <View style={styles.drawerFooter}>
            <PrimaryButton label={t(lang, 'close')} tone="cancel" onPress={closeDrawer} />
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
