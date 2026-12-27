import { useFields } from '../../../../stores/useFields';
import React from 'react';
import { Text, View } from 'react-native';
import { DatePickerField } from '../../../../components/DateTimePickers';
import { t, type Language } from '../../../../i18n/translations';
import { addDays, getTodayIstDate } from '@shared/dateUtils';
import { COURSE_LENGTHS, courseLengthOf, endDateFor, startChoiceOf } from '../../formPresets';
import type { MedicineFormController } from '../../hooks/useMedicineForm';
import { FieldError, FormCard, IconChip, formStyles as fs } from '../../../../components/FormKit';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Card 3: start (today / tomorrow / a date) and for how long (days, a month, or ongoing). */
export function TillWhenCard({
  lang,
  f,
  formatDate,
}: {
  lang: Language;
  f: MedicineFormController;
  formatDate: (iso: string) => string;
}) {
  const today = getTodayIstDate();
  const startChoice = startChoiceOf(f.startDate, today);
  const length = ISO.test(f.startDate) && ISO.test(f.endDate) ? courseLengthOf(f.startDate, f.endDate) : null;
  const [{ pickStart, pickEnd }, { pickStart: setPickStart, pickEnd: setPickEnd }] = useFields(() => ({
    pickStart: startChoice === 'pick',
    pickEnd: !f.ongoing && length === null && Boolean(f.endDate),
  }));

  /** A new start keeps the chosen course length; a picked end before the new start is cleared. */
  const changeStart = (iso: string) => {
    f.setStartDate(iso);
    f.clearFieldError('startDate');
    if (length !== null) f.setEndDate(endDateFor(iso, length));
    else if (f.endDate && f.endDate < iso) f.setEndDate('');
  };

  const badge = f.ongoing
    ? t(lang, 'lengthOngoing' as any)
    : f.endDate
      ? t(lang, 'endBadge' as any).replace('{d}', formatDate(f.endDate))
      : undefined;

  return (
    <FormCard step={3} title={t(lang, 'medCardTill')} subtitle={t(lang, 'medCardTillHintLine')} badge={badge} badgeIcon={f.ongoing ? 'ongoing' : 'date_end'}>
      <Text style={fs.label}>{t(lang, 'startLabel' as any)}</Text>
      <View style={fs.wrap}>
        <IconChip
          testID="med-start-today"
          icon="date_start"
          label={t(lang, 'startToday' as any)}
          on={!pickStart && startChoice === 'today'}
          onPress={() => {
            setPickStart(false);
            changeStart(today);
          }}
        />
        <IconChip
          testID="med-start-tomorrow"
          label={t(lang, 'startTomorrow' as any)}
          on={!pickStart && startChoice === 'tomorrow'}
          onPress={() => {
            setPickStart(false);
            changeStart(addDays(today, 1));
          }}
        />
        <IconChip
          testID="med-start-pick"
          icon="sched_dates"
          label={t(lang, 'startPick' as any)}
          on={pickStart || startChoice === 'pick'}
          onPress={() => setPickStart(true)}
        />
      </View>
      {pickStart || startChoice === 'pick' ? (
        <DatePickerField
          typeable
          invalidText={t(lang, 'dateTypedInvalid' as any)}
          label={`${t(lang, 'startDate')} *`}
          value={f.startDate}
          error={f.fieldErrors.startDate}
          onChange={changeStart}
        />
      ) : (
        <FieldError text={f.fieldErrors.startDate} />
      )}

      <Text style={fs.label}>{t(lang, 'lengthLabel' as any)}</Text>
      <View style={fs.wrap}>
        {COURSE_LENGTHS.map((n) => (
          <IconChip
            key={n}
            testID={`med-length-${n}`}
            label={n === 30 ? t(lang, 'lengthMonth' as any) : t(lang, 'daysCountChip' as any).replace('{n}', String(n))}
            on={!f.ongoing && !pickEnd && length === n}
            onPress={() => {
              f.setOngoing(false);
              setPickEnd(false);
              f.setEndDate(endDateFor(ISO.test(f.startDate) ? f.startDate : today, n));
              f.clearFieldError('endDate');
            }}
          />
        ))}
        <IconChip
          testID="med-length-ongoing"
          icon="ongoing"
          label={t(lang, 'lengthOngoing' as any)}
          on={f.ongoing}
          onPress={() => {
            f.setOngoing(true);
            setPickEnd(false);
            f.clearFieldError('endDate');
          }}
        />
        <IconChip
          testID="med-length-pick"
          icon="date_end"
          label={t(lang, 'lengthPick' as any)}
          on={!f.ongoing && (pickEnd || (length === null && Boolean(f.endDate)))}
          onPress={() => {
            f.setOngoing(false);
            setPickEnd(true);
          }}
        />
      </View>
      {!f.ongoing && (pickEnd || (length === null && Boolean(f.endDate))) ? (
        <DatePickerField
          typeable
          invalidText={t(lang, 'dateTypedInvalid' as any)}
          label={`${t(lang, 'endDate')} *`}
          value={f.endDate}
          initialFocusDate={f.startDate}
          minDate={f.startDate || undefined}
          error={f.fieldErrors.endDate}
          onChange={(val) => {
            f.setEndDate(val);
            if (val) f.clearFieldError('endDate');
          }}
        />
      ) : (
        <FieldError text={f.fieldErrors.endDate} />
      )}
    </FormCard>
  );
}
