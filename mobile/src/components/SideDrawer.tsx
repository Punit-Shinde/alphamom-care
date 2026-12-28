import { useEffect, type ReactNode } from 'react';
import { Animated, BackHandler, Modal, StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONT_FAMILY } from '../theme';
import { t, type Language } from '../i18n/translations';

export function SideDrawer({ visible, inline, onBack, fadeAnim, slideAnim, children }: {
  visible: boolean;
  inline?: boolean;
  onBack: () => void;
  fadeAnim: Animated.Value;
  slideAnim: Animated.Value;
  children: ReactNode;
}) {
  // Keep Account in the app window so the guided tour can measure and highlight its cards.
  useEffect(() => {
    if (!inline || !visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [inline, visible, onBack]);

  const panel = (
    <Animated.View style={{ flex: 1, backgroundColor: 'rgba(30,52,59,0.45)', opacity: fadeAnim }}>
      <Animated.View style={{ flex: 1, backgroundColor: '#fff', transform: [{ translateX: slideAnim }] }}>
        {children}
      </Animated.View>
    </Animated.View>
  );
  if (inline) {
    return visible ? (
      <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { zIndex: 20 }]}>{panel}</View>
    ) : null;
  }
  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={onBack}>
      {panel}
    </Modal>
  );
}

export function DrawerButton({ lang, onPress, back = false }: {
  lang: Language;
  onPress: () => void;
  back?: boolean;
}) {
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={t(lang, back ? 'back' : 'close')}
      onPress={onPress} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={back ? 'arrow-back' : 'close'} size={24} color={COLORS.deepTeal} />
    </TouchableOpacity>
  );
}

/**
 * The one header every drawer and sheet uses (Notifications, Account, Alphi): white strip,
 * optional back arrow or picture on the left, title with a one-line subtitle, its own buttons,
 * then the X. `topInset` is the status bar height when the drawer is not already below it.
 */
export function DrawerHeader({ lang, title, subtitle, onClose, onBack, left, actions, topInset = 0, style }: {
  lang: Language;
  title: string;
  subtitle?: string;
  onClose: () => void;
  onBack?: () => void;
  left?: ReactNode;
  actions?: ReactNode;
  topInset?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[headerStyles.wrap, { paddingTop: topInset + 10 }, onBack ? { paddingLeft: 4 } : null, style]}>
      {onBack ? <DrawerButton lang={lang} back onPress={onBack} /> : null}
      {left}
      <View style={headerStyles.titleWrap}>
        <Text accessibilityRole="header" style={headerStyles.title} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={headerStyles.sub} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {actions}
      <DrawerButton lang={lang} onPress={onClose} />
    </View>
  );
}

const headerStyles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 16,
    paddingRight: 8,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  // Fixed row height so every drawer header is the same height, with or without a subtitle,
  // back arrow, avatar or extra buttons
  titleWrap: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' },
  title: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.ink },
  sub: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: COLORS.inkMuted, marginTop: 1 },
});
