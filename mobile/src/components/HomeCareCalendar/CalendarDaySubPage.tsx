import { useFields, field } from '../../stores/useFields';
import React, { useEffect, useRef } from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, DialogHeader, EmptyState, ILLUSTRATIONS, PrimaryButton, SubPageHeader } from '../CommonUI';
import { t } from '../../i18n/translations';
import { COLORS } from '../../theme';
import type { HomeCalendarController } from './hooks/useHomeCareCalendar';
import { styles } from './styles';
import { type LegendFilterKey } from './utils';
import { legendItems } from './legendItems';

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
    setActiveFilters,
    hasActiveFilter,
    clearFilters,
    selectedDateEventCount,
    selectedDayCategoryCounts,
    selectedDayTotalAll,
    getDaySubPageContent,
    setLogMenuOpen,
    legendKeys,
  } = cal;

  const [{ expandedLegend, filterMenuOpen }, { expandedLegend: setExpandedLegend, filterMenuOpen: setFilterMenuOpen }] = useFields(() => ({
    expandedLegend: field<LegendFilterKey | null>(activeFilters.length === 1 ? activeFilters[0] : null),
    filterMenuOpen: false,
  }));
  // All nine filter rows (about 50 px each) fit on a phone; a short screen scrolls the rest
  const { height: windowHeight } = useWindowDimensions();
  const filterListMaxHeight = Math.max(240, Math.min(520, windowHeight - 220));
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

  // Her phase's legend chips only (getVisibleCalendarLegend)
  const filterLegendItems = legendItems(lang, legendKeys);

  const activeFilterSummary = !hasActiveFilter
    ? t(lang, 'filterAllOption')
    : activeFilters.length === 1
      ? filterLegendItems.find((i) => i.key === activeFilters[0])?.label || t(lang, 'calFilterLabel')
      : `${activeFilters.length} ${t(lang, 'filteredByLabel')}`;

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
              <TouchableOpacity
                onPress={() => setFilterMenuOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={t(lang, 'calFilterLabel')}
                style={[styles.filterDropdownBtn, hasActiveFilter && styles.filterDropdownBtnActive]}
              >
                <Ionicons
                  name="funnel-outline"
                  size={13}
                  color={hasActiveFilter ? '#FFFFFF' : COLORS.deepTeal}
                />
                <Text
                  style={[styles.filterDropdownTxt, hasActiveFilter && styles.filterDropdownTxtActive]}
                  numberOfLines={1}
                >
                  {activeFilterSummary}
                </Text>
                <Ionicons
                  name="chevron-down"
                  size={13}
                  color={hasActiveFilter ? '#FFFFFF' : COLORS.deepTeal}
                />
              </TouchableOpacity>
            </View>
          </View>
        }
      />

      {selectedDateEventCount === 0 ? (
        <View style={styles.subPageEmptyWrap}>
          <Card style={styles.subPageEmptyCard}>
            <EmptyState imageSource={ILLUSTRATIONS.careCalendar} title={t(lang, 'noEventsOnDate')} compact />
            {hasActiveFilter && selectedDayTotalAll > 0 ? (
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
                onPress={() => setLogMenuOpen(true)}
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

      {/* Legend Filter Dropdown Modal */}
      <Modal
        visible={filterMenuOpen}
        animationType="none"
        transparent
        statusBarTranslucent
        onRequestClose={() => setFilterMenuOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setFilterMenuOpen(false)}
          style={styles.filterOverlay}
        >
          <View style={styles.filterModalCard} onStartShouldSetResponder={() => true}>
            <View style={styles.filterModalHeader}>
              <DialogHeader title={t(lang, 'calFilterLabel')} subtitle={formatDate(selectedDate)} />
            </View>
            <ScrollView style={{ maxHeight: filterListMaxHeight }}>
              <TouchableOpacity
                activeOpacity={0.78}
                onPress={() => {
                  clearFilters();
                  setFilterMenuOpen(false);
                }}
                style={[styles.filterOptionRow, !hasActiveFilter && styles.filterOptionRowActive]}
              >
                <Ionicons name="apps-outline" size={16} color={COLORS.deepTeal} />
                <Text style={[styles.filterOptionTxt, !hasActiveFilter && styles.filterOptionTxtActive]}>
                  {t(lang, 'filterAllOption')}
                </Text>
                <View style={styles.filterOptionBadge}>
                  <Text style={styles.filterOptionBadgeTxt}>{selectedDayTotalAll}</Text>
                </View>
                {!hasActiveFilter ? <Ionicons name="checkmark" size={16} color={COLORS.deepTeal} /> : null}
              </TouchableOpacity>
              {filterLegendItems.map((item) => {
                const isSelected = activeFilters.includes(item.key);
                return (
                  <TouchableOpacity
                    key={item.key}
                    activeOpacity={0.78}
                    onPress={() => {
                      setActiveFilters([item.key]);
                      setFilterMenuOpen(false);
                    }}
                    style={[styles.filterOptionRow, isSelected && styles.filterOptionRowActive]}
                  >
                    {item.indicator}
                    <Text style={[styles.filterOptionTxt, isSelected && styles.filterOptionTxtActive]}>
                      {item.label}
                    </Text>
                    <View style={styles.filterOptionBadge}>
                      <Text style={styles.filterOptionBadgeTxt}>
                        {selectedDayCategoryCounts[item.key]}
                      </Text>
                    </View>
                    {isSelected ? <Ionicons name="checkmark" size={16} color={COLORS.deepTeal} /> : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}
