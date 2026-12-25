import { useFields } from '../../stores/useFields';

import type { ViewStyle } from 'react-native';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { OutlinedPickerField } from '../CommonUI';
import { ClockPickerModal } from './ClockPickerModal';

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
  const [{ open }, { open: setOpen }] = useFields(() => ({ open: false }));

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
