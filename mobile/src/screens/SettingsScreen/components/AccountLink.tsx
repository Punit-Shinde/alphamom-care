import React from 'react';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, SectionTitle } from '../../../components/CommonUI';
import { COLORS } from '../../../theme';

export function AccountLink({ icon, title, subtitle, onOpen }: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  subtitle: string;
  onOpen: () => void;
}) {
  return (
    <TouchableOpacity activeOpacity={0.78} onPress={onOpen} accessibilityRole="button">
      <Card>
        <SectionTitle title={title} subtitle={subtitle} alone
          left={<Ionicons name={icon} size={22} color={COLORS.deepTeal} />}
          right={<Ionicons name="chevron-forward" size={20} color={COLORS.deepTeal} />} />
      </Card>
    </TouchableOpacity>
  );
}
