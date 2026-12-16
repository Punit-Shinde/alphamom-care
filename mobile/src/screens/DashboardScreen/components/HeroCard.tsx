import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ProfileAvatar } from '../../../components/AvatarMedia';
import { Card, ILLUSTRATIONS, PillBadge } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import type { MainTab } from '../DashboardScreen';
import { styles } from '../styles';
import { JourneyStrip } from './JourneyStrip';

export function HeroCard({
  lang,
  data,
  user,
  journeyLabel,
  formatDate,
  onNavigateTab,
}: {
  lang: Language;
  data: any;
  user: any;
  journeyLabel: string;
  formatDate: (value: string | null | undefined) => string;
  onNavigateTab: (tab: MainTab) => void;
}) {
  return (
    <Card style={styles.heroCard}>
      <View style={styles.heroTop}>
        <ProfileAvatar
          value={user?.avatarUrl}
          size={80}
          borderRadius={20}
          fallback={ILLUSTRATIONS.heroMotherBaby}
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.greeting} numberOfLines={2}>
            {t(lang, 'goodMorning')}, {user?.fullName || 'Mom'}
          </Text>
          <View style={styles.heroMetaRow}>
            <PillBadge label={journeyLabel} tone="peach" />
            {data?.date ? (
              <View style={styles.dateBadge}>
                <Ionicons name="calendar-outline" size={13} color={COLORS.deepTeal} />
                <Text style={styles.datePill}>{formatDate(data.date)}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>
      <JourneyStrip
        lang={lang}
        data={data}
        user={user}
        formatDate={formatDate}
        onNavigateTab={onNavigateTab}
      />
    </Card>
  );
}
