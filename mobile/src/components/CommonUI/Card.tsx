import React from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';
import { Surface } from 'react-native-paper';
import { COLORS, PALETTE, RADII, SHADOWS } from '../../theme';

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  return (
    <Surface elevation={1} style={[styles.card, style]}>
      {children}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: RADII.lg,
    padding: 16,
    marginBottom: 14,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    ...SHADOWS.z12,
  },
});
