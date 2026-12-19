import { Ionicons } from '@expo/vector-icons';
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
  const dismiss = async () => {
    try {
      await apiRequest(`/notifications/${liveAlert.id}/read`, { method: 'POST' });
    } catch {
      // ignore
    }
    setLiveAlert(null);
  };

  // A dose alert is one slim line: "Amoxicillin 10:00 PM • Unconfirmed" with a Review pill
  const meta = liveAlert?.meta || {};
  if (liveAlert?.category === 'medicine' && meta.medicineName) {
    const state = meta.kind === 'medicine_followup' ? t(lang, 'doseUnconfirmed') : t(lang, 'doseDueNow');
    return (
      <View style={styles.doseStrip}>
        <Ionicons name="medkit-outline" size={14} color={COLORS.deepTeal} />
        <Text style={styles.doseStripText} numberOfLines={1}>
          <Text style={styles.doseStripName}>{meta.medicineName}</Text>
          {meta.scheduledTime ? ` ${formatTime(meta.scheduledTime)}` : ''} • {state}
        </Text>
        <TouchableOpacity
          onPress={() => openNotification(liveAlert)}
          accessibilityRole="button"
          style={styles.doseStripPill}
        >
          <Text style={styles.doseStripPillTxt}>{t(lang, 'reviewBtn')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={dismiss} accessibilityRole="button" accessibilityLabel={t(lang, 'close')} hitSlop={8}>
          <Ionicons name="close" size={16} color={COLORS.deepTeal} />
        </TouchableOpacity>
      </View>
    );
  }

  const locAlert = formatLocalizedNotification(liveAlert, lang, formatDate, formatTime);
  return (
    <View style={styles.liveBanner}>
      <TouchableOpacity style={{ flex: 1 }} activeOpacity={0.8} onPress={() => openNotification(liveAlert)}>
        <Text style={styles.liveBannerTitle}>{locAlert.title}</Text>
        <Text style={styles.liveBannerBody}>{locAlert.body}</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={dismiss} style={styles.liveClose}>
        <Text style={{ color: COLORS.deepTeal, fontWeight: '800', fontSize: 12 }}>{t(lang, 'ok')}</Text>
      </TouchableOpacity>
    </View>
  );
}
