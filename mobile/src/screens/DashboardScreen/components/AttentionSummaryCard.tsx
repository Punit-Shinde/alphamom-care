import React, { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, PillBadge, SectionTitle } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS, PALETTE } from '../../../theme';
import { styles } from '../styles';

export function AttentionSummaryCard({
  lang,
  allCaughtUp,
  pendingCount,
  missedCount,
  dueVaxCount,
  pendingDoses = [],
  missedDoses = [],
  upcomingVaccinations = [],
  openAttentionSubPage,
}: {
  lang: Language;
  allCaughtUp: boolean;
  pendingCount: number;
  missedCount: number;
  dueVaxCount: number;
  pendingDoses?: any[];
  missedDoses?: any[];
  upcomingVaccinations?: any[];
  openAttentionSubPage: (section: 'pending' | 'missed' | 'vaccines') => void;
}) {
  const { width } = useWindowDimensions();
  const { formatDate, formatTimeWithSlot } = useDateTimePrefs();
  const [activeSlide, setActiveSlide] = useState(0);

  const cardWidth = Math.min(488, Math.max(250, width - 64));

  const slides: {
    key: 'pending' | 'missed' | 'vaccines';
    title: string;
    count: number;
    icon: keyof typeof Ionicons.glyphMap;
    bg: string;
    border: string;
    accent: string;
    preview: string;
    sub: string;
  }[] = [];

  const nextPending = pendingDoses[0];
  slides.push({
    key: 'pending',
    title: t(lang, 'pendingDoses'),
    count: pendingCount,
    icon: 'hourglass-outline',
    bg: PALETTE.warning.lightest,
    border: PALETTE.warning.lighter,
    accent: PALETTE.warning.darker,
    preview: nextPending
      ? `${nextPending.medicineName} • ${formatTimeWithSlot(nextPending.scheduledTime, lang)}`
      : t(lang, 'allCaughtUpToday'),
    sub: nextPending ? `${nextPending.quantity} (${nextPending.form})` : t(lang, 'tapChipForDetails'),
  });

  // Only show Missed Doses slide when missed data exists
  if (missedCount > 0) {
    const latestMissed = missedDoses[0];
    slides.push({
      key: 'missed',
      title: t(lang, 'missedDoses'),
      count: missedCount,
      icon: 'alert-circle-outline',
      bg: PALETTE.error.lightest,
      border: PALETTE.error.lighter,
      accent: PALETTE.error.darker,
      preview: latestMissed
        ? `${latestMissed.medicineName} • ${formatTimeWithSlot(latestMissed.scheduledTime, lang)}`
        : t(lang, 'missedDoses'),
      sub: latestMissed?.scheduledDate
        ? `${formatDate(latestMissed.scheduledDate)} • ${t(lang, 'tapChipForDetails')}`
        : t(lang, 'tapChipForDetails'),
    });
  }

  const nextVax = upcomingVaccinations.find((v: any) => v.status === 'due' || v.status === 'missed') || upcomingVaccinations[0];
  slides.push({
    key: 'vaccines',
    title: t(lang, 'vaccineDueLabel'),
    count: dueVaxCount,
    icon: 'shield-checkmark-outline',
    bg: COLORS.softAqua,
    border: COLORS.aquaBorder,
    accent: COLORS.deepTeal,
    preview: nextVax
      ? `${nextVax.vaccineName} (${nextVax.childName})`
      : t(lang, 'allCaughtUpToday'),
    sub: nextVax ? `${t(lang, 'dueWord')}: ${formatDate(nextVax.recommendedDate)}` : t(lang, 'tapChipForDetails'),
  });

  return (
    <Card style={styles.attentionCard}>
      <SectionTitle
        title={t(lang, 'needsAttentionToday')}
        subtitle={t(lang, 'tapChipForDetails')}
        right={allCaughtUp ? <PillBadge label={t(lang, 'allCaughtUpToday')} tone="success" /> : undefined}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + 10}
        decelerationRate="fast"
        onMomentumScrollEnd={(e) => {
          const idx = Math.round(e.nativeEvent.contentOffset.x / (cardWidth + 10));
          setActiveSlide(Math.max(0, Math.min(slides.length - 1, idx)));
        }}
      >
        {slides.map((s) => (
          <TouchableOpacity
            key={s.key}
            activeOpacity={0.8}
            onPress={() => openAttentionSubPage(s.key)}
            accessibilityRole="button"
            style={[
              styles.carouselSlide,
              {
                width: cardWidth,
                backgroundColor: s.bg,
                borderColor: s.border,
              },
            ]}
          >
            <View style={styles.carouselTop}>
              <View style={styles.carouselTitleRow}>
                <Ionicons name={s.icon} size={18} color={s.accent} />
                <Text style={[styles.sectionTitle, { color: s.accent, fontSize: 14.5 }]} numberOfLines={1}>
                  {s.title}
                </Text>
              </View>
              <View style={[styles.carouselCountBadge, { backgroundColor: '#FFFFFF' }]}>
                <Text style={[styles.carouselCountTxt, { color: s.accent }]}>{s.count}</Text>
              </View>
            </View>
            <Text style={styles.carouselPreview} numberOfLines={1}>
              {s.preview}
            </Text>
            <View style={[styles.carouselTop, { marginTop: 4 }]}>
              <Text style={[styles.carouselSub, { flex: 1 }]} numberOfLines={1}>
                {s.sub}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={s.accent} />
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {slides.length > 1 ? (
        <View style={styles.carouselDots}>
          {slides.map((s, idx) => (
            <View
              key={s.key}
              style={[styles.carouselDot, idx === activeSlide && styles.carouselDotActive]}
            />
          ))}
        </View>
      ) : null}
    </Card>
  );
}
