import { useFields } from '../../stores/useFields';
import React from 'react';
import { Text, View } from 'react-native';
import { ClockPickerModal } from '../DateTimePickers';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { t, type Language } from '../../i18n/translations';
import { timeOfDayIcon } from '../../utils/appIcons';
import { FieldError, IconChip } from './parts';
import { fs } from './styles';

const USUAL = ['09:00', '12:00', '17:00', '20:00'];

/** A time in one tap (morning, noon, evening, night), or any other time on the clock. */
export function QuickTimeField({
  lang,
  label,
  value,
  onChange,
  presets = USUAL,
  optional,
  error,
  testID,
}: {
  lang: Language;
  label: string;
  value: string;
  onChange: (hhmm: string) => void;
  presets?: string[];
  optional?: boolean;
  error?: string;
  testID?: string;
}) {
  const { formatTime } = useDateTimePrefs();
  const [{ open }, { open: setOpen }] = useFields(() => ({ open: false }));
  const custom = Boolean(value) && !presets.includes(value);
  return (
    <View testID={testID}>
      <Text style={fs.label}>{label}</Text>
      <View style={fs.wrap}>
        {presets.map((hhmm) => (
          <IconChip
            key={hhmm}
            testID={testID ? `${testID}-${hhmm}` : undefined}
            icon={timeOfDayIcon(hhmm)}
            label={formatTime(hhmm)}
            on={value === hhmm}
            onPress={() => onChange(value === hhmm && optional ? '' : hhmm)}
          />
        ))}
        <IconChip
          testID={testID ? `${testID}-other` : undefined}
          icon={custom ? timeOfDayIcon(value) : 'status_pending'}
          label={custom ? formatTime(value) : t(lang, 'qdOtherTime' as any)}
          on={custom}
          onPress={() => setOpen(true)}
        />
      </View>
      <FieldError text={error} />
      <ClockPickerModal visible={open} value={value || '10:00'} title={label} onSelect={onChange} onClose={() => setOpen(false)} />
    </View>
  );
}
