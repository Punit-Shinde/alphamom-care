import { useFields, field } from '../../../stores/useFields';
import React, { useEffect, useRef } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { DoseActionGate } from '../../../components/DoseActionModals';
import { IconLabel } from '../../../components/CommonUI';
import { medicineFormIcon, type AppIconName } from '../../../utils/appIcons';
import { ai } from '../../../ai/i18n';
import { istMinutesNow } from '../../../ai/store';
import { getTodayIstDate } from '@shared/dateUtils';
import { t, translateFoodInstruction, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS, PALETTE } from '../../../theme';
import { attentionQueue, type AttentionItem } from '../../../utils/attentionQueue';
import { childOwner, doseAmountLine, doseOwner, groupByOwner, medicineTitle, missedDosePreview } from '../../../utils/doseDisplay';
import { SlideHeader, SlideLink, SlideOwner } from './HeroSlide';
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

/** The journey leads when available, followed by the priority queue or its empty state. */
export function HeroCarousel({
  lang,
  journey,
  motherName,
  paused,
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
  paused: boolean;
  motherName?: string;
  journey: React.ReactElement | null;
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
  const [{ touching }, { touching: setTouching }] = useFields(() => ({ touching: false }));
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const noMeds = hasMedicines === false && Boolean(onAddMedicine);
  const today = getTodayIstDate();
  const items = attentionQueue(pendingDoses, missedDoses, upcomingVaccinations, nowHHMM(), today);
  const pageCount = Number(Boolean(journey)) + Math.max(1, items.length);
  const safePage = Math.min(activePage, pageCount - 1);
  // Window of dots around the current card
  const dotStart = Math.max(0, Math.min(safePage - Math.floor(MAX_DOTS / 2), pageCount - MAX_DOTS));
  const dots = Array.from({ length: Math.min(pageCount, MAX_DOTS) }, (_, i) => dotStart + i);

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
    if (pageCount < 2 || pageWidth <= 0 || busyId || touching || paused) return undefined;
    const id = setInterval(() => {
      setActivePage((prev) => {
        const next = (Math.min(prev, pageCount - 1) + 1) % pageCount;
        scrollRef.current?.scrollTo({ x: next * pageWidth, animated: true });
        return next;
      });
    }, AUTO_MS);
    return () => clearInterval(id);
  }, [pageCount, pageWidth, timerKey, busyId, touching, paused, setActivePage]);

  const act = async (id: string, fn: () => Promise<void> | void) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
      setTimerKey((k) => k + 1);
    }
  };

  const btn = (icon: AppIconName, label: string, onPress: () => void, tone: 'primary' | 'secondary', disabled = false) => (
    <TouchableOpacity
      key={label}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={[
        styles.actBtn,
        styles.doseButton,
        tone === 'primary' ? styles.actPrimaryBtn : styles.actSecondaryBtn,
        disabled && { opacity: 0.5 },
      ]}
    >
      <IconLabel
        icon={icon}
        label={label}
        color={tone === 'primary' ? '#FFFFFF' : COLORS.deepTeal}
        textStyle={[
          styles.actTxt,
          { color: tone === 'primary' ? '#FFFFFF' : COLORS.deepTeal },
        ]}
      />
    </TouchableOpacity>
  );

  const renderItem = (item: AttentionItem) => {
    if (item.kind === 'olderMissed') {
      const earlier = missedDoses.filter(d => d.scheduledDate !== today);
      const preview = missedDosePreview(earlier, formatDate);
      return (
        <TouchableOpacity
          testID="attention-see-all"
          accessibilityRole="button"
          onPress={() => openAttentionSubPage('missed')}
          style={[styles.attSlide, { backgroundColor: PALETTE.error.lightest, borderColor: PALETTE.error.lighter }]}
        >
          <SlideHeader icon="status_missed" title={t(lang, 'missedDoses')} color={PALETTE.error.darker}>
            {groupByOwner(earlier, d => doseOwner(lang, d)).map(({ owner }) => (
              <SlideOwner key={owner.key} lang={lang} owner={owner} motherName={motherName} />
            ))}
          </SlideHeader>
          <View style={styles.slideBody}>
            <Text style={styles.journeyTitle}>
              {item.count === 1 ? ai(lang, 'attEarlierOne') : ai(lang, 'attEarlierN', { n: item.count })}
            </Text>
            {preview.medicines ? <Text style={styles.journeySub}>{preview.medicines}</Text> : null}
            {preview.dates ? <Text style={styles.journeySub}>{preview.dates}</Text> : null}
          </View>
          <SlideLink label={ai(lang, 'attSeeAll')} />
        </TouchableOpacity>
      );
    }
    if (item.kind === 'vaccine') {
      const v = item.vaccine;
      const missed = v.status === 'missed';
      const dose = String(v.doseNumber ?? '').trim();
      const details = [
        dose && !v.vaccineName?.toLowerCase().includes(dose.toLowerCase()) ? dose : '',
        v.recommendedAgeLabel,
      ].filter(Boolean).join(' \u2022 ');
      return (
        <View style={[styles.attSlide, { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }]}>
          <SlideHeader icon="vaccine" title={t(lang, 'vaccineDueLabel')}>
            <SlideOwner lang={lang} owner={childOwner(v.childId, v.childName)} />
          </SlideHeader>
          <View style={styles.slideBody}>
            <Text style={styles.journeyTitle}>{v.vaccineName}</Text>
            {details ? <Text style={styles.journeySub}>{details}</Text> : null}
            <Text style={styles.journeySub}>
              {t(lang, 'dueWord')}: {formatDate(v.recommendedDate)}
              {missed ? ' \u2022 ' + t(lang, 'missed') : ''}
            </Text>
          </View>
          <TouchableOpacity testID="attention-see-all" accessibilityRole="button" style={{ marginTop: 'auto' }} onPress={() => openAttentionSubPage('vaccines')}>
            <SlideLink label={ai(lang, 'attOpenVaccine')} />
          </TouchableOpacity>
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
        <SlideHeader icon={missed ? 'status_missed' : 'status_pending'} title={label} color={accent}>
          <SlideOwner lang={lang} owner={doseOwner(lang, d)} motherName={motherName} />
        </SlideHeader>
        <TouchableOpacity
          testID="attention-see-all"
          accessibilityRole="button"
          accessibilityHint={ai(lang, 'attSeeAll')}
          onPress={() => openAttentionSubPage(missed ? 'missed' : 'pending')}
          style={styles.slideBody}
        >
          <IconLabel icon={medicineFormIcon(d.form)} size={18} label={medicineTitle(d.medicineName, d.strength)} textStyle={styles.journeyTitle} />
          <Text style={styles.journeySub}>
            {[doseAmountLine(lang, d.quantity, d.form), translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel)]
              .filter(Boolean).join(' \u2022 ')}
          </Text>
          <Text style={styles.journeySub}>
            {d.scheduledDate ? formatDate(d.scheduledDate) + ' \u2022 ' : ''}{formatTimeWithSlot(d.scheduledTime, lang)}
          </Text>
        </TouchableOpacity>
        <DoseActionGate id={d.id} style={styles.attSlideActions}>
          {missed
            ? [
                btn('status_taken', t(lang, 'taken'), () => onLateTaken(d), 'primary', busy),
                btn('status_skipped', t(lang, 'skip'), () => onSkip(d), 'secondary', busy),
              ]
            : [
                btn('status_taken', t(lang, 'taken'), () => void act(d.id, () => onTaken(d)), 'primary', busy),
                d.status !== 'snoozed' ? btn('status_snoozed', t(lang, 'snooze'), () => onSnooze(d), 'secondary', busy) : null,
                btn('status_skipped', t(lang, 'skip'), () => onSkip(d), 'secondary', busy),
              ]}
        </DoseActionGate>
      </View>
    );
  };

  const empty = items.length ? null : (
    <View style={[styles.attSlide, noMeds
      ? { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }
      : { backgroundColor: PALETTE.success.lightest, borderColor: PALETTE.success.lighter }]}>
      <SlideHeader
        icon={noMeds ? 'medicine' : 'all_done'}
        title={t(lang, 'mod_medicines')}
        color={noMeds ? COLORS.deepTeal : PALETTE.success.darker}
      >
        <SlideOwner lang={lang} motherName={motherName} owner={doseOwner(lang, {})} />
      </SlideHeader>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => openAttentionSubPage('pending')}
        testID="attention-empty"
        style={styles.slideBody}
      >
        <Text style={styles.journeyTitle}>{t(lang, noMeds ? 'attNoMedsTitle' : 'allCaughtUpToday')}</Text>
        {noMeds ? <Text style={styles.journeySub}>{t(lang, 'attNoMedsSub')}</Text> : null}
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        style={{ marginTop: 'auto' }}
        onPress={noMeds ? onAddMedicine : () => openAttentionSubPage('pending')}
      >
        <SlideLink label={t(lang, noMeds ? 'addMedicineBtn' : 'viewDetails')} />
      </TouchableOpacity>
    </View>
  );

  return (
    <>
      <View
        style={styles.attViewport}
        onLayout={(e) => setPageWidth(e.nativeEvent.layout.width)}
        onTouchStart={() => setTouching(true)}
        onTouchEnd={() => setTouching(false)}
        onTouchCancel={() => setTouching(false)}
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
          {pageWidth > 0 && journey ? (
            <View testID="journey-page" style={[styles.attPage, { width: pageWidth }]}>
              {journey}
            </View>
          ) : null}
          {pageWidth > 0 && empty ? (
            <View style={[styles.attPage, { width: pageWidth }]}>{empty}</View>
          ) : null}
          {pageWidth > 0
            ? items.map((item) => (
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

      {pageCount > 1 ? (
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
              accessibilityState={{ selected: idx === safePage }}
              accessibilityLabel={`${idx + 1} / ${pageCount}`}
              hitSlop={6}
            >
              <View style={[styles.carouselDot, idx === safePage && styles.carouselDotActive]} />
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </>
  );
}
