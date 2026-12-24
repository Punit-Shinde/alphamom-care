import { ScrollView, StyleSheet, Text, TouchableOpacity, View, type ViewStyle } from 'react-native';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';

/**
 * Reusable pill-tab bar for sub-navigation inside screens, replacing multi-tap modal dropdowns.
 * The labels are spread evenly: the same space between two labels as from the edge to the first
 * and last one. When they don't fit, the bar scrolls sideways.
 */
export function SegmentedTabs({
  options,
  value,
  onChange,
  scrollable = false,
  style,
}: {
  options: Array<{ value: string; label: string }>;
  value: string;
  onChange: (val: string) => void;
  scrollable?: boolean;
  /** Kept for older callers: every tab bar is now spread evenly */
  centered?: boolean;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.segTabsWrap, !scrollable && styles.segTabsStretch, style]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.segScrollInner,
          styles.segScrollEven,
        ]}
      >
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <TouchableOpacity
              key={opt.value}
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
  segScrollInner: {
    flexDirection: 'row',
    gap: 6,
  },
  // Same space between two labels as at both ends. Between two labels there are two button
  // paddings (2 x 14) and the 6 gap; at an end the bar's 4 padding + 1 border + this 15 + one
  // button padding (14) make the same 34, plus the even share of free space on both
  segScrollEven: {
    flexGrow: 1,
    justifyContent: 'space-evenly',
    paddingHorizontal: 15,
  },
  segTabsWrap: {
    backgroundColor: PALETTE.grey[100],
    padding: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: PALETTE.grey[300],
    overflow: 'hidden',
  },
  segTabsStretch: {
    width: '100%',
  },
  segTabBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 36,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segTabBtnActive: {
    backgroundColor: COLORS.deepTeal,
  },
  segTabTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
    color: PALETTE.grey[700],
    textAlign: 'center',
  },
  segTabTxtActive: {
    color: '#FFFFFF',
  },
});
