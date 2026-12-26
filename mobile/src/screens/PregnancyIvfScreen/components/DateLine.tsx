import React from 'react';
import { Text, View, type StyleProp, type TextStyle } from 'react-native';
import { styles } from '../styles';

/**
 * "Label: date (suffix)". The label may wrap; the date never breaks inside (a narrow screen used
 * to show "24-07-" / "2027"), it moves to the next line whole.
 */
export function DateLine({
  label,
  date,
  suffix,
  sep = ': ',
  textStyle = styles.bold,
}: {
  label: string;
  date: string;
  suffix?: string;
  sep?: string;
  textStyle?: StyleProp<TextStyle>;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', flexShrink: 1 }}>
      <Text style={textStyle}>
        {label}
        {sep}
      </Text>
      <Text style={[textStyle, styles.noWrap]} numberOfLines={1}>
        {date}
        {suffix || ''}
      </Text>
    </View>
  );
}
