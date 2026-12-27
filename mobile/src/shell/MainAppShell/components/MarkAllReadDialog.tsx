import { Text, View } from 'react-native';
import { DialogHeader, FormModal, PrimaryButton } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import { styles } from '../styles';

/** Asks before marking every notification read. */
export function MarkAllReadDialog({
  lang,
  confirmMarkAll,
  setConfirmMarkAll,
  markAllRead,
  unreadCount,
}: {
  lang: Language;
  confirmMarkAll: boolean;
  setConfirmMarkAll: (open: boolean) => void;
  markAllRead: () => Promise<void>;
  unreadCount: number;
}) {
  return (
    <FormModal
      visible={confirmMarkAll}
      onRequestClose={() => setConfirmMarkAll(false)}
      header={<DialogHeader title={t(lang, 'markAllReadConfirmTitle')} subtitle={t(lang, 'notificationsTitle')} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setConfirmMarkAll(false)} style={{ flex: 1 }} />
          <PrimaryButton
            label={t(lang, 'markAllReadConfirmBtn')}
            onPress={async () => {
              await markAllRead();
              setConfirmMarkAll(false);
            }}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      <Text style={[styles.drawerItemBody, { fontSize: 14, lineHeight: 21, color: COLORS.ink }]}>{t(lang, 'markAllReadConfirmMsg').replace('{n}', String(unreadCount))}</Text>
    </FormModal>
  );
}
