import { useState } from 'react';
import type { ViewStyle } from 'react-native';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { OutlinedPickerField } from '../CommonUI';
import { CalendarPickerModal } from './CalendarPickerModal';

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
  maxDate,
  yearsBack,
  optional,
  error,
  style,
}: {
  label: string;
  value: string;
  onChange: (isoDate: string) => void;
  initialFocusDate?: string;
  minDate?: string;
  maxDate?: string;
  yearsBack?: number;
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
        maxDate={maxDate}
        yearsBack={yearsBack}
        title={label}
        optional={optional}
        onSelect={onChange}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
