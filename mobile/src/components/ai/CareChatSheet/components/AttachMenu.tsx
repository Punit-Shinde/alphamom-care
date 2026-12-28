import React from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ai } from '../../../../ai/i18n';
import { t, type Language } from '../../../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../../../../theme';
import type { ScanSource } from '../../ScanStudio';

/**
 * What the "+" beside the chat box opens, like other chat apps: camera, photos or a PDF.
 * It sits just above the box; a tap anywhere else closes it.
 */
export function AttachMenu({ lang, visible, onClose, onPick }: {
  lang: Language;
  visible: boolean;
  onClose: () => void;
  onPick: (source: ScanSource) => void;
}) {
  const insets = useSafeAreaInsets();
  const items: { source: ScanSource; icon: React.ComponentProps<typeof Ionicons>['name']; label: string }[] = [
    { source: 'camera', icon: 'camera-outline', label: t(lang, 'scanTakePhoto') },
    { source: 'gallery', icon: 'images-outline', label: t(lang, 'scanChooseGallery') },
    { source: 'pdf', icon: 'document-text-outline', label: ai(lang, 'sc_pickPdf') },
  ];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel={t(lang, 'cancel')}>
        <Pressable style={[s.card, { marginBottom: 76 + insets.bottom }]} onPress={() => {}}>
          <Text style={s.hint}>{ai(lang, 'attachHint')}</Text>
          <View style={s.row}>
            {items.map((it) => (
              <TouchableOpacity key={it.source} style={s.item} accessibilityRole="button" accessibilityLabel={it.label}
                onPress={() => { onClose(); onPick(it.source); }}>
                <View style={s.icon}>
                  <Ionicons name={it.icon} size={24} color={COLORS.deepTeal} />
                </View>
                <Text style={s.label} numberOfLines={2}>{it.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.12)' },
  card: {
    marginHorizontal: 12,
    padding: 14,
    borderRadius: RADII.lg,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    ...SHADOWS.card,
  },
  hint: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12.5, color: COLORS.inkMuted, marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-around' },
  item: { alignItems: 'center', gap: 6, width: 96 },
  icon: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.softAqua },
  label: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12.5, color: COLORS.ink, textAlign: 'center' },
});
