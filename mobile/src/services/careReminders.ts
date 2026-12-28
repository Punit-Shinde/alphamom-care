import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { apiRequest, getStoredLanguage, getStoredValue, onApiMutation } from '../api/client';
import { t, type Language } from '../i18n/translations';
import { getNotificationPrefs } from '../preferences/notificationPrefs';
import {
  DEFAULT_DATE_FORMAT,
  DEFAULT_TIME_FORMAT,
  formatDateByPref,
  formatTimeByPref,
  type DateFormatPref,
  type TimeFormatPref,
} from '../preferences/dateTimePrefs';

/**
 * Phone reminders for appointments, child vaccines and the beta-hCG test (medicines have their
 * own alarms). Rebuilt from the saved records at app start, after any change, and when the
 * reminder switches change: everything of these kinds is cancelled and set again.
 */
const KINDS = ['appointment', 'vaccine', 'betaHcg'] as const;
type Kind = (typeof KINDS)[number];
const CHANNEL = 'alphamom-reminders';
/** Android caps scheduled alarms per app; leave plenty of room for medicine alarms. */
const MAX_PER_KIND = 24;

interface Upcoming {
  appointments: { id: string; date: string; time: string | null; doctorName: string; appointmentType: string }[];
  vaccines: { id: string; childName: string; vaccineName: string; date: string }[];
  betaHcg: { id: string; date: string }[];
}

function at(dateIso: string, hhmm: string, addDays = 0): Date {
  const [y, m, d] = dateIso.split('-').map(Number);
  const [h, min] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d + addDays, h || 0, min || 0, 0, 0);
}

async function cancelKinds(kinds: readonly Kind[] = KINDS): Promise<void> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all
      .filter((n) => kinds.includes((n.content.data as any)?.type))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {}))
  );
}

async function schedule(id: string, type: Kind, title: string, body: string, when: Date, data: Record<string, unknown>) {
  if (when.getTime() <= Date.now() + 60_000) return;
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title, body, data: { ...data, type } },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: when,
      channelId: Platform.OS === 'android' ? CHANNEL : undefined,
    },
  });
}

let running: Promise<void> | null = null;
let again = false;

export async function syncCareReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await rebuild();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function rebuild(): Promise<void> {
  const prefs = await getNotificationPrefs();
  // A switch that is off clears its reminders first, whether or not the records load below
  const off: Kind[] = [
    ...(prefs.appointmentAlerts ? [] : (['appointment', 'betaHcg'] as const)),
    ...(prefs.vaccinationAlerts ? [] : (['vaccine'] as const)),
  ];
  if (off.length) await cancelKinds(off).catch(() => {});
  if (off.length === KINDS.length) return;
  let data: Upcoming;
  try {
    data = await apiRequest<Upcoming>('/reminders/upcoming');
  } catch {
    return; // signed out, or a server without this route: keep what is scheduled
  }
  const lang: Language = await getStoredLanguage();
  const dateFmt = ((await getStoredValue('alphamom_date_format')) as DateFormatPref) || DEFAULT_DATE_FORMAT;
  const timeFmt = ((await getStoredValue('alphamom_time_format')) as TimeFormatPref) || DEFAULT_TIME_FORMAT;
  const fd = (d: string) => formatDateByPref(d, dateFmt);
  const ft = (tm: string) => formatTimeByPref(tm, timeFmt);

  await cancelKinds();

  if (prefs.appointmentAlerts) {
    for (const a of (data.appointments || []).slice(0, MAX_PER_KIND / 2)) {
      const who = a.doctorName || a.appointmentType || t(lang, 'appointmentWord');
      const timeText = a.time ? ft(a.time) : '';
      // Evening before
      await schedule(
        `appt-${a.id}-eve`,
        'appointment',
        t(lang, 'remApptTomorrowTitle'),
        t(lang, 'remApptBody').replace('{who}', who).replace('{when}', [fd(a.date), timeText].filter(Boolean).join(', ')),
        at(a.date, '19:00', -1),
        { appointmentId: a.id }
      ).catch(() => {});
      // Two hours before (8 am on the day when no time is set)
      const dayOf = a.time ? new Date(at(a.date, a.time).getTime() - 2 * 3600_000) : at(a.date, '08:00');
      await schedule(
        `appt-${a.id}-day`,
        'appointment',
        t(lang, 'remApptTodayTitle'),
        t(lang, 'remApptBody').replace('{who}', who).replace('{when}', timeText || fd(a.date)),
        dayOf,
        { appointmentId: a.id }
      ).catch(() => {});
    }
  }

  if (prefs.vaccinationAlerts) {
    for (const v of (data.vaccines || []).slice(0, MAX_PER_KIND / 2)) {
      const body = t(lang, 'remVaxBody').replace('{vaccine}', v.vaccineName).replace('{child}', v.childName || '');
      await schedule(`vax-${v.id}-pre`, 'vaccine', t(lang, 'remVaxSoonTitle'), `${body} • ${fd(v.date)}`, at(v.date, '09:00', -3), {
        vaccineId: v.id,
      }).catch(() => {});
      await schedule(`vax-${v.id}-due`, 'vaccine', t(lang, 'remVaxTodayTitle'), body, at(v.date, '09:00'), {
        vaccineId: v.id,
      }).catch(() => {});
    }
  }

  // Beta-hCG follows the appointment switch: it is a clinic blood test
  if (prefs.appointmentAlerts) {
    for (const b of (data.betaHcg || []).slice(0, 4)) {
      await schedule(`bhcg-${b.id}-eve`, 'betaHcg', t(lang, 'remBetaTomorrowTitle'), t(lang, 'remBetaBody'), at(b.date, '19:00', -1), {
        cycleId: b.id,
      }).catch(() => {});
      await schedule(`bhcg-${b.id}-day`, 'betaHcg', t(lang, 'remBetaTodayTitle'), t(lang, 'remBetaBody'), at(b.date, '07:30'), {
        cycleId: b.id,
      }).catch(() => {});
    }
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
let subscribed = false;

/** Keeps reminders in step with the records: call once after sign-in. */
export function startCareReminderSync(): void {
  if (Platform.OS === 'web') return;
  void syncCareReminders().catch(() => {});
  if (subscribed) return;
  subscribed = true;
  onApiMutation(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void syncCareReminders().catch(() => {}), 1500);
  });
}

/** Logout / account delete: no reminders for the previous person. */
export async function clearCareReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  await cancelKinds().catch(() => {});
}

/**
 * Tester tools: sets one sample reminder of a kind, with the same channel, data and wording as the
 * real ones, ringing at `when` (real time). Returns the identifier, or null on web.
 */
export async function scheduleSampleCareReminder(type: Kind, when: Date): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const lang: Language = await getStoredLanguage();
  const id = `devtools-${type}-${when.getTime()}`;
  const date = new Date(when.getTime() + 86_400_000).toISOString().slice(0, 10);
  const content =
    type === 'appointment'
      ? { title: t(lang, 'remApptTomorrowTitle'), body: t(lang, 'remApptBody').replace('{who}', 'Dr. Sample').replace('{when}', `${date}, 10:30`), data: { appointmentId: 'devtools-sample' } }
      : type === 'vaccine'
      ? { title: t(lang, 'remVaxTodayTitle'), body: t(lang, 'remVaxBody').replace('{vaccine}', 'BCG').replace('{child}', 'Baby'), data: { vaccineId: 'devtools-sample' } }
      : { title: t(lang, 'remBetaTodayTitle'), body: t(lang, 'remBetaBody'), data: { cycleId: 'devtools-sample' } };
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title: content.title, body: content.body, data: { ...content.data, type } },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: when,
      channelId: Platform.OS === 'android' ? CHANNEL : undefined,
    },
  });
  return id;
}
