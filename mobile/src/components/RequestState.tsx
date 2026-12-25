import { ActivityIndicator, View } from 'react-native';
import { useLanguage, t } from '../i18n/translations';
import type { Status } from '../stores/resource';
import { PrimaryButton, InfoNotice } from './CommonUI';

export function RequestState({ status, retry }: { status: Status; retry: () => Promise<void> }) {
  const lang = useLanguage();
  if (status === 'loading' || status === 'idle' || status === 'refreshing') {
    return <ActivityIndicator accessibilityLabel={t(lang, 'loading')} style={{ padding: 8 }} />;
  }
  if (status !== 'error' && status !== 'partial') return null;
  return (
    <View style={{ padding: 12, gap: 8 }}>
      <InfoNotice tone="error" text={t(lang, status === 'partial' ? 'loadIncomplete' : 'actionFailed')} />
      <PrimaryButton label={t(lang, 'retry')} onPress={retry} />
    </View>
  );
}
