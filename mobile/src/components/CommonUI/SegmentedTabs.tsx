import { ScrollView, StyleSheet, Text, TouchableOpacity, View, type ViewStyle } from 'react-native';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../../theme';

/**
 * Reusable pill-tab bar for sub-navigation inside screens.
 * Tabs expand evenly to fill the track edge-to-edge without shrinking labels,
 * and scroll horizontally when options exceed available width.
 */
export function SegmentedTabs({
  options,
  value,
  onChange,
  scrollable = false,
  style,
}: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (val: string) => void;
  scrollable?: boolean;
  /** Kept for older callers */
  centered?: boolean;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.segTabsWrap, !scrollable && styles.segTabsStretch, style]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.segScrollInner}
      >
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <TouchableOpacity
              key={opt.value}
              activeOpacity={0.82}
              onPress={() => onChange(opt.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.segTabBtn, active && styles.segTabBtnActive]}
            >
              <Text
                style={[styles.segTabTxt, active && styles.segTabTxtActive]}
                numberOfLines={1}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  segTabsWrap: {
    backgroundColor: PALETTE.grey[200],
    padding: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: PALETTE.grey[300],
    overflow: 'hidden',
  },
  segTabsStretch: {
    width: '100%',
  },
  segScrollInner: {
    flexGrow: 1,
    flexDirection: 'row',
    gap: 4,
  },
  segTabBtn: {
    flexGrow: 1,
    flexShrink: 0,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 38,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segTabBtnActive: {
    backgroundColor: COLORS.deepTeal,
    ...SHADOWS.z4,
  },
  segTabTxt: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13,
    color: PALETTE.grey[700],
    textAlign: 'center',
  },
  segTabTxtActive: {
    fontFamily: FONT_FAMILY.bold,
    color: '#FFFFFF',
  },
});
