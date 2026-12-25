import { useFields } from '../../stores/useFields';
import { useEffect, useMemo } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { t, useLanguage } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../../theme';
import { DialogHeader, PrimaryButton } from '../CommonUI';
import { getLocalizedMonthName, parseIsoDate, toIsoDate } from './helpers';

/**
 * Reusable Calendar modal allowing month navigation, quick year selection,
 * and single-tap date selection returning canonical YYYY-MM-DD strings.
 */
export function CalendarPickerModal({
  visible,
  value,
  initialFocusDate,
  minDate,
  maxDate,
  yearsBack = 25,
  title,
  optional,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value?: string;
  initialFocusDate?: string;
  minDate?: string;
  /** Last date that can be picked (e.g. today for a date of birth) */
  maxDate?: string;
  /** How many years back the year grid reaches (default 25; a date of birth needs more) */
  yearsBack?: number;
  title?: string;
  optional?: boolean;
  onSelect: (isoDate: string) => void;
  onClose: () => void;
}) {
  const lang = useLanguage();
  const focusIso = value && (!minDate || value >= minDate) ? value : initialFocusDate || minDate;
  const initial = useMemo(() => parseIsoDate(focusIso), [focusIso]);
  const [{ viewYear, viewMonth, showYearGrid }, { viewYear: setViewYear, viewMonth: setViewMonth, showYearGrid: setShowYearGrid }] = useFields(() => ({ viewYear: initial.year, viewMonth: initial.month, showYearGrid: false }));

  useEffect(() => {
    if (visible) {
      const target = value && (!minDate || value >= minDate) ? value : initialFocusDate || minDate;
      const parsed = parseIsoDate(target);
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
      setShowYearGrid(false);
    }
  }, [visible, value, initialFocusDate, minDate, setViewYear, setViewMonth, setShowYearGrid]);

  const now = new Date();
  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());

  const firstDay = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
  const cells: Array<{ day: number | null; iso: string | null }> = [];
  for (let i = 0; i < firstDay; i++) cells.push({ day: null, iso: null });
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, iso: toIsoDate(viewYear, viewMonth, d) });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ day: null, iso: null });
  }
  const weekRows: Array<Array<{ day: number | null; iso: string | null }>> = [];
  for (let i = 0; i < cells.length; i += 7) {
    weekRows.push(cells.slice(i, i + 7));
  }

  const currentYear = new Date().getFullYear();
  const years = useMemo(() => {
    const list: number[] = [];
    const top = maxDate ? Number(maxDate.slice(0, 4)) : currentYear + 5;
    for (let y = top; y >= currentYear - yearsBack; y--) list.push(y);
    return list;
  }, [currentYear, maxDate, yearsBack]);

  const shiftMonth = (delta: number) => {
    const next = viewMonth + delta;
    if (next < 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else if (next > 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth(next);
    }
  };

  return (
    <Modal visible={visible} animationType="none" transparent statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <DialogHeader title={title || t(lang, 'pickDateTitle')} subtitle={t(lang, 'selectOptionSub')} />
          </View>

          <View style={styles.calTopBar}>
            <TouchableOpacity onPress={() => shiftMonth(-1)} style={styles.navCircle}>
              <Ionicons name="chevron-back" size={18} color={COLORS.deepTeal} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setShowYearGrid((s) => !s)}
              style={styles.monthYearBtn}
            >
              <Text style={styles.monthYearText}>
                {getLocalizedMonthName(viewMonth, viewYear, lang)} {viewYear}
              </Text>
              <Ionicons name={showYearGrid ? 'chevron-up' : 'chevron-down'} size={15} color={COLORS.deepTeal} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => shiftMonth(1)} style={styles.navCircle}>
              <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
            </TouchableOpacity>
          </View>

          {showYearGrid ? (
            <ScrollView style={{ maxHeight: 240 }} showsVerticalScrollIndicator={false}>
              <View style={styles.yearGrid}>
                {years.map((yr) => (
                  <TouchableOpacity
                    key={yr}
                    onPress={() => {
                      setViewYear(yr);
                      setShowYearGrid(false);
                    }}
                    style={[styles.yearCell, yr === viewYear && styles.yearCellActive]}
                  >
                    <Text style={[styles.yearTxt, yr === viewYear && styles.yearTxtActive]}>
                      {yr}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          ) : (
            <>
              <View style={styles.weekRow}>
                {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
                  <Text key={idx} style={styles.weekCell}>{t(lang, `wd_${idx}` as any)}</Text>
                ))}
              </View>
              <View style={styles.dayGrid}>
                {weekRows.map((row, rIdx) => (
                  <View key={`row-${rIdx}`} style={styles.dayWeekRow}>
                    {row.map((cell, cIdx) => {
                      if (!cell.day || !cell.iso) {
                        return <View key={`e-${rIdx}-${cIdx}`} style={styles.dayCellSlot} />;
                      }
                      const selected = cell.iso === value;
                      const isToday = cell.iso === todayIso;
                      const isAnchor = Boolean(initialFocusDate && cell.iso === initialFocusDate && !selected);
                      const disabled = Boolean((minDate && cell.iso < minDate) || (maxDate && cell.iso > maxDate));
                      return (
                        <TouchableOpacity
                          key={cell.iso}
                          disabled={disabled}
                          onPress={() => {
                            onSelect(cell.iso!);
                            onClose();
                          }}
                          style={[styles.dayCellSlot, disabled && { opacity: 0.35 }]}
                        >
                          <View
                            style={[
                              styles.dayBadge,
                              isAnchor && { backgroundColor: COLORS.softAqua },
                              isToday && !selected && styles.dayCellToday,
                              selected && styles.dayCellSelected,
                            ]}
                          >
                            <Text
                              style={[
                                styles.dayTxt,
                                (isToday || isAnchor) && !selected && { color: COLORS.deepTeal, fontFamily: FONT_FAMILY.bold },
                                selected && styles.dayTxtSelected,
                              ]}
                            >
                              {cell.day}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}
              </View>
            </>
          )}

          <View style={styles.modalActions}>
            {(!minDate || todayIso >= minDate) && (!maxDate || todayIso <= maxDate) ? (
              <TouchableOpacity
                onPress={() => {
                  onSelect(todayIso);
                  onClose();
                }}
                style={styles.quickBtn}
              >
                <Text style={styles.quickBtnTxt}>{t(lang, 'todayBtn')}</Text>
              </TouchableOpacity>
            ) : null}
            {optional ? (
              <TouchableOpacity
                onPress={() => {
                  onSelect('');
                  onClose();
                }}
                style={[styles.quickBtn, { backgroundColor: COLORS.cream }]}
              >
                <Text style={[styles.quickBtnTxt, { color: COLORS.inkMuted }]}>{t(lang, 'clearBtn')}</Text>
              </TouchableOpacity>
            ) : null}
            <View style={{ flex: 1 }} />
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(20,26,33,0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    ...SHADOWS.dialog,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  calTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  navCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.softAqua,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthYearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  monthYearText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  yearGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 6,
    justifyContent: 'center',
  },
  yearCell: {
    width: '29%',
    paddingVertical: 10,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.cream,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  yearCellActive: {
    backgroundColor: COLORS.deepTeal,
    borderColor: COLORS.deepTeal,
  },
  yearTxt: { fontSize: 14, fontWeight: '700', color: COLORS.ink },
  yearTxtActive: { color: '#FFFFFF' },
  weekRow: { flexDirection: 'row', marginBottom: 4 },
  weekCell: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  dayGrid: { gap: 4 },
  dayWeekRow: { flexDirection: 'row', alignItems: 'center' },
  dayCellSlot: {
    flex: 1,
    height: 42,
    borderRadius: RADII.sm,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBadge: {
    width: 36,
    height: 36,
    borderRadius: RADII.sm,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCellToday: {
    borderWidth: 1.5,
    borderColor: COLORS.deepTeal,
  },
  dayCellSelected: {
    backgroundColor: COLORS.deepTeal,
  },
  dayTxt: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13.5,
    lineHeight: 18,
    color: COLORS.ink,
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  dayTxtSelected: {
    color: '#FFFFFF',
    fontFamily: FONT_FAMILY.bold,
  },
  modalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    paddingTop: 6,
  },
  quickBtn: {
    backgroundColor: COLORS.softAqua,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.sm,
  },
  quickBtnTxt: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.deepTeal,
  },
});
