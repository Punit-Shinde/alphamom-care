import { ScrollView, StyleSheet, Text, TouchableOpacity, View, type ViewStyle } from 'react-native';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';

/**
 * Reusable pill-tab bar for sub-navigation inside screens, replacing multi-tap modal dropdowns.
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
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.segTabsWrap, !scrollable && styles.segTabsStretch, style]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.segScrollInner,
          !scrollable && styles.segScrollGrow,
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
              style={[
                styles.segTabBtn,
                !scrollable && styles.segTabBtnGrow,
                active && styles.segTabBtnActive,
              ]}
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
  segScrollGrow: {
    flexGrow: 1,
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
  segTabBtnGrow: {
    flexGrow: 1,
    flexShrink: 0,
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
