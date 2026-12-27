import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '../CommonUI';
import type { AppIconName } from '../../utils/appIcons';
import { fs } from './styles';

/** A numbered card of the form, with an optional badge on the right of its title. */
export function FormCard({
  step,
  title,
  subtitle,
  badge,
  badgeIcon,
  children,
}: {
  step: number;
  title: string;
  subtitle: string;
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
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={fs.cardTitle}>{title}</Text>
          <Text style={fs.cardSubtitle}>{subtitle}</Text>
        </View>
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
      aria-selected={on}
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
      aria-selected={on}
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

/**
 * A number with − and + (and typed: ½, 1 1/2, 2.5). Starts from `startFrom` when empty, so a
 * weight starts at her last weight, not at zero.
 */
export function QuantityStepper({
  title,
  subtitle,
  value,
  step,
  onChange,
  minusLabel,
  plusLabel,
  min,
  max,
  startFrom,
  testID,
}: {
  title: string;
  subtitle?: string;
  value: string;
  step: number;
  onChange: (v: string) => void;
  minusLabel: string;
  plusLabel: string;
  /** Lowest value − goes to (default: one step) */
  min?: number;
  max?: number;
  /** Where − / + start when the box is empty */
  startFrom?: number;
  testID?: string;
}) {
  const n = Number(value);
  const lo = min ?? step;
  const bump = (d: number) => {
    const base = value.trim() !== '' && Number.isFinite(n) ? n : (startFrom ?? lo) - d;
    let next = Math.round((base + d) / step) * step;
    next = Math.max(lo, next);
    if (max != null) next = Math.min(max, next);
    onChange(String(Number(next.toFixed(2))));
  };
  return (
    <View style={fs.qtyBox} testID={testID}>
      <View style={{ flex: 1 }}>
        <Text style={fs.qtyTitle}>{title}</Text>
        {subtitle ? <Text style={fs.qtySub}>{subtitle}</Text> : null}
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

/** A labelled group of one-tap choices (chips, or big tiles), single or multiple choice. */
export function ChipGroup<V extends string>({
  label,
  options,
  value,
  onChange,
  tiles = false,
  error,
  testIDPrefix,
}: {
  label?: string;
  options: { value: V; label: string; icon?: AppIconName }[];
  /** One value, or a list for several choices */
  value: V | V[] | null | undefined;
  onChange: (v: V) => void;
  tiles?: boolean;
  error?: string;
  testIDPrefix?: string;
}) {
  const on = (v: V) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <View>
      {label ? <Text style={fs.label}>{label}</Text> : null}
      <View style={tiles ? [fs.row, { marginBottom: 12, flexWrap: 'wrap' }] : fs.wrap}>
        {options.map((o) =>
          tiles && o.icon ? (
            <IconTile
              key={o.value}
              testID={testIDPrefix ? `${testIDPrefix}-${o.value}` : undefined}
              icon={o.icon}
              label={o.label}
              on={on(o.value)}
              onPress={() => onChange(o.value)}
            />
          ) : (
            <IconChip
              key={o.value}
              testID={testIDPrefix ? `${testIDPrefix}-${o.value}` : undefined}
              icon={o.icon}
              label={o.label}
              on={on(o.value)}
              onPress={() => onChange(o.value)}
            />
          )
        )}
      </View>
      <FieldError text={error} />
    </View>
  );
}
