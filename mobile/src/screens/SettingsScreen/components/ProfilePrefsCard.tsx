import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { ProfileAvatar } from '../../../components/AvatarMedia';
import { Card, HeaderActionButton, ILLUSTRATIONS, PillBadge, SectionTitle, SelectDropdown } from '../../../components/CommonUI';
import { LANGUAGE_LABELS, t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs, type DateFormatPref, type TimeFormatPref } from '../../../preferences/dateTimePrefs';
import { styles } from '../styles';

type DateTimePrefs = ReturnType<typeof useDateTimePrefs>;

export function ProfilePrefsCard({
  lang,
  user,
  avatarUrl,
  setAvatarUrl,
  setProfileModalOpen,
  fullName,
  activeJourney,
  handleLanguageChange,
  dateFormat,
  setDateFormat,
  timeFormat,
  setTimeFormat,
  formatDate,
  formatTime,
  setStatusMsg,
}: {
  lang: Language;
  user: any;
  avatarUrl: string;
  setAvatarUrl: React.Dispatch<React.SetStateAction<string>>;
  setProfileModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  fullName: string;
  activeJourney: string;
  handleLanguageChange: (nextLang: Language) => Promise<void>;
  dateFormat: DateTimePrefs['dateFormat'];
  setDateFormat: DateTimePrefs['setDateFormat'];
  timeFormat: DateTimePrefs['timeFormat'];
  setTimeFormat: DateTimePrefs['setTimeFormat'];
  formatDate: DateTimePrefs['formatDate'];
  formatTime: DateTimePrefs['formatTime'];
  setStatusMsg: React.Dispatch<React.SetStateAction<string>>;
}) {
  return (
    <Card>
      <View style={styles.profileBanner}>
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={() => {
            setAvatarUrl(user?.avatarUrl || 'preset:mom_hero');
            setProfileModalOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={t(lang, 'profilePhotoLabel')}
        >
          <ProfileAvatar
            value={user?.avatarUrl || avatarUrl}
            size={54}
            borderRadius={16}
            fallback={ILLUSTRATIONS.heroMotherBaby}
          />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.profileNameText}>{fullName || user?.fullName || 'Mom'}</Text>
          <Text style={styles.profileMetaText}>{user?.mobileMasked || ''}</Text>
          <View style={{ marginTop: 4 }}>
            <PillBadge label={t(lang, (`journey_${activeJourney}`) as any)} tone="peach" />
          </View>
        </View>
        <HeaderActionButton
          label={t(lang, 'edit')}
          tone="soft"
          onPress={() => {
            setAvatarUrl(user?.avatarUrl || 'preset:mom_hero');
            setProfileModalOpen(true);
          }}
        />
      </View>

      <View style={styles.prefsDivider} />

      <SectionTitle
        title={t(lang, 'prefsAndProfile')}
        subtitle={`${formatDate('2026-12-05')} • ${formatTime('14:30')}`}
      />

      <SelectDropdown
        label={t(lang, 'selectLanguage')}
        value={lang}
        options={(['en', 'hi', 'mr'] as Language[]).map((l) => ({ value: l, label: LANGUAGE_LABELS[l] }))}
        onChange={(val) => handleLanguageChange(val as Language)}
      />
      <SelectDropdown
        label={t(lang, 'dateFormatLabel')}
        value={dateFormat}
        options={[
          { value: 'DD-MM-YYYY', label: 'DD-MM-YYYY' },
          { value: 'MM-DD-YYYY', label: 'MM-DD-YYYY' },
          { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
        ]}
        onChange={async (val) => {
          const fmt = val as DateFormatPref;
          await setDateFormat(fmt);
          setStatusMsg(t(lang, 'msgDateFormatUpdated').replace('{v}', fmt));
        }}
      />
      <SelectDropdown
        label={t(lang, 'timeFormatLabel')}
        value={timeFormat}
        options={[
          { value: '12h', label: t(lang, 'timeFormat12h') },
          { value: '24h', label: t(lang, 'timeFormat24h') },
        ]}
        onChange={async (val) => {
          const fmt = val as TimeFormatPref;
          await setTimeFormat(fmt);
          setStatusMsg(t(lang, 'msgTimeFormatUpdated').replace('{v}', fmt === '12h' ? t(lang, 'timeFormat12h') : t(lang, 'timeFormat24h')));
        }}
        style={{ marginBottom: 0 }}
      />
    </Card>
  );
}
