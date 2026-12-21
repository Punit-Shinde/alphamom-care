import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ConfirmDialog, DialogHeader, FormModal, InfoNotice, LabeledInput, PrimaryButton } from './CommonUI';
import { DatePickerField, TimePickerField } from './DateTimePickers';
import { getNowIstTime, getTodayIstDate } from '@shared/dateUtils';
import { t, type Language } from '../i18n/translations';
import { getNotificationPrefs, SNOOZE_MINUTE_CHOICES } from '../preferences/notificationPrefs';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../theme';
import type { TimeOfDaySlot } from '../utils/listOrder';
import { offerPharmacyRestock } from '../services/pharmacyRestock';

/** Same choices as the default snooze in Notification Settings. */
export const SNOOZE_CHOICES = SNOOZE_MINUTE_CHOICES;

const minutesLabel = (lang: Language, n: number) => t(lang, 'snoozeMinutesN' as any).replace('{n}', String(n));

const SKIP_PRESET_KEYS = [
  'skipReason_sideEffects',
  'skipReason_doctorAdvised',
  'skipReason_outOfStock',
  'skipReason_forgot',
  'skipReason_other',
] as const;

export function TimeOfDayHeader({
  slot,
  lang,
  count,
}: {
  slot: TimeOfDaySlot;
  lang: Language;
  count: number;
}) {
  const cfg: Record<
    TimeOfDaySlot,
    { labelKey: 'slotMorning' | 'slotAfternoon' | 'slotEvening' | 'slotNight'; icon: keyof typeof Ionicons.glyphMap; color: string }
  > = {
    morning: { labelKey: 'slotMorning', icon: 'sunny-outline', color: '#D97706' },
    afternoon: { labelKey: 'slotAfternoon', icon: 'partly-sunny-outline', color: '#0E7490' },
    evening: { labelKey: 'slotEvening', icon: 'cloudy-night-outline', color: COLORS.pinkDeep },
    night: { labelKey: 'slotNight', icon: 'moon-outline', color: '#4F46E5' },
  };
  const meta = cfg[slot];
  return (
    <View style={styles.slotHeaderRow}>
      <Ionicons name={meta.icon} size={15} color={meta.color} />
      <Text style={styles.slotHeaderTxt}>{t(lang, meta.labelKey)}</Text>
      <View style={styles.slotCountBadge}>
        <Text style={styles.slotCountTxt}>{count}</Text>
      </View>
    </View>
  );
}

/**
 * Shared modal pair triggered when tapping "Skip" or "Snooze" on any dose card.
 */
export function DoseActionModals({
  lang,
  skipTarget,
  missedTarget,
  snoozeTarget,
  lateTakenTarget,
  onCloseSkip,
  onCloseMissed,
  onCloseSnooze,
  onCloseLateTaken,
  onConfirmSkip,
  onConfirmMissed,
  onConfirmSnooze,
  onConfirmLateTaken,
}: {
  lang: Language;
  skipTarget: any | null;
  missedTarget?: any | null;
  snoozeTarget: any | null;
  lateTakenTarget?: any | null;
  onCloseSkip: () => void;
  onCloseMissed?: () => void;
  onCloseSnooze: () => void;
  onCloseLateTaken?: () => void;
  onConfirmSkip: (
    dose: any,
    reason: string,
    opts?: { skipScope?: 'single' | 'today' | 'until_date'; skipUntilDate?: string; skipUntilTime?: string }
  ) => void | Promise<void>;
  onConfirmMissed?: (dose: any, reason: string) => void | Promise<void>;
  onConfirmSnooze: (dose: any, minutes: number) => void | Promise<void>;
  onConfirmLateTaken?: (dose: any) => void | Promise<void>;
}) {
  const [selectedPreset, setSelectedPreset] = useState<string>('');
  const [customReason, setCustomReason] = useState<string>('');
  const [skipScope, setSkipScope] = useState<'single' | 'today' | 'until_date'>('single');
  const [skipUntilDate, setSkipUntilDate] = useState<string>(getTodayIstDate());
  const [skipUntilTime, setSkipUntilTime] = useState<string>('');
  const [skipUntilError, setSkipUntilError] = useState<string>('');
  const [snoozeMinutes, setSnoozeMinutes] = useState<number>(15);

  const reasonMode: 'skip' | 'missed' | null = skipTarget ? 'skip' : missedTarget ? 'missed' : null;
  const reasonTarget = skipTarget || missedTarget || null;

  useEffect(() => {
    if (reasonTarget) {
      setSelectedPreset('');
      setCustomReason('');
      setSkipScope('single');
      setSkipUntilDate(reasonTarget?.scheduledDate || getTodayIstDate());
      setSkipUntilTime('');
      setSkipUntilError('');
    }
  }, [reasonTarget]);

  useEffect(() => {
    if (snoozeTarget) {
      getNotificationPrefs()
        .then((p) => setSnoozeMinutes(p.snoozeMinutes || 15))
        .catch(() => setSnoozeMinutes(15));
    }
  }, [snoozeTarget]);

  const handleCloseReason = () => {
    if (reasonMode === 'missed') onCloseMissed?.();
    else onCloseSkip();
  };

  const handleConfirmReason = () => {
    if (!reasonTarget || !reasonMode) return;
    const parts = [selectedPreset, customReason.trim()].filter(Boolean);
    const note = parts.join(' — ');
    const outOfStock = selectedPreset === t(lang, 'skipReason_outOfStock');
    const medName = reasonTarget?.medicineName ?? reasonTarget?.medicine_name;
    if (reasonMode === 'skip' && skipScope === 'until_date') {
      // Custom time: a date and time after this dose (and after now)
      const doseDate = reasonTarget?.scheduledDate || getTodayIstDate();
      const doseTime = reasonTarget?.scheduledTime || '00:00';
      const today = getTodayIstDate();
      const after = (d: string, tm: string, d2: string, tm2: string) => d > d2 || (d === d2 && tm > tm2);
      if (!skipUntilDate || !skipUntilTime) {
        setSkipUntilError(t(lang, 'skipUntilPickBoth' as any));
        return;
      }
      if (!after(skipUntilDate, skipUntilTime, doseDate, doseTime) || !after(skipUntilDate, skipUntilTime, today, getNowIstTime())) {
        setSkipUntilError(t(lang, 'skipUntilAfterDose' as any));
        return;
      }
    }
    if (reasonMode === 'missed') {
      onConfirmMissed?.(reasonTarget, note);
    } else {
      const doseDate = reasonTarget?.scheduledDate || getTodayIstDate();
      const today = getTodayIstDate();
      if (skipScope === 'today' && doseDate < today) {
        // Until tomorrow for an older dose: everything up to the end of today
        onConfirmSkip(reasonTarget, note, { skipScope: 'until_date', skipUntilDate: today });
      } else {
        onConfirmSkip(reasonTarget, note, {
          skipScope,
          ...(skipScope === 'until_date' ? { skipUntilDate, skipUntilTime } : {}),
        });
      }
    }
    if (outOfStock) offerPharmacyRestock(lang, medName);
  };

  return (
    <>
      <FormModal
        visible={Boolean(reasonTarget)}
        onRequestClose={handleCloseReason}
        header={
          <DialogHeader
            title={t(lang, reasonMode === 'missed' ? 'missedReasonTitle' : 'skipReasonTitle')}
            subtitle={
              reasonTarget?.medicineName
                ? `${reasonTarget.medicineName} • ${t(lang, reasonMode === 'missed' ? 'missedReasonSub' : 'skipReasonSub')}`
                : t(lang, reasonMode === 'missed' ? 'missedReasonSub' : 'skipReasonSub')
            }
          />
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={handleCloseReason} style={{ flex: 1 }} />
            <PrimaryButton
              label={t(lang, reasonMode === 'missed' ? 'missedConfirmBtn' : 'skipConfirmBtn')}
              tone="danger"
              onPress={handleConfirmReason}
              style={{ flex: 1 }}
            />
          </View>
        }
      >
        <View style={styles.chipGrid}>
          {SKIP_PRESET_KEYS.map((key) => {
            const label = t(lang, key);
            const active = selectedPreset === label;
            return (
              <TouchableOpacity
                key={key}
                activeOpacity={0.78}
                onPress={() => setSelectedPreset((prev) => (prev === label ? '' : label))}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.choiceChip, active && styles.choiceChipActive]}
              >
                <Text style={[styles.choiceChipTxt, active && styles.choiceChipTxtActive]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <LabeledInput
          label={t(lang, 'skipReasonLabel')}
          value={customReason}
          onChangeText={setCustomReason}
          placeholder={t(lang, 'skipReasonPlaceholder')}
          multiline
        />
        {reasonMode === 'skip' ? (
          <View style={{ marginTop: 4 }}>
            <Text style={styles.skipScopeLabel}>{t(lang, 'skipUpToLabel')}</Text>
            <View style={styles.chipGrid}>
              {(
                [
                  { key: 'single', labelKey: 'skipScopeSingle' },
                  // "Until tomorrow": this dose and the rest of its day; doses start again tomorrow
                  { key: 'today', labelKey: 'skipScopeUntilTomorrow' },
                  { key: 'until_date', labelKey: 'skipScopeCustomTime' },
                ] as const
              ).map((opt) => {
                const active = skipScope === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    activeOpacity={0.78}
                    onPress={() => {
                      setSkipScope(opt.key);
                      setSkipUntilError('');
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.choiceChip, active && styles.choiceChipActive]}
                  >
                    <Text style={[styles.choiceChipTxt, active && styles.choiceChipTxtActive]}>
                      {t(lang, opt.labelKey as any)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {skipScope === 'until_date' ? (
              <>
                <Text style={styles.skipScopeLabel}>{t(lang, 'skipCustomTimeHint' as any)}</Text>
                <DatePickerField
                  label={t(lang, 'skipUntilDateLabel')}
                  value={skipUntilDate}
                  minDate={reasonTarget?.scheduledDate > getTodayIstDate() ? reasonTarget.scheduledDate : getTodayIstDate()}
                  onChange={(v) => {
                    setSkipUntilDate(v);
                    setSkipUntilError('');
                  }}
                />
                <TimePickerField
                  label={t(lang, 'skipUntilTimeLabel' as any)}
                  value={skipUntilTime}
                  error={skipUntilError || undefined}
                  onChange={(v) => {
                    setSkipUntilTime(v);
                    setSkipUntilError('');
                  }}
                />
              </>
            ) : null}
          </View>
        ) : null}
      </FormModal>

      <FormModal
        visible={Boolean(snoozeTarget)}
        onRequestClose={onCloseSnooze}
        header={
          <DialogHeader
            title={t(lang, 'snoozeTitle')}
            subtitle={snoozeTarget?.medicineName ? `${snoozeTarget.medicineName} • ${t(lang, 'snoozeSub')}` : t(lang, 'snoozeSub')}
          />
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={onCloseSnooze} style={{ flex: 1 }} />
            <PrimaryButton
              label={`${t(lang, 'snoozeConfirmBtn')} (${minutesLabel(lang, snoozeMinutes)})`}
              onPress={() => {
                if (snoozeTarget) onConfirmSnooze(snoozeTarget, snoozeMinutes);
              }}
              style={{ flex: 1 }}
            />
          </View>
        }
      >
        <View style={styles.snoozeGrid}>
          {SNOOZE_CHOICES.map((mins) => {
            const active = snoozeMinutes === mins;
            return (
              <TouchableOpacity
                key={mins}
                activeOpacity={0.78}
                onPress={() => setSnoozeMinutes(mins)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.snoozeTile, active && styles.snoozeTileActive]}
              >
                <Ionicons name="time-outline" size={16} color={active ? '#FFFFFF' : COLORS.deepTeal} />
                <Text style={[styles.snoozeTileTxt, active && styles.snoozeTileTxtActive]}>{minutesLabel(lang, mins)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </FormModal>

      <FormModal
        visible={Boolean(lateTakenTarget)}
        onRequestClose={() => onCloseLateTaken?.()}
        header={
          <DialogHeader
            title={t(lang, 'lateTakenTitle')}
            subtitle={lateTakenTarget?.medicineName || undefined}
          />
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => onCloseLateTaken?.()} style={{ flex: 1 }} />
            <PrimaryButton
              label={t(lang, 'lateTakenConfirm')}
              onPress={() => {
                if (lateTakenTarget) onConfirmLateTaken?.(lateTakenTarget);
              }}
              style={{ flex: 1 }}
            />
          </View>
        }
      >
        <InfoNotice text={t(lang, 'lateTakenMsg')} tone="warning" />
      </FormModal>
    </>
  );
}

const styles = StyleSheet.create({
  slotHeaderRow: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  slotHeaderTxt: {
    flex: 1,
    fontFamily: FONT_FAMILY.extraBold,
    fontSize: 13,
    color: COLORS.ink,
  },
  slotCountBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.softAqua,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
  },
  slotCountTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 11,
    color: COLORS.deepTeal,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  choiceChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: PALETTE.grey[100],
    borderWidth: 1,
    borderColor: PALETTE.grey[300],
  },
  choiceChipActive: {
    backgroundColor: COLORS.deepTeal,
    borderColor: COLORS.deepTeal,
  },
  choiceChipTxt: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    color: PALETTE.grey[700],
  },
  choiceChipTxtActive: {
    color: '#FFFFFF',
    fontFamily: FONT_FAMILY.bold,
  },
  skipScopeLabel: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
    color: COLORS.ink,
    marginBottom: 8,
  },
  snoozeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 8,
  },
  snoozeTile: {
    // Two per row: four choices make a 2 x 2 grid
    width: '46%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: RADII.md,
    backgroundColor: COLORS.softAqua,
    borderWidth: 1.5,
    borderColor: COLORS.aquaBorder,
  },
  snoozeTileActive: {
    backgroundColor: COLORS.deepTeal,
    borderColor: COLORS.deepTeal,
  },
  snoozeTileTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 13.5,
    color: COLORS.deepTeal,
  },
  snoozeTileTxtActive: {
    color: '#FFFFFF',
  },
});
