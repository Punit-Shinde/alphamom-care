import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ProfileAvatar } from '../../../components/AvatarMedia';
import { Card, ILLUSTRATIONS, PillBadge } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import type { MainTab } from '../DashboardScreen';
import { styles } from '../styles';
import { HeroCarousel } from './AttentionSummaryCard';
import { renderJourneyStrip } from './JourneyStrip';
import type { PhaseProfile } from '@shared/phaseProfile';

/** No photo of her own: a picture of her stage. A baby only when she has a child to track. */
function heroImage(profile: PhaseProfile) {
  if (profile.hasChildren) return ILLUSTRATIONS.heroMotherBaby;
  if (profile.stage === 'pregnancy') return ILLUSTRATIONS.pregnancy;
  if (profile.middleView === 'treatment') return profile.method === 'iui' ? ILLUSTRATIONS.iuiCare : ILLUSTRATIONS.ivfCare;
  return ILLUSTRATIONS.period;
}

export function HeroCard({
  lang,
  data,
  user,
  journeyLabel,
  profile,
  formatDate,
  onNavigateTab,
  attention,
}: {
  attention: Omit<React.ComponentProps<typeof HeroCarousel>, 'lang' | 'journey' | 'motherName'>;
  lang: Language;
  data: any;
  user: any;
  journeyLabel: string;
  profile: PhaseProfile;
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
          fallback={heroImage(profile)}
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
      <HeroCarousel
        {...attention}
        motherName={user?.fullName}
        lang={lang}
        journey={renderJourneyStrip({ lang, data, user, profile, formatDate, onNavigateTab })}
      />
    </Card>
  );
}
