import { t, useLanguage } from '../../i18n/translations';
import { StyleSheet, Text, View } from 'react-native';
import { Dialog, Portal } from 'react-native-paper';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../../theme';
import { DialogHeader } from './DialogHeader';
import { PrimaryButton } from './PrimaryButton';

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
  const lang = useLanguage();
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onCancel} style={styles.confirmCard}>
        <View style={styles.confirmHeader}>
          <DialogHeader title={title} subtitle={t(lang, 'reviewChoiceSub')} />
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
});
