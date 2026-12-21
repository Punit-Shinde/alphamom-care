import React from 'react';
import { Text, View } from 'react-native';
import { Switch } from 'react-native-paper';
import { Ionicons } from '@expo/vector-icons';
import { Card, PrimaryButton, SelectDropdown } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import {
  SNOOZE_MINUTE_CHOICES,
  updateNotificationPrefs,
  type NotificationPrefs,
  type SnoozeMinutesPref,
} from '../../../preferences/notificationPrefs';
import { ensureExactAlarmPermission, initializeNotifications } from '../../../services/localNotifications';
import { COLORS } from '../../../theme';
import { styles } from '../styles';
import { ExpandableSectionHeader, useSettingsCardOpen } from './ExpandableSectionHeader';

export function NotificationSettingsCard({
  lang,
  notifPrefs,
  setNotifPrefs,
  handleNotifToggle,
  setStatusMsg,
}: {
  lang: Language;
  notifPrefs: NotificationPrefs;
  setNotifPrefs: React.Dispatch<React.SetStateAction<NotificationPrefs>>;
  handleNotifToggle: (
    key: 'medicineAlarms' | 'appointmentAlerts' | 'vaccinationAlerts' | 'alarmSound',
    nextVal: boolean
  ) => Promise<void>;
  setStatusMsg: React.Dispatch<React.SetStateAction<string>>;
}) {
  const [open, toggleOpen] = useSettingsCardOpen('notifications');
  return (
    <Card>
      <ExpandableSectionHeader
        title={t(lang, 'notificationSettingsTitle')}
        subtitle={t(lang, 'notificationSettingsSub')}
        expanded={open}
        onToggle={toggleOpen}
      />
      {open ? (
        <>
      {(
        [
          {
            key: 'medicineAlarms',
            icon: 'alarm-outline',
            label: t(lang, 'medAlarmsLabel'),
            sub: t(lang, 'medAlarmsSub'),
            value: notifPrefs.medicineAlarms,
          },
          {
            key: 'appointmentAlerts',
            icon: 'calendar-outline',
            label: t(lang, 'apptRemindersLabel'),
            sub: t(lang, 'apptRemindersSub'),
            value: notifPrefs.appointmentAlerts,
          },
          {
            key: 'vaccinationAlerts',
            icon: 'shield-checkmark-outline',
            label: t(lang, 'vaxRemindersLabel'),
            sub: t(lang, 'vaxRemindersSub'),
            value: notifPrefs.vaccinationAlerts,
          },
          {
            key: 'alarmSound',
            icon: 'volume-high-outline',
            label: t(lang, 'alarmSoundLabel'),
            sub: t(lang, 'alarmSoundSub'),
            value: notifPrefs.alarmSound,
          },
        ] as const
      ).map((item, idx) => (
        <View
          key={item.key}
          style={[styles.notifSwitchRow, idx > 0 && styles.notifSwitchBorder]}
        >
          <View style={styles.notifIconBox}>
            <Ionicons name={item.icon} size={18} color={COLORS.deepTeal} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.notifTitle}>{item.label}</Text>
            <Text style={styles.notifSub}>{item.sub}</Text>
          </View>
          <Switch
            value={item.value}
            onValueChange={(val) => {
              void handleNotifToggle(item.key, val);
            }}
            color={COLORS.deepTeal}
          />
        </View>
      ))}

      <View style={{ marginTop: 10 }}>
        <SelectDropdown
          label={t(lang, 'snoozeDurationLabel')}
          value={String(notifPrefs.snoozeMinutes)}
          options={SNOOZE_MINUTE_CHOICES.map((n) => ({
            value: String(n),
            label: t(lang, 'snoozeMinutesN' as any).replace('{n}', String(n)),
          }))}
          onChange={async (val) => {
            const mins = Number(val) as SnoozeMinutesPref;
            const updated = await updateNotificationPrefs({ snoozeMinutes: mins });
            setNotifPrefs(updated);
            setStatusMsg(`${t(lang, 'snoozeDurationLabel')}: ${t(lang, 'snoozeMinutesN' as any).replace('{n}', String(mins))}`);
          }}
        />
        <PrimaryButton
          label={t(lang, 'checkNotifPermBtn')}
          tone="outline"
          onPress={async () => {
            const ok = await initializeNotifications();
            setStatusMsg(ok ? t(lang, 'notifEnabledFeedback') : t(lang, 'notifBlockedFeedback'));
            // Exact alarm time too: without it dose alarms can ring a few minutes off
            if (ok) void ensureExactAlarmPermission(true);
          }}
          style={{ marginBottom: 0 }}
        />
      </View>
        </>
      ) : null}
    </Card>
  );
}
