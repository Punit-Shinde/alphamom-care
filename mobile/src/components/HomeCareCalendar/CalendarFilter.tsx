import React from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DialogHeader, PrimaryButton } from '../CommonUI';
import { useFields } from '../../stores/useFields';
import { t } from '../../i18n/translations';
import { COLORS } from '../../theme';
import type { HomeCalendarController } from './hooks/useHomeCareCalendar';
import { styles } from './styles';
import { legendItems } from './legendItems';

export function CalendarFilter({ cal, month = false }: { cal: HomeCalendarController; month?: boolean }) {
  const {
    lang, selectedDate, formatDate, activeFilters, hasActiveFilter, clearFilters, legendKeys,
    selectedDayCategoryCounts, selectedDayTotalAll, setActiveFilters, toggleLegendFilter,
  } = cal;
  const [{ filterMenuOpen }, { filterMenuOpen: setFilterMenuOpen }] = useFields(() => ({ filterMenuOpen: false }));
  // All nine filter rows (about 50 px each) fit on a phone; a short screen scrolls the rest
  const { height: windowHeight } = useWindowDimensions();
  const filterListMaxHeight = Math.min(520, windowHeight * 0.58);
  // Her phase's legend chips only (getVisibleCalendarLegend)
  const filterLegendItems = legendItems(lang, legendKeys);

  const activeFilterSummary = !hasActiveFilter
    ? t(lang, 'filterAllOption')
    : activeFilters.length === 1
      ? filterLegendItems.find((i) => i.key === activeFilters[0])?.label || t(lang, 'calFilterLabel')
      : `${activeFilters.length} ${t(lang, 'filteredByLabel')}`;

  return (
    <>
      <TouchableOpacity
        onPress={() => setFilterMenuOpen(true)}
        accessibilityRole="button"
        accessibilityState={{ expanded: filterMenuOpen }}
        accessibilityValue={{ text: activeFilterSummary }}
        accessibilityLabel={t(lang, 'calFilterLabel')}
        style={[styles.filterDropdownBtn, month && styles.monthFilter, hasActiveFilter && styles.filterDropdownBtnActive]}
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
              <DialogHeader title={t(lang, 'calFilterLabel')} subtitle={month ? t(lang, 'calendarFilterSub') : formatDate(selectedDate)} />
            </View>
            <ScrollView style={{ maxHeight: filterListMaxHeight }}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ selected: !hasActiveFilter }}
                activeOpacity={0.78}
                onPress={() => {
                  clearFilters();
                  if (!month) setFilterMenuOpen(false);
                }}
                style={[styles.filterOptionRow, !hasActiveFilter && styles.filterOptionRowActive]}
              >
                <Ionicons name="apps-outline" size={16} color={COLORS.deepTeal} />
                <Text style={[styles.filterOptionTxt, !hasActiveFilter && styles.filterOptionTxtActive]}>
                  {t(lang, 'filterAllOption')}
                </Text>
                {!month && (<View style={styles.filterOptionBadge}>
                  <Text style={styles.filterOptionBadgeTxt}>{selectedDayTotalAll}</Text>
                </View>)}
                {!hasActiveFilter ? <Ionicons name="checkmark" size={16} color={COLORS.deepTeal} /> : null}
              </TouchableOpacity>
              {filterLegendItems.map((item) => {
                const isSelected = activeFilters.includes(item.key);
                return (
                  <TouchableOpacity
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    activeOpacity={0.78}
                    onPress={() => {
                      if (month) return toggleLegendFilter(item.key);
                      setActiveFilters([item.key]);
                      setFilterMenuOpen(false);
                    }}
                    style={[styles.filterOptionRow, isSelected && styles.filterOptionRowActive]}
                  >
                    {item.indicator}
                    <Text style={[styles.filterOptionTxt, isSelected && styles.filterOptionTxtActive]}>
                      {item.label}
                    </Text>
                    {!month && (<View style={styles.filterOptionBadge}>
                      <Text style={styles.filterOptionBadgeTxt}>
                        {selectedDayCategoryCounts[item.key]}
                      </Text>
                    </View>)}
                    {isSelected ? <Ionicons name="checkmark" size={16} color={COLORS.deepTeal} /> : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <PrimaryButton
              label={t(lang, 'close')}
              tone="cancel"
              onPress={() => setFilterMenuOpen(false)}
              style={{ marginTop: 8 }}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}
