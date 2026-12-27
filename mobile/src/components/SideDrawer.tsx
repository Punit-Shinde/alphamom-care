import { useEffect, type ReactNode } from 'react';
import { Animated, BackHandler, Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme';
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
