import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, PillBadge, SectionTitle } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { translateDoseQuantityText } from '../../MedicineScreen/doseUnits';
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
  showVaccines,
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
  /** Vaccines Due shows only with the Child module on. */
  showVaccines: boolean;
}) {
  const { formatDate, formatTimeWithSlot } = useDateTimePrefs();
  const [activePage, setActivePage] = useState(0);
  // Width of the carousel area, measured on layout; one page fills it
  const [pageWidth, setPageWidth] = useState(0);
  // Bumped on a manual swipe so the 5 s auto-advance timer starts over
  const [timerKey, setTimerKey] = useState(0);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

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
    sub: nextPending ? `${translateDoseQuantityText(lang, nextPending.quantity)} (${nextPending.form})` : t(lang, 'tapChipForDetails'),
  });

  // Pending and Missed doses show in every phase (Missed with nothing missed reads "all caught up")
  {
    const latestMissed = missedCount > 0 ? missedDoses[0] : undefined;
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
        : missedCount > 0
          ? t(lang, 'missedDoses')
          : t(lang, 'allCaughtUpToday'),
      // The date alone: the "tap a card" hint is already under the section title, and together
      // they do not fit the half-width card in Hindi / Marathi
      sub: latestMissed?.scheduledDate ? formatDate(latestMissed.scheduledDate) : t(lang, 'tapChipForDetails'),
    });
  }

  const nextVax = upcomingVaccinations.find((v: any) => v.status === 'due' || v.status === 'missed') || upcomingVaccinations[0];
  if (showVaccines) slides.push({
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

  // Two cards per page; an odd last card gets the full width on its own page
  const pages: (typeof slides)[] = [];
  for (let i = 0; i < slides.length; i += 2) pages.push(slides.slice(i, i + 2));
  const pageCount = pages.length;
  const safePage = Math.min(activePage, pageCount - 1);

  // Auto-advance every 5 s, looping back to the first page
  useEffect(() => {
    if (pageCount < 2 || pageWidth <= 0) return undefined;
    const id = setInterval(() => {
      setActivePage((prev) => {
        const next = (Math.min(prev, pageCount - 1) + 1) % pageCount;
        scrollRef.current?.scrollTo({ x: next * pageWidth, animated: true });
        return next;
      });
    }, 5000);
    return () => clearInterval(id);
  }, [pageCount, pageWidth, timerKey]);

  return (
    <Card style={styles.attentionCard}>
      <SectionTitle
        title={t(lang, 'needsAttentionToday')}
        subtitle={t(lang, 'tapChipForDetails')}
        right={allCaughtUp ? <PillBadge label={t(lang, 'allCaughtUpToday')} tone="success" /> : undefined}
      />

      <View onLayout={(e) => setPageWidth(Math.round(e.nativeEvent.layout.width))}>
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScrollBeginDrag={() => setTimerKey((k) => k + 1)}
          onMomentumScrollEnd={(e) => {
            if (pageWidth <= 0) return;
            const idx = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
            setActivePage(Math.max(0, Math.min(pageCount - 1, idx)));
            setTimerKey((k) => k + 1);
          }}
        >
          {pageWidth > 0
            ? pages.map((page, pageIdx) => (
                <View key={pageIdx} style={[styles.attentionPage, { width: pageWidth }]}>
                  {page.map((s) => (
                    <TouchableOpacity
                      key={s.key}
                      activeOpacity={0.8}
                      onPress={() => openAttentionSubPage(s.key)}
                      accessibilityRole="button"
                      style={[
                        styles.carouselSlide,
                        { flex: 1, marginRight: 0, backgroundColor: s.bg, borderColor: s.border },
                      ]}
                    >
                      {/* The title gets the full card width on its own line under the icon (two cards
                          side by side at 412 px, and longer Hindi / Marathi titles, do not fit title and
                          count on one line). The count sits top right, after the title in reading order. */}
                      <Ionicons name={s.icon} size={18} color={s.accent} />
                      <Text style={[styles.sectionTitle, { color: s.accent, fontSize: 14.5, marginTop: 6 }]} numberOfLines={2}>
                        {s.title}
                      </Text>
                      <View style={[styles.carouselCountBadge, { backgroundColor: '#FFFFFF', position: 'absolute', top: 10, right: 12 }]}>
                        <Text style={[styles.carouselCountTxt, { color: s.accent }]}>{s.count}</Text>
                      </View>
                      <Text style={styles.carouselPreview} numberOfLines={page.length > 1 ? 2 : 1}>
                        {s.preview}
                      </Text>
                      <View style={[styles.carouselTop, { marginTop: 4 }]}>
                        <Text style={[styles.carouselSub, { flex: 1 }]} numberOfLines={2}>
                          {s.sub}
                        </Text>
                        <Ionicons name="chevron-forward" size={16} color={s.accent} />
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              ))
            : null}
        </ScrollView>
      </View>

      {pageCount > 1 ? (
        <View style={styles.carouselDots}>
          {pages.map((_, idx) => (
            <View
              key={idx}
              style={[styles.carouselDot, idx === safePage && styles.carouselDotActive]}
            />
          ))}
        </View>
      ) : null}
    </Card>
  );
}
