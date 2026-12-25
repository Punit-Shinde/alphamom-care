import { useFields } from '../../../../stores/useFields';
import React, { useEffect, useRef } from 'react';
import { TextInput, type StyleProp, type TextStyle } from 'react-native';

/**
 * Number of days, typed freely. The box keeps her text while she edits, so backspacing "17"
 * down to "" and typing "7" works; the parent only hears whole numbers. An empty box goes
 * back to the saved value when she leaves it.
 */
export function CourseDaysInput({
  value,
  onChange,
  min = 1,
  max = 180,
  style,
  accessibilityLabel,
}: {
  value: number;
  onChange: (days: number) => void;
  min?: number;
  max?: number;
  style?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
}) {
  const [{ text }, { text: setText }] = useFields(() => ({ text: String(value) }));
  const focused = useRef(false);

  // A change from outside (another chip, a new draft) shows when she is not typing here
  useEffect(() => {
    if (!focused.current) setText(String(value));
  }, [value, setText]);

  return (
    <TextInput
      value={text}
      onChangeText={(v) => {
        const digits = v.replace(/[^0-9]/g, '').slice(0, String(max).length);
        setText(digits);
        const n = Number(digits);
        if (digits && n >= min) onChange(Math.min(max, n));
      }}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
        const n = Number(text);
        if (!text || n < min) setText(String(value));
        else if (n > max) setText(String(max));
      }}
      keyboardType="number-pad"
      maxLength={String(max).length}
      accessibilityLabel={accessibilityLabel}
      style={style}
    />
  );
}
