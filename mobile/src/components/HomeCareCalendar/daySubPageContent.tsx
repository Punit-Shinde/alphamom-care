import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { DoseActionGate } from '../DoseActionModals';
import type { AppointmentItem } from '../AppointmentsModal';
import { AccordionHeaderBar, IconLabel, OwnerChip, PillBadge } from '../CommonUI';
import { childOwner, doseAmountLine, doseOwner, medicineSummaryParts, medicineTitle } from '../../utils/doseDisplay';
import { formatPeriodMarkingsLine } from '../PeriodMarkingsFields';
import {
  t,
  translateAppointmentType,
  translateFoodInstruction,
  translateStatusLabel,
  type Language,
} from '../../i18n/translations';
import type { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import type { MainTab } from '../../screens/DashboardScreen';
import { ai } from '../../ai/i18n';
import { setTabSessionValue } from '../../preferences/tabSessionState';
import { COLORS, FONT_FAMILY, PALETTE, RECORD_DIVIDER } from '../../theme';
import { styles } from './styles';
import { CALENDAR_COLORS, type CareMilestone, type LegendFilterKey } from './utils';
import { EventIcon } from './EventIcon';
import { statusIcon } from '../../utils/appIcons';

type DateTimePrefs = ReturnType<typeof useDateTimePrefs>;

/** Everything the day sub-page list needs from the calendar hook for the selected day. */
export interface DaySubPageContentContext {
  lang: Language;
  today: string;
  selectedDate: string;
  formatDate: DateTimePrefs['formatDate'];
  formatTime: DateTimePrefs['formatTime'];
  formatTimeWithSlot?: (value: string | null | undefined) => string;
  hasActiveFilter: boolean;
  activeFilters: LegendFilterKey[];
  selLoggedCycle: any;
  selPredictedPeriod: boolean;
  selFertile: boolean;
  selOvulation: boolean;
  selAppts: AppointmentItem[];
  selVaccines: any[];
  selMilestones: CareMilestone[];
  selDailyLog: any | null;
  showKicks: boolean;
  openDailyLog: () => void;
  selectedDateDoses: any[];
  selScheduledFallback: { medicine: any; scheduledTime: string }[];
  openEditPeriodModal: (cycle: any) => void;
  setEditingAppt: (item: AppointmentItem | null) => void;
  setApptModalOpen: (open: boolean) => void;
  setDeleteApptId: (id: string | null) => void;
  setSnoozeTarget: (dose: any | null) => void;
  setSkipTarget: (dose: any | null) => void;
  handleDoseAction: (
    dose: any,
    action: 'taken' | 'snooze' | 'skip',
    opts?: { snoozeMinutes?: number; notes?: string }
  ) => Promise<void>;
  onCloseDaySubPage?: () => void;
  onNavigateTab: (tab: MainTab) => void;
}

export function buildDaySubPageContent(
  ctx: DaySubPageContentContext,
  expandedLegend: LegendFilterKey | null,
  onToggleLegend: (key: LegendFilterKey) => void
) {
  const {
    lang,
    today,
    selectedDate,
    formatDate,
    formatTime,
    formatTimeWithSlot,
    hasActiveFilter,
    activeFilters,
    selLoggedCycle,
    selPredictedPeriod,
    selFertile,
    selOvulation,
    selAppts,
    selVaccines,
    selMilestones,
    selDailyLog,
    showKicks,
    openDailyLog,
    selectedDateDoses,
    selScheduledFallback,
    openEditPeriodModal,
    setEditingAppt,
    setApptModalOpen,
    setDeleteApptId,
    setSnoozeTarget,
    setSkipTarget,
    handleDoseAction,
    onCloseDaySubPage,
    onNavigateTab,
  } = ctx;

  const nodes: React.ReactNode[] = [];
  const stickyIndices: number[] = [];

  const pushSection = (
    key: LegendFilterKey,
    title: string,
    indicator: React.ReactNode,
    items: React.ReactNode[]
  ) => {
    if (hasActiveFilter && !activeFilters.includes(key)) return;
    if (items.length === 0) return;
    const isExpanded = expandedLegend === key;
    if (isExpanded) stickyIndices.push(nodes.length);
    nodes.push(
      <AccordionHeaderBar
        key={`hdr-${key}`}
        title={title}
        count={items.length}
        indicator={indicator}
        expanded={isExpanded}
        onPress={() => onToggleLegend(key)}
      />
    );
    if (isExpanded) {
      nodes.push(...items);
    }
  };

  // 1. Period
  const periodItems: React.ReactNode[] = [];
  if (selLoggedCycle) {
    periodItems.push(
      <View key={`period-logged-${selLoggedCycle.id}`} style={styles.eventCard}>
        <View style={styles.rowBetween}>
          <PillBadge label={t(lang, 'loggedPeriodLabel')} tone="pink" />
          <TouchableOpacity
            onPress={() => {
              openEditPeriodModal(selLoggedCycle);
            }}
            accessibilityRole="button"
            style={styles.inlineCompactBtn}
          >
            <Text style={styles.inlineBtnTxt}>{t(lang, 'edit')}</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.eventTitle}>
          {formatDate(selLoggedCycle.startDate)} →{' '}
          {selLoggedCycle.endDate ? formatDate(selLoggedCycle.endDate) : t(lang, 'endDateNotSet')}
        </Text>
        <View style={RECORD_DIVIDER} />
        {formatPeriodMarkingsLine(lang, selLoggedCycle) ? (
          <Text style={styles.eventMeta}>{formatPeriodMarkingsLine(lang, selLoggedCycle)}</Text>
        ) : null}
        {selLoggedCycle.notes ? <Text style={styles.eventMeta}>{selLoggedCycle.notes}</Text> : null}
      </View>
    );
  }
  if (selPredictedPeriod) {
    periodItems.push(
      <View key="period-predicted" style={styles.eventCard}>
        <PillBadge label={t(lang, 'predictedPeriodLabel')} tone="pink" />
        <Text style={styles.eventMeta}>{t(lang, 'estimatesNotMedical')}</Text>
        <View style={RECORD_DIVIDER} />
      </View>
    );
  }
  pushSection(
    'period',
    t(lang, 'legendPeriodEst'),
    <View
      style={[
        styles.legendSwatch,
        {
          backgroundColor: CALENDAR_COLORS.periodBg,
          borderWidth: 1,
          borderColor: CALENDAR_COLORS.periodBorder,
        },
      ]}
    />,
    periodItems
  );

  // 2. Fertile Window
  const fertileItems: React.ReactNode[] = [];
  if (selFertile && !selOvulation) {
    fertileItems.push(
      <View key="fertile-est" style={styles.eventCard}>
        <PillBadge label={t(lang, 'legendFertileEst')} tone="blue" />
        <Text style={styles.eventMeta}>{t(lang, 'estimatesNotMedical')}</Text>
        <View style={RECORD_DIVIDER} />
      </View>
    );
  }
  pushSection(
    'fertile',
    t(lang, 'legendFertileEst'),
    <View
      style={[
        styles.legendSwatch,
        {
          backgroundColor: CALENDAR_COLORS.fertileBg,
          borderWidth: 1,
          borderColor: CALENDAR_COLORS.fertileBorder,
        },
      ]}
    />,
    fertileItems
  );

  // 3. Ovulation
  const ovulationItems: React.ReactNode[] = [];
  if (selOvulation) {
    ovulationItems.push(
      <View key="ovulation-est" style={styles.eventCard}>
        <PillBadge label={t(lang, 'legendOvulationEst')} tone="cobalt" />
        <Text style={styles.eventMeta}>{t(lang, 'estimatesNotMedical')}</Text>
        <View style={RECORD_DIVIDER} />
      </View>
    );
  }
  pushSection(
    'ovulation',
    t(lang, 'legendOvulationEst'),
    <View style={[styles.legendSwatch, { backgroundColor: CALENDAR_COLORS.ovulationBg }]} />,
    ovulationItems
  );

  // 4. Appointments
  pushSection(
    'appointment',
    t(lang, 'legendAppointment'),
    <EventIcon kind="appointment" size={14} />,
    selAppts.map((a) => (
      <View key={`appt-${a.id}`} style={styles.eventCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.eventTime}>{formatTimeWithSlot ? formatTimeWithSlot(a.appointmentTime) : formatTime(a.appointmentTime)}</Text>
          <PillBadge label={translateAppointmentType(lang, a.appointmentType)} tone="peach" />
        </View>
        <Text style={styles.eventTitle}>Dr. {a.doctorName}</Text>
        <View style={RECORD_DIVIDER} />
        {a.childName ? (
          <Text style={[styles.eventMeta, { fontFamily: FONT_FAMILY.semiBold, color: COLORS.pinkDeep }]}>
            {t(lang, 'apptForChild').replace('{name}', a.childName)}
          </Text>
        ) : null}
        {a.clinicOrHospital ? <Text style={styles.eventMeta}>{a.clinicOrHospital}</Text> : null}
        {a.purpose ? <Text style={styles.eventMeta}>{t(lang, 'purposeLabel')}: {a.purpose}</Text> : null}
        <View style={styles.eventActionRow}>
          <TouchableOpacity
            onPress={() => {
              setEditingAppt(a);
              setApptModalOpen(true);
            }}
            accessibilityRole="button"
            style={[styles.inlineBtn, styles.inlineSecondaryBtn]}
          >
            <Text style={styles.inlineBtnTxt}>{t(lang, 'edit')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              setDeleteApptId(a.id);
            }}
            accessibilityRole="button"
            style={[styles.inlineBtn, styles.inlineDangerBtn]}
          >
            <Text style={[styles.inlineBtnTxt, { color: PALETTE.error.dark }]}>{t(lang, 'delete')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    ))
  );

  // 5. Vaccinations
  pushSection(
    'vaccination',
    t(lang, 'legendVaccination'),
    <EventIcon kind="vaccination" size={14} />,
    selVaccines.map((v) => (
      <TouchableOpacity
        key={`vax-${v.id}`}
        activeOpacity={0.8}
        onPress={() => {
          // Open the Children tab on this vaccine's child, not the one selected last
          if (v.childId) {
            setTabSessionValue('child:selectedId', v.childId);
            setTabSessionValue('child:subTab', 'vaccines');
          }
          onCloseDaySubPage?.();
          onNavigateTab('children');
        }}
        accessibilityRole="button"
        style={styles.eventCard}
      >
        <View style={styles.rowBetween}>
          <Text style={[styles.eventTitle, { flex: 1 }]}>{v.vaccineName}</Text>
          <PillBadge
            icon={statusIcon(v.status)}
            label={translateStatusLabel(lang, v.status)}
            tone={
              v.status === 'completed'
                ? 'success'
                : v.status === 'missed'
                  ? 'danger'
                  : v.status === 'due'
                    ? 'warning'
                    : 'teal'
            }
          />
        </View>
        {v.childName ? <OwnerChip owner={childOwner(v.childId, v.childName)} /> : null}
        <Text style={styles.eventMeta}>
          {v.recommendedAgeLabel ? `${v.recommendedAgeLabel} • ` : ''}
          {v.sourceType === 'government' ? t(lang, 'badgeGovNis') : t(lang, 'badgeCustom')}
        </Text>
        <View style={RECORD_DIVIDER} />
      </TouchableOpacity>
    ))
  );

  // 6. Medicines (persisted doses + scheduled future occurrences)
  const medicineItems: React.ReactNode[] = [
    ...selectedDateDoses.map((d) => (
      <View key={`dose-${d.id}`} style={styles.eventCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.eventTime}>{formatTimeWithSlot ? formatTimeWithSlot(d.scheduledTime) : formatTime(d.scheduledTime)}</Text>
          <PillBadge
            icon={statusIcon(d.status)}
            label={translateStatusLabel(lang, d.status)}
            tone={
              d.status === 'taken'
                ? 'success'
                : d.status === 'missed'
                  ? 'danger'
                  : d.status === 'snoozed'
                    ? 'warning'
                    : 'teal'
            }
          />
        </View>
        {doseOwner(lang, d).key !== 'self' ? <OwnerChip owner={doseOwner(lang, d)} /> : null}
        <Text style={styles.eventTitle}>
          {medicineTitle(d.medicineName, d.strength)} • {doseAmountLine(lang, d.quantity, d.form)}
        </Text>
        <View style={RECORD_DIVIDER} />
        <Text style={styles.eventMeta}>
          {translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel)}
        </Text>
        {d.notes ? <Text style={styles.eventMeta}>{d.notes}</Text> : null}
        {selectedDate <= today && (d.status === 'pending' || d.status === 'snoozed') ? (
          <DoseActionGate id={d.id} style={styles.eventActionRow}>
            <TouchableOpacity
              onPress={() => handleDoseAction(d, 'taken')}
              accessibilityRole="button"
              style={[styles.inlineBtn, styles.inlinePrimaryBtn]}
            >
              <IconLabel icon="status_taken" color="#FFFFFF" label={t(lang, 'taken')} textStyle={[styles.inlineBtnTxt, { color: '#FFFFFF' }]} />
            </TouchableOpacity>
            {d.status !== 'snoozed' ? (
              <TouchableOpacity
                onPress={() => setSnoozeTarget(d)}
                accessibilityRole="button"
                style={[styles.inlineBtn, styles.inlineSecondaryBtn]}
              >
                <IconLabel icon="status_snoozed" label={t(lang, 'snooze')} textStyle={styles.inlineBtnTxt} />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={() => setSkipTarget(d)}
              accessibilityRole="button"
              style={[styles.inlineBtn, styles.inlineCancelBtn]}
            >
              <IconLabel icon="status_skipped" color={PALETTE.grey[700]} label={t(lang, 'skip')} textStyle={[styles.inlineBtnTxt, { color: PALETTE.grey[700] }]} />
            </TouchableOpacity>
          </DoseActionGate>
        ) : null}
      </View>
    )),
    ...(selectedDateDoses.length === 0 ? selScheduledFallback : []).map((item, idx) => (
      <TouchableOpacity
        key={`sched-${item.medicine.id}-${item.scheduledTime}-${idx}`}
        activeOpacity={0.8}
        onPress={() => {
          onCloseDaySubPage?.();
          onNavigateTab('medicines');
        }}
        accessibilityRole="button"
        style={styles.eventCard}
      >
        <View style={styles.rowBetween}>
          <Text style={styles.eventTime}>{formatTimeWithSlot ? formatTimeWithSlot(item.scheduledTime) : formatTime(item.scheduledTime)}</Text>
          <PillBadge label={t(lang, 'medicineScheduledLabel')} tone="success" />
        </View>
        {doseOwner(lang, item.medicine).key !== 'self' ? <OwnerChip owner={doseOwner(lang, item.medicine)} /> : null}
        <Text style={styles.eventTitle}>
          {medicineTitle(item.medicine.medicineName, item.medicine.strength)} •{' '}
          {medicineSummaryParts(lang, item.medicine)[0]}
        </Text>
        <View style={RECORD_DIVIDER} />
        <Text style={styles.eventMeta}>
          {translateFoodInstruction(lang, item.medicine.foodInstruction, item.medicine.foodInstructionLabel)}
        </Text>
      </TouchableOpacity>
    )),
  ];
  pushSection(
    'medicine',
    t(lang, 'legendMedicine'),
    <EventIcon kind="medicine" size={14} />,
    medicineItems
  );

  // 7. Milestones
  pushSection(
    'milestone',
    t(lang, 'legendMilestone'),
    <EventIcon kind="milestone" size={14} />,
    selMilestones.map((m, idx) => (
      <TouchableOpacity
        key={`ms-${m.date}-${idx}`}
        activeOpacity={0.8}
        onPress={() => {
          onCloseDaySubPage?.();
          onNavigateTab(m.tab);
        }}
        accessibilityRole="button"
        style={styles.eventCard}
      >
        <PillBadge label={m.badge} tone="slate" />
        <Text style={styles.eventTitle}>{m.title}</Text>
        {m.subtitle ? <Text style={styles.eventMeta}>{m.subtitle}</Text> : null}
        <View style={RECORD_DIVIDER} />
      </TouchableOpacity>
    ))
  );

  // 8. Daily log: sleep, water and baby kicks
  const sleep = Number(selDailyLog?.sleepHours) || 0;
  const water = Number(selDailyLog?.waterGlasses) || 0;
  const kicks = showKicks ? Number(selDailyLog?.kickCount) || 0 : 0;
  pushSection(
    'dailyLog',
    t(lang, 'legendDailyLog'),
    <EventIcon kind="dailyLog" size={14} />,
    selDailyLog && (sleep || water || kicks)
      ? [
          <View key={`dl-${selectedDate}`} style={styles.eventCard}>
            <View style={styles.rowBetween}>
              <PillBadge label={t(lang, 'dailyLogTitle')} tone="teal" />
              <TouchableOpacity onPress={openDailyLog} accessibilityRole="button" style={styles.inlineCompactBtn}>
                <Text style={styles.inlineBtnTxt}>{t(lang, 'edit')}</Text>
              </TouchableOpacity>
            </View>
            <View style={RECORD_DIVIDER} />
            {sleep ? <Text style={styles.eventTitle}>{ai(lang, 'sleepWord')}: {sleep}</Text> : null}
            {water ? <Text style={styles.eventTitle}>{ai(lang, 'waterWord')}: {water}</Text> : null}
            {kicks ? <Text style={styles.eventTitle}>{ai(lang, 'kicksWord')}: {kicks}</Text> : null}
          </View>,
        ]
      : []
  );

  return {
    nodes,
    stickyIndices: stickyIndices.length > 0 ? stickyIndices : undefined,
  };
}
