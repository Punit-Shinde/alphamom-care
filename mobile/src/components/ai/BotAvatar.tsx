import React from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';
import type { BotMood } from '../../ai/store';

const SMALL: Record<BotMood, number> = {
  idle: require('../../../assets/bot/idle-128.png'),
  waving: require('../../../assets/bot/waving-128.png'),
  thinking: require('../../../assets/bot/thinking-128.png'),
  analyzing: require('../../../assets/bot/analyzing-128.png'),
  alert: require('../../../assets/bot/alert-128.png'),
  medReminder: require('../../../assets/bot/med-reminder-128.png'),
  milestone: require('../../../assets/bot/milestone-128.png'),
  question: require('../../../assets/bot/question-128.png'),
  sleeping: require('../../../assets/bot/sleeping-128.png'),
};

const LARGE: Record<BotMood, number> = {
  idle: require('../../../assets/bot/idle-512.png'),
  waving: require('../../../assets/bot/waving-512.png'),
  thinking: require('../../../assets/bot/thinking-512.png'),
  analyzing: require('../../../assets/bot/analyzing-512.png'),
  alert: require('../../../assets/bot/alert-512.png'),
  medReminder: require('../../../assets/bot/med-reminder-512.png'),
  milestone: require('../../../assets/bot/milestone-512.png'),
  question: require('../../../assets/bot/question-512.png'),
  sleeping: require('../../../assets/bot/sleeping-512.png'),
};

export function BotAvatar({
  mood,
  size,
  style,
}: {
  mood: BotMood;
  size: number;
  style?: StyleProp<ImageStyle>;
}) {
  const source = size > 96 ? LARGE[mood] : SMALL[mood];
  return (
    <Image
      source={source}
      style={[{ width: size, height: size }, style]}
      resizeMode="contain"
      accessibilityIgnoresInvertColors
    />
  );
}
