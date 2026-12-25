import { useFields, field } from '../../stores/useFields';
import React from 'react';
import { Text, View } from 'react-native';
import { getNowIstTime, getTodayIstDate } from '@shared/dateUtils';
import { DialogHeader, FormModal, LabeledInput, PrimaryButton } from '../CommonUI';
import { IconChip, QuickDateField, QuickTimeField, formStyles as fs } from '../FormKit';
import { t, type Language } from '../../i18n/translations';
import { offerPharmacyRestock } from '../../services/pharmacyRestock';
import { SKIP_PRESETS, SKIP_SCOPES, type SkipScope } from './shared';

export type SkipOpts = { skipScope?: SkipScope; skipUntilDate?: string; skipUntilTime?: string };

/**
 * Why a dose is skipped (or was missed): reasons as one tap, an optional note, and for a skip how
 * far it goes (this dose, until tomorrow, or until a date and time).
 */
export function ReasonModal({
  lang,
  mode,
  target,
  onClose,
  onConfirmSkip,
  onConfirmMissed,
}: {
  lang: Language;
  mode: 'skip' | 'missed' | null;
  target: any | null;
  onClose: () => void;
  onConfirmSkip: (dose: any, reason: string, opts?: SkipOpts) => void | Promise<void>;
  onConfirmMissed?: (dose: any, reason: string) => void | Promise<void>;
}) {
  const [{ selectedPreset, customReason, skipScope, skipUntilDate, skipUntilTime, skipUntilError }, {
    selectedPreset: setSelectedPreset,
    customReason: setCustomReason,
    skipScope: setSkipScope,
    skipUntilDate: setSkipUntilDate,
    skipUntilTime: setSkipUntilTime,
    skipUntilError: setSkipUntilError,
  }] = useFields(() => ({
    selectedPreset: field<string>(''),
    customReason: field<string>(''),
    skipScope: field<SkipScope>('single'),
    skipUntilDate: field<string>(getTodayIstDate()),
    skipUntilTime: field<string>(''),
    skipUntilError: field<string>(''),
  }));

  // A new dose starts the form afresh (set during render, not in an effect)
  const [{ seenTarget }, { seenTarget: setSeenTarget }] = useFields(() => ({ seenTarget: target }));
  if (seenTarget !== target) {
    setSeenTarget(target);
    if (target) {
      setSelectedPreset('');
      setCustomReason('');
      setSkipScope('single');
      setSkipUntilDate(target?.scheduledDate || getTodayIstDate());
      setSkipUntilTime('');
      setSkipUntilError('');
    }
  }

  const handleConfirm = () => {
    if (!target || !mode) return;
    const parts = [selectedPreset, customReason.trim()].filter(Boolean);
    const note = parts.join(' — ');
    const outOfStock = selectedPreset === t(lang, 'skipReason_outOfStock');
    const medName = target?.medicineName ?? target?.medicine_name;
    if (mode === 'skip' && skipScope === 'until_date') {
      // Custom time: a date and time after this dose (and after now)
      const doseDate = target?.scheduledDate || getTodayIstDate();
      const doseTime = target?.scheduledTime || '00:00';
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
    if (mode === 'missed') {
      onConfirmMissed?.(target, note);
    } else {
      const doseDate = target?.scheduledDate || getTodayIstDate();
      const today = getTodayIstDate();
      if (skipScope === 'today' && doseDate < today) {
        // Until tomorrow for an older dose: everything up to the end of today
        onConfirmSkip(target, note, { skipScope: 'until_date', skipUntilDate: today });
      } else {
        onConfirmSkip(target, note, {
          skipScope,
          ...(skipScope === 'until_date' ? { skipUntilDate, skipUntilTime } : {}),
        });
      }
    }
    if (outOfStock) offerPharmacyRestock(lang, medName);
  };

  const today = getTodayIstDate();
  const sub = t(lang, mode === 'missed' ? 'missedReasonSub' : 'skipReasonSub');

  return (
    <FormModal
      visible={Boolean(target)}
      onRequestClose={onClose}
      header={
        <DialogHeader
          title={t(lang, mode === 'missed' ? 'missedReasonTitle' : 'skipReasonTitle')}
          subtitle={target?.medicineName ? `${target.medicineName} • ${sub}` : sub}
        />
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={onClose} style={{ flex: 1 }} />
          <PrimaryButton
            label={t(lang, mode === 'missed' ? 'missedConfirmBtn' : 'skipConfirmBtn')}
            tone="danger"
            onPress={handleConfirm}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      <View style={fs.wrap}>
        {SKIP_PRESETS.map(({ key, icon }) => {
          const label = t(lang, key);
          return (
            <IconChip
              key={key}
              testID={`skip-reason-${key.replace('skipReason_', '')}`}
              icon={icon}
              label={label}
              on={selectedPreset === label}
              // Tapping the chosen reason again clears it (it is optional)
              onPress={() => setSelectedPreset((prev) => (prev === label ? '' : label))}
            />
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
      {mode === 'skip' ? (
        <View style={{ marginTop: 4 }}>
          <Text style={fs.label}>{t(lang, 'skipUpToLabel')}</Text>
          <View style={fs.wrap}>
            {SKIP_SCOPES.map((opt) => (
              <IconChip
                key={opt.key}
                testID={`skip-scope-${opt.key}`}
                icon={opt.icon}
                label={t(lang, opt.labelKey as any)}
                on={skipScope === opt.key}
                onPress={() => {
                  setSkipScope(opt.key);
                  setSkipUntilError('');
                }}
              />
            ))}
          </View>
          {skipScope === 'until_date' ? (
            <>
              <Text style={fs.hint}>{t(lang, 'skipCustomTimeHint' as any)}</Text>
              <QuickDateField
                lang={lang}
                testID="skip-until-date"
                label={t(lang, 'skipUntilDateLabel')}
                value={skipUntilDate}
                presets={['today', 'tomorrow']}
                minDate={target?.scheduledDate > today ? target.scheduledDate : today}
                onChange={(v) => {
                  setSkipUntilDate(v);
                  setSkipUntilError('');
                }}
              />
              <QuickTimeField
                lang={lang}
                testID="skip-until-time"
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
  );
}
