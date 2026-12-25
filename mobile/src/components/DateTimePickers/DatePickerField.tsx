import { useFields } from '../../stores/useFields';
import { useEffect, useRef } from 'react';
import { TouchableOpacity, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { COLORS } from '../../theme';
import { LabeledInput, OutlinedPickerField } from '../CommonUI';
import { CalendarPickerModal } from './CalendarPickerModal';
import { maskTypedDate, parseTypedDate } from './helpers';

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
  typeable = false,
  invalidText,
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
  /** The date can also be typed (in her date format), with the calendar on the icon. */
  typeable?: boolean;
  /** Shown under a typed date that is not a date or is outside min / max */
  invalidText?: string;
}) {
  const { formatDate, dateFormat } = useDateTimePrefs();
  const [{ open, text, typedError }, { open: setOpen, text: setText, typedError: setTypedError }] = useFields(() => ({ open: false, text: value ? formatDate(value) : '', typedError: '' }));
  const focused = useRef(false);

  const display = value ? formatDate(value) : '';
  // A date picked on the calendar (or set by the form) shows in the box when she is not typing
  useEffect(() => {
    if (!focused.current) setText(display);
  }, [display, setText]);

  const check = (typed: string): string | null => {
    const iso = parseTypedDate(typed, dateFormat);
    if (!iso || (minDate && iso < minDate) || (maxDate && iso > maxDate)) return null;
    return iso;
  };

  return (
    <>
      {typeable ? (
        <LabeledInput
          label={label}
          value={text}
          placeholder={dateFormat}
          keyboardType="number-pad"
          maxLength={10}
          error={typedError || error}
          onFocus={() => {
            focused.current = true;
          }}
          onChangeText={(v) => {
            const masked = maskTypedDate(v, dateFormat);
            setText(masked);
            setTypedError('');
            const iso = check(masked);
            if (iso && iso !== value) onChange(iso);
            else if (!masked && optional) onChange('');
          }}
          onBlur={() => {
            focused.current = false;
            if (!text) return;
            if (!check(text)) setTypedError(invalidText || dateFormat);
          }}
          rightAccessoryPadding={48}
          rightAccessory={
            <TouchableOpacity onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={label} hitSlop={8}>
              <Ionicons name="calendar-outline" size={22} color={COLORS.deepTeal} />
            </TouchableOpacity>
          }
          style={style as any}
        />
      ) : (
        <OutlinedPickerField
          label={label}
          value={display}
          icon="calendar-outline"
          error={error}
          onPress={() => setOpen(true)}
          onClear={optional && value ? () => onChange('') : undefined}
          style={style}
        />
      )}

      <CalendarPickerModal
        visible={open}
        value={value}
        initialFocusDate={initialFocusDate}
        minDate={minDate}
        maxDate={maxDate}
        yearsBack={yearsBack}
        title={label}
        optional={optional}
        onSelect={(iso) => {
          setTypedError('');
          setText(formatDate(iso));
          onChange(iso);
        }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
