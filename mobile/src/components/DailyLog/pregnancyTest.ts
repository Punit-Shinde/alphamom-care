import { profileToUserFields } from '@shared/phaseProfile';
import { openAppPage } from '../../ai/store';
import { apiRequest } from '../../api/client';
import { showAppAlert } from '../CommonUI/appAlertStore';
import { t, type Language } from '../../i18n/translations';
import { setTabSessionValue } from '../../preferences/tabSessionState';
import { refreshActiveMode } from '../../state/useActiveMode';

export { pregnancyTestPlacement } from './placement';

/** Session key the Pregnancy page reads to open its start form once it shows. */
export const OPEN_PREGNANCY_SETUP_KEY = 'preg:openStart';

/**
 * A positive test was logged: ask, warmly, whether to switch to Pregnancy mode. Yes makes the
 * stage pregnancy (conceived naturally) and opens the pregnancy setup; No keeps just the log.
 */
export function askSwitchToPregnancy(lang: Language) {
  const switchNow = async () => {
    try {
      await apiRequest('/account/profile', { method: 'PUT', body: profileToUserFields({ stage: 'pregnancy', method: 'natural' }) });
      // The Pregnancy tab shows once the profile is re-read; then its start form opens
      await refreshActiveMode();
      setTabSessionValue(OPEN_PREGNANCY_SETUP_KEY, true);
      openAppPage('pregnancy');
    } catch (e: any) {
      showAppAlert({ title: t(lang, 'errSaveEntry'), message: e?.message });
    }
  };
  showAppAlert({
    title: t(lang, 'tr_positiveTitle'),
    message: t(lang, 'tr_positiveMsg'),
    buttons: [
      { label: t(lang, 'tr_positiveYes'), tone: 'teal', onPress: () => void switchNow() },
      { label: t(lang, 'tr_positiveNo'), tone: 'cancel' },
    ],
  });
}
