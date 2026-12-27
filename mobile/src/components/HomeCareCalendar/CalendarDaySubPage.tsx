import { useFields, field } from '../../stores/useFields';
import React, { useEffect, useRef } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, EmptyState, ILLUSTRATIONS, PrimaryButton, SubPageHeader } from '../CommonUI';
import { t } from '../../i18n/translations';
import { COLORS } from '../../theme';
import type { HomeCalendarController } from './hooks/useHomeCareCalendar';
import { styles } from './styles';
import { type LegendFilterKey } from './utils';
import { CalendarFilter } from './CalendarFilter';

/**
 * Full sub-page listing all calendar items on `cal.selectedDate`, grouped by legend
 * with sticky section headings, Back navigation, and Breadcrumbs.
 */
export function CalendarDaySubPage({
  cal,
  onBack,
}: {
  cal: HomeCalendarController;
  onBack: () => void;
}) {
  const {
    lang,
    today,
    formatDate,
    selectedDate,
    stepSelectedDay,
    jumpToToday,
    activeFilters,
    hasActiveFilter,
    clearFilters,
    selectedDateEventCount,
    selectedDayTotalAll,
    getDaySubPageContent,
    openLog,
  } = cal;

  const [{ expandedLegend }, { expandedLegend: setExpandedLegend }] = useFields(() => ({
    expandedLegend: field<LegendFilterKey | null>(activeFilters.length === 1 ? activeFilters[0] : null),
  }));
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // Only a new day or a changed filter resets the open section. activeFilters is a new array on
  // every render, so keyed on its contents: a dose marked here must not close the Medicine list.
  const filterKey = activeFilters.join(',');
  useEffect(() => {
    const keys = filterKey ? (filterKey.split(',') as LegendFilterKey[]) : [];
    setExpandedLegend(keys.length === 1 ? keys[0] : null);
  }, [selectedDate, filterKey, setExpandedLegend]);

  const handleToggleLegend = (key: LegendFilterKey) => {
    setExpandedLegend((prev) => (prev === key ? null : key));
  };
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [expandedLegend]);

  const weekdayLabel = (() => {
    try {
      const [y, m, d] = selectedDate.split('-').map(Number);
      const loc = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-US';
      return new Intl.DateTimeFormat(loc, { weekday: 'long' }).format(new Date(y, m - 1, d));
    } catch {
      return '';
    }
  })();

  const dayContent = getDaySubPageContent(expandedLegend, handleToggleLegend);

  return (
    <View style={styles.subPageWrap}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: t(lang, 'tab_home'), onPress: onBack },
          { label: t(lang, 'careCalendarTitle'), onPress: onBack },
          { label: formatDate(selectedDate) },
        ]}
        belowHeader={
          <View style={styles.subPageDayBar}>
            <View style={styles.dayStepperGroup}>
              <TouchableOpacity
                onPress={() => stepSelectedDay(-1)}
                style={styles.subPageNavBtn}
                accessibilityRole="button"
                accessibilityLabel={t(lang, 'a11yPrevDay')}
              >
                <Ionicons name="chevron-back" size={16} color={COLORS.deepTeal} />
              </TouchableOpacity>
              <Text style={styles.subPageDayTxt} numberOfLines={1}>
                {selectedDate === today
                  ? `${t(lang, 'todayBtn')}${weekdayLabel ? ` • ${weekdayLabel}` : ''}`
                  : weekdayLabel || formatDate(selectedDate)}
              </Text>
              <TouchableOpacity
                onPress={() => stepSelectedDay(1)}
                style={styles.subPageNavBtn}
                accessibilityRole="button"
                accessibilityLabel={t(lang, 'a11yNextDay')}
              >
                <Ionicons name="chevron-forward" size={16} color={COLORS.deepTeal} />
              </TouchableOpacity>
            </View>

            <View style={styles.subPageRightCluster}>
              {selectedDate !== today ? (
                <TouchableOpacity
                  onPress={jumpToToday}
                  accessibilityRole="button"
                  style={styles.jumpTodayBtn}
                >
                  <Text style={styles.jumpTodayTxt}>{t(lang, 'todayBtn')}</Text>
                </TouchableOpacity>
              ) : null}
              <CalendarFilter cal={cal} />
            </View>
          </View>
        }
      />

      {selectedDateEventCount === 0 ? (
        <View style={styles.subPageEmptyWrap}>
          <Card style={styles.subPageEmptyCard}>
            <EmptyState imageSource={ILLUSTRATIONS.careCalendar} title={formatDate(selectedDate)} description={t(lang, 'noEventsOnDate')} compact />
            {hasActiveFilter && (selectedDayTotalAll > 0 || !cal.canLog) ? (
              <PrimaryButton
                label={t(lang, 'showAllLabel')}
                tone="outline"
                onPress={clearFilters}
                style={{ marginTop: 10 }}
              />
            ) : (
              <PrimaryButton
                label={t(lang, 'logDateBtn')}
                tone="outline"
                onPress={openLog}
                style={{ marginTop: 10 }}
              />
            )}
          </Card>
        </View>
      ) : (
        <ScrollView
          ref={scrollRef}
          key={selectedDate}
          style={{ flex: 1 }}
          contentContainerStyle={styles.subPageScrollContent}
          showsVerticalScrollIndicator={false}
          stickyHeaderIndices={dayContent.stickyIndices}
        >
          {dayContent.nodes}
        </ScrollView>
      )}

    </View>
  );
}
