import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { addDays, getTodayIstDate } from '@shared/dateUtils';
import { t, type Language } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';

/** "Today", "Yesterday" or the date, for a day's group of doses. */
export function doseDayLabel(lang: Language, date: string, formatDate: (iso: string) => string): string {
  const today = getTodayIstDate();
  if (date === today) return t(lang, 'bcToday');
  if (date === addDays(today, -1)) return t(lang, 'optYesterday');
  return formatDate(date);
}

/** Groups rows by their scheduledDate, keeping the order they come in (newest first). */
export function groupDosesByDay<T extends { scheduledDate?: string }>(items: T[]): { date: string; items: T[] }[] {
  const groups: { date: string; items: T[] }[] = [];
  for (const item of items) {
    const date = item.scheduledDate || '';
    const last = groups[groups.length - 1];
    if (last && last.date === date) last.items.push(item);
    else groups.push({ date, items: [item] });
  }
  return groups;
}

/** The date heading over a day's doses (shown once instead of on every card), with how many. */
export function DoseDayHeader({ label, count }: { label: string; count: number }) {
  return (
    <View style={styles.row} accessibilityRole="header">
      <Text style={styles.txt}>{label}</Text>
      <View style={styles.badge}>
        <Text style={styles.badgeTxt}>{count}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  txt: { flex: 1, fontFamily: FONT_FAMILY.extraBold, fontSize: 13, color: COLORS.ink },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    backgroundColor: PALETTE.grey[200],
  },
  badgeTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 11, color: PALETTE.grey[700] },
});
