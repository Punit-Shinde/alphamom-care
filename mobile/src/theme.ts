import { configureFonts, MD3LightTheme, type MD3Theme } from 'react-native-paper';

/**
 * Minimals-inspired Info, Success, Warning, Error & Grey neutral palette
 * harmoniously paired with AlphaMom Care's warm maternal palette.
 */
// `lightest` is for large surfaces (alerts, stat tiles); `lighter` for buttons, badges and borders.
export const PALETTE = {
  info: {
    lightest: '#E6FAF8',
    lighter: '#CCF6F4',
    light: '#5CE1E6',
    main: '#14B5C0',
    dark: '#149BA6',
    darker: '#1F7177',
  },
  success: {
    lightest: '#EBFAEC',
    lighter: '#D3FCD2',
    light: '#77ED8B',
    main: '#22C55E',
    dark: '#118D57',
    darker: '#065E49',
  },
  warning: {
    lightest: '#FFF9E6',
    lighter: '#FFF5CC',
    light: '#FFD666',
    main: '#FFAB00',
    dark: '#B76E00',
    darker: '#7A4100',
  },
  error: {
    lightest: '#FFF1EC',
    lighter: '#FFE9D5',
    light: '#FFAC82',
    main: '#FF5630',
    dark: '#B71D18',
    darker: '#7A0916',
  },
  grey: {
    50: '#FCFDFD',
    100: '#F9FAFB',
    200: '#F4F6F8',
    300: '#DFE3E8',
    400: '#C4CDD5',
    500: '#919EAB',
    600: '#637381',
    700: '#454F5B',
    800: '#1C252E',
    900: '#141A21',
  },
  text: {
    primary: '#1C252E',
    secondary: '#637381',
    disabled: '#919EAB',
  },
};

export const COLORS = {
  pastelTeal: '#14B5C0',
  deepTeal: '#149BA6',
  softAqua: '#E6FAF8',
  aquaBorder: '#B2E5E2',
  peach: '#FFD8BE',
  peachDeep: '#C96A3B',
  lightPink: '#FBE2E6',
  pinkDeep: '#B54860',
  lavender: '#F8F4FE',
  lavenderBorder: '#DDD0F8',
  lavenderDeep: '#6D4AA6',
  cream: '#FFF9F4',
  appBg: '#EFF9FA',
  cardBg: '#FFFFFF',
  ink: PALETTE.grey[800],
  inkMuted: PALETTE.grey[600],
  inkDisabled: PALETTE.grey[500],
  border: PALETTE.grey[300],
  info: PALETTE.info.dark,
  infoMain: PALETTE.info.main,
  infoLight: PALETTE.info.light,
  infoBg: PALETTE.info.lighter,
  success: PALETTE.success.dark,
  successMain: PALETTE.success.main,
  successLight: PALETTE.success.light,
  successBg: PALETTE.success.lighter,
  warning: PALETTE.warning.dark,
  warningMain: PALETTE.warning.main,
  warningLight: PALETTE.warning.light,
  warningBg: PALETTE.warning.lighter,
  danger: PALETTE.error.dark,
  dangerMain: PALETTE.error.main,
  dangerLight: PALETTE.error.light,
  dangerBg: PALETTE.error.lighter,
};

/** Divider below a card's title and subtitle. The container controls spacing after it. */
export const HEADER_DIVIDER = {
  borderBottomColor: PALETTE.grey[200],
  borderBottomWidth: 1,
  paddingBottom: 10,
} as const;

/** Inset rule for record cards whose heading spans several sibling elements. */
export const RECORD_DIVIDER = {
  height: 1,
  backgroundColor: HEADER_DIVIDER.borderBottomColor,
  marginTop: 8,
  marginBottom: 4,
} as const;

export const FONT_FAMILY = {
  regular: 'PublicSans_400Regular',
  semiBold: 'PublicSans_600SemiBold',
  bold: 'PublicSans_700Bold',
  extraBold: 'PublicSans_800ExtraBold',
};

export const TYPOGRAPHY = {
  h1: { fontFamily: FONT_FAMILY.extraBold, fontSize: 40, lineHeight: 50, color: PALETTE.text.primary },
  h2: { fontFamily: FONT_FAMILY.extraBold, fontSize: 32, lineHeight: 43, color: PALETTE.text.primary },
  h3: { fontFamily: FONT_FAMILY.bold, fontSize: 24, lineHeight: 36, color: PALETTE.text.primary },
  h4: { fontFamily: FONT_FAMILY.bold, fontSize: 20, lineHeight: 30, color: PALETTE.text.primary },
  h5: { fontFamily: FONT_FAMILY.bold, fontSize: 18, lineHeight: 27, color: PALETTE.text.primary },
  h6: { fontFamily: FONT_FAMILY.semiBold, fontSize: 17, lineHeight: 26, color: PALETTE.text.primary },
  subtitle1: { fontFamily: FONT_FAMILY.semiBold, fontSize: 16, lineHeight: 24, color: PALETTE.text.primary },
  subtitle2: { fontFamily: FONT_FAMILY.semiBold, fontSize: 14, lineHeight: 22, color: PALETTE.text.primary },
  body1: { fontFamily: FONT_FAMILY.regular, fontSize: 16, lineHeight: 24, color: PALETTE.text.primary },
  body2: { fontFamily: FONT_FAMILY.regular, fontSize: 14, lineHeight: 22, color: PALETTE.text.secondary },
  caption: { fontFamily: FONT_FAMILY.regular, fontSize: 12, lineHeight: 18, color: PALETTE.text.secondary },
  overline: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: 0.8,
    textTransform: 'uppercase' as const,
    color: PALETTE.text.secondary,
  },
  button: { fontFamily: FONT_FAMILY.bold, fontSize: 14, lineHeight: 24 },
};

const makeNeutralShadow = (offsetY: number, opacity: number, radius: number, elevation: number) => ({
  shadowColor: PALETTE.grey[500],
  shadowOffset: { width: 0, height: offsetY },
  shadowOpacity: opacity,
  shadowRadius: radius,
  elevation,
});

const makeColorShadow = (color: string) => ({
  shadowColor: color,
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.24,
  shadowRadius: 16,
  elevation: 6,
});

export const SHADOWS = {
  z1: makeNeutralShadow(1, 0.14, 2, 1),
  z4: makeNeutralShadow(4, 0.16, 8, 3),
  z8: makeNeutralShadow(8, 0.16, 16, 5),
  z12: makeNeutralShadow(12, 0.18, 24, 7),
  z16: makeNeutralShadow(16, 0.2, 32, 9),
  z20: makeNeutralShadow(20, 0.22, 40, 11),
  z24: makeNeutralShadow(24, 0.24, 48, 13),
  card: makeNeutralShadow(6, 0.14, 14, 3),
  dropdown: makeNeutralShadow(12, 0.2, 22, 8),
  dialog: makeNeutralShadow(20, 0.24, 36, 12),
  primary: makeColorShadow(COLORS.deepTeal),
  secondary: makeColorShadow(COLORS.pastelTeal),
  info: makeColorShadow(PALETTE.info.main),
  success: makeColorShadow(PALETTE.success.main),
  warning: makeColorShadow(PALETTE.warning.main),
  error: makeColorShadow(PALETTE.error.main),
};

export const SHADOW = SHADOWS.card;

export const RADII = {
  sm: 10,
  md: 16,
  lg: 22,
  pill: 999,
};

const PAPER_FONTS = configureFonts({
  config: {
    displayLarge: { fontFamily: FONT_FAMILY.extraBold, fontWeight: '800' },
    displayMedium: { fontFamily: FONT_FAMILY.extraBold, fontWeight: '800' },
    displaySmall: { fontFamily: FONT_FAMILY.bold, fontWeight: '700' },
    headlineLarge: { fontFamily: FONT_FAMILY.bold, fontWeight: '700' },
    headlineMedium: { fontFamily: FONT_FAMILY.bold, fontWeight: '700' },
    headlineSmall: { fontFamily: FONT_FAMILY.bold, fontWeight: '700' },
    titleLarge: { fontFamily: FONT_FAMILY.bold, fontWeight: '700' },
    titleMedium: { fontFamily: FONT_FAMILY.semiBold, fontWeight: '600' },
    titleSmall: { fontFamily: FONT_FAMILY.semiBold, fontWeight: '600' },
    labelLarge: { fontFamily: FONT_FAMILY.semiBold, fontWeight: '600' },
    labelMedium: { fontFamily: FONT_FAMILY.semiBold, fontWeight: '600' },
    labelSmall: { fontFamily: FONT_FAMILY.semiBold, fontWeight: '600' },
    bodyLarge: { fontFamily: FONT_FAMILY.regular, fontWeight: '400' },
    bodyMedium: { fontFamily: FONT_FAMILY.regular, fontWeight: '400' },
    bodySmall: { fontFamily: FONT_FAMILY.regular, fontWeight: '400' },
  },
});

export const PAPER_THEME: MD3Theme = {
  ...MD3LightTheme,
  roundness: 4,
  fonts: PAPER_FONTS,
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
    background: COLORS.appBg,
    surface: COLORS.cardBg,
    surfaceVariant: PALETTE.grey[100],
    onSurface: COLORS.ink,
    onSurfaceVariant: COLORS.inkMuted,
    outline: COLORS.border,
    outlineVariant: COLORS.aquaBorder,
    error: COLORS.danger,
    errorContainer: COLORS.dangerBg,
  },
};

/**
 * Space at the bottom of every page so its last item scrolls clear of the floating bottom
 * navigation, which sits over the page without a background strip.
 */
export const NAV_CLEARANCE = 108;
