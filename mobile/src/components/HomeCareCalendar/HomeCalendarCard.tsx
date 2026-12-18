import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, InfoNotice, PrimaryButton, SectionTitle } from '../CommonUI';
import { t } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE } from '../../theme';
import type { HomeCalendarController } from './hooks/useHomeCareCalendar';
import { styles } from './styles';
import { CALENDAR_COLORS, type LegendFilterKey } from './utils';

export function HomeCalendarCard({
  cal,
  onOpenDaySubPage,
}: {
  cal: HomeCalendarController;
  onOpenDaySubPage: () => void;
}) {
  const {
    lang,
    today,
    formatDate,
    headerYear,
    weekRows,
    monthLabel,
    stepBackward,
    stepForward,
    jumpToToday,
    isCurrentMonthAndDay,
    selectedDate,
    setSelectedDate,
    msg,
    activeFilters,
    setActiveFilters,
    hasActiveFilter,
    toggleLegendFilter,
    clearFilters,
    skipTarget,
    setSkipTarget,
    snoozeTarget,
    setSnoozeTarget,
    handleDoseAction,
    showPeriod,
    showOvulation,
    showFertile,
    showAppointment,
    showVaccination,
    showMedicine,
    showMilestone,
    showDailyLog,
    dailyLogByDate,
    cycleOverlay,
    apptByDate,
    vaxByDate,
    visibleMedicineMap,
    milestonesByDate,
    selectedDateEventCount,
    setLogMenuOpen,
  } = cal;

  const renderLegendOption = (
    key: LegendFilterKey,
    label: string,
    indicator: React.ReactNode
  ) => {
    const isSelected = activeFilters.includes(key);
    const isDimmed = hasActiveFilter && !isSelected;
    return (
      <TouchableOpacity
        key={key}
        activeOpacity={0.7}
        onPress={() => toggleLegendFilter(key)}
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        style={[
          styles.legendItem,
          isSelected && styles.legendItemSelected,
          isDimmed && styles.legendItemDimmed,
        ]}
      >
        {indicator}
        <Text style={[styles.legendTxt, isSelected && styles.legendTxtSelected]}>
          {label}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <Card style={styles.calendarCard}>
      {/* Header */}
      <SectionTitle
        title={t(lang, 'careCalendarTitle')}
        subtitle={t(lang, 'calCardShortSub')}
        right={
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={onOpenDaySubPage}
            accessibilityRole="button"
            style={styles.headerDatePill}
          >
            <Text style={styles.headerDateTxt}>
              {selectedDate === today ? t(lang, 'todayBtn') : formatDate(selectedDate)}
            </Text>
            {selectedDateEventCount > 0 ? (
              <View style={styles.headerCountBadge}>
                <Text style={styles.headerCountTxt}>{selectedDateEventCount}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        }
      />

      {/* Month & Navigation Bar */}
      <View style={styles.monthBar}>
        <TouchableOpacity
          onPress={stepBackward}
          accessibilityRole="button"
          accessibilityLabel={t(lang, 'a11yPrevMonth')}
          style={styles.calNavBtn}
        >
          <Ionicons name="chevron-back" size={18} color={COLORS.deepTeal} />
        </TouchableOpacity>
        <View style={styles.monthTitleWrap}>
          <Text style={styles.monthHeader}>
            {monthLabel} {headerYear}
          </Text>
          {!isCurrentMonthAndDay ? (
            <TouchableOpacity onPress={jumpToToday} accessibilityRole="button" style={styles.todayChip}>
              <Text style={styles.todayChipTxt}>{t(lang, 'todayBtn')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <TouchableOpacity
          onPress={stepForward}
          accessibilityRole="button"
          accessibilityLabel={t(lang, 'a11yNextMonth')}
          style={styles.calNavBtn}
        >
          <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
        </TouchableOpacity>
      </View>

      {msg ? <InfoNotice text={msg} tone="success" /> : null}

      <View style={styles.calHeaderRow}>
        {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
          <Text key={idx} style={styles.calHeaderCell}>{t(lang, `wd_${idx}` as any)}</Text>
        ))}
      </View>

      <View style={styles.calWeeksWrap}>
        {weekRows.map((row, rIdx) => (
          <View key={`w-${rIdx}`} style={styles.calWeekRow}>
            {row.map((cell, cIdx) => {
              if (!cell.day || !cell.dateStr) {
                return <View key={`e-${rIdx}-${cIdx}`} style={styles.calCellSlot} />;
              }
              const ds = cell.dateStr;
              const isSelected = ds === selectedDate;
              const isToday = ds === today;
              const period = showPeriod && cycleOverlay.isPeriodDay(ds);
              const ovulation = showOvulation && cycleOverlay.isOvulationDay(ds);
              const fertile = showFertile && cycleOverlay.isFertileDay(ds);
              const hasAppt = showAppointment && apptByDate.has(ds);
              const hasVax = showVaccination && vaxByDate.has(ds);
              const hasMed = showMedicine && visibleMedicineMap.has(ds);
              const hasMilestone = showMilestone && milestonesByDate.has(ds);
              const hasDailyLog = showDailyLog && dailyLogByDate.has(ds);

              return (
                <TouchableOpacity
                  key={ds}
                  activeOpacity={0.7}
                  onPress={() => {
                    setSelectedDate(ds);
                    onOpenDaySubPage();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={formatDate(ds)}
                  accessibilityState={{ selected: isSelected }}
                  style={styles.calCellSlot}
                >
                  <View
                    style={[
                      styles.calDayCircle,
                      fertile && { backgroundColor: CALENDAR_COLORS.fertileBg },
                      period && { backgroundColor: CALENDAR_COLORS.periodBg },
                      ovulation && { backgroundColor: CALENDAR_COLORS.ovulationBg },
                      isToday && !isSelected && (ovulation ? styles.todayRingDark : styles.todayRing),
                      isSelected && (ovulation ? styles.selectedRingDark : styles.selectedRing),
                    ]}
                  >
                    <Text
                      style={[
                        styles.calDayTxt,
                        ovulation && { color: CALENDAR_COLORS.ovulationText, fontFamily: FONT_FAMILY.extraBold },
                        period && !ovulation && { color: CALENDAR_COLORS.periodText, fontFamily: FONT_FAMILY.extraBold },
                        fertile && !period && !ovulation && { color: CALENDAR_COLORS.fertileText, fontFamily: FONT_FAMILY.bold },
                        isSelected && !ovulation && !period && !fertile && { color: COLORS.deepTeal, fontFamily: FONT_FAMILY.extraBold },
                      ]}
                    >
                      {cell.day}
                    </Text>
                  </View>
                  <View style={styles.dotsRow}>
                    {hasAppt ? <View style={[styles.eventDot, { backgroundColor: CALENDAR_COLORS.appointmentDot }]} /> : null}
                    {hasVax ? <View style={[styles.eventDot, { backgroundColor: CALENDAR_COLORS.vaccinationDot }]} /> : null}
                    {hasMed ? <View style={[styles.eventDot, { backgroundColor: CALENDAR_COLORS.medicineDot }]} /> : null}
                    {hasMilestone ? <View style={[styles.eventDot, { backgroundColor: CALENDAR_COLORS.milestoneDot }]} /> : null}
                    {hasDailyLog ? <View style={[styles.eventDot, { backgroundColor: CALENDAR_COLORS.dailyLogDot }]} /> : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      {/* Always-visible Interactive Calendar Legend (tap to filter calendar) */}
      <View style={styles.legendWrapper}>
        {/* "All" on its own row, centred; the eight filters below, four a side */}
        <View style={styles.legendAllRow}>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={clearFilters}
            accessibilityRole="button"
            accessibilityState={{ selected: !hasActiveFilter }}
            style={[
              styles.legendItem,
              !hasActiveFilter ? styles.legendItemSelected : styles.legendItemDimmed,
            ]}
          >
            <Ionicons
              name={!hasActiveFilter ? 'checkmark-circle' : 'apps-outline'}
              size={13}
              color={!hasActiveFilter ? COLORS.deepTeal : PALETTE.grey[600]}
              style={{ flexShrink: 0 }}
            />
            <Text style={[styles.legendTxt, !hasActiveFilter && styles.legendTxtSelected]}>
              {t(lang, 'filterAll')}
            </Text>
          </TouchableOpacity>
        </View>
        <View style={styles.legendContainer}>
          <View style={styles.legendColLeft}>
            {renderLegendOption(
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
              />
            )}
            {renderLegendOption(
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
              />
            )}
            {renderLegendOption(
              'ovulation',
              t(lang, 'legendOvulationEst'),
              <View style={[styles.legendSwatch, { backgroundColor: CALENDAR_COLORS.ovulationBg }]} />
            )}
            {renderLegendOption(
              'appointment',
              t(lang, 'legendAppointment'),
              <View style={[styles.legendDot, { backgroundColor: CALENDAR_COLORS.appointmentDot }]} />
            )}
          </View>

          <View style={styles.legendColRight}>
            {renderLegendOption(
              'vaccination',
              t(lang, 'legendVaccination'),
              <View style={[styles.legendDot, { backgroundColor: CALENDAR_COLORS.vaccinationDot }]} />
            )}
            {renderLegendOption(
              'medicine',
              t(lang, 'legendMedicine'),
              <View style={[styles.legendDot, { backgroundColor: CALENDAR_COLORS.medicineDot }]} />
            )}
            {renderLegendOption(
              'milestone',
              t(lang, 'legendMilestone'),
              <View style={[styles.legendDot, { backgroundColor: CALENDAR_COLORS.milestoneDot }]} />
            )}
            {renderLegendOption(
              'dailyLog',
              t(lang, 'legendDailyLog'),
              <View style={[styles.legendDot, { backgroundColor: CALENDAR_COLORS.dailyLogDot }]} />
            )}
          </View>
        </View>
      </View>

      {/* Full-width Log Action Button */}
      <View style={styles.selectedBar}>
        <PrimaryButton
          label={t(lang, 'logDateBtn')}
          onPress={() => setLogMenuOpen(true)}
        />
      </View>
    </Card>
  );
}
