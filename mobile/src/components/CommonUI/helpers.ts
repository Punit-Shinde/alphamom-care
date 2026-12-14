import { StyleSheet, type ViewStyle } from 'react-native';

export const PADDING_STYLE_KEYS = new Set([
  'padding',
  'paddingTop',
  'paddingBottom',
  'paddingLeft',
  'paddingRight',
  'paddingVertical',
  'paddingHorizontal',
  'paddingStart',
  'paddingEnd',
]);

export function splitPaddingStyle(style?: ViewStyle): {
  outerStyle: ViewStyle;
  paddingStyle: ViewStyle;
} {
  if (!style) return { outerStyle: {}, paddingStyle: {} };
  const flat = StyleSheet.flatten(style) as Record<string, any>;
  const outerStyle: Record<string, any> = {};
  const paddingStyle: Record<string, any> = {};
  for (const [key, value] of Object.entries(flat)) {
    if (value === undefined) continue;
    if (PADDING_STYLE_KEYS.has(key)) {
      paddingStyle[key] = value;
    } else {
      outerStyle[key] = value;
    }
  }
  return {
    outerStyle: outerStyle as ViewStyle,
    paddingStyle: paddingStyle as ViewStyle,
  };
}
