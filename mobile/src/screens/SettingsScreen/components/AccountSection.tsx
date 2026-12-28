import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, SectionTitle } from '../../../components/CommonUI';
import { COLORS, HEADER_DIVIDER } from '../../../theme';

/**
 * A Settings card that opens in place instead of leading to another page. The parent decides
 * which one is open (only one at a time) and gets its position, to scroll it to the top.
 */
export function AccountSection({ icon, title, subtitle, open, onToggle, onLayoutY, children }: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  subtitle: string;
  open: boolean;
  onToggle: () => void;
  onLayoutY: (y: number) => void;
  children: React.ReactNode;
}) {
  return (
    <View onLayout={(e) => onLayoutY(e.nativeEvent.layout.y)}>
      <Card>
        <TouchableOpacity activeOpacity={0.78} onPress={onToggle} accessibilityRole="button"
          aria-expanded={open} accessibilityLabel={title}>
          <SectionTitle title={title} subtitle={subtitle} alone
            left={<Ionicons name={icon} size={22} color={COLORS.deepTeal} />}
            right={<Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={COLORS.deepTeal} />} />
        </TouchableOpacity>
        {open ? <View style={[HEADER_DIVIDER, { paddingBottom: 0, marginTop: 12, marginBottom: 14 }]} /> : null}
        {open ? children : null}
      </Card>
    </View>
  );
}
