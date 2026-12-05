import { MD3LightTheme, type MD3Theme } from 'react-native-paper';

export const COLORS = {
  pastelTeal: '#5BB5B5',
  deepTeal: '#2B6E70',
  softAqua: '#E1F5F2',
  aquaBorder: '#B7E4DF',
  peach: '#FFD8BE',
  peachDeep: '#C96A3B',
  lightPink: '#FBE2E6',
  pinkDeep: '#B54860',
  cream: '#FFF9F4',
  cardBg: '#FFFFFF',
  ink: '#1E343B',
  inkMuted: '#5B7078',
  border: '#E7EFEF',
  success: '#2E8B57',
  successBg: '#E6F5EC',
  warning: '#C97A16',
  warningBg: '#FFF4E0',
  danger: '#C64343',
  dangerBg: '#FCEAEA',
};

export const SHADOW = {
  shadowColor: '#2B6E70',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.08,
  shadowRadius: 12,
  elevation: 3,
};

export const RADII = {
  sm: 10,
  md: 16,
  lg: 22,
  pill: 999,
};

export const PAPER_THEME: MD3Theme = {
  ...MD3LightTheme,
  roundness: 4,
  colors: {
    ...MD3LightTheme.colors,
    primary: COLORS.deepTeal,
    onPrimary: '#FFFFFF',
    primaryContainer: COLORS.softAqua,
    onPrimaryContainer: COLORS.ink,
    secondary: COLORS.pastelTeal,
    onSecondary: '#FFFFFF',
    secondaryContainer: COLORS.peach,
    onSecondaryContainer: COLORS.peachDeep,
    tertiary: COLORS.pinkDeep,
    tertiaryContainer: COLORS.lightPink,
    background: COLORS.cream,
    surface: COLORS.cardBg,
    surfaceVariant: COLORS.softAqua,
    onSurface: COLORS.ink,
    onSurfaceVariant: COLORS.inkMuted,
    outline: COLORS.border,
    outlineVariant: COLORS.aquaBorder,
    error: COLORS.danger,
    errorContainer: COLORS.dangerBg,
  },
};
