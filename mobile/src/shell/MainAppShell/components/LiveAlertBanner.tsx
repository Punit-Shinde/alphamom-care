import { Text, TouchableOpacity, View } from 'react-native';
import { apiRequest } from '../../../api/client';
import { formatLocalizedNotification, t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS } from '../../../theme';
import { styles } from '../styles';

/** Banner under the header for the newest unread notification. */
export function LiveAlertBanner({
  lang,
  liveAlert,
  openNotification,
  setLiveAlert,
}: {
  lang: Language;
  liveAlert: any;
  openNotification: (n: any) => void;
  setLiveAlert: (a: any) => void;
}) {
  const { formatDate, formatTime } = useDateTimePrefs();
  const locAlert = formatLocalizedNotification(liveAlert, lang, formatDate, formatTime);
  return (
    <View style={styles.liveBanner}>
      <TouchableOpacity style={{ flex: 1 }} activeOpacity={0.8} onPress={() => openNotification(liveAlert)}>
        <Text style={styles.liveBannerTitle}>{locAlert.title}</Text>
        <Text style={styles.liveBannerBody}>{locAlert.body}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={async () => {
          try {
            await apiRequest(`/notifications/${liveAlert.id}/read`, { method: 'POST' });
          } catch {
            // ignore
          }
          setLiveAlert(null);
        }}
        style={styles.liveClose}
      >
        <Text style={{ color: COLORS.deepTeal, fontWeight: '800', fontSize: 12 }}>{t(lang, 'ok')}</Text>
      </TouchableOpacity>
    </View>
  );
}
