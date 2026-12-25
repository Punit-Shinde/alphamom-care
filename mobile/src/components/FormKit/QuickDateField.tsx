import { useFields } from '../../stores/useFields';
import React from 'react';
import { Text, View } from 'react-native';
import { addDays, getTodayIstDate } from '@shared/dateUtils';
import { DatePickerField } from '../DateTimePickers';
import { t, type Language } from '../../i18n/translations';
import { FieldError, IconChip } from './parts';
import { fs } from './styles';

export type DatePreset = 'yesterday' | 'today' | 'tomorrow';
const OFFSET: Record<DatePreset, number> = { yesterday: -1, today: 0, tomorrow: 1 };
const LABEL: Record<DatePreset, string> = { yesterday: 'qdYesterday', today: 'startToday', tomorrow: 'startTomorrow' };

/**
 * A date in one tap (Yesterday / Today / Tomorrow), or "Pick date" for the typed date box with
 * its calendar. Presets outside min / max are not offered.
 */
export function QuickDateField({
  lang,
  label,
  value,
  onChange,
  presets = ['today', 'yesterday'],
  minDate,
  maxDate,
  optional,
  error,
  testID,
}: {
  lang: Language;
  label: string;
  value: string;
  onChange: (iso: string) => void;
  presets?: DatePreset[];
  minDate?: string;
  maxDate?: string;
  optional?: boolean;
  error?: string;
  testID?: string;
}) {
  const today = getTodayIstDate();
  const shown = presets
    .map((p) => ({ p, iso: addDays(today, OFFSET[p]) }))
    .filter(({ iso }) => (!minDate || iso >= minDate) && (!maxDate || iso <= maxDate));
  const preset = shown.find((x) => x.iso === value);
  const [{ picking }, { picking: setPicking }] = useFields(() => ({ picking: false }));
  const showBox = picking || Boolean(value && !preset);

  return (
    <View testID={testID}>
      <Text style={fs.label}>{label}</Text>
      <View style={fs.wrap}>
        {shown.map(({ p, iso }) => (
          <IconChip
            key={p}
            testID={testID ? `${testID}-${p}` : undefined}
            icon={p === 'today' ? 'date_start' : undefined}
            label={t(lang, LABEL[p] as any)}
            on={!showBox && value === iso}
            onPress={() => {
              setPicking(false);
              onChange(iso);
            }}
          />
        ))}
        <IconChip
          testID={testID ? `${testID}-pick` : undefined}
          icon="sched_dates"
          label={t(lang, 'startPick' as any)}
          on={showBox}
          onPress={() => setPicking(true)}
        />
        {optional && value ? (
          <IconChip
            icon="remove"
            label={t(lang, 'qdClear' as any)}
            on={false}
            onPress={() => {
              setPicking(false);
              onChange('');
            }}
          />
        ) : null}
      </View>
      {showBox ? (
        <DatePickerField
          typeable
          invalidText={t(lang, 'dateTypedInvalid' as any)}
          label={label}
          value={value}
          initialFocusDate={value || minDate}
          minDate={minDate}
          maxDate={maxDate}
          optional={optional}
          error={error}
          onChange={onChange}
        />
      ) : (
        <FieldError text={error} />
      )}
    </View>
  );
}
