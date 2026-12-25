import { useFields, field } from '../../stores/useFields';
import { useEffect, useMemo } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { t, useLanguage } from '../../i18n/translations';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../../theme';
import { DialogHeader, PrimaryButton } from '../CommonUI';
import { getDetailedTimeTag } from '../../utils/listOrder';
import { parseTime24 } from './helpers';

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
  const [{ hour24, minute }, { hour24: setHour24, minute: setMinute }] = useFields(() => ({ hour24: initial.hour24, minute: initial.minute }));
  const [{ mode }, { mode: setMode }] = useFields(() => ({ mode: field<'hour' | 'minute'>('hour') }));

  useEffect(() => {
    if (visible) {
      const parsed = parseTime24(value);
      setHour24(parsed.hour24);
      setMinute(parsed.minute);
      setMode('hour');
    }
  }, [visible, value, setHour24, setMinute, setMode]);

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
            <DialogHeader title={title || t(lang, 'pickTimeTitle')} subtitle={t(lang, 'selectOptionSub')} />
          </View>

          {/* Digital readout with Up/Down arrows + AM/PM */}
          <View style={styles.clockReadoutRow}>
            <View style={styles.stepperCol}>
              <TouchableOpacity
                onPress={() => stepHour(1)}
                style={styles.arrowBtn}
                accessibilityLabel={t(lang, 'a11yIncHour')}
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
                accessibilityLabel={t(lang, 'a11yDecHour')}
              >
                <Ionicons name="chevron-down" size={20} color={COLORS.deepTeal} />
              </TouchableOpacity>
            </View>

            <Text style={styles.clockColon}>:</Text>

            <View style={styles.stepperCol}>
              <TouchableOpacity
                onPress={() => stepMinute(1)}
                style={styles.arrowBtn}
                accessibilityLabel={t(lang, 'a11yIncMinute')}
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
                accessibilityLabel={t(lang, 'a11yDecMinute')}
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
            {t(lang, mode === 'hour' ? 'clockHintHour' : 'clockHintMinute')}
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
  modalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    paddingTop: 6,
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
