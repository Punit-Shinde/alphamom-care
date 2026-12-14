import React from 'react';
import { ScrollView, Text, TouchableOpacity } from 'react-native';
import { t, type Language } from '../../../i18n/translations';
import { styles } from '../styles';
import type { VaccineStatusFilter } from '../utils';

export function StatusFilterChips({
  lang,
  statusFilter,
  setStatusFilter,
}: {
  lang: Language;
  statusFilter: VaccineStatusFilter;
  setStatusFilter: (next: VaccineStatusFilter) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChipRow}>
      {(
        [
          { value: 'all', label: t(lang, 'status_all') },
          { value: 'due', label: t(lang, 'status_due') },
          { value: 'missed', label: t(lang, 'status_missed') },
          { value: 'upcoming', label: t(lang, 'status_upcoming') },
          { value: 'completed', label: t(lang, 'status_completed') },
          { value: 'catchup', label: t(lang, 'status_catchup') },
        ] as const
      ).map((f) => {
        const active = statusFilter === f.value;
        return (
          <TouchableOpacity
            key={f.value}
            onPress={() => setStatusFilter(f.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.filterChip, active && styles.filterChipActive]}
          >
            <Text style={[styles.filterChipTxt, active && styles.filterChipTxtActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}
