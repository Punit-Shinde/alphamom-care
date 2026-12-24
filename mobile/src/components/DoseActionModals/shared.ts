import { t, type Language } from '../../i18n/translations';
import { SNOOZE_MINUTE_CHOICES } from '../../preferences/notificationPrefs';
import type { AppIconName } from '../../utils/appIcons';

/** Same choices as the default snooze in Notification Settings. */
export const SNOOZE_CHOICES = SNOOZE_MINUTE_CHOICES;

export const minutesLabel = (lang: Language, n: number) => t(lang, 'snoozeMinutesN' as any).replace('{n}', String(n));

/** Reasons offered as one tap. The translated label is what is saved in the dose note (as before). */
export const SKIP_PRESETS: { key: 'skipReason_sideEffects' | 'skipReason_doctorAdvised' | 'skipReason_outOfStock' | 'skipReason_forgot' | 'skipReason_other'; icon: AppIconName }[] = [
  { key: 'skipReason_sideEffects', icon: 'status_missed' },
  { key: 'skipReason_doctorAdvised', icon: 'doctor' },
  { key: 'skipReason_outOfStock', icon: 'medicine' },
  { key: 'skipReason_forgot', icon: 'status_pending' },
  { key: 'skipReason_other', icon: 'note' },
];

export type SkipScope = 'single' | 'today' | 'until_date';

export const SKIP_SCOPES: { key: SkipScope; labelKey: string; icon: AppIconName }[] = [
  { key: 'single', labelKey: 'skipScopeSingle', icon: 'status_skipped' },
  // "Until tomorrow": this dose and the rest of its day; doses start again tomorrow
  { key: 'today', labelKey: 'skipScopeUntilTomorrow', icon: 'time_night' },
  { key: 'until_date', labelKey: 'skipScopeCustomTime', icon: 'sched_dates' },
];
