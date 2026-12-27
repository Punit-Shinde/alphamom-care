import { useFields, field } from '../../../stores/useFields';
import React, { useEffect, useRef } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { DoseActionGate } from '../../../components/DoseActionModals';
import { AppIcon, Card, IconLabel, OwnerChip, PillBadge, SectionTitle } from '../../../components/CommonUI';
import { medicineFormIcon, type AppIconName } from '../../../utils/appIcons';
import { ai } from '../../../ai/i18n';
import { istMinutesNow } from '../../../ai/store';
import { getTodayIstDate } from '@shared/dateUtils';
import { t, translateFoodInstruction, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS, PALETTE } from '../../../theme';
import { attentionQueue, type AttentionItem } from '../../../utils/attentionQueue';
import { childOwner, doseAmountLine, doseOwner, medicineTitle } from '../../../utils/doseDisplay';
import { styles } from '../styles';

type Section = 'pending' | 'missed' | 'vaccines';
/** Time on each card before the carousel moves on */
const AUTO_MS = 4000;
/** Most dots shown; with more cards the dots slide along with the current one */
const MAX_DOTS = 8;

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
  hasMedicines,
  onAddMedicine,
}: {
  lang: Language;
  allCaughtUp: boolean;
  /** False when she has no medicine at all: the empty card offers to add one */
  hasMedicines?: boolean;
  onAddMedicine?: () => void;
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
  const [{ activePage, pageWidth }, { activePage: setActivePage, pageWidth: setPageWidth }] = useFields(() => ({ activePage: 0, pageWidth: 0 }));
  // Bumped on any touch so the auto-advance waits while she is reading or acting
  const [{ timerKey, busyId }, { timerKey: setTimerKey, busyId: setBusyId }] = useFields(() => ({ timerKey: 0, busyId: field<string | null>(null) }));
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const noMeds = hasMedicines === false && Boolean(onAddMedicine);
  const items = attentionQueue(pendingDoses, missedDoses, upcomingVaccinations, nowHHMM(), getTodayIstDate());
  const pageCount = Math.max(1, items.length);
  const safePage = Math.min(activePage, pageCount - 1);
  // With a child's dose in the list, every dose card says whose it is
  const anyChild = items.some((i) => i.kind === 'vaccine' || (i.kind !== 'olderMissed' && doseOwner(lang, i.dose).key !== 'self'));
  // "See all" in the header opens the list of the card on screen
  const current = items[safePage];
  const currentSection: Section =
    !current || current.kind === 'pending' ? 'pending' : current.kind === 'vaccine' ? 'vaccines' : 'missed';
  // Window of dots around the current card
  const dotStart = Math.max(0, Math.min(safePage - Math.floor(MAX_DOTS / 2), items.length - MAX_DOTS));
  const dots = items.slice(dotStart, dotStart + MAX_DOTS).map((_, i) => dotStart + i);

  // The list got shorter (a dose was marked): stay on the same position, which is now the next card
  useEffect(() => {
    if (pageWidth <= 0) return;
    setActivePage(prev => {
      const page = Math.min(prev, pageCount - 1);
      scrollRef.current?.scrollTo({ x: page * pageWidth, animated: false });
      return page;
    });
  }, [pageCount, pageWidth, setActivePage]);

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
  }, [pageCount, pageWidth, timerKey, busyId, setActivePage]);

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

  const renderItem = (item: AttentionItem) => {
    if (item.kind === 'olderMissed') {
      return (
        <View style={[styles.attSlide, { backgroundColor: PALETTE.error.lightest, borderColor: PALETTE.error.lighter }]}>
          {head('status_missed', t(lang, 'missedDoses'), PALETTE.error.darker)}
          <Text style={styles.attTitle}>
            {item.count === 1 ? ai(lang, 'attEarlierOne') : ai(lang, 'attEarlierN', { n: item.count })}
          </Text>
          <View style={styles.attSlideActions}>{btn('open', ai(lang, 'attSeeAll'), () => openAttentionSubPage('missed'), 'secondary')}</View>
        </View>
      );
    }
    if (item.kind === 'vaccine') {
      const v = item.vaccine;
      const missed = v.status === 'missed';
      return (
        <View style={[styles.attSlide, { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }]}>
          {head('vaccine', t(lang, 'vaccineDueLabel'), COLORS.deepTeal, v.childName ? <OwnerChip owner={childOwner(v.childId, v.childName)} /> : null)}
          <Text style={styles.attTitle} numberOfLines={2}>
            {v.vaccineName}
          </Text>
          <Text style={styles.attSub} numberOfLines={2}>
            {t(lang, 'dueWord')}: {formatDate(v.recommendedDate)}
            {missed ? ` • ${t(lang, 'missed')}` : ''}
          </Text>
          <View style={styles.attSlideActions}>{btn('vaccine', ai(lang, 'attOpenVaccine'), () => openAttentionSubPage('vaccines'), 'secondary')}</View>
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
        {head(missed ? 'status_missed' : 'status_pending', label, accent, anyChild ? <OwnerChip owner={doseOwner(lang, d)} /> : null)}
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
        <DoseActionGate id={d.id} style={styles.attSlideActions}>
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
        </DoseActionGate>
      </View>
    );
  };

  /** Kind of card (missed, due now, vaccine). Its place in the list and "See all" are in the card header; whose it is sits top right. */
  const head = (icon: AppIconName, label: string, accent: string, owner?: React.ReactNode) => (
    <View style={styles.attHead}>
      <AppIcon name={icon} size={18} color={accent} />
      <Text style={[styles.attKind, { color: accent }]} numberOfLines={1}>
        {label}
      </Text>
      {/* Whose it is: top right of the card */}
      {owner ? <View style={styles.attOwner}>{owner}</View> : null}
    </View>
  );

  return (
    <Card style={styles.attentionCard}>
      <SectionTitle
        title={t(lang, 'needsAttentionToday')} subtitle={t(lang, 'attentionDialogSub')}
        right={
          allCaughtUp && noMeds ? undefined : allCaughtUp ? (
            <PillBadge icon="all_done" label={t(lang, 'allCaughtUpToday')} tone="success" />
          ) : items.length > 0 ? (
            <View style={styles.attHeadRight}>
              {items.length > 1 ? (
                <Text style={styles.attCounter} accessibilityLabel={`${safePage + 1} / ${items.length}`}>
                  {safePage + 1}/{items.length}
                </Text>
              ) : null}
              <TouchableOpacity
                onPress={() => openAttentionSubPage(currentSection)}
                accessibilityRole="button"
                hitSlop={8}
                style={styles.attArrow}
                testID="attention-see-all"
              >
                <Text style={styles.attSeeAll}>{ai(lang, 'attSeeAll')}</Text>
                <AppIcon name="open" size={18} color={COLORS.deepTeal} />
              </TouchableOpacity>
            </View>
          ) : undefined
        }
      />

      {items.length === 0 && noMeds ? (
        // No medicine at all: say so and offer to add one; the card still opens the full list
        <TouchableOpacity
          onPress={() => openAttentionSubPage('pending')}
          accessibilityRole="button"
          testID="attention-empty"
          style={[styles.attSlide, { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }]}
        >
          <View style={styles.attHead}>
            <AppIcon name="medicine" size={18} color={COLORS.deepTeal} />
            <Text style={[styles.attKind, { color: COLORS.deepTeal, flex: 1 }]}>{t(lang, 'attNoMedsTitle')}</Text>
            <AppIcon name="open" size={18} color={COLORS.deepTeal} />
          </View>
          <Text style={styles.attSub}>{t(lang, 'attNoMedsSub')}</Text>
          <View style={styles.attSlideActions}>
            {btn('medicine', `+ ${t(lang, 'addMedicineBtn')}`, () => onAddMedicine?.(), 'primary')}
          </View>
        </TouchableOpacity>
      ) : items.length === 0 ? (
        <TouchableOpacity
          onPress={() => openAttentionSubPage('pending')}
          accessibilityRole="button"
          testID="attention-empty"
          style={[styles.attSlide, { backgroundColor: PALETTE.success.lightest, borderColor: PALETTE.success.lighter }]}
        >
          <View style={styles.attHead}>
            <AppIcon name="all_done" size={18} color={PALETTE.success.darker} />
            <Text style={[styles.attKind, { color: PALETTE.success.darker }]}>{t(lang, 'allCaughtUpToday')}</Text>
            <AppIcon name="open" size={18} color={PALETTE.success.darker} />
          </View>
        </TouchableOpacity>
      ) : (
        <View
          style={styles.attViewport}
          onLayout={(e) => setPageWidth(e.nativeEvent.layout.width)}
          onTouchStart={() => setTimerKey((k) => k + 1)}
        >
          <ScrollView
            ref={scrollRef}
            horizontal
            contentContainerStyle={styles.attTrack}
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
                    key={
                      item.kind === 'vaccine' ? `v-${item.vaccine.id}` : item.kind === 'olderMissed' ? 'older-missed' : `${item.kind}-${item.dose.id}`
                    }
                    testID="attention-page"
                    style={[styles.attPage, { width: pageWidth }]}
                  >
                    {renderItem(item)}
                  </View>
                ))
              : null}
          </ScrollView>
        </View>
      )}

      {items.length > 1 ? (
        <View style={styles.carouselDots}>
          {dots.map((idx) => (
            <TouchableOpacity
              key={idx}
              onPress={() => {
                setActivePage(idx);
                scrollRef.current?.scrollTo({ x: idx * pageWidth, animated: true });
                setTimerKey((k) => k + 1);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${idx + 1} / ${items.length}`}
              hitSlop={6}
            >
              <View style={[styles.carouselDot, idx === safePage && styles.carouselDotActive]} />
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </Card>
  );
}
