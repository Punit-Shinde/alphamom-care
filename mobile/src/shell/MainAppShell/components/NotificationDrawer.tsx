import { Animated, Image, Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { IconLabel, ILLUSTRATIONS, PillBadge, PrimaryButton } from '../../../components/CommonUI';
import {
  formatLocalizedNotification,
  t,
  translateCategoryLabel,
  type Language,
} from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { styles } from '../styles';
import { notificationIllustration } from '../utils';

/** The notification list, sliding in from the right. Open dose cards act right on the card. */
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
  onDoseAction,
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
  /** Taken / Snooze / Skip from a dose card, without opening it. */
  onDoseAction: (n: any, action: 'taken' | 'snooze' | 'skip') => void;
}) {
  const { formatDate, formatTime, formatTimeWithSlot, formatDateTime } = useDateTimePrefs();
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
              <Text accessibilityRole="header" style={styles.drawerTitle}>{t(lang, 'notificationsTitle')} ({notifications.length})</Text>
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
                const meta = n.meta || {};
                // When it is for (large) and when the alert was sent (small)
                const scheduled = meta.scheduledTime
                  ? formatTime(meta.scheduledTime)
                  : meta.appointmentDate
                    ? `${formatDate(meta.appointmentDate)}${meta.appointmentTime ? ` • ${formatTime(meta.appointmentTime)}` : ''}`
                    : meta.recommendedDate
                      ? formatDate(meta.recommendedDate)
                      : '';
                const doseOpen = isUnread && n.category === 'medicine' && Boolean(meta.doseId);
                return (
                  <TouchableOpacity
                    key={n.id}
                    onPress={() => openNotification(n)}
                    style={[styles.drawerItem, isUnread ? styles.drawerItemUnread : styles.drawerItemRead]}
                  >
                    <Image source={notificationIllustration(n.category)} style={styles.drawerItemIllus} resizeMode="cover" />
                    <View style={{ flex: 1 }}>
                      <View style={styles.drawerItemTop}>
                        <PillBadge
                          label={catLabel}
                          tone={rawCat === 'MEDICINE' ? 'teal' : rawCat === 'VACCINATION' ? 'peach' : 'pink'}
                        />
                        {scheduled ? <Text style={styles.drawerScheduled}>{scheduled}</Text> : null}
                      </View>
                      <Text style={styles.drawerItemTitle}>{locN.title}</Text>
                      <Text style={styles.drawerItemBody}>{locN.body}</Text>
                      {n.created_at ? (
                        <Text style={styles.drawerTime}>
                          {t(lang, 'sentLabel')} {formatDateTime(String(n.created_at))}
                        </Text>
                      ) : null}
                      {doseOpen ? (
                        <View style={styles.drawerActions}>
                          <TouchableOpacity onPress={() => onDoseAction(n, 'taken')} style={[styles.drawerActBtn, styles.drawerActPrimary]} accessibilityRole="button">
                            <IconLabel icon="status_taken" color="#FFFFFF" label={t(lang, 'taken')} textStyle={[styles.drawerActTxt, { color: '#FFFFFF' }]} />
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => onDoseAction(n, 'snooze')} style={styles.drawerActBtn} accessibilityRole="button">
                            <IconLabel icon="status_snoozed" label={t(lang, 'snooze')} textStyle={styles.drawerActTxt} />
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => onDoseAction(n, 'skip')} style={styles.drawerActBtn} accessibilityRole="button">
                            <IconLabel icon="status_skipped" label={t(lang, 'skip')} textStyle={styles.drawerActTxt} />
                          </TouchableOpacity>
                        </View>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          <View style={styles.drawerFooter}>
            <PrimaryButton label={t(lang, 'close')} tone="cancel" onPress={closeDrawer} />
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
