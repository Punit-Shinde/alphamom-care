import React, { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import {
  AccordionHeaderBar,
  Card,
  EmptyState,
  ILLUSTRATIONS,
  InfoNotice,
  PillBadge,
  PrimaryButton,
  SubPageHeader,
} from '../../../components/CommonUI';
import { DoseActionModals, TimeOfDayHeader } from '../../../components/DoseActionModals';
import { HomeCalendarModals, useHomeCareCalendar } from '../../../components/HomeCareCalendar';
import { t, translateFoodInstruction, translateStatusLabel, type Language } from '../../../i18n/translations';
import { translateDoseQuantityText } from '../../MedicineScreen/doseUnits';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { setTabSessionValue } from '../../../preferences/tabSessionState';
import { COLORS, PALETTE } from '../../../theme';
import { actionableDosesFirst, groupDosesByTimeOfDay } from '../../../utils/listOrder';
import type { MainTab } from '../DashboardScreen';
import { styles } from '../styles';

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
    opts?: { snoozeMinutes?: number; notes?: string; skipScope?: 'single' | 'today' | 'until_date'; skipUntilDate?: string; skipUntilTime?: string }
  ) => Promise<void>;
  setSkipTarget: (dose: any) => void;
  setSnoozeTarget: (dose: any) => void;
  setSubPage: (page: 'home' | 'attention' | 'calendarDay') => void;
  onNavigateTab: (tab: MainTab) => void;
  onOpenMedicineSubTab: (sub: 'today' | 'list' | 'history' | 'family') => void;
}) {
  const { formatTimeWithSlot } = useDateTimePrefs();
  const [lateTakenTarget, setLateTakenTarget] = useState<any>(null);
  const nodes: React.ReactNode[] = [];
  const stickyIndices: number[] = [];

  const pushAttentionSection = (
    key: 'pending' | 'missed' | 'vaccines',
    title: string,
    count: number,
    dotColor: string,
    items: React.ReactNode[]
  ) => {
    const isExpanded = expandedAttention === key;
    if (isExpanded) stickyIndices.push(nodes.length);
    nodes.push(
      <AccordionHeaderBar
        key={`att-hdr-${key}`}
        title={title}
        count={count}
        indicator={<View style={[styles.attDot, { backgroundColor: dotColor }]} />}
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
    for (const group of groupDosesByTimeOfDay(actionableDosesFirst(pendingDoses))) {
      pendingNodes.push(
        <TimeOfDayHeader
          key={`att-pend-slot-${group.slot}`}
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
                <PillBadge label={translateStatusLabel(lang, d.status)} tone="warning" />
              ) : null}
            </View>
            <Text style={styles.doseTitle}>
              {d.medicineName} • {translateDoseQuantityText(lang, d.quantity)} ({d.form})
            </Text>
            <Text style={styles.doseMeta}>
              {translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel)}
            </Text>
            {d.notes ? <Text style={styles.doseNote}>{d.notes}</Text> : null}
            <View style={styles.doseActions}>
              <TouchableOpacity
                onPress={() => handleDoseAction(d, 'taken')}
                accessibilityRole="button"
                style={[styles.actBtn, styles.actPrimaryBtn]}
              >
                <Text style={[styles.actTxt, { color: '#FFFFFF' }]}>✓ {t(lang, 'taken')}</Text>
              </TouchableOpacity>
              {d.status !== 'snoozed' ? (
                <TouchableOpacity
                  onPress={() => setSnoozeTarget(d)}
                  accessibilityRole="button"
                  style={[styles.actBtn, styles.actSecondaryBtn]}
                >
                  <Text style={[styles.actTxt, { color: COLORS.deepTeal }]}>{t(lang, 'snooze')}</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={() => setSkipTarget(d)}
                accessibilityRole="button"
                style={[styles.actBtn, styles.actCancelBtn]}
              >
                <Text style={[styles.actTxt, { color: PALETTE.grey[700] }]}>{t(lang, 'skip')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      }
    }
  }
  pushAttentionSection(
    'pending',
    t(lang, 'pendingDoses'),
    pendingDoses.length,
    PALETTE.warning.dark,
    pendingNodes
  );

  // 2. Missed Doses (in every phase, like Pending)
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
            <PillBadge label={translateStatusLabel(lang, d.status)} tone="danger" />
          </View>
          <Text style={styles.doseTitle}>
            {d.medicineName} • {translateDoseQuantityText(lang, d.quantity)} ({d.form})
          </Text>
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
              <Text style={[styles.actTxt, { color: '#FFFFFF' }]}>✓ {t(lang, 'taken')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setSkipTarget(d)}
              accessibilityRole="button"
              style={[styles.actBtn, styles.actCancelBtn]}
            >
              <Text style={[styles.actTxt, { color: PALETTE.grey[700] }]}>{t(lang, 'skip')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }
    pushAttentionSection(
      'missed',
      t(lang, 'missedDoses'),
      missedCount,
      PALETTE.error.dark,
      missedNodes
    );
  }

  // 3. Vaccines Due (with a child only)
  const vaxNodes: React.ReactNode[] = [];
  if (showVaccines) {
    if (upcomingVaccinations.length === 0) {
      vaxNodes.push(
        <Card key="att-vax-empty" style={styles.subPageEmptyCard}>
          <EmptyState imageSource={ILLUSTRATIONS.childCare} title={t(lang, 'noItemsYet')} compact />
        </Card>
      );
    } else {
      for (const v of upcomingVaccinations) {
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
            <View style={styles.vaxRowTop}>
              <Text style={[styles.doseTitle, { flex: 1 }]}>
                {v.vaccineName} ({v.childName})
              </Text>
              <PillBadge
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
    pushAttentionSection(
      'vaccines',
      t(lang, 'vaccineDueLabel'),
      upcomingVaccinations.length,
      COLORS.deepTeal,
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
        onConfirmLateTaken={async (dose) => {
          setLateTakenTarget(null);
          if (dose) await handleDoseAction(dose, 'taken');
        }}
      />
    </View>
  );
}
