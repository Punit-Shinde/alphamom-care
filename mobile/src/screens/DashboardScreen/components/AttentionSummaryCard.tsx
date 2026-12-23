import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { AppIcon, Card, IconLabel, OwnerChip, PillBadge, SectionTitle } from '../../../components/CommonUI';
import { medicineFormIcon, type AppIconName } from '../../../utils/appIcons';
import { ai } from '../../../ai/i18n';
import { istMinutesNow } from '../../../ai/store';
import { t, translateFoodInstruction, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS, PALETTE } from '../../../theme';
import { attentionQueue, type AttentionItem } from '../../../utils/attentionQueue';
import { childOwner, doseAmountLine, doseOwner, medicineTitle } from '../../../utils/doseDisplay';
import { styles } from '../styles';

type Section = 'pending' | 'missed' | 'vaccines';
const AUTO_MS = 6000;

const nowHHMM = () => {
  const m = istMinutesNow();
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/**
 * "Needs attention today": one full-width card per thing to do, most urgent first (missed, due
 * by now, vaccines). Each card says whose it is and has its own buttons; once a dose is marked,
 * the list reloads and the next card takes its place. The arrow opens the full list.
 */
export function AttentionSummaryCard({
  lang,
  allCaughtUp,
  pendingDoses = [],
  missedDoses = [],
  upcomingVaccinations = [],
  openAttentionSubPage,
  onTaken,
  onLateTaken,
  onSnooze,
  onSkip,
}: {
  lang: Language;
  allCaughtUp: boolean;
  pendingDoses?: any[];
  missedDoses?: any[];
  upcomingVaccinations?: any[];
  openAttentionSubPage: (section: Section) => void;
  onTaken: (dose: any) => Promise<void> | void;
  /** A missed dose taken late: asks first */
  onLateTaken: (dose: any) => void;
  onSnooze: (dose: any) => void;
  onSkip: (dose: any) => void;
}) {
  const { formatDate, formatTimeWithSlot } = useDateTimePrefs();
  const [activePage, setActivePage] = useState(0);
  const [pageWidth, setPageWidth] = useState(0);
  // Bumped on any touch so the auto-advance waits while she is reading or acting
  const [timerKey, setTimerKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const items = attentionQueue(pendingDoses, missedDoses, upcomingVaccinations, nowHHMM());
  const pageCount = Math.max(1, items.length);
  const safePage = Math.min(activePage, pageCount - 1);
  // With a child's dose in the list, every dose card says whose it is
  const anyChild = items.some((i) => i.kind === 'vaccine' || doseOwner(lang, i.dose).key !== 'self');

  // The list got shorter (a dose was marked): stay on the same position, which is now the next card
  useEffect(() => {
    if (pageWidth > 0) scrollRef.current?.scrollTo({ x: safePage * pageWidth, animated: false });
  }, [items.length, safePage, pageWidth]);

  useEffect(() => {
    if (pageCount < 2 || pageWidth <= 0 || busyId) return undefined;
    const id = setInterval(() => {
      setActivePage((prev) => {
        const next = (Math.min(prev, pageCount - 1) + 1) % pageCount;
        scrollRef.current?.scrollTo({ x: next * pageWidth, animated: true });
        return next;
      });
    }, AUTO_MS);
    return () => clearInterval(id);
  }, [pageCount, pageWidth, timerKey, busyId]);

  const act = async (id: string, fn: () => Promise<void> | void) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
      setTimerKey((k) => k + 1);
    }
  };

  const btn = (icon: AppIconName, label: string, onPress: () => void, tone: 'primary' | 'secondary' | 'cancel', disabled = false) => (
    <TouchableOpacity
      key={label}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={[
        styles.actBtn,
        tone === 'primary' ? styles.actPrimaryBtn : tone === 'secondary' ? styles.actSecondaryBtn : styles.actCancelBtn,
        disabled && { opacity: 0.5 },
      ]}
    >
      <IconLabel
        icon={icon}
        label={label}
        color={tone === 'primary' ? '#FFFFFF' : tone === 'secondary' ? COLORS.deepTeal : PALETTE.grey[700]}
        textStyle={[
          styles.actTxt,
          { color: tone === 'primary' ? '#FFFFFF' : tone === 'secondary' ? COLORS.deepTeal : PALETTE.grey[700] },
        ]}
      />
    </TouchableOpacity>
  );

  const renderItem = (item: AttentionItem, idx: number) => {
    const counter = items.length > 1 ? `${idx + 1}/${items.length}` : '';
    if (item.kind === 'vaccine') {
      const v = item.vaccine;
      const missed = v.status === 'missed';
      return (
        <View style={[styles.attSlide, { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }]}>
          {head('vaccine', t(lang, 'vaccineDueLabel'), COLORS.deepTeal, counter, 'vaccines')}
          {v.childName ? <OwnerChip owner={childOwner(v.childId, v.childName)} /> : null}
          <Text style={styles.attTitle} numberOfLines={2}>
            {v.vaccineName}
          </Text>
          <Text style={styles.attSub} numberOfLines={2}>
            {t(lang, 'dueWord')}: {formatDate(v.recommendedDate)}
            {missed ? ` • ${t(lang, 'missed')}` : ''}
          </Text>
          <View style={styles.doseActions}>{btn('vaccine', ai(lang, 'attOpenVaccine'), () => openAttentionSubPage('vaccines'), 'secondary')}</View>
        </View>
      );
    }
    const d = item.dose;
    const missed = item.kind === 'missed';
    const accent = missed ? PALETTE.error.darker : PALETTE.warning.darker;
    const label = missed ? t(lang, 'missedDoses') : item.upcoming ? ai(lang, 'attUpcoming') : ai(lang, 'attDueNow');
    const busy = busyId === d.id;
    return (
      <View
        style={[
          styles.attSlide,
          missed
            ? { backgroundColor: PALETTE.error.lightest, borderColor: PALETTE.error.lighter }
            : { backgroundColor: PALETTE.warning.lightest, borderColor: PALETTE.warning.lighter },
        ]}
      >
        {head(missed ? 'status_missed' : 'status_pending', label, accent, counter, missed ? 'missed' : 'pending')}
        {anyChild ? <OwnerChip owner={doseOwner(lang, d)} /> : null}
        <IconLabel
          icon={medicineFormIcon(d.form)}
          size={20}
          label={medicineTitle(d.medicineName, d.strength)}
          textStyle={styles.attTitle}
          numberOfLines={2}
        />
        <Text style={styles.attSub} numberOfLines={2}>
          {[
            doseAmountLine(lang, d.quantity, d.form),
            `${missed && d.scheduledDate ? `${formatDate(d.scheduledDate)} ` : ''}${formatTimeWithSlot(d.scheduledTime, lang)}`,
            translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel),
          ]
            .filter(Boolean)
            .join(' • ')}
        </Text>
        <View style={styles.doseActions}>
          {missed
            ? [
                btn('status_taken', t(lang, 'taken'), () => onLateTaken(d), 'primary', busy),
                btn('status_skipped', t(lang, 'skip'), () => onSkip(d), 'cancel', busy),
              ]
            : [
                btn('status_taken', t(lang, 'taken'), () => void act(d.id, () => onTaken(d)), 'primary', busy),
                d.status !== 'snoozed' ? btn('status_snoozed', t(lang, 'snooze'), () => onSnooze(d), 'secondary', busy) : null,
                btn('status_skipped', t(lang, 'skip'), () => onSkip(d), 'cancel', busy),
              ]}
        </View>
      </View>
    );
  };

  /** Kind of card, its place in the list, and the arrow to the full list of that kind. */
  const head = (icon: AppIconName, label: string, accent: string, counter: string, section: Section) => (
    <View style={styles.attHead}>
      <AppIcon name={icon} size={18} color={accent} />
      <Text style={[styles.attKind, { color: accent }]} numberOfLines={1}>
        {label}
      </Text>
      {counter ? <Text style={[styles.attCounter, { color: accent }]}>{counter}</Text> : null}
      <TouchableOpacity
        onPress={() => openAttentionSubPage(section)}
        accessibilityRole="button"
        accessibilityLabel={ai(lang, 'attSeeAll')}
        hitSlop={8}
        style={styles.attArrow}
      >
        <Text style={[styles.attSeeAll, { color: accent }]}>{ai(lang, 'attSeeAll')}</Text>
        <AppIcon name="open" size={18} color={accent} />
      </TouchableOpacity>
    </View>
  );

  return (
    <Card style={styles.attentionCard}>
      <SectionTitle
        title={t(lang, 'needsAttentionToday')}
        right={allCaughtUp ? <PillBadge icon="all_done" label={t(lang, 'allCaughtUpToday')} tone="success" /> : undefined}
      />

      {items.length === 0 ? (
        <TouchableOpacity
          onPress={() => openAttentionSubPage('pending')}
          accessibilityRole="button"
          style={[styles.attSlide, { backgroundColor: PALETTE.success.lightest, borderColor: PALETTE.success.lighter }]}
        >
          <View style={styles.attHead}>
            <AppIcon name="all_done" size={18} color={PALETTE.success.darker} />
            <Text style={[styles.attKind, { color: PALETTE.success.darker }]}>{t(lang, 'allCaughtUpToday')}</Text>
            <AppIcon name="open" size={18} color={PALETTE.success.darker} />
          </View>
        </TouchableOpacity>
      ) : (
        <View onLayout={(e) => setPageWidth(Math.round(e.nativeEvent.layout.width))} onTouchStart={() => setTimerKey((k) => k + 1)}>
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => {
              if (pageWidth <= 0) return;
              const idx = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
              setActivePage(Math.max(0, Math.min(pageCount - 1, idx)));
              setTimerKey((k) => k + 1);
            }}
          >
            {pageWidth > 0
              ? items.map((item, idx) => (
                  <View
                    key={item.kind === 'vaccine' ? `v-${item.vaccine.id}` : `${item.kind}-${item.dose.id}`}
                    style={{ width: pageWidth }}
                  >
                    {renderItem(item, idx)}
                  </View>
                ))
              : null}
          </ScrollView>
        </View>
      )}

      {items.length > 1 ? (
        <View style={styles.carouselDots}>
          {items.slice(0, 8).map((_, idx) => (
            <View key={idx} style={[styles.carouselDot, idx === Math.min(safePage, 7) && styles.carouselDotActive]} />
          ))}
        </View>
      ) : null}
    </Card>
  );
}
