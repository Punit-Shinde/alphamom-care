import React from 'react';
import { Text, View } from 'react-native';
import { AppIcon } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import type { AppIconName } from '../../../utils/appIcons';
import type { Owner } from '../../../utils/doseDisplay';
import { styles } from '../styles';

export function SlideHeader({ icon, title, color = COLORS.deepTeal, children }: {
  icon: AppIconName;
  title: string;
  color?: string;
  children?: React.ReactNode;
}) {
  return (
    <View testID="hero-header" style={styles.attHead}>
      <AppIcon name={icon} size={18} color={color} />
      <Text style={[styles.attKind, { color }]}>{title}</Text>
      <View style={styles.headerNames}>{children}</View>
    </View>
  );
}

export function SlideOwner({ lang, motherName, owner }: { lang: Language; motherName?: string; owner: Owner }) {
  const self = owner.key === 'self';
  const name = self ? motherName?.trim() : owner.label;
  if (!name || (!self && name === t(lang, 'medForChild'))) return null;
  const { bg, border, fg } = owner.color;
  return (
    <View testID="hero-owner" style={[styles.attOwner, { backgroundColor: bg, borderColor: border }]}>
      <Text style={[styles.ownerName, { color: fg }]}>{name}</Text>
    </View>
  );
}

// The surrounding pressable owns navigation, including when the entire slide is tappable.
export function SlideLink({ label }: { label: string }) {
  return (
    <View testID="hero-link" style={[styles.actBtn, styles.actSecondaryBtn, styles.slideLink]}>
      <Text style={[styles.actTxt, { color: COLORS.deepTeal, flexShrink: 1 }]}>{label}</Text>
      <AppIcon name="open" size={18} color={COLORS.deepTeal} />
    </View>
  );
}
