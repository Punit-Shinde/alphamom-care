import { addMonthsClamped, getTodayIstDate } from '@shared/dateUtils';

/**
 * Youngest age the date-of-birth picker allows (Register and Edit Profile). 18, because India's
 * DPDP Act needs verifiable parental consent to process a child's data, which this app cannot
 * collect. The date of birth stays optional.
 */
export const MIN_USER_AGE_YEARS = 18;

/** Latest date of birth the picker accepts: today minus MIN_USER_AGE_YEARS (India date). */
export function latestUserDob(): string {
  return addMonthsClamped(getTodayIstDate(), -12 * MIN_USER_AGE_YEARS);
}
