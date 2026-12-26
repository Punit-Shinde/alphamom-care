import React from 'react';
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';
import { useOperation } from '../../stores/operations';
import { t, useLanguage } from '../../i18n/translations';
import { COLORS } from '../../theme';

/**
 * A dose's action buttons (Taken, Snooze, Skip). While an action for this dose is being saved,
 * from here or from a dialog, a spinner takes their place, so a second tap cannot repeat it.
 */
export function DoseActionGate({ id, style, children }: { id: string; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const lang = useLanguage();
  const operation = useOperation('POST', `/medicines/doses/${id}/action`);
  return (
    <View style={style}>
      {operation?.pending ? <ActivityIndicator color={COLORS.deepTeal} accessibilityLabel={t(lang, 'loading')} /> : children}
    </View>
  );
}
