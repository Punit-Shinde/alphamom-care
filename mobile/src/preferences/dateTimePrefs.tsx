import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getStoredValue, setStoredValue } from '../api/client';
import { t, type Language } from '../i18n/translations';
import { getDetailedTimeTag } from '../utils/listOrder';

export type DateFormatPref = 'DD-MM-YYYY' | 'MM-DD-YYYY' | 'YYYY-MM-DD';
export type TimeFormatPref = '12h' | '24h';

const DATE_FMT_KEY = 'alphamom_date_format';
const TIME_FMT_KEY = 'alphamom_time_format';

export const DEFAULT_DATE_FORMAT: DateFormatPref = 'DD-MM-YYYY';
export const DEFAULT_TIME_FORMAT: TimeFormatPref = '12h';

/**
 * Formats an ISO YYYY-MM-DD date string according to the user's preferred format.
 */
export function formatDateByPref(
  value: string | null | undefined,
  fmt: DateFormatPref = DEFAULT_DATE_FORMAT
): string {
  if (!value) return '';
  const trimmed = String(value).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!match) return trimmed;
  const [, yyyy, mm, dd] = match;
  if (fmt === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`;
  if (fmt === 'MM-DD-YYYY') return `${mm}-${dd}-${yyyy}`;
  return `${dd}-${mm}-${yyyy}`;
}

/**
 * Formats a 24-hour HH:MM string according to 12-hour AM/PM or 24-hour preference.
 */
export function formatTimeByPref(
  value: string | null | undefined,
  fmt: TimeFormatPref = DEFAULT_TIME_FORMAT
): string {
  if (!value) return '';
  const trimmed = String(value).trim();
  const match = /^(\d{1,2}):(\d{2})/.exec(trimmed);
  if (!match) return trimmed;
  const h = Number(match[1]);
  const m = match[2];
  if (Number.isNaN(h) || h < 0 || h > 23) return trimmed;
  if (fmt === '24h') {
    return `${String(h).padStart(2, '0')}:${m}`;
  }
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${m} ${period}`;
}

/**
 * Formats an ISO timestamp (e.g., 2026-12-05T14:30:00Z or 2026-12-05 14:30) using both preferences.
 */
export function formatDateTimeByPref(
  value: string | null | undefined,
  dateFmt: DateFormatPref = DEFAULT_DATE_FORMAT,
  timeFmt: TimeFormatPref = DEFAULT_TIME_FORMAT
): string {
  if (!value) return '';
  let str = String(value).trim();
  // A moment with a time zone (e.g. created_at from toISOString(), in UTC) is shown in India time,
  // like every other date and time in the app
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(str)) {
    const ms = Date.parse(str);
    if (Number.isFinite(ms)) str = new Date(ms + 5.5 * 3600 * 1000).toISOString().replace('Z', '');
  }
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(str);
  if (!match) return formatDateByPref(str, dateFmt);
  return `${formatDateByPref(match[1], dateFmt)} ${formatTimeByPref(match[2], timeFmt)}`;
}

type DateTimePrefsContextValue = {
  dateFormat: DateFormatPref;
  timeFormat: TimeFormatPref;
  setDateFormat: (fmt: DateFormatPref) => Promise<void>;
  setTimeFormat: (fmt: TimeFormatPref) => Promise<void>;
  formatDate: (value: string | null | undefined) => string;
  formatTime: (value: string | null | undefined) => string;
  formatTimeWithSlot: (value: string | null | undefined, lang: Language) => string;
  formatDateTime: (value: string | null | undefined) => string;
};

const formatTimeTagHelper = (value: string | null | undefined, fmt: TimeFormatPref, lang: Language) => {
  if (!value) return '';
  const tag = getDetailedTimeTag(value);
  const tagKey =
    tag === 'morning'
      ? 'slotMorning'
      : tag === 'afternoon'
        ? 'slotAfternoon'
        : tag === 'evening'
          ? 'slotEvening'
          : tag === 'night'
            ? 'slotNight'
            : 'slotBedtime';
  return `${formatTimeByPref(value, fmt)} • ${t(lang, tagKey)}`;
};

const DateTimePrefsContext = createContext<DateTimePrefsContextValue>({
  dateFormat: DEFAULT_DATE_FORMAT,
  timeFormat: DEFAULT_TIME_FORMAT,
  setDateFormat: async () => {},
  setTimeFormat: async () => {},
  formatDate: (v) => formatDateByPref(v, DEFAULT_DATE_FORMAT),
  formatTime: (v) => formatTimeByPref(v, DEFAULT_TIME_FORMAT),
  formatTimeWithSlot: (v, lang) => formatTimeTagHelper(v, DEFAULT_TIME_FORMAT, lang),
  formatDateTime: (v) => formatDateTimeByPref(v, DEFAULT_DATE_FORMAT, DEFAULT_TIME_FORMAT),
});

export function DateTimePrefsProvider({ children }: { children: React.ReactNode }) {
  const [dateFormat, setDateFmtState] = useState<DateFormatPref>(DEFAULT_DATE_FORMAT);
  const [timeFormat, setTimeFmtState] = useState<TimeFormatPref>(DEFAULT_TIME_FORMAT);

  useEffect(() => {
    getStoredValue(DATE_FMT_KEY)
      .then((val) => {
        if (val === 'DD-MM-YYYY' || val === 'MM-DD-YYYY' || val === 'YYYY-MM-DD') {
          setDateFmtState(val);
        }
      })
      .catch(() => {});
    getStoredValue(TIME_FMT_KEY)
      .then((val) => {
        if (val === '12h' || val === '24h') {
          setTimeFmtState(val);
        }
      })
      .catch(() => {});
  }, []);

  const setDateFormat = useCallback(async (fmt: DateFormatPref) => {
    setDateFmtState(fmt);
    await setStoredValue(DATE_FMT_KEY, fmt);
  }, []);

  const setTimeFormat = useCallback(async (fmt: TimeFormatPref) => {
    setTimeFmtState(fmt);
    await setStoredValue(TIME_FMT_KEY, fmt);
  }, []);

  const formatDate = useCallback(
    (v: string | null | undefined) => formatDateByPref(v, dateFormat),
    [dateFormat]
  );

  const formatTime = useCallback(
    (v: string | null | undefined) => formatTimeByPref(v, timeFormat),
    [timeFormat]
  );

  const formatTimeWithSlot = useCallback(
    (v: string | null | undefined, lang: Language) => formatTimeTagHelper(v, timeFormat, lang),
    [timeFormat]
  );

  const formatDateTime = useCallback(
    (v: string | null | undefined) => formatDateTimeByPref(v, dateFormat, timeFormat),
    [dateFormat, timeFormat]
  );

  return (
    <DateTimePrefsContext.Provider
      value={{
        dateFormat,
        timeFormat,
        setDateFormat,
        setTimeFormat,
        formatDate,
        formatTime,
        formatTimeWithSlot,
        formatDateTime,
      }}
    >
      {children}
    </DateTimePrefsContext.Provider>
  );
}

export function useDateTimePrefs(): DateTimePrefsContextValue {
  return useContext(DateTimePrefsContext);
}
