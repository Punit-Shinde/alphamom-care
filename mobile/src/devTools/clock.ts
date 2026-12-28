import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { DEV_TOOLS_ALLOWED } from './flags';

/**
 * Tester tools "fake today". The whole app (and @shared date helpers) reads the time through
 * new Date() / Date.now(), so a global Date shim installed before anything else loads moves the
 * app's today. It is installed only in dev/preview builds and only when a setting is saved; a
 * change is saved and the app reloads, so every screen and cache starts from the new day.
 * Phone OS alarms are set for real times and ring on the real clock.
 */
export const CLOCK_KEY = 'alphamom_dev_clock';

export interface ClockSetting {
  /** Days added to the real today (negative goes back). */
  days: number;
  /** Optional India time of day at app start, "HH:MM". The clock keeps ticking from there. */
  time: string | null;
}

const DAY_MS = 86_400_000;
const IST_MS = 5.5 * 3_600_000;
const RealDate: DateConstructor = Date;

let active: ClockSetting | null = null;
let deltaMs = 0;

/** The real time, whatever the shim does. */
export function realNow(): number {
  return RealDate.now();
}

/** The time the app sees (faked or real). */
export function appNow(): number {
  return Date.now();
}

/** The saved setting the app started with, or null when the clock is real. */
export function getActiveClock(): ClockSetting | null {
  return active;
}

export function isClockFaked(): boolean {
  return active != null;
}

/** YYYY-MM-DD in India time for a timestamp. */
export function istDateOf(ms: number): string {
  return new RealDate(ms + IST_MS).toISOString().slice(0, 10);
}

/** HH:MM in India time for a timestamp. */
export function istTimeOf(ms: number): string {
  return new RealDate(ms + IST_MS).toISOString().slice(11, 16);
}

/** Whole days from the real India today to an ISO date (can be negative). */
export function daysFromRealToday(iso: string): number {
  const today = RealDate.parse(`${istDateOf(RealDate.now())}T00:00:00Z`);
  const target = RealDate.parse(`${iso}T00:00:00Z`);
  return Math.round((target - today) / DAY_MS);
}

export function parseClockSetting(raw: string | null | undefined): ClockSetting | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<ClockSetting>;
    const days = Number.isFinite(v.days) ? Math.trunc(v.days as number) : 0;
    const time = typeof v.time === 'string' && /^\d{2}:\d{2}$/.test(v.time) ? v.time : null;
    if (days === 0 && !time) return null;
    return { days, time };
  } catch {
    return null;
  }
}

/** Milliseconds to add to the real clock for a setting, worked out at `now`. */
export function clockDelta(setting: ClockSetting, now: number = RealDate.now()): number {
  let delta = setting.days * DAY_MS;
  if (setting.time) {
    const [h, m] = setting.time.split(':').map(Number);
    const istMs = now + delta + IST_MS;
    const istMidnight = istMs - (((istMs % DAY_MS) + DAY_MS) % DAY_MS);
    delta = istMidnight + (h * 60 + m) * 60_000 - IST_MS - now;
  }
  return delta;
}

function readSettingSync(): string | null {
  try {
    if (Platform.OS === 'web') return typeof window !== 'undefined' ? window.localStorage.getItem(CLOCK_KEY) : null;
    // Same keychain entry the async setStoredValue writes
    return SecureStore.getItem(CLOCK_KEY);
  } catch {
    return null;
  }
}

/**
 * Replaces the global Date when a fake clock is saved. Date with arguments, Date.parse, Date.UTC,
 * instanceof and the prototype stay the real ones; only "now" moves.
 */
export function installClockShim(): void {
  if (!DEV_TOOLS_ALLOWED || globalThis.Date !== RealDate) return;
  const setting = parseClockSetting(readSettingSync());
  if (!setting) return;
  active = setting;
  deltaMs = clockDelta(setting);
  const fakeNow = () => RealDate.now() + deltaMs;
  const FakeDate: DateConstructor = new Proxy(RealDate, {
    construct(target, args, newTarget) {
      return Reflect.construct(target, args.length ? args : [fakeNow()], newTarget === FakeDate ? target : newTarget);
    },
    apply() {
      // Date() called without new returns a string
      return new RealDate(fakeNow()).toString();
    },
    get(target, prop) {
      if (prop === 'now') return fakeNow;
      return Reflect.get(target, prop, target);
    },
  });
  globalThis.Date = FakeDate;
}
