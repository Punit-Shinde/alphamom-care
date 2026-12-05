import React, { useEffect, useState } from 'react';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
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
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { COLORS, RADII, SHADOW } from '../theme';

const APP_ICON_ASSET = require('../../assets/icon.png');

/**
 * AlphaMom Care Brand Logo using the generated app icon asset.
 */
export function AlphaMomLogo({ size = 54 }: { size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.26),
        overflow: 'hidden',
      }}
    >
      <Image
        source={APP_ICON_ASSET}
        style={{
          width: size,
          height: size,
          transform: [{ scale: 1.38 }],
        }}
        resizeMode="cover"
        accessibilityLabel="AlphaMom Care Logo"
      />
    </View>
  );
}

/**
 * Custom AlphaMom Care Brand Emblem (Warm botanical lotus cradle & mother-baby heart curve).
 */
export function AlphaMomEmblem({ size = 48 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#7FD1CE" />
          <Stop offset="1" stopColor="#FFD6BA" />
        </LinearGradient>
        <LinearGradient id="petalGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="1" stopColor="#FBE2E6" />
        </LinearGradient>
      </Defs>
      <Circle cx="50" cy="50" r="46" fill="url(#bgGrad)" />
      <Path
        d="M22 60 C22 77, 42 84, 50 84 C58 84, 78 77, 78 60 C68 68, 57 70, 50 70 C43 70, 32 68, 22 60 Z"
        fill="#FFFFFF"
        opacity="0.92"
      />
      <Path
        d="M50 66 C34 55, 28 42, 36 33 C41 28, 48 31, 50 37 C52 31, 59 28, 64 33 C72 42, 66 55, 50 66 Z"
        fill="url(#petalGrad)"
      />
      <Circle cx="50" cy="24" r="6" fill="#FFFFFF" />
    </Svg>
  );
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

export function SectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function JourneyMedicinesCard({
  medicines,
  contexts,
  title,
}: {
  medicines: any[];
  contexts: string[];
  title: string;
}) {
  const { formatTime } = useDateTimePrefs();
  const filtered = medicines.filter(
    (m) => contexts.includes(m.journeyContext) || m.journeyContext === 'general'
  );
  return (
    <Card>
      <SectionTitle title={title} subtitle="Managed in Medicine Reminder module" />
      {filtered.length === 0 ? (
        <Text style={styles.sectionSubtitle}>No active medicines in this phase yet.</Text>
      ) : (
        filtered.map((m) => (
          <View
            key={m.id}
            style={{
              paddingVertical: 8,
              borderBottomWidth: 1,
              borderBottomColor: COLORS.border,
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: '700', color: COLORS.ink }}>
              {m.medicineName} {m.strength ? `(${m.strength})` : ''}
            </Text>
            <Text style={styles.sectionSubtitle}>
              {m.quantityValue} {m.quantityUnit} • {m.foodInstructionLabel} • Times:{' '}
              {(m.reminderTimes || []).map((tm: string) => formatTime(tm)).join(', ')}
            </Text>
          </View>
        ))
      )}
    </Card>
  );
}

export function PillBadge({
  label,
  tone = 'teal',
}: {
  label: string;
  tone?: 'teal' | 'peach' | 'pink' | 'success' | 'warning' | 'danger';
}) {
  const map = {
    teal: { bg: COLORS.softAqua, fg: COLORS.deepTeal },
    peach: { bg: COLORS.peach, fg: COLORS.peachDeep },
    pink: { bg: COLORS.lightPink, fg: COLORS.pinkDeep },
    success: { bg: COLORS.successBg, fg: COLORS.success },
    warning: { bg: COLORS.warningBg, fg: COLORS.warning },
    danger: { bg: COLORS.dangerBg, fg: COLORS.danger },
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
  onPress: () => void;
  disabled?: boolean;
  tone?: 'teal' | 'peach' | 'danger' | 'outline';
  style?: ViewStyle;
}) {
  const bg =
    tone === 'teal'
      ? COLORS.deepTeal
      : tone === 'peach'
      ? COLORS.peachDeep
      : tone === 'danger'
      ? COLORS.danger
      : 'transparent';
  const textColor = tone === 'outline' ? COLORS.deepTeal : '#FFFFFF';
  const borderColor = tone === 'outline' ? COLORS.pastelTeal : bg;
  const { outerStyle, paddingStyle } = splitPaddingStyle(style);
  const hasCustomPadding = Object.keys(paddingStyle).length > 0;

  return (
    <PaperButton
      mode={tone === 'outline' ? 'outlined' : 'contained'}
      compact={hasCustomPadding}
      buttonColor={tone === 'outline' ? 'transparent' : bg}
      textColor={textColor}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        tone === 'outline' && { borderColor, borderWidth: 1.5 },
        disabled && { opacity: 0.6 },
        outerStyle,
      ]}
      contentStyle={[styles.buttonContent, paddingStyle]}
      labelStyle={[styles.buttonText, { color: textColor }]}
    >
      {label}
    </PaperButton>
  );
}

export type SelectOption = {
  value: string;
  label: string;
};

/**
 * Clean single-select dropdown menu rendered in a modal list so long option sets
 * (frequencies, appointment types, journeys) stay compact inside forms.
 */
export function SelectDropdown({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select an option',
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
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  return (
    <View style={[{ marginBottom: 12 }, style]}>
      <Text style={[styles.inputLabel, error ? styles.inputLabelError : null]}>{label}</Text>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => setOpen(true)}
        style={[styles.selectBox, error ? styles.inputError : null]}
      >
        <Text
          style={[styles.selectText, !selected && { color: COLORS.inkMuted, fontWeight: '400' }]}
          numberOfLines={1}
        >
          {selected ? selected.label : placeholder}
        </Text>
        <Ionicons
          name="chevron-down"
          size={19}
          color={error ? COLORS.danger : COLORS.deepTeal}
        />
      </TouchableOpacity>
      {error ? <Text style={styles.inputErrorText}>{error}</Text> : null}

      <Modal
        visible={open}
        animationType="fade"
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
              <Text style={styles.selectModalTitle} numberOfLines={2}>{label}</Text>
              <TouchableOpacity onPress={() => setOpen(false)} style={{ padding: 4 }}>
                <Ionicons name="close" size={20} color={COLORS.ink} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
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
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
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
        activeOutlineColor={error ? COLORS.danger : COLORS.deepTeal}
        textColor={COLORS.ink}
        placeholderTextColor={COLORS.inkMuted}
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
  tone = 'aqua',
}: {
  text: string;
  tone?: 'aqua' | 'peach' | 'pink' | 'warning';
}) {
  const map = {
    aqua: { bg: COLORS.softAqua, fg: COLORS.deepTeal, icon: 'information-circle-outline' as const },
    peach: { bg: '#FFF2E8', fg: COLORS.peachDeep, icon: 'sparkles-outline' as const },
    pink: { bg: COLORS.lightPink, fg: COLORS.pinkDeep, icon: 'heart-circle-outline' as const },
    warning: { bg: COLORS.warningBg, fg: COLORS.warning, icon: 'warning-outline' as const },
  }[tone];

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
  animationType = 'slide',
  children,
}: {
  visible: boolean;
  onRequestClose?: () => void;
  animationType?: 'slide' | 'fade' | 'none';
  children: React.ReactNode;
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
          <ScrollView
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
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
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onCancel} style={styles.confirmCard}>
        <Dialog.Title style={styles.confirmTitle}>{title}</Dialog.Title>
        <Dialog.Content>
          <Text style={styles.confirmMessage}>{message}</Text>
        </Dialog.Content>
        <Dialog.Actions style={styles.confirmActions}>
          <PrimaryButton label={cancelLabel} tone="outline" onPress={onCancel} style={{ flex: 1 }} />
          <PrimaryButton label={confirmLabel} tone={tone} onPress={onConfirm} style={{ flex: 1 }} />
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: RADII.lg,
    padding: 16,
    marginBottom: 14,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOW,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.ink,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
  badge: {
    borderRadius: RADII.pill,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
    marginVertical: 2,
    marginHorizontal: 6,
  },
  button: {
    borderRadius: RADII.md,
    justifyContent: 'center',
  },
  buttonContent: {
    paddingVertical: 11,
    paddingHorizontal: 18,
  },
  buttonText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    marginVertical: 0,
    marginHorizontal: 0,
    letterSpacing: 0,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
    marginBottom: 5,
  },
  inputLabelError: {
    color: COLORS.danger,
  },
  paperInput: {
    backgroundColor: '#FCFDFD',
    fontSize: 15,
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
  inputError: {
    borderColor: COLORS.danger,
    borderWidth: 1.5,
    backgroundColor: '#FFF9FA',
  },
  inputErrorText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.danger,
    marginTop: 4,
  },
  selectBox: {
    backgroundColor: '#FCFDFD',
    borderWidth: 1.2,
    borderColor: COLORS.aquaBorder,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  selectText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.ink,
  },
  selectOverlay: {
    flex: 1,
    backgroundColor: 'rgba(30,52,59,0.52)',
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
    borderColor: COLORS.border,
    ...SHADOW,
  },
  selectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 8,
  },
  selectModalTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.deepTeal,
  },
  selectOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: RADII.sm,
    marginBottom: 4,
    gap: 8,
  },
  selectOptionRowActive: {
    backgroundColor: COLORS.softAqua,
  },
  selectOptionText: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.ink,
  },
  selectOptionTextActive: {
    color: COLORS.deepTeal,
    fontWeight: '800',
  },
  notice: {
    borderRadius: RADII.md,
    marginBottom: 12,
    overflow: 'hidden',
  },
  noticeContent: {
    paddingVertical: 0,
  },
  noticeText: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  confirmCard: {
    maxWidth: 400,
    alignSelf: 'center',
    width: '92%',
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.lg,
  },
  confirmTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  confirmMessage: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.inkMuted,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  formModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(30,52,59,0.5)',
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
  },
});
