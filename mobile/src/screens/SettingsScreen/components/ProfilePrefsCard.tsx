import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { ProfileAvatar } from '../../../components/AvatarMedia';
import { Card, HeaderActionButton, ILLUSTRATIONS, PillBadge, SelectDropdown } from '../../../components/CommonUI';
import { LANGUAGE_LABELS, t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs, type DateFormatPref, type TimeFormatPref } from '../../../preferences/dateTimePrefs';
import { useJourneyStatus } from '../../../hooks/useJourneyStatus';
import { styles } from '../styles';
import { ExpandableSectionHeader, useSettingsCardOpen } from './ExpandableSectionHeader';

type DateTimePrefs = ReturnType<typeof useDateTimePrefs>;

export function ProfilePrefsCard({
  lang,
  user,
  avatarUrl,
  setAvatarUrl,
  setProfileModalOpen,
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
  const [open, toggleOpen] = useSettingsCardOpen('prefs');
  const journeyStatus = useJourneyStatus(lang, activeJourney);
  return (
    <>
    {/* Profile hero */}
    <Card>
      <View style={styles.profileHero}>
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
            size={96}
            borderRadius={48}
            fallback={ILLUSTRATIONS.heroMotherBaby}
          />
        </TouchableOpacity>
        {/* The saved name, not the editor's draft (a cancelled edit must not show here) */}
        <Text style={styles.profileNameText} numberOfLines={3}>
          {user?.fullName || 'Mom'}
        </Text>
        {user?.mobileMasked ? <Text style={styles.profileMetaText}>{user.mobileMasked}</Text> : null}
        <View style={{ marginTop: 8 }}>
          <PillBadge label={journeyStatus} tone="peach" />
        </View>
        {/* Edit sits in the hero's top-right corner */}
        <View style={styles.profileEditCorner}>
          <HeaderActionButton
            label={t(lang, 'edit')}
            tone="soft"
            onPress={() => {
              setAvatarUrl(user?.avatarUrl || 'preset:mom_hero');
              setProfileModalOpen(true);
            }}
          />
        </View>
      </View>
    </Card>

    {/* Account & Preferences: its own card, opens and closes */}
    <Card>

      <ExpandableSectionHeader
        title={t(lang, 'prefsAndProfile')}
        subtitle={t(lang, 'prefsCardSub')}
        expanded={open}
        onToggle={toggleOpen}
      />
      {open ? (
        <>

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
        </>
      ) : null}
    </Card>
    </>
  );
}
