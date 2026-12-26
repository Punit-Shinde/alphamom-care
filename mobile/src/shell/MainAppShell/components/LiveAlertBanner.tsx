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
        <TouchableOpacity onPress={dismiss} accessibilityRole="button" accessibilityLabel={t(lang, 'close')} style={styles.liveStripClose}>
          <Ionicons name="close" size={16} color={COLORS.deepTeal} />
        </TouchableOpacity>
      </View>
    );
  }

  // Any other alert (an appointment, a vaccine...) is the same slim line: title and body in one
  // row, tap to open, X to dismiss. Full text is in the bell.
  const locAlert = formatLocalizedNotification(liveAlert, lang, formatDate, formatTime);
  const icon = liveAlert?.category === 'appointment' ? 'calendar-outline' : 'notifications-outline';
  return (
    <View style={styles.doseStrip}>
      <TouchableOpacity
        style={styles.liveStripTap}
        activeOpacity={0.8}
        onPress={() => openNotification(liveAlert)}
        accessibilityRole="button"
        accessibilityLabel={`${locAlert.title}. ${locAlert.body}`}
      >
        <Ionicons name={icon} size={14} color={COLORS.deepTeal} />
        <Text style={styles.doseStripText} numberOfLines={1}>
          <Text style={styles.doseStripName}>{locAlert.title}</Text>
          {locAlert.body ? `  ${locAlert.body}` : ''}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={dismiss}
        accessibilityRole="button"
        accessibilityLabel={t(lang, 'close')}
        style={styles.liveStripClose}
      >
        <Ionicons name="close" size={16} color={COLORS.deepTeal} />
      </TouchableOpacity>
    </View>
  );
}
