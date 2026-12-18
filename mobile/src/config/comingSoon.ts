import { showAppAlert } from '../components/CommonUI';
import { t, type Language } from '../i18n/translations';

/** Tapping a feature that isn't ready yet (e.g. family sharing) explains why instead of opening it. */
export function showFamilyComingSoon(lang: Language) {
  showAppAlert({ title: t(lang, 'familyComingSoonTitle'), message: t(lang, 'familyComingSoonBody') });
}
