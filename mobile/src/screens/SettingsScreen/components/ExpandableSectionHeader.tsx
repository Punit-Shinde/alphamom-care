import React from 'react';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SectionTitle } from '../../../components/CommonUI';
import { setTabSessionValue, useSessionState } from '../../../preferences/tabSessionState';
import { COLORS } from '../../../theme';

/**
 * Whether one Settings card is open. Only one card is open at a time: opening a card closes the
 * others. Kept while you move around the app (all closed at first).
 */
export function useSettingsCardOpen(id: string): [boolean, () => void] {
  const [openId] = useSessionState<string | null>('settings:openCard', null);
  const open = openId === id;
  // Through the shared store so the other cards hear about it and close
  const toggle = () => setTabSessionValue('settings:openCard', open ? null : id);
  return [open, toggle];
}

/** A Settings card's title that opens and closes the card's body. */
export function ExpandableSectionHeader({
  title,
  subtitle,
  left,
  expanded,
  onToggle,
}: {
  title: string;
  subtitle?: string;
  left?: React.ReactNode;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={title}
    >
      <SectionTitle
        title={title}
        subtitle={subtitle}
        left={left}
        divider={expanded}
        alone={!expanded}
        right={<Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={COLORS.deepTeal} />}
      />
    </TouchableOpacity>
  );
}
