import { useFields, field } from '../../../stores/useFields';
import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import {
  AccordionHeaderBar,
  AppIcon,
  Card,
  EmptyState,
  IconLabel,
  ILLUSTRATIONS,
  InfoNotice,
  OwnerChip,
  OwnerHeader,
  PillBadge,
  PrimaryButton,
  SubPageHeader,
} from '../../../components/CommonUI';
import { DoseActionGate, DoseActionModals, TimeOfDayHeader } from '../../../components/DoseActionModals';
import { HomeCalendarModals, useHomeCareCalendar } from '../../../components/HomeCareCalendar';
import { t, translateFoodInstruction, translateStatusLabel, type Language } from '../../../i18n/translations';
import { childOwner, doseAmountLine, doseOwner, groupByOwner, medicineTitle } from '../../../utils/doseDisplay';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { setTabSessionValue } from '../../../preferences/tabSessionState';
import { COLORS, PALETTE } from '../../../theme';
import { actionableDosesFirst, groupDosesByTimeOfDay } from '../../../utils/listOrder';
import type { MainTab } from '../DashboardScreen';
import { styles } from '../styles';
import { statusIcon, medicineFormIcon, type AppIconName } from '../../../utils/appIcons';

type AttentionSection = 'pending' | 'missed' | 'vaccines';

export function AttentionSubPage({
  lang,
  cal,
  pendingDoses,
  missedDoses,
  missedCount,
  upcomingVaccinations,
  showVaccines,
  expandedAttention,
  attentionScrollRef,
  skipTarget,
  snoozeTarget,
  formatDate,
  formatTime,
  toggleAttentionSection,
  handleDoseAction,
  setSkipTarget,
  setSnoozeTarget,
  setSubPage,
  onNavigateTab,
  onOpenMedicineSubTab,
}: {
  lang: Language;
  cal: ReturnType<typeof useHomeCareCalendar>;
  pendingDoses: any[];
  missedDoses: any[];
  missedCount: number;
  upcomingVaccinations: any[];
  /** Vaccines Due and the Child Care link show only with the Child module on. */
  showVaccines: boolean;
  expandedAttention: AttentionSection | null;
  attentionScrollRef: React.RefObject<React.ComponentRef<typeof ScrollView> | null>;
  skipTarget: any;
  snoozeTarget: any;
  formatDate: (value: string | null | undefined) => string;
  formatTime: (value: string | null | undefined) => string;
  toggleAttentionSection: (section: AttentionSection) => void;
  handleDoseAction: (
    dose: any,
    action: 'taken' | 'snooze' | 'skip' | 'missed',
    opts?: { snoozeMinutes?: number; notes?: string; skipScope?: 'single' | 'today' | 'until_date'; skipUntilDate?: string; skipUntilTime?: string; takenAt?: string }
  ) => Promise<void>;
  setSkipTarget: (dose: any) => void;
  setSnoozeTarget: (dose: any) => void;
  setSubPage: (page: 'home' | 'attention' | 'calendarDay') => void;
  onNavigateTab: (tab: MainTab) => void;
  onOpenMedicineSubTab: (sub: 'today' | 'list' | 'history' | 'family') => void;
}) {
  const { formatTimeWithSlot } = useDateTimePrefs();
  const [{ lateTakenTarget }, { lateTakenTarget: setLateTakenTarget }] = useFields(() => ({ lateTakenTarget: field<any>(null) }));
  const nodes: React.ReactNode[] = [];
  const stickyIndices: number[] = [];

  const pushAttentionSection = (
    key: 'pending' | 'missed' | 'vaccines',
    title: string,
    count: number,
    icon: AppIconName,
    items: React.ReactNode[]
  ) => {
    const isExpanded = expandedAttention === key;
    if (isExpanded) stickyIndices.push(nodes.length);
    nodes.push(
      <AccordionHeaderBar
        key={`att-hdr-${key}`}
        title={title}
        count={count}
        indicator={<AppIcon name={icon} size={18} />}
        expanded={isExpanded}
        onPress={() => toggleAttentionSection(key)}
      />
    );
    if (isExpanded) {
      nodes.push(...items);
    }
  };

  // 1. Pending Doses
  const pendingNodes: React.ReactNode[] = [];
  if (pendingDoses.length === 0) {
    pendingNodes.push(
      <Card key="att-pend-empty" style={styles.subPageEmptyCard}>
        <EmptyState imageSource={ILLUSTRATIONS.medicine} title={t(lang, 'allCaughtUpToday')} compact />
      </Card>
    );
  } else {
    // One section per person (Mother, then each child), then by time of day inside it
    const people = groupByOwner(actionableDosesFirst(pendingDoses), (d) => doseOwner(lang, d));
    for (const person of people) {
    if (people.length > 1) pendingNodes.push(<OwnerHeader key={`att-pend-own-${person.owner.key}`} owner={person.owner} count={person.items.length} />);
    for (const group of groupDosesByTimeOfDay(person.items)) {
      pendingNodes.push(
        <TimeOfDayHeader
          key={`att-pend-slot-${person.owner.key}-${group.slot}`}
          slot={group.slot}
          lang={lang}
          count={group.items.length}
        />
      );
      for (const d of group.items) {
        pendingNodes.push(
          <View key={`att-pend-${d.id}`} style={styles.subPageItemCard}>
            <View style={styles.subPageCardTop}>
              <Text style={styles.subPageTime}>{formatTimeWithSlot(d.scheduledTime, lang)}</Text>
              {d.status === 'snoozed' ? (
                <PillBadge icon={statusIcon(d.status)}
                label={translateStatusLabel(lang, d.status)} tone="warning" />
              ) : null}
            </View>
            {/* Mother-only lists need no label; with a child in the list every row says whose */}
            {people.length > 1 || person.owner.key !== 'self' ? <OwnerChip owner={person.owner} /> : null}
            <IconLabel
              icon={medicineFormIcon(d.form)}
              size={18}
              label={`${medicineTitle(d.medicineName, d.strength)} • ${doseAmountLine(lang, d.quantity, d.form)}`}
              textStyle={styles.doseTitle}
            />
            <Text style={styles.doseMeta}>
              {translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel)}
            </Text>
            {d.notes ? <Text style={styles.doseNote}>{d.notes}</Text> : null}
            <DoseActionGate id={d.id} style={styles.doseActions}>
              <TouchableOpacity
                onPress={() => handleDoseAction(d, 'taken')}
                accessibilityRole="button"
                style={[styles.actBtn, styles.actPrimaryBtn]}
              >
                <IconLabel icon="status_taken" color="#FFFFFF" label={t(lang, 'taken')} textStyle={[styles.actTxt, { color: '#FFFFFF' }]} />
              </TouchableOpacity>
              {d.status !== 'snoozed' ? (
                <TouchableOpacity
                  onPress={() => setSnoozeTarget(d)}
                  accessibilityRole="button"
                  style={[styles.actBtn, styles.actSecondaryBtn]}
                >
                  <IconLabel icon="status_snoozed" color={COLORS.deepTeal} label={t(lang, 'snooze')} textStyle={[styles.actTxt, { color: COLORS.deepTeal }]} />
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={() => setSkipTarget(d)}
                accessibilityRole="button"
                style={[styles.actBtn, styles.actCancelBtn]}
              >
                <IconLabel icon="status_skipped" color={PALETTE.grey[700]} label={t(lang, 'skip')} textStyle={[styles.actTxt, { color: PALETTE.grey[700] }]} />
              </TouchableOpacity>
            </DoseActionGate>
          </View>
        );
      }
    }
    }
  }
  pushAttentionSection(
    'pending',
    t(lang, 'pendingDoses'),
    pendingDoses.length,
    'status_pending',
    pendingNodes
  );

  // 2. Missed Doses (in every phase, like Pending)
  const missedHasChild = missedDoses.some((d) => doseOwner(lang, d).key !== 'self');
  {
    const missedNodes: React.ReactNode[] =
      missedCount > 0
        ? [<InfoNotice key="att-miss-warn" text={t(lang, 'neverDoubleDose')} tone="warning" />]
        : [
            <Card key="att-miss-empty" style={styles.subPageEmptyCard}>
              <EmptyState imageSource={ILLUSTRATIONS.medicine} title={t(lang, 'allCaughtUpToday')} compact />
            </Card>,
          ];
    for (const d of missedDoses) {
      missedNodes.push(
        <View key={`att-miss-${d.id}`} style={styles.subPageItemCard}>
          <View style={styles.subPageCardTop}>
            <Text style={styles.subPageTime}>
              {d.scheduledDate ? `${formatDate(d.scheduledDate)} • ` : ''}
              {formatTimeWithSlot(d.scheduledTime, lang)}
            </Text>
            <PillBadge icon={statusIcon(d.status)}
                label={translateStatusLabel(lang, d.status)} tone="danger" />
          </View>
          {missedHasChild ? <OwnerChip owner={doseOwner(lang, d)} /> : null}
          <IconLabel
            icon={medicineFormIcon(d.form)}
            size={18}
            label={`${medicineTitle(d.medicineName, d.strength)} • ${doseAmountLine(lang, d.quantity, d.form)}`}
            textStyle={styles.doseTitle}
          />
          <Text style={styles.doseMeta}>
            {translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel)}
          </Text>
          {d.notes ? <Text style={styles.doseNote}>{d.notes}</Text> : null}
          <View style={styles.doseActions}>
            <TouchableOpacity
              onPress={() => setLateTakenTarget(d)}
              accessibilityRole="button"
              style={[styles.actBtn, styles.actPrimaryBtn]}
            >
              <IconLabel icon="status_taken" color="#FFFFFF" label={t(lang, 'taken')} textStyle={[styles.actTxt, { color: '#FFFFFF' }]} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setSkipTarget(d)}
              accessibilityRole="button"
              style={[styles.actBtn, styles.actCancelBtn]}
            >
              <IconLabel icon="status_skipped" color={PALETTE.grey[700]} label={t(lang, 'skip')} textStyle={[styles.actTxt, { color: PALETTE.grey[700] }]} />
            </TouchableOpacity>
          </View>
        </View>
      );
    }
    pushAttentionSection(
      'missed',
      t(lang, 'missedDoses'),
      missedCount,
      'status_missed',
      missedNodes
    );
  }

  // 3. Vaccines Due (with a child only)
  const vaxNodes: React.ReactNode[] = [];
  if (showVaccines) {
    if (upcomingVaccinations.length === 0) {
      vaxNodes.push(
        <Card key="att-vax-empty" style={styles.subPageEmptyCard}>
          <EmptyState imageSource={ILLUSTRATIONS.vaccineTimeline} title={t(lang, 'noItemsYet')} compact />
        </Card>
      );
    } else {
      // One section per child when there are several
      const kids = groupByOwner(upcomingVaccinations, (v: any) => childOwner(v.childId, v.childName));
      for (const kid of kids) {
      if (kids.length > 1) vaxNodes.push(<OwnerHeader key={`att-vax-own-${kid.owner.key}`} owner={kid.owner} count={kid.items.length} />);
      for (const v of kid.items) {
        vaxNodes.push(
          <TouchableOpacity
            key={`att-vax-${v.id}`}
            activeOpacity={0.8}
            onPress={() => {
              // Open the Children tab on this vaccine's child, not whichever child was picked last
              if (v.childId) {
                setTabSessionValue('child:selectedId', v.childId);
                setTabSessionValue('child:subTab', 'vaccines');
              }
              setSubPage('home');
              onNavigateTab('children');
            }}
            accessibilityRole="button"
            style={styles.subPageItemCard}
          >
            {kids.length === 1 && v.childName ? <OwnerChip owner={kid.owner} /> : null}
            <View style={styles.vaxRowTop}>
              <Text style={[styles.doseTitle, { flex: 1 }]}>{v.vaccineName}</Text>
              <PillBadge
                icon={statusIcon(v.status)}
                label={translateStatusLabel(lang, v.status)}
                tone={v.status === 'missed' ? 'danger' : v.status === 'due' ? 'warning' : 'teal'}
              />
            </View>
            <Text style={styles.doseMeta}>
              {t(lang, 'dueWord')}: {formatDate(v.recommendedDate)} ({v.recommendedAgeLabel}) •{' '}
              {v.sourceType === 'government' ? t(lang, 'badgeGovNis') : t(lang, 'badgeCustom')}
            </Text>
          </TouchableOpacity>
        );
      }
      }
    }
    pushAttentionSection(
      'vaccines',
      t(lang, 'vaccineDueLabel'),
      upcomingVaccinations.length,
      'vaccine',
      vaxNodes
    );
  }

  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('home')}
        breadcrumbs={[
          { label: t(lang, 'tab_home'), onPress: () => setSubPage('home') },
          { label: t(lang, 'needsAttentionToday') },
        ]}
      />

      <ScrollView
        ref={attentionScrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.subPageScrollContent}
        showsVerticalScrollIndicator={false}
        stickyHeaderIndices={stickyIndices.length > 0 ? stickyIndices : undefined}
      >
        {nodes}
        <View style={styles.attentionBottomActions}>
          <PrimaryButton
            tone="outline"
            label={t(lang, 'openMedicinesTab')}
            onPress={() => {
              setSubPage('home');
              onOpenMedicineSubTab('today');
              onNavigateTab('medicines');
            }}
          />
          {showVaccines ? (
            <PrimaryButton
              tone="outline"
              label={t(lang, 'openChildCareTab')}
              onPress={() => {
                setSubPage('home');
                onNavigateTab('children');
              }}
            />
          ) : null}
        </View>
      </ScrollView>
      <HomeCalendarModals cal={cal} />
      <DoseActionModals
        lang={lang}
        skipTarget={skipTarget}
        snoozeTarget={snoozeTarget}
        lateTakenTarget={lateTakenTarget}
        onCloseSkip={() => setSkipTarget(null)}
        onCloseSnooze={() => setSnoozeTarget(null)}
        onCloseLateTaken={() => setLateTakenTarget(null)}
        onConfirmSkip={async (dose, reason, opts) => {
          setSkipTarget(null);
          if (dose) await handleDoseAction(dose, 'skip', { notes: reason, ...opts });
        }}
        onConfirmSnooze={async (dose, minutes) => {
          setSnoozeTarget(null);
          if (dose) await handleDoseAction(dose, 'snooze', { snoozeMinutes: minutes });
        }}
        onConfirmLateTaken={async (dose, takenAt) => {
          setLateTakenTarget(null);
          if (dose) await handleDoseAction(dose, 'taken', { takenAt });
        }}
      />
    </View>
  );
}
