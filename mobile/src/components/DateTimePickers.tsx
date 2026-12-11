import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { t, useLanguage } from '../i18n/translations';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../theme';
import { DialogHeader, OutlinedPickerField, PrimaryButton } from './CommonUI';
import { getDetailedTimeTag } from '../utils/listOrder';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function getLocalizedMonthName(month0: number, year: number, lang: 'en' | 'hi' | 'mr'): string {
  try {
    const loc = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-US';
    return new Intl.DateTimeFormat(loc, { month: 'long' }).format(new Date(year, month0, 1));
  } catch {
    return MONTH_NAMES[month0] || '';
  }
}

function parseIsoDate(iso?: string): { year: number; month: number; day: number } {
  if (iso && /^(\d{4})-(\d{2})-(\d{2})$/.test(iso.trim())) {
    const [y, m, d] = iso.trim().split('-').map(Number);
    if (y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { year: y, month: m - 1, day: d };
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
}

function toIsoDate(year: number, month0: number, day: number): string {
  return `${year}-${String(month0 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseTime24(hhmm?: string): { hour24: number; minute: number } {
  if (hhmm && /^(\d{1,2}):(\d{2})$/.test(hhmm.trim())) {
    const [h, m] = hhmm.trim().split(':').map(Number);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return { hour24: h, minute: m };
    }
  }
  return { hour24: 9, minute: 0 };
}

/**
 * Reusable Calendar modal allowing month navigation, quick year selection,
 * and single-tap date selection returning canonical YYYY-MM-DD strings.
 */
export function CalendarPickerModal({
  visible,
  value,
  initialFocusDate,
  minDate,
  title,
  optional,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value?: string;
  initialFocusDate?: string;
  minDate?: string;
  title?: string;
  optional?: boolean;
  onSelect: (isoDate: string) => void;
  onClose: () => void;
}) {
  const lang = useLanguage();
  const focusIso = value && (!minDate || value >= minDate) ? value : initialFocusDate || minDate;
  const initial = useMemo(() => parseIsoDate(focusIso), [focusIso]);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);
  const [showYearGrid, setShowYearGrid] = useState(false);

  useEffect(() => {
    if (visible) {
      const target = value && (!minDate || value >= minDate) ? value : initialFocusDate || minDate;
      const parsed = parseIsoDate(target);
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
      setShowYearGrid(false);
    }
  }, [visible, value, initialFocusDate, minDate]);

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
    for (let y = currentYear + 5; y >= currentYear - 25; y--) list.push(y);
    return list;
  }, [currentYear]);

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
            <DialogHeader title={title || 'Select Date'} subtitle={t(lang, 'selectOptionSub')} />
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
                      const disabled = Boolean(minDate && cell.iso < minDate);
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
            {!minDate || todayIso >= minDate ? (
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

/**
 * Form field for selecting a date via a Calendar modal while displaying dates
 * in the user's preferred Account Setting format (DD-MM-YYYY by default).
 */
export function DatePickerField({
  label,
  value,
  onChange,
  initialFocusDate,
  minDate,
  optional,
  error,
  style,
}: {
  label: string;
  value: string;
  onChange: (isoDate: string) => void;
  initialFocusDate?: string;
  minDate?: string;
  placeholder?: string;
  optional?: boolean;
  error?: string;
  style?: ViewStyle;
}) {
  const { formatDate } = useDateTimePrefs();
  const [open, setOpen] = useState(false);

  const display = value ? formatDate(value) : '';

  return (
    <>
      <OutlinedPickerField
        label={label}
        value={display}
        icon="calendar-outline"
        error={error}
        onPress={() => setOpen(true)}
        onClear={optional && value ? () => onChange('') : undefined}
        style={style}
      />

      <CalendarPickerModal
        visible={open}
        value={value}
        initialFocusDate={initialFocusDate}
        minDate={minDate}
        title={label}
        optional={optional}
        onSelect={onChange}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const DIAL_SIZE = 228;
const DIAL_CENTER = DIAL_SIZE / 2;
const OUTER_RADIUS = 88;
const INNER_RADIUS = 56;

/**
 * Reusable interactive analog Clock modal allowing users to pick hours and minutes
 * in either 12-hour AM/PM (default) or 24-hour format, returning canonical HH:MM.
 */
export function ClockPickerModal({
  visible,
  value,
  title,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value?: string;
  title?: string;
  onSelect: (hhmm24: string) => void;
  onClose: () => void;
}) {
  const { timeFormat } = useDateTimePrefs();
  const lang = useLanguage();
  const is12h = timeFormat === '12h';

  const initial = useMemo(() => parseTime24(value), [value]);
  const [hour24, setHour24] = useState(initial.hour24);
  const [minute, setMinute] = useState(initial.minute);
  const [mode, setMode] = useState<'hour' | 'minute'>('hour');

  useEffect(() => {
    if (visible) {
      const parsed = parseTime24(value);
      setHour24(parsed.hour24);
      setMinute(parsed.minute);
      setMode('hour');
    }
  }, [visible, value]);

  const amPm: 'AM' | 'PM' = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;

  const setAmPm = (target: 'AM' | 'PM') => {
    if (target === 'AM' && hour24 >= 12) setHour24(hour24 - 12);
    if (target === 'PM' && hour24 < 12) setHour24(hour24 + 12);
  };

  // Clock hand angle in degrees (0 deg = 12 o'clock pointing up)
  const handSteps = mode === 'hour' ? (hour24 % 12) * 5 : minute;
  const handDeg = handSteps * 6;
  const isInnerRing = mode === 'hour' && !is12h && (hour24 === 0 || hour24 >= 13 || hour24 === 12);
  const handLen = mode === 'hour' && !is12h && hour24 >= 12 ? INNER_RADIUS : OUTER_RADIUS;

  const tagKeyMap = {
    morning: 'slotMorning',
    afternoon: 'slotAfternoon',
    evening: 'slotEvening',
    night: 'slotNight',
    bedtime: 'slotBedtime',
  } as const;
  const activeTagKey = tagKeyMap[getDetailedTimeTag(`${String(hour24).padStart(2, '0')}:00`)];

  const TIME_PRESETS: Array<{ hhmm: string; hour24: number; minute: number; key: 'slotMorning' | 'slotAfternoon' | 'slotEvening' | 'slotNight' | 'slotBedtime' }> = [
    { hhmm: '08:00', hour24: 8, minute: 0, key: 'slotMorning' },
    { hhmm: '13:00', hour24: 13, minute: 0, key: 'slotAfternoon' },
    { hhmm: '18:00', hour24: 18, minute: 0, key: 'slotEvening' },
    { hhmm: '20:30', hour24: 20, minute: 30, key: 'slotNight' },
    { hhmm: '22:00', hour24: 22, minute: 0, key: 'slotBedtime' },
  ];

  const confirmTime = () => {
    const out = `${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    onSelect(out);
    onClose();
  };

  const render12hHours = () => {
    const nums = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    return nums.map((num, idx) => {
      const angle = ((idx * 30 - 90) * Math.PI) / 180;
      const x = DIAL_CENTER + OUTER_RADIUS * Math.cos(angle) - 18;
      const y = DIAL_CENTER + OUTER_RADIUS * Math.sin(angle) - 18;
      const active = hour12 === num;
      return (
        <TouchableOpacity
          key={num}
          onPress={() => {
            const base = num === 12 ? 0 : num;
            setHour24(amPm === 'PM' ? base + 12 : base);
            setMode('minute');
          }}
          style={[styles.dialItem, { left: x, top: y }, active && styles.dialItemActive]}
        >
          <Text style={[styles.dialItemTxt, active && styles.dialItemTxtActive]}>{num}</Text>
        </TouchableOpacity>
      );
    });
  };

  const render24hHours = () => {
    const outer = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const inner = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
    return [
      ...outer.map((h, idx) => {
        const angle = ((idx * 30 - 90) * Math.PI) / 180;
        const x = DIAL_CENTER + OUTER_RADIUS * Math.cos(angle) - 17;
        const y = DIAL_CENTER + OUTER_RADIUS * Math.sin(angle) - 17;
        const active = hour24 === h;
        return (
          <TouchableOpacity
            key={`o-${h}`}
            onPress={() => {
              setHour24(h);
              setMode('minute');
            }}
            style={[styles.dialItemSmall, { left: x, top: y }, active && styles.dialItemActive]}
          >
            <Text style={[styles.dialItemTxt, active && styles.dialItemTxtActive]}>
              {String(h).padStart(2, '0')}
            </Text>
          </TouchableOpacity>
        );
      }),
      ...inner.map((h, idx) => {
        const angle = ((idx * 30 - 90) * Math.PI) / 180;
        const x = DIAL_CENTER + INNER_RADIUS * Math.cos(angle) - 15;
        const y = DIAL_CENTER + INNER_RADIUS * Math.sin(angle) - 15;
        const active = hour24 === h;
        return (
          <TouchableOpacity
            key={`i-${h}`}
            onPress={() => {
              setHour24(h);
              setMode('minute');
            }}
            style={[styles.dialItemTiny, { left: x, top: y }, active && styles.dialItemActive]}
          >
            <Text style={[styles.dialItemTinyTxt, active && styles.dialItemTxtActive]}>{h}</Text>
          </TouchableOpacity>
        );
      }),
    ];
  };

  const renderMinutes = () => {
    const mins = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
    return mins.map((m, idx) => {
      const angle = ((idx * 30 - 90) * Math.PI) / 180;
      const x = DIAL_CENTER + OUTER_RADIUS * Math.cos(angle) - 18;
      const y = DIAL_CENTER + OUTER_RADIUS * Math.sin(angle) - 18;
      const active = minute === m;
      return (
        <TouchableOpacity
          key={m}
          onPress={() => setMinute(m)}
          style={[styles.dialItem, { left: x, top: y }, active && styles.dialItemActive]}
        >
          <Text style={[styles.dialItemTxt, active && styles.dialItemTxtActive]}>
            {String(m).padStart(2, '0')}
          </Text>
        </TouchableOpacity>
      );
    });
  };

  const displayedHour = is12h ? String(hour12).padStart(2, '0') : String(hour24).padStart(2, '0');
  const displayedMin = String(minute).padStart(2, '0');

  const stepHour = (delta: 1 | -1) => {
    setMode('hour');
    if (is12h) {
      const next12 = ((hour12 - 1 + delta + 12) % 12) + 1;
      const base = next12 === 12 ? 0 : next12;
      setHour24(amPm === 'PM' ? base + 12 : base);
    } else {
      setHour24((h) => (h + delta + 24) % 24);
    }
  };

  const stepMinute = (delta: 1 | -1) => {
    setMode('minute');
    setMinute((m) => (m + delta + 60) % 60);
  };

  return (
    <Modal visible={visible} animationType="none" transparent statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <DialogHeader title={title || 'Select Time'} subtitle={t(lang, 'selectOptionSub')} />
          </View>

          {/* Digital readout with Up/Down arrows + AM/PM */}
          <View style={styles.clockReadoutRow}>
            <View style={styles.stepperCol}>
              <TouchableOpacity
                onPress={() => stepHour(1)}
                style={styles.arrowBtn}
                accessibilityLabel="Increase hour"
              >
                <Ionicons name="chevron-up" size={20} color={COLORS.deepTeal} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setMode('hour')}
                style={[styles.clockDigitBox, mode === 'hour' && styles.clockDigitBoxActive]}
              >
                <Text style={[styles.clockDigitText, mode === 'hour' && styles.clockDigitTextActive]}>
                  {displayedHour}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => stepHour(-1)}
                style={styles.arrowBtn}
                accessibilityLabel="Decrease hour"
              >
                <Ionicons name="chevron-down" size={20} color={COLORS.deepTeal} />
              </TouchableOpacity>
            </View>

            <Text style={styles.clockColon}>:</Text>

            <View style={styles.stepperCol}>
              <TouchableOpacity
                onPress={() => stepMinute(1)}
                style={styles.arrowBtn}
                accessibilityLabel="Increase minute"
              >
                <Ionicons name="chevron-up" size={20} color={COLORS.deepTeal} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setMode('minute')}
                style={[styles.clockDigitBox, mode === 'minute' && styles.clockDigitBoxActive]}
              >
                <Text style={[styles.clockDigitText, mode === 'minute' && styles.clockDigitTextActive]}>
                  {displayedMin}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => stepMinute(-1)}
                style={styles.arrowBtn}
                accessibilityLabel="Decrease minute"
              >
                <Ionicons name="chevron-down" size={20} color={COLORS.deepTeal} />
              </TouchableOpacity>
            </View>

            {is12h ? (
              <View style={styles.ampmCol}>
                {(['AM', 'PM'] as const).map((ap) => (
                  <TouchableOpacity
                    key={ap}
                    onPress={() => setAmPm(ap)}
                    style={[styles.ampmBtn, amPm === ap && styles.ampmBtnActive]}
                  >
                    <Text style={[styles.ampmTxt, amPm === ap && styles.ampmTxtActive]}>{ap}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          </View>

          <View style={styles.presetRow}>
            {TIME_PRESETS.map((p) => {
              const selected = hour24 === p.hour24 && minute === p.minute;
              return (
                <TouchableOpacity
                  key={p.key}
                  onPress={() => {
                    setHour24(p.hour24);
                    setMinute(p.minute);
                  }}
                  style={[styles.presetChip, selected && styles.presetChipActive]}
                >
                  <Text style={[styles.presetChipTxt, selected && styles.presetChipTxtActive]}>
                    {t(lang, p.key)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.dialHint}>
            {t(lang, activeTagKey)} •{' '}
            {mode === 'hour'
              ? 'Tap clock face or up/down arrows for Hour'
              : 'Tap clock face or up/down arrows for Minute'}
          </Text>

          {/* Analog Clock Dial */}
          <View style={styles.dialWrap}>
            <View style={styles.dialCircle}>
              {/* Hand */}
              <View
                pointerEvents="none"
                style={[
                  styles.handAnchor,
                  { transform: [{ rotate: `${handDeg}deg` }] },
                ]}
              >
                <View style={[styles.handLine, { height: isInnerRing ? INNER_RADIUS : handLen }]} />
              </View>
              <View pointerEvents="none" style={styles.dialCenterDot} />

              {mode === 'hour'
                ? is12h
                  ? render12hHours()
                  : render24hHours()
                : renderMinutes()}
            </View>
          </View>

          <View style={styles.modalActions}>
            <PrimaryButton
              label={t(lang, 'cancel')}
              tone="cancel"
              onPress={onClose}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label={t(lang, 'save')}
              onPress={confirmTime}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Form field for selecting a time via an analog Clock modal while displaying time
 * in the user's preferred format (12-hr AM/PM by default).
 */
export function TimePickerField({
  label,
  value,
  onChange,
  error,
  style,
}: {
  label: string;
  value: string;
  onChange: (hhmm24: string) => void;
  placeholder?: string;
  error?: string;
  style?: ViewStyle;
}) {
  const { formatTime } = useDateTimePrefs();
  const [open, setOpen] = useState(false);

  const display = value ? formatTime(value) : '';

  return (
    <>
      <OutlinedPickerField
        label={label}
        value={display}
        icon="time-outline"
        error={error}
        onPress={() => setOpen(true)}
        style={style}
      />

      <ClockPickerModal
        visible={open}
        value={value}
        title={label}
        onSelect={onChange}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
    marginBottom: 5,
  },
  fieldLabelError: {
    color: COLORS.danger,
  },
  pickerBox: {
    backgroundColor: '#FCFDFD',
    borderWidth: 1.2,
    borderColor: COLORS.aquaBorder,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerBoxError: {
    borderColor: COLORS.danger,
    borderWidth: 1.5,
    backgroundColor: '#FFF9FA',
  },
  fieldErrorText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.danger,
    marginTop: 4,
  },
  pickerText: {
    fontSize: 15,
    color: COLORS.ink,
    fontWeight: '600',
  },
  placeholderText: {
    color: COLORS.inkMuted,
    fontWeight: '400',
  },
  iconRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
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
  modalTitle: {
    fontFamily: FONT_FAMILY.extraBold,
    fontSize: 18,
    color: COLORS.deepTeal,
    flex: 1,
    marginRight: 8,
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
  clockReadoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  stepperCol: {
    alignItems: 'center',
    gap: 4,
  },
  arrowBtn: {
    width: 48,
    height: 28,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.softAqua,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockDigitBox: {
    backgroundColor: COLORS.cream,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    minWidth: 66,
    alignItems: 'center',
  },
  clockDigitBoxActive: {
    backgroundColor: COLORS.softAqua,
    borderColor: COLORS.deepTeal,
  },
  clockDigitText: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.ink,
  },
  clockDigitTextActive: {
    color: COLORS.deepTeal,
  },
  clockColon: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.inkMuted,
  },
  ampmCol: {
    marginLeft: 8,
    gap: 4,
  },
  ampmBtn: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  ampmBtnActive: {
    backgroundColor: COLORS.deepTeal,
    borderColor: COLORS.deepTeal,
  },
  ampmTxt: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.inkMuted,
  },
  ampmTxtActive: {
    color: '#FFFFFF',
  },
  dialHint: {
    textAlign: 'center',
    fontSize: 11.5,
    fontFamily: FONT_FAMILY.semiBold,
    color: COLORS.deepTeal,
    marginBottom: 8,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 8,
  },
  presetChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: PALETTE.grey[100],
    borderWidth: 1,
    borderColor: PALETTE.grey[300],
  },
  presetChipActive: {
    backgroundColor: COLORS.softAqua,
    borderColor: COLORS.deepTeal,
  },
  presetChipTxt: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11.5,
    color: PALETTE.grey[700],
  },
  presetChipTxtActive: {
    fontFamily: FONT_FAMILY.bold,
    color: COLORS.deepTeal,
  },
  dialWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  dialCircle: {
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    borderRadius: DIAL_SIZE / 2,
    backgroundColor: COLORS.cream,
    borderWidth: 1.5,
    borderColor: COLORS.aquaBorder,
    position: 'relative',
  },
  handAnchor: {
    position: 'absolute',
    left: DIAL_CENTER - 1,
    top: DIAL_CENTER,
    width: 2,
    height: 0,
    alignItems: 'center',
  },
  handLine: {
    position: 'absolute',
    bottom: 0,
    width: 2.5,
    backgroundColor: COLORS.pastelTeal,
    borderRadius: 2,
  },
  dialCenterDot: {
    position: 'absolute',
    left: DIAL_CENTER - 5,
    top: DIAL_CENTER - 5,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.deepTeal,
  },
  dialItem: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialItemSmall: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialItemTiny: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialItemActive: {
    backgroundColor: COLORS.deepTeal,
  },
  dialItemTxt: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  dialItemTinyTxt: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  dialItemTxtActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
