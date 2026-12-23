import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '../../../../components/CommonUI';
import type { AppIconName } from '../../../../utils/appIcons';
import { fs } from './styles';

/** A numbered card of the form, with an optional badge on the right of its title. */
export function FormCard({
  step,
  title,
  badge,
  badgeIcon,
  children,
}: {
  step: number;
  title: string;
  badge?: string;
  badgeIcon?: AppIconName;
  children: React.ReactNode;
}) {
  return (
    <View style={fs.card}>
      <View style={fs.cardHead}>
        <View style={fs.stepBadge}>
          <Text style={fs.stepBadgeText}>{step}</Text>
        </View>
        <Text style={fs.cardTitle}>{title}</Text>
        {badge ? (
          <View style={fs.headBadge}>
            {badgeIcon ? <AppIcon name={badgeIcon} size={13} /> : null}
            <Text style={fs.headBadgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** A one-tap chip: an icon (optional) and its label. */
export function IconChip({
  label,
  icon,
  on,
  onPress,
  testID,
}: {
  label: string;
  icon?: AppIconName;
  on: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <TouchableOpacity
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[fs.chip, on && fs.chipOn]}
    >
      {icon ? <AppIcon name={icon} size={16} color={on ? '#FFFFFF' : undefined} /> : null}
      <Text style={[fs.chipText, on && fs.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

/** A large tile: icon above the label. */
export function IconTile({
  label,
  icon,
  on,
  onPress,
  testID,
}: {
  label: string;
  icon: AppIconName;
  on: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <TouchableOpacity
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[fs.tile, on && fs.tileOn]}
    >
      <AppIcon name={icon} size={24} />
      <Text style={[fs.tileText, on && fs.tileTextOn]} numberOfLines={2}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

/** Shown under a part of a card that needs fixing. */
export function FieldError({ text }: { text?: string }) {
  return text ? <Text style={fs.error}>{text}</Text> : null;
}

/** Amount per dose: − value +, and the value can also be typed (½, 1 1/2, 2.5). */
export function QuantityStepper({
  title,
  subtitle,
  value,
  step,
  onChange,
  minusLabel,
  plusLabel,
}: {
  title: string;
  subtitle: string;
  value: string;
  step: number;
  onChange: (v: string) => void;
  minusLabel: string;
  plusLabel: string;
}) {
  const n = Number(value);
  const bump = (d: number) => {
    const base = Number.isFinite(n) ? n : 1;
    const next = Math.max(step, Math.round((base + d) / step) * step);
    onChange(String(Number(next.toFixed(2))));
  };
  return (
    <View style={fs.qtyBox}>
      <View style={{ flex: 1 }}>
        <Text style={fs.qtyTitle}>{title}</Text>
        <Text style={fs.qtySub}>{subtitle}</Text>
      </View>
      <View style={fs.qtyCtrl}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={minusLabel} onPress={() => bump(-step)} style={fs.qtyBtn}>
          <AppIcon name="remove" size={20} />
        </TouchableOpacity>
        <TextInput
          value={value}
          onChangeText={(v) => onChange(v.replace(/[^\d./½¼¾ ]/g, '').slice(0, 8))}
          keyboardType="decimal-pad"
          style={fs.qtyInput}
          accessibilityLabel={title}
        />
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={plusLabel}
          onPress={() => bump(step)}
          style={[fs.qtyBtn, fs.qtyBtnPlus]}
        >
          <AppIcon name="add" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </View>
  );
}
