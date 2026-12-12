import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ImageSourcePropType,
  type ScrollViewProps,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Banner,
  Button as PaperButton,
  Chip,
  Dialog,
  HelperText,
  Portal,
  Surface,
  TextInput as PaperTextInput,
} from 'react-native-paper';
import { AlphaMomBrandSvg } from './AlphaMomBrandSvg';
import { PHARMACY_INFO } from '../constants/pharmacy';
import { t, translateFoodInstruction, useLanguage } from '../i18n/translations';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS, TYPOGRAPHY } from '../theme';

export const ILLUSTRATIONS = {
  heroMotherBaby: require('../../assets/illustrations/hero-mother-baby.jpg'),
  period: require('../../assets/illustrations/module-period.jpg'),
  periodHistory: require('../../assets/illustrations/period-history.jpg'),
  pregnancy: require('../../assets/illustrations/module-pregnancy.jpg'),
  ivfCare: require('../../assets/illustrations/ivf-care.jpg'),
  iuiCare: require('../../assets/illustrations/iui-care.jpg'),
  pregLogs: require('../../assets/illustrations/preg-logs.jpg'),
  medicine: require('../../assets/illustrations/module-medicine.jpg'),
  medSchedule: require('../../assets/illustrations/med-schedule.jpg'),
  medHistory: require('../../assets/illustrations/med-history.jpg'),
  childCare: require('../../assets/illustrations/module-childcare.jpg'),
  govVaccine: require('../../assets/illustrations/gov-vaccine.jpg'),
  customVaccine: require('../../assets/illustrations/custom-vaccine.jpg'),
  vaccineTimeline: require('../../assets/illustrations/vaccine-timeline.jpg'),
  childGrowth: require('../../assets/illustrations/child-growth.jpg'),
  devMilestones: require('../../assets/illustrations/dev-milestones.jpg'),
  pregHistory: require('../../assets/illustrations/preg-history.jpg'),
  doctorAvatar: require('../../assets/illustrations/doctor-avatar.jpg'),
  familyCare: require('../../assets/illustrations/family-care.jpg'),
  pharmacy: require('../../assets/illustrations/module-pharmacy.jpg'),
} as const;

/**
 * AlphaMom Care Brand Logo rendered via crisp vector SVG.
 */
export function AlphaMomLogo({
  size = 54,
  variant = 'badge',
}: {
  size?: number;
  variant?: 'badge' | 'mark';
}) {
  if (variant === 'mark') {
    return (
      <View
        style={{
          width: size,
          height: size,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <AlphaMomBrandSvg size={size} withBackground={false} zoomed={false} />
      </View>
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.26),
        overflow: 'hidden',
      }}
    >
      <AlphaMomBrandSvg size={size} withBackground zoomed />
    </View>
  );
}

/**
 * Animated logo loading indicator replacing generic ActivityIndicator spinners.
 */
export function AlphaMomLoader({
  label = 'AlphaMom Care',
  subtitle,
  size = 78,
  showText = true,
}: {
  label?: string;
  subtitle?: string;
  size?: number;
  /** false shows only the animated logo; `label` is still read out by screen readers */
  showText?: boolean;
}) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 950,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 950,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const logoScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.06] });
  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.24] });
  const ringOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.65, 0.16] });

  return (
    <View style={styles.loaderWrap} accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      <View style={styles.loaderStage}>
        <Animated.View
          style={[
            styles.loaderHalo,
            {
              width: size + 28,
              height: size + 28,
              borderRadius: Math.round((size + 28) * 0.34),
              transform: [{ scale: ringScale }],
              opacity: ringOpacity,
            },
          ]}
        />
        <Animated.View style={[styles.loaderLogoBox, { transform: [{ scale: logoScale }] }]}>
          <AlphaMomLogo size={size} />
        </Animated.View>
      </View>
      {showText ? <Text style={styles.loaderTitle}>{label}</Text> : null}
      {showText && subtitle ? <Text style={styles.loaderSub}>{subtitle}</Text> : null}
    </View>
  );
}

/**
 * AlphaMom Care Brand Emblem (transparent teal lotus cradle & mother-baby heart mark).
 */
export function AlphaMomEmblem({ size = 48 }: { size?: number }) {
  return <AlphaMomBrandSvg size={size} withBackground={false} zoomed />;
}

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  return (
    <Surface elevation={1} style={[styles.card, style]}>
      {children}
    </Surface>
  );
}

export function SectionTitle({
  title,
  subtitle,
  left,
  right,
  divider = true,
}: {
  title: string;
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  divider?: boolean;
}) {
  return (
    <View style={[styles.sectionHeaderWrap, divider && styles.sectionHeaderDivider]}>
      {left}
      <View style={{ flex: 1, flexShrink: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? (
          <Text style={styles.sectionSubtitle} numberOfLines={2} ellipsizeMode="tail">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export interface BreadcrumbItem {
  label: string;
  onPress?: () => void;
}

/**
 * Standard sub-page navigation header featuring an outlined Back button,
 * interactive breadcrumb trail, optional right badge/action, and header divider.
 */
export function SubPageHeader({
  breadcrumbs,
  onBack,
  title,
  subtitle,
  left,
  right,
  fullWidthAction,
  belowHeader,
}: {
  breadcrumbs: BreadcrumbItem[];
  onBack: () => void;
  title?: string;
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  fullWidthAction?: {
    label: string;
    onPress: () => void;
    tone?: 'teal' | 'outline' | 'cancel' | 'danger';
  };
  belowHeader?: React.ReactNode;
}) {
  const lang = useLanguage();
  const hasSecondRow = Boolean(title || subtitle || left || right || fullWidthAction);
  return (
    <View style={styles.subPageHeaderSurface}>
      <View style={styles.subPageHeaderInner}>
        <View style={styles.subPageTopRow}>
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel={t(lang, 'back')}
            style={styles.subPageBackBtn}
          >
            <Ionicons name="arrow-back" size={17} color={COLORS.deepTeal} />
          </TouchableOpacity>

          <View style={styles.breadcrumbRow} accessibilityRole="header">
            {breadcrumbs.map((bc, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <React.Fragment key={`${bc.label}-${idx}`}>
                  {idx > 0 ? (
                    <Ionicons
                      name="chevron-forward"
                      size={12}
                      color={PALETTE.grey[500]}
                      style={{ marginHorizontal: 3 }}
                    />
                  ) : null}
                  {bc.onPress && !isLast ? (
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={bc.onPress}
                      accessibilityRole="button"
                      style={styles.breadcrumbHit}
                    >
                      <Text style={styles.breadcrumbLink} numberOfLines={1}>
                        {bc.label}
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <Text
                      style={[styles.breadcrumbCurrent, !isLast && styles.breadcrumbLink]}
                      numberOfLines={1}
                    >
                      {bc.label}
                    </Text>
                  )}
                </React.Fragment>
              );
            })}
          </View>
        </View>

        {hasSecondRow && (title || subtitle || left || right) ? (
          <View style={styles.subPageTitleRow}>
            {left}
            <View style={{ flex: 1, flexShrink: 1 }}>
              {title ? (
                <Text style={styles.subPageTitle} numberOfLines={2} ellipsizeMode="tail">
                  {title}
                </Text>
              ) : null}
              {subtitle ? (
                <Text style={styles.subPageSubtitle} numberOfLines={2} ellipsizeMode="tail">
                  {subtitle}
                </Text>
              ) : null}
            </View>
            {right}
          </View>
        ) : null}
        {fullWidthAction ? (
          <View style={styles.subPageFullActionRow}>
            <PrimaryButton
              label={fullWidthAction.label}
              tone={fullWidthAction.tone}
              onPress={fullWidthAction.onPress}
              style={{ width: '100%' }}
            />
          </View>
        ) : null}

        {belowHeader ? <View style={styles.subPageBelowWrap}>{belowHeader}</View> : null}
      </View>
    </View>
  );
}

/**
 * Shared single-expand accordion header bar used in sub-page lists
 * (renders cleanly with stickyHeaderIndices when expanded).
 */
export function AccordionHeaderBar({
  title,
  count,
  indicator,
  expanded,
  onPress,
}: {
  title: string;
  count: number;
  indicator?: React.ReactNode;
  expanded: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      style={[styles.accordionHeaderBar, expanded && styles.accordionHeaderBarOpen]}
    >
      {indicator}
      <Text style={styles.accordionHeaderTitle} numberOfLines={2}>
        {title}
      </Text>
      <View style={styles.accordionCountPill}>
        <Text style={styles.accordionCountTxt}>{count}</Text>
      </View>
      <Ionicons
        name={expanded ? 'chevron-up' : 'chevron-down'}
        size={16}
        color={COLORS.deepTeal}
      />
    </TouchableOpacity>
  );
}

/** Standard single-line dialog header used in FormModal headers. */
export function DialogHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={{ flexShrink: 1 }}>
      <Text style={styles.dialogHeaderTitle}>{title}</Text>
      {subtitle ? (
        <Text style={styles.dialogHeaderSub} numberOfLines={2} ellipsizeMode="tail">
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Consistent compact action pill placed top-right inside card headers
 * (e.g. "+ Add", "Edit", "Hide") so every card places its action identically.
 */
export function HeaderActionButton({
  label,
  onPress,
  tone = 'teal',
}: {
  label: string;
  onPress: () => void;
  tone?: 'teal' | 'soft' | 'outline' | 'cancel' | 'peach' | 'pink';
}) {
  const palette =
    tone === 'peach'
      ? { bg: COLORS.peachDeep, fg: '#FFFFFF', border: COLORS.peachDeep }
      : tone === 'pink'
      ? { bg: COLORS.pinkDeep, fg: '#FFFFFF', border: COLORS.pinkDeep }
      : tone === 'outline'
      ? { bg: 'transparent', fg: COLORS.deepTeal, border: COLORS.deepTeal }
      : tone === 'cancel'
      ? { bg: 'transparent', fg: COLORS.ink, border: PALETTE.grey[400] }
      : tone === 'soft'
      ? { bg: 'transparent', fg: COLORS.deepTeal, border: COLORS.deepTeal }
      : { bg: COLORS.deepTeal, fg: '#FFFFFF', border: COLORS.deepTeal };

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={onPress}
      accessibilityRole="button"
      style={[
        styles.headerActionBtn,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <Text style={[styles.headerActionTxt, { color: palette.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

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

/**
 * Pharmacy-style compact summary navigation card that links to a dedicated sub-page.
 */
export function SummaryLinkCard({
  title,
  subtitle,
  imageSource,
  icon = 'list-outline',
  count,
  badgeText,
  badgeTone = 'teal',
  onPress,
}: {
  title: string;
  subtitle?: string;
  imageSource?: ImageSourcePropType;
  icon?: keyof typeof Ionicons.glyphMap;
  count?: number;
  badgeText?: string;
  badgeTone?: 'teal' | 'peach' | 'pink' | 'blue' | 'cobalt' | 'purple' | 'slate' | 'success' | 'warning' | 'danger' | 'info';
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      accessibilityRole="button"
      style={styles.summaryLinkCard}
    >
      {imageSource ? (
        <Image source={imageSource} style={styles.summaryLinkThumb} resizeMode="cover" />
      ) : (
        <View style={styles.summaryLinkIconBox}>
          <Ionicons name={icon} size={20} color={COLORS.deepTeal} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.summaryLinkTitle} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.summaryLinkSub} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {typeof count === 'number' ? (
        <View style={styles.accordionCountPill}>
          <Text style={styles.accordionCountTxt}>{count}</Text>
        </View>
      ) : badgeText ? (
        <PillBadge label={badgeText} tone={badgeTone} />
      ) : null}
      <Ionicons name="chevron-forward" size={16} color={COLORS.deepTeal} />
    </TouchableOpacity>
  );
}

export function JourneyMedicinesCard({
  medicines,
  contexts,
  title,
  onPress,
}: {
  medicines: any[];
  contexts: string[];
  title: string;
  onPress?: () => void;
}) {
  const { formatTime } = useDateTimePrefs();
  const lang = useLanguage();
  const filtered = medicines.filter(
    (m) => contexts.includes(m.journeyContext) || m.journeyContext === 'general'
  );
  if (onPress) {
    return (
      <SummaryLinkCard
        title={title}
        subtitle={t(lang, 'managedInMedModule')}
        imageSource={ILLUSTRATIONS.medicine}
        count={filtered.length}
        onPress={onPress}
      />
    );
  }
  return (
    <Card>
      <SectionTitle
        title={title}
        subtitle={t(lang, 'managedInMedModule')}
        left={<Image source={ILLUSTRATIONS.medicine} style={styles.miniIllus} resizeMode="cover" />}
      />
      {filtered.length === 0 ? (
        <Text style={styles.sectionSubtitle}>{t(lang, 'noActiveMedPhase')}</Text>
      ) : (
        filtered.map((m) => (
          <View key={m.id} style={styles.journeyMedRow}>
            <Text style={styles.journeyMedTitle}>
              {m.medicineName} {m.strength ? `(${m.strength})` : ''}
            </Text>
            <Text style={styles.sectionSubtitle}>
              {m.quantityValue} {m.quantityUnit} • {translateFoodInstruction(lang, m.foodInstruction, m.foodInstructionLabel)} •{' '}
              {(m.reminderTimes || []).map((tm: string) => formatTime(tm)).join(', ')}
            </Text>
          </View>
        ))
      )}
    </Card>
  );
}

export function JourneyMedicinesSubPage({
  title,
  medicines,
  contexts,
  parentBreadcrumb,
  onBack,
  onManage,
}: {
  title: string;
  medicines: any[];
  contexts: string[];
  parentBreadcrumb: string;
  onBack: () => void;
  onManage?: () => void;
}) {
  const { formatTime } = useDateTimePrefs();
  const lang = useLanguage();
  const filtered = medicines.filter(
    (m) => contexts.includes(m.journeyContext) || m.journeyContext === 'general'
  );
  return (
    <View style={styles.subPageShell}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: parentBreadcrumb, onPress: onBack },
          { label: title },
        ]}
        subtitle={t(lang, 'managedInMedModule')}
        fullWidthAction={
          onManage ? { label: t(lang, 'manageMedicinesBtn'), tone: 'outline', onPress: onManage } : undefined
        }
      />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.subPageScrollBody}
        showsVerticalScrollIndicator={false}
      >
        {filtered.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState
              imageSource={ILLUSTRATIONS.medicine}
              title={t(lang, 'noActiveMedPhase')}
              subtitle={t(lang, 'managedInMedModule')}
              compact
            />
          </Card>
        ) : (
          filtered.map((m) => (
            <View key={m.id} style={styles.subPageMedCard}>
              <Text style={styles.journeyMedTitle}>
                {m.medicineName} {m.strength ? `(${m.strength})` : ''}
              </Text>
              <Text style={styles.sectionSubtitle}>
                {m.quantityValue} {m.quantityUnit} •{' '}
                {translateFoodInstruction(lang, m.foodInstruction, m.foodInstructionLabel)} •{' '}
                {(m.reminderTimes || []).map((tm: string) => formatTime(tm)).join(', ')}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

export function PillBadge({
  label,
  tone = 'teal',
}: {
  label: string;
  tone?: 'teal' | 'peach' | 'pink' | 'blue' | 'cobalt' | 'purple' | 'slate' | 'success' | 'warning' | 'danger' | 'info';
}) {
  const map = {
    teal: { bg: COLORS.softAqua, fg: COLORS.deepTeal },
    peach: { bg: '#FFEEE2', fg: '#9A3F18' },
    pink: { bg: COLORS.lightPink, fg: COLORS.pinkDeep },
    blue: { bg: '#DBEAFE', fg: '#1E40AF' },
    cobalt: { bg: '#1D4ED8', fg: '#FFFFFF' },
    purple: { bg: '#F3E8FF', fg: '#6B21A8' },
    slate: { bg: '#E2E8F0', fg: '#1E293B' },
    info: { bg: PALETTE.info.lighter, fg: PALETTE.info.darker },
    success: { bg: PALETTE.success.lighter, fg: PALETTE.success.darker },
    warning: { bg: PALETTE.warning.lighter, fg: PALETTE.warning.darker },
    danger: { bg: PALETTE.error.lighter, fg: PALETTE.error.darker },
  }[tone];

  return (
    <Chip
      compact
      style={[styles.badge, { backgroundColor: map.bg }]}
      textStyle={[styles.badgeText, { color: map.fg }]}
    >
      {label}
    </Chip>
  );
}

const PADDING_STYLE_KEYS = new Set([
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

function splitPaddingStyle(style?: ViewStyle): {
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

export function PrimaryButton({
  label,
  onPress,
  disabled,
  tone = 'teal',
  style,
}: {
  label: string;
  onPress: () => void | Promise<unknown>;
  disabled?: boolean;
  tone?: 'teal' | 'peach' | 'pink' | 'danger' | 'outline' | 'cancel';
  style?: ViewStyle;
}) {
  const lang = useLanguage();
  const [busy, setBusy] = useState(false);
  const handlePress = async () => {
    setBusy(true);
    try {
      await onPress();
    } catch (err: any) {
      Alert.alert(t(lang, 'actionFailed'), err?.message || '');
    } finally {
      setBusy(false);
    }
  };
  const isOutlined = tone === 'outline' || tone === 'cancel';
  const bg =
    tone === 'teal'
      ? COLORS.deepTeal
      : tone === 'peach'
      ? COLORS.peachDeep
      : tone === 'pink'
      ? COLORS.pinkDeep
      : tone === 'danger'
      ? PALETTE.error.dark
      : 'transparent';
  const textColor =
    tone === 'cancel'
      ? COLORS.ink
      : tone === 'outline'
      ? COLORS.deepTeal
      : '#FFFFFF';
  const borderColor =
    tone === 'cancel'
      ? PALETTE.grey[400]
      : tone === 'outline'
      ? COLORS.deepTeal
      : bg;
  const { outerStyle } = splitPaddingStyle(style);

  return (
    <PaperButton
      mode={isOutlined ? 'outlined' : 'contained'}
      theme={{ roundness: 2.5 }}
      buttonColor={isOutlined ? 'transparent' : bg}
      textColor={textColor}
      disabled={disabled || busy}
      loading={busy}
      onPress={handlePress}
      style={[
        styles.button,
        isOutlined && { borderColor, borderWidth: 1.5 },
        (disabled || busy) && { opacity: 0.6 },
        outerStyle,
      ]}
      contentStyle={styles.buttonContent}
      labelStyle={[styles.buttonText, { color: textColor }]}
    >
      {label}
    </PaperButton>
  );
}

/**
 * Shared Paper outlined field trigger for Dropdowns, Date pickers, and Time pickers
 * so labels float cleanly on the top border identically to LabeledInput.
 */
export function OutlinedPickerField({
  label,
  value,
  icon,
  error,
  onPress,
  onClear,
  style,
}: {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  error?: string;
  onPress: () => void;
  onClear?: () => void;
  style?: ViewStyle;
}) {
  const hasClear = Boolean(onClear && value);
  return (
    <View style={[{ marginBottom: 12 }, style]}>
      <View style={{ position: 'relative' }}>
        <TouchableOpacity activeOpacity={0.78} onPress={onPress}>
          <View pointerEvents="none">
            <PaperTextInput
              mode="outlined"
              label={label}
              value={value}
              editable={false}
              error={Boolean(error)}
              outlineColor={COLORS.aquaBorder}
              activeOutlineColor={error ? PALETTE.error.dark : COLORS.deepTeal}
              textColor={COLORS.ink}
              outlineStyle={[styles.paperOutline, error ? styles.inputErrorOutline : null]}
              style={[styles.paperInput, error ? styles.paperInputError : null]}
              contentStyle={hasClear ? { paddingRight: 32 } : undefined}
              right={
                <PaperTextInput.Icon
                  icon={icon}
                  color={error ? PALETTE.error.dark : COLORS.deepTeal}
                />
              }
            />
          </View>
        </TouchableOpacity>
        {hasClear ? (
          <TouchableOpacity
            onPress={onClear}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={styles.pickerClearBtn}
            accessibilityLabel={`Clear ${label}`}
          >
            <Ionicons name="close-circle" size={18} color={PALETTE.grey[500]} />
          </TouchableOpacity>
        ) : null}
      </View>
      {error ? (
        <HelperText type="error" visible padding="none" style={styles.inputErrorText}>
          {error}
        </HelperText>
      ) : null}
    </View>
  );
}

export type SelectOption = {
  value: string;
  label: string;
};

/**
 * Clean single-select dropdown rendered with a Paper outlined floating label trigger
 * and elevated Minimals modal list.
 */
export function SelectDropdown({
  label,
  value,
  options,
  onChange,
  error,
  style,
}: {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  style?: ViewStyle;
}) {
  const lang = useLanguage();
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  return (
    <>
      <OutlinedPickerField
        label={label}
        value={selected ? selected.label : ''}
        icon="chevron-down"
        error={error}
        onPress={() => setOpen(true)}
        style={style}
      />

      <Modal
        visible={open}
        animationType="none"
        transparent
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setOpen(false)}
          style={styles.selectOverlay}
        >
          <View style={styles.selectModalCard} onStartShouldSetResponder={() => true}>
            <View style={styles.selectHeader}>
              <DialogHeader title={label} subtitle={t(lang, 'selectOptionSub')} />
            </View>
            <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
              {options.map((opt) => {
                const isActive = opt.value === value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    onPress={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    style={[styles.selectOptionRow, isActive && styles.selectOptionRowActive]}
                  >
                    <Text
                      style={[
                        styles.selectOptionText,
                        isActive && styles.selectOptionTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                    {isActive ? (
                      <Ionicons name="checkmark" size={18} color={COLORS.deepTeal} />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <View style={styles.dropdownFooter}>
              <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setOpen(false)} />
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

/**
 * Clean multi-select dropdown rendered with a Paper outlined floating label trigger
 * and interactive checkbox modal list.
 */
export function MultiSelectDropdown({
  label,
  values,
  options,
  onChange,
  error,
  style,
}: {
  label: string;
  values: string[];
  options: SelectOption[];
  onChange: (next: string[]) => void;
  error?: string;
  style?: ViewStyle;
}) {
  const lang = useLanguage();
  const [open, setOpen] = useState(false);
  const selectedLabels = options
    .filter((o) => values.includes(o.value))
    .map((o) => o.label)
    .join(', ');

  const toggleVal = (val: string) => {
    if (values.includes(val)) {
      onChange(values.filter((v) => v !== val));
    } else {
      onChange([...values, val]);
    }
  };

  return (
    <>
      <OutlinedPickerField
        label={label}
        value={selectedLabels}
        icon="chevron-down"
        error={error}
        onPress={() => setOpen(true)}
        style={style}
      />

      <Modal
        visible={open}
        animationType="none"
        transparent
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setOpen(false)}
          style={styles.selectOverlay}
        >
          <View style={styles.selectModalCard} onStartShouldSetResponder={() => true}>
            <View style={styles.selectHeader}>
              <DialogHeader title={label} subtitle={t(lang, 'selectOptionSub')} />
            </View>
            <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
              {options.map((opt) => {
                const checked = values.includes(opt.value);
                return (
                  <TouchableOpacity
                    key={opt.value}
                    onPress={() => toggleVal(opt.value)}
                    style={[styles.selectOptionRow, checked && styles.selectOptionRowActive]}
                  >
                    <View style={[styles.multiBox, checked && styles.multiBoxChecked]}>
                      {checked ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
                    </View>
                    <Text
                      style={[
                        styles.selectOptionText,
                        checked && styles.selectOptionTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <View style={styles.dropdownFooter}>
              <PrimaryButton label={t(lang, 'done')} onPress={() => setOpen(false)} />
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

/**
 * Collapsible container for optional or advanced medical form fields.
 * Starts collapsed by default so primary forms stay clean and unintimidating.
 */
export function CollapsibleSection({
  title = 'Advanced Medical Details',
  subtitle,
  badgeText,
  defaultExpanded = false,
  children,
}: {
  title?: string;
  subtitle?: string;
  badgeText?: string;
  defaultExpanded?: boolean;
  children: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <View style={styles.collapsibleWrap}>
      <TouchableOpacity
        activeOpacity={0.78}
        onPress={() => setExpanded((e) => !e)}
        style={[styles.collapsibleHeader, expanded && styles.collapsibleHeaderOpen]}
      >
        <View style={styles.collapsibleIconBox}>
          <Ionicons name="options-outline" size={17} color={COLORS.deepTeal} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.collapsibleTitle}>{title}</Text>
          {subtitle ? <Text style={styles.collapsibleSub}>{subtitle}</Text> : null}
        </View>
        {badgeText ? (
          <View style={styles.collapsibleBadge}>
            <Text style={styles.collapsibleBadgeTxt}>{badgeText}</Text>
          </View>
        ) : null}
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={19}
          color={COLORS.deepTeal}
        />
      </TouchableOpacity>
      {expanded ? <View style={styles.collapsibleBody}>{children}</View> : null}
    </View>
  );
}

/**
 * Shows the first `limit` items with a "Show all (n)" / "Show less" button, so long lists do not
 * push the next section far down the page. Pass items with the most relevant ones first.
 */
export function CollapsibleList<T>({
  items,
  limit = 3,
  renderItem,
}: {
  items: T[];
  limit?: number;
  renderItem: (item: T, index: number) => React.ReactNode;
}) {
  const lang = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? items : items.slice(0, limit);
  return (
    <>
      {visible.map((item, i) => (
        <React.Fragment key={String((item as any)?.id ?? i)}>{renderItem(item, i)}</React.Fragment>
      ))}
      {items.length > limit ? (
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => setExpanded((e) => !e)}
          style={styles.showMoreBtn}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
        >
          <Text style={styles.showMoreTxt}>
            {expanded ? t(lang, 'showLessItems') : `${t(lang, 'showAllItems')} (${items.length})`}
          </Text>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.deepTeal} />
        </TouchableOpacity>
      ) : null}
    </>
  );
}

export function LabeledInput({
  label,
  error,
  style,
  ...props
}: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <PaperTextInput
        mode="outlined"
        label={label}
        error={Boolean(error)}
        outlineColor={COLORS.aquaBorder}
        activeOutlineColor={error ? PALETTE.error.dark : COLORS.deepTeal}
        textColor={COLORS.ink}
        placeholderTextColor={PALETTE.grey[500]}
        outlineStyle={[
          styles.paperOutline,
          error ? styles.inputErrorOutline : null,
        ]}
        style={[styles.paperInput, error ? styles.paperInputError : null, style]}
        {...(props as any)}
      />
      {error ? (
        <HelperText type="error" visible padding="none" style={styles.inputErrorText}>
          {error}
        </HelperText>
      ) : null}
    </View>
  );
}

export function InfoNotice({
  text,
  tone = 'info',
}: {
  text: string;
  tone?: 'info' | 'warning' | 'error' | 'success' | 'aqua' | 'peach' | 'pink';
}) {
  const semanticTone =
    tone === 'aqua' ? 'info' : tone === 'peach' ? 'warning' : tone === 'pink' ? 'error' : tone;
  const map = {
    info: { bg: PALETTE.info.lightest, fg: PALETTE.info.darker, icon: 'information-circle-outline' as const },
    warning: { bg: PALETTE.warning.lightest, fg: PALETTE.warning.darker, icon: 'warning-outline' as const },
    error: { bg: PALETTE.error.lightest, fg: PALETTE.error.dark, icon: 'alert-circle-outline' as const },
    success: { bg: PALETTE.success.lightest, fg: PALETTE.success.darker, icon: 'checkmark-circle-outline' as const },
  }[semanticTone];

  return (
    <Banner
      visible
      elevation={0}
      actions={[]}
      icon={({ size }) => (
        <Ionicons name={map.icon} size={Math.min(size, 22)} color={map.fg} />
      )}
      style={[styles.notice, { backgroundColor: map.bg }]}
      contentStyle={styles.noticeContent}
    >
      <Text style={[styles.noticeText, { color: map.fg }]}>{text}</Text>
    </Banner>
  );
}

export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subShow = Keyboard.addListener(showEvent, (e) => {
      setHeight(e.endCoordinates?.height || 0);
    });
    const subHide = Keyboard.addListener(hideEvent, () => {
      setHeight(0);
    });
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);
  return height;
}

export function KeyboardAwareScrollView({
  children,
  style,
  contentContainerStyle,
  ...props
}: ScrollViewProps) {
  const kbHeight = useKeyboardHeight();
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      enabled={Platform.OS === 'ios'}
    >
      <ScrollView
        style={style}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          contentContainerStyle,
          kbHeight > 0 ? { paddingBottom: 140 } : null,
        ]}
        {...props}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function FormModal({
  visible,
  onRequestClose,
  animationType = 'none',
  stickyHeaderIndices,
  header,
  footer,
  children,
}: {
  visible: boolean;
  onRequestClose?: () => void;
  animationType?: 'slide' | 'fade' | 'none';
  stickyHeaderIndices?: number[];
  header?: React.ReactNode;
  footer?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const kbHeight = useKeyboardHeight();
  return (
    <Modal
      visible={visible}
      animationType={animationType}
      transparent
      statusBarTranslucent
      onRequestClose={onRequestClose}
    >
      <View
        style={[
          styles.formModalOverlay,
          {
            paddingBottom: Math.max(16, kbHeight + 10),
            justifyContent: kbHeight > 0 ? 'flex-end' : 'center',
          },
        ]}
      >
        <View style={styles.formModalCard}>
          {header ? <View style={styles.formModalHeader}>{header}</View> : null}
          {children ? (
            <ScrollView
              style={styles.formModalBody}
              keyboardShouldPersistTaps="always"
              showsVerticalScrollIndicator={false}
              stickyHeaderIndices={stickyHeaderIndices}
            >
              {children}
            </ScrollView>
          ) : null}
          {footer ? <View style={styles.formModalFooter}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

/** Partner pharmacy banner, shown on the Dashboard and the Medicines page. */
export function PharmacyCard({ onPress }: { onPress: () => void }) {
  const lang = useLanguage();
  return (
    <TouchableOpacity activeOpacity={0.86} style={styles.pharmacyCard} onPress={onPress}>
      <Image source={ILLUSTRATIONS.pharmacy} style={styles.pharmacyIllus} resizeMode="cover" />
      <View style={{ flex: 1 }}>
        <Text style={styles.pharmacyTitle}>{t(lang, 'yourPharmacyTitle')} • {PHARMACY_INFO.storeName}</Text>
        <Text style={styles.pharmacyDesc}>{t(lang, 'yourPharmacySub')}</Text>
      </View>
      <View style={styles.pharmacyPill}>
        <Text style={styles.pharmacyPillTxt}>{t(lang, 'openBtn')} →</Text>
      </View>
    </TouchableOpacity>
  );
}

/** Centered empty-state display paired with an existing module illustration or Ionicon. */
export function EmptyState({
  imageSource,
  icon = 'sparkles-outline',
  title,
  subtitle,
  compact = false,
}: {
  imageSource?: ImageSourcePropType;
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  compact?: boolean;
}) {
  const iconSize = compact ? 64 : 84;
  return (
    <View style={[styles.emptyStateBox, compact && styles.emptyStateBoxCompact]}>
      {imageSource ? (
        <Image
          source={imageSource}
          style={{ width: iconSize, height: iconSize, borderRadius: compact ? 18 : 22 }}
          resizeMode="cover"
        />
      ) : (
        <View
          style={[
            styles.emptyIconCircle,
            {
              width: compact ? 52 : 64,
              height: compact ? 52 : 64,
              borderRadius: compact ? 16 : 20,
            },
          ]}
        >
          <Ionicons name={icon} size={compact ? 24 : 30} color={COLORS.deepTeal} />
        </View>
      )}
      <Text style={styles.emptyStateTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptyStateSub}>{subtitle}</Text> : null}
    </View>
  );
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: 'danger' | 'teal';
  onConfirm: () => void | Promise<unknown>;
  onCancel: () => void;
}) {
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onCancel} style={styles.confirmCard}>
        <View style={styles.confirmHeader}>
          <DialogHeader title={title} />
        </View>
        <Dialog.Content style={styles.confirmContent}>
          <Text style={styles.confirmMessage}>{message}</Text>
        </Dialog.Content>
        <Dialog.Actions style={styles.confirmActions}>
          <PrimaryButton label={cancelLabel} tone="cancel" onPress={onCancel} style={{ flex: 1 }} />
          <PrimaryButton label={confirmLabel} tone={tone} onPress={onConfirm} style={{ flex: 1 }} />
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  pharmacyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: RADII.lg,
    padding: 13,
    borderWidth: 1,
    marginBottom: 12,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#F2FBF9',
    borderColor: COLORS.aquaBorder,
    ...SHADOWS.z12,
  },
  pharmacyIllus: { width: 54, height: 54, borderRadius: 15, backgroundColor: '#FFFFFF' },
  pharmacyTitle: { fontFamily: FONT_FAMILY.bold, fontSize: 15, color: COLORS.ink },
  pharmacyDesc: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted, marginTop: 2 },
  pharmacyPill: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: RADII.pill, backgroundColor: COLORS.deepTeal },
  pharmacyPillTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 11.5, color: '#FFFFFF' },
  showMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 8,
    paddingVertical: 9,
    borderRadius: RADII.md,
    backgroundColor: COLORS.softAqua,
  },
  showMoreTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: COLORS.deepTeal },
  loaderWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loaderStage: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  loaderHalo: {
    position: 'absolute',
    backgroundColor: COLORS.softAqua,
    borderWidth: 2,
    borderColor: PALETTE.info.light,
  },
  loaderLogoBox: {
    padding: 4,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    ...SHADOWS.card,
  },
  loaderTitle: {
    ...TYPOGRAPHY.h5,
    color: COLORS.deepTeal,
    marginTop: 6,
  },
  loaderSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.inkMuted,
    marginTop: 3,
  },
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: RADII.lg,
    padding: 16,
    marginBottom: 14,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    ...SHADOWS.z12,
  },
  journeyCardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  miniIllus: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.softAqua,
  },
  journeyMedRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  journeyMedTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 14,
    color: COLORS.ink,
  },
  sectionHeaderWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  sectionHeaderDivider: {
    paddingBottom: 10,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  sectionTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 17.5,
    lineHeight: 24,
    color: COLORS.ink,
    flexShrink: 1,
  },
  sectionSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 19,
    color: PALETTE.grey[700],
    marginTop: 2,
    flexShrink: 1,
  },
  dialogHeaderTitle: {
    fontFamily: FONT_FAMILY.extraBold,
    fontSize: 18,
    color: COLORS.deepTeal,
  },
  dialogHeaderSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    color: PALETTE.grey[700],
    marginTop: 2,
  },
  headerActionBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    minHeight: 36,
    borderRadius: RADII.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerActionTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
  },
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
  badge: {
    borderRadius: RADII.pill,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
    marginVertical: 2,
    marginHorizontal: 6,
  },
  button: {
    borderRadius: RADII.sm,
    justifyContent: 'center',
  },
  buttonContent: {
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  buttonText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 14.5,
    lineHeight: 20,
    marginVertical: 0,
    marginHorizontal: 0,
    letterSpacing: 0,
  },
  paperInput: {
    backgroundColor: PALETTE.grey[50],
    fontSize: 15,
    fontFamily: FONT_FAMILY.regular,
  },
  paperInputError: {
    backgroundColor: '#FFF9FA',
  },
  paperOutline: {
    borderRadius: RADII.sm,
    borderWidth: 1.2,
  },
  inputErrorOutline: {
    borderWidth: 1.5,
  },
  inputErrorText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
    color: PALETTE.error.dark,
    marginTop: 4,
  },
  pickerClearBtn: {
    position: 'absolute',
    right: 40,
    top: 6,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    zIndex: 3,
  },
  selectOverlay: {
    flex: 1,
    backgroundColor: 'rgba(20,26,33,0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  selectModalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    ...SHADOWS.dropdown,
  },
  selectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
    gap: 8,
  },
  selectModalTitle: {
    flex: 1,
    fontFamily: FONT_FAMILY.extraBold,
    fontSize: 18,
    color: COLORS.deepTeal,
  },
  dropdownFooter: {
    marginTop: 10,
    paddingTop: 6,
  },
  selectOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: RADII.sm,
    marginBottom: 4,
    gap: 10,
  },
  selectOptionRowActive: {
    backgroundColor: COLORS.softAqua,
  },
  selectOptionText: {
    flex: 1,
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14.5,
    color: COLORS.ink,
  },
  selectOptionTextActive: {
    color: COLORS.deepTeal,
    fontFamily: FONT_FAMILY.bold,
  },
  multiBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.pastelTeal,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  multiBoxChecked: {
    backgroundColor: COLORS.deepTeal,
    borderColor: COLORS.deepTeal,
  },
  collapsibleWrap: {
    marginBottom: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: PALETTE.grey[300],
    backgroundColor: PALETTE.grey[100],
    overflow: 'hidden',
  },
  collapsibleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 10,
  },
  collapsibleHeaderOpen: {
    backgroundColor: COLORS.softAqua,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.aquaBorder,
  },
  collapsibleIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.z1,
  },
  collapsibleTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 13.5,
    color: COLORS.deepTeal,
  },
  collapsibleSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11.5,
    color: COLORS.inkMuted,
  },
  collapsibleBadge: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
  },
  collapsibleBadgeTxt: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
    color: COLORS.deepTeal,
  },
  collapsibleBody: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 2,
    backgroundColor: '#FFFFFF',
  },
  notice: {
    borderRadius: RADII.md,
    marginBottom: 12,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    overflow: 'hidden',
  },
  noticeContent: {
    paddingVertical: 0,
  },
  noticeText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  confirmCard: {
    maxWidth: 400,
    alignSelf: 'center',
    width: '92%',
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.lg,
    ...SHADOWS.dialog,
  },
  confirmHeader: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  confirmContent: {
    paddingTop: 12,
    paddingHorizontal: 20,
  },
  confirmMessage: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.inkMuted,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 16,
    paddingTop: 4,
  },
  formModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(20,26,33,0.52)',
    paddingHorizontal: 14,
    paddingTop: 32,
  },
  formModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.lg,
    padding: 16,
    maxHeight: '90%',
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    ...SHADOWS.dialog,
  },
  formModalHeader: {
    paddingBottom: 10,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  formModalBody: {
    flexShrink: 1,
  },
  formModalFooter: {
    paddingTop: 8,
    marginTop: 8,
  },
  emptyStateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    paddingHorizontal: 14,
    gap: 8,
  },
  emptyStateBoxCompact: {
    paddingVertical: 12,
    gap: 6,
  },
  emptyIconCircle: {
    backgroundColor: COLORS.softAqua,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyStateTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13.5,
    color: PALETTE.grey[700],
    textAlign: 'center',
    lineHeight: 19,
  },
  emptyStateSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    color: COLORS.inkMuted,
    textAlign: 'center',
    lineHeight: 17,
  },
  subPageHeaderSurface: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 9,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  subPageHeaderInner: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  subPageTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  subPageBackBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.softAqua,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...SHADOWS.z1,
  },
  breadcrumbRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
    overflow: 'hidden',
  },
  breadcrumbHit: {
    paddingVertical: 4,
    flexShrink: 1,
  },
  breadcrumbLink: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    color: COLORS.deepTeal,
    flexShrink: 1,
  },
  breadcrumbCurrent: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
    color: COLORS.ink,
    flexShrink: 2,
  },
  subPageFullActionRow: {
    marginTop: 8,
  },
  subPageTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  subPageTitle: {
    fontFamily: FONT_FAMILY.extraBold,
    fontSize: 16.5,
    lineHeight: 22,
    color: COLORS.ink,
  },
  subPageSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 17,
    color: PALETTE.grey[700],
    marginTop: 1,
  },
  subPageBelowWrap: {
    marginTop: 8,
  },
  accordionHeaderBar: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    marginBottom: 8,
    zIndex: 2,
  },
  accordionHeaderBarOpen: {
    backgroundColor: COLORS.softAqua,
    borderColor: COLORS.deepTeal,
  },
  accordionHeaderTitle: {
    flex: 1,
    fontFamily: FONT_FAMILY.extraBold,
    fontSize: 13.5,
    color: COLORS.deepTeal,
  },
  accordionCountPill: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    paddingHorizontal: 8,
    paddingVertical: 2,
    minWidth: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accordionCountTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 11,
    color: COLORS.deepTeal,
  },
  summaryLinkCard: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    borderRadius: RADII.lg,
    padding: 13,
    marginBottom: 12,
    ...SHADOWS.z1,
  },
  summaryLinkThumb: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.softAqua,
  },
  summaryLinkIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.softAqua,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryLinkTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 14.5,
    color: COLORS.ink,
  },
  summaryLinkSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    color: PALETTE.grey[700],
    marginTop: 2,
  },
  subPageShell: {
    flex: 1,
    backgroundColor: COLORS.appBg,
  },
  subPageScrollBody: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
  },
  subPageMedCard: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    padding: 14,
    marginBottom: 8,
    ...SHADOWS.z1,
  },
});
