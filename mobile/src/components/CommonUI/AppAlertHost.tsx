import { useSyncExternalStore } from 'react';
import { Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { t, useLanguage } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../../theme';
import { currentAppAlert, dismissAppAlert, subscribeAppAlert, type AppAlertButton } from './appAlertStore';
import { DialogHeader } from './DialogHeader';
import { PrimaryButton } from './PrimaryButton';

/**
 * Draws showAppAlert messages in the app's dialog style. A native Modal (not a Paper Portal) so it
 * also shows on top of other modals, such as Alphi's chat sheet and form dialogs.
 */
export function AppAlertHost() {
  const lang = useLanguage();
  const alert = useSyncExternalStore(subscribeAppAlert, currentAppAlert);
  const buttons: AppAlertButton[] = alert?.buttons?.length ? alert.buttons : [{ label: t(lang, 'ok') }];
  const stacked = buttons.length > 2;

  const press = (b: AppAlertButton) => {
    dismissAppAlert();
    b.onPress?.();
  };
  const cancelBtn = buttons.find((b) => b.tone === 'cancel');
  // On the web a Modal's layer is added to the page when it mounts and later layers sit on top:
  // mounted at app start, this one would open under the Alphi chat sheet. Mount it when shown.
  if (Platform.OS === 'web' && !alert) return null;

  return (
    <Modal
      visible={Boolean(alert)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => (cancelBtn ? press(cancelBtn) : buttons.length === 1 ? press(buttons[0]) : undefined)}
    >
      <View style={styles.backdrop}>
        {alert ? (
          <View style={styles.card}>
            <View style={styles.header}>
              <DialogHeader title={alert.title} />
            </View>
            {alert.message ? <Text style={styles.message}>{alert.message}</Text> : null}
            <View style={[styles.actions, stacked && styles.actionsStacked]}>
              {buttons.map((b, i) => (
                <PrimaryButton
                  key={`${b.label}-${i}`}
                  label={b.label}
                  tone={b.tone ?? 'teal'}
                  onPress={() => press(b)}
                  style={stacked ? undefined : { flex: 1 }}
                />
              ))}
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(30,52,59,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    width: '92%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.lg,
    ...SHADOWS.dialog,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  message: {
    paddingTop: 12,
    paddingHorizontal: 20,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.inkMuted,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 16,
    paddingTop: 16,
  },
  actionsStacked: { flexDirection: 'column', gap: 8 },
});
