import React from 'react';
import { Text, View, type TextStyle } from 'react-native';
import type { AppIconName } from '../../utils/appIcons';
import { AppIcon } from './AppIcon';

/** An icon and its label side by side (buttons, badges, headings): the icon is never shown alone. */
export function IconLabel({
  icon,
  label,
  color,
  size = 16,
  textStyle,
  numberOfLines,
}: {
  icon: AppIconName;
  label: string;
  /** Icon colour; the text keeps its own style. Omitted: the icon's own colour. */
  color?: string;
  size?: number;
  textStyle?: TextStyle | (TextStyle | false | undefined)[];
  numberOfLines?: number;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 }}>
      <AppIcon name={icon} size={size} color={color} />
      <Text style={[{ flexShrink: 1 }, textStyle]} numberOfLines={numberOfLines}>
        {label}
      </Text>
    </View>
  );
}
