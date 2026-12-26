import { ActivityIndicator, View } from 'react-native';
import { useLanguage, t } from '../i18n/translations';
import type { Status } from '../stores/resource';
import { PrimaryButton, InfoNotice } from './CommonUI';

/**
 * What a read is doing, shown above or instead of its data:
 * - first load (idle, loading): a spinner
 * - refreshing: nothing, the last good data stays on screen without the page jumping
 * - error, partial: a notice and a retry
 * - cancelled: a retry, so the page is never left blank
 * - success, empty: nothing (the screen shows its list or its empty message)
 */
export function RequestState({ status, retry }: { status: Status; retry: () => Promise<void> }) {
  const lang = useLanguage();
  if (status === 'loading' || status === 'idle') {
    return <ActivityIndicator accessibilityLabel={t(lang, 'loading')} style={{ padding: 8 }} />;
  }
  if (status === 'cancelled') {
    return (
      <View style={{ padding: 12 }}>
        <PrimaryButton label={t(lang, 'retry')} onPress={retry} />
      </View>
    );
  }
  if (status !== 'error' && status !== 'partial') return null;
  return (
    <View style={{ padding: 12, gap: 8 }}>
      <InfoNotice tone="error" text={t(lang, status === 'partial' ? 'loadIncomplete' : 'actionFailed')} />
      <PrimaryButton label={t(lang, 'retry')} onPress={retry} />
    </View>
  );
}
