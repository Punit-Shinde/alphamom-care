import { View } from 'react-native';
import { useLanguage, t } from '../i18n/translations';
import type { Status } from '../stores/resource';
import { PrimaryButton, InfoNotice, SkeletonGroup, SkeletonCard, SkeletonList } from './CommonUI';

/**
 * What a read is doing, shown above or instead of its data:
 * - first load (idle, loading): a skeleton in the shape of what is coming
 * - refreshing: nothing, the last good data stays on screen without the page jumping
 * - error, partial: a notice and a retry
 * - cancelled: a retry, so the page is never left blank
 * - success, empty: nothing (the screen shows its list or its empty message)
 */
export function RequestState({
  status,
  retry,
  skeleton = 'list',
}: {
  status: Status;
  retry: () => Promise<void>;
  /** Shape shown while loading: a list of cards, cards with a picture (people), or one card */
  skeleton?: 'list' | 'people' | 'card';
}) {
  const lang = useLanguage();
  if (status === 'loading' || status === 'idle') {
    if (skeleton === 'card') {
      return (
        <SkeletonGroup>
          <SkeletonCard lines={2} />
        </SkeletonGroup>
      );
    }
    return <SkeletonList avatar={skeleton === 'people'} />;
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
