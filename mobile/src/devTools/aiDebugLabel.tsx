import React from 'react';
import { Text } from 'react-native';
import { COLORS } from '../theme';
import { useAnswerPathLabel } from './aiDebug';

/** Tiny grey "path: ..." under an Alphi reply, only while the tester switch is on. */
export function AnswerPathLabel({ messageId }: { messageId: string }) {
  const label = useAnswerPathLabel(messageId);
  if (!label) return null;
  return (
    <Text style={{ fontSize: 10, color: COLORS.inkMuted, marginTop: 4 }} numberOfLines={2} testID="alphi-answer-path">
      {label}
    </Text>
  );
}
