import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { handleOfflineRequest } from '../offline/offlineApi';
import { ApiError } from './errors';
import { t, type Language } from '../i18n/translations';
import { inputErrorCodeFor } from '@shared/inputRules';

type TranslationKey = Parameters<typeof t>[1];

/** The app's language, so errors made on the phone (offline mode) can be shown translated. */
let apiLang: Language = 'en';
export function setApiLanguage(lang: Language): void {
  apiLang = lang;
}

/** Known on-phone error messages (offlineApi.ts) and the translated text to show instead. */
const OFFLINE_ERROR_KEYS: [RegExp, TranslationKey][] = [
  [/No account found on this device/i, 'errNoLocalAccount'],
  [/not found\.?$/i, 'errNotFound'],
  [/^Explicit DPDP data consent/i, 'errConsentRequired'],
  [/already registered on this device/i, 'errAlreadyRegistered'],
  [/^Invalid mobile number format/i, 'errMobileInvalid'],
  [/^Invalid date of birth/i, 'errDobInvalid'],
  [/^Provide LMP date/i, 'errLmpRequired'],
  [/custom medicine form/i, 'errCustomFormRequired'],
  [/^Explicit patient permission/i, 'errPermissionRequired'],
  [/^Government schedule vaccines/i, 'errGovVaccineLocked'],
  [/^Authentication required/i, 'errSessionExpired'],
];

function translateOfflineError(err: unknown): unknown {
  const msg = err instanceof Error ? err.message : '';
  // Input checks shared with the server (@shared/inputRules): the message names its translation key
  const code = inputErrorCodeFor(msg);
  const key: TranslationKey | undefined = code ?? OFFLINE_ERROR_KEYS.find(([re]) => re.test(msg))?.[1];
  if (!key) return err;
  const text = t(apiLang, key);
  return err instanceof ApiError ? new ApiError(text, err.status) : new Error(text);
}

export { isAuthError } from './errors';

const TOKEN_KEY = 'alphamom_auth_token';
const LANG_KEY = 'alphamom_language';
const API_URL_KEY = 'alphamom_api_url';
const APP_MODE_KEY = 'alphamom_app_mode';
const CACHED_USER_KEY = 'alphamom_cached_user';

export type AppMode = 'offline' | 'server';

/**
 * Local-only release: every request is answered on the phone and nothing goes to a server.
 * Set to false to bring back server mode (and the login/OTP code commented out in AuthScreen).
 */
export const LOCAL_ONLY = true;

export async function getAppMode(): Promise<AppMode> {
  if (LOCAL_ONLY) return 'offline';
  const custom = await getStoredValue(APP_MODE_KEY);
  if (custom === 'server' || custom === 'offline') return custom;
  return 'offline';
}

export async function setAppMode(mode: AppMode): Promise<void> {
  return setStoredValue(APP_MODE_KEY, mode);
}

export function getDefaultApiUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl) return envUrl.replace(/\/+$/, '');
  const port = process.env.EXPO_PUBLIC_API_PORT || '4500';
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return `http://${window.location.hostname}:${port}/api`;
  }
  if (Platform.OS === 'android') {
    return `http://10.0.2.2:${port}/api`;
  }
  return `http://localhost:${port}/api`;
}

export async function getStoredValue(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

export async function setStoredValue(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // ignore storage quota errors
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // ignore keystore errors on restricted/reinstalled Android state
  }
}

export async function removeStoredValue(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return;
  }
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // ignore
  }
}

export async function getAuthToken(): Promise<string | null> {
  return getStoredValue(TOKEN_KEY);
}

export async function setAuthToken(token: string): Promise<void> {
  return setStoredValue(TOKEN_KEY, token);
}

export async function clearAuthToken(): Promise<void> {
  return removeStoredValue(TOKEN_KEY);
}

/** Last loaded profile, so a signed-in user can open the app while the server is unreachable. */
export async function getCachedUser(): Promise<any | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHED_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function setCachedUser(user: any | null): Promise<void> {
  try {
    if (user) await AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
    else await AsyncStorage.removeItem(CACHED_USER_KEY);
  } catch {
    // cache is best effort
  }
}

export async function getApiBaseUrl(): Promise<string> {
  const custom = await getStoredValue(API_URL_KEY);
  return custom || getDefaultApiUrl();
}

/**
 * Plain http is only for development and preview builds (a LAN test server). Release builds
 * need https, so the login token and health data are never sent unencrypted.
 */
export function isAllowedApiUrl(url: string): boolean {
  if (/^https:\/\//i.test(url)) return true;
  return /^http:\/\//i.test(url) && (__DEV__ || process.env.EXPO_PUBLIC_ALLOW_HTTP_API === 'true');
}

export async function setApiBaseUrl(url: string): Promise<void> {
  if (!isAllowedApiUrl(url)) throw new Error('The server address must start with https://');
  return setStoredValue(API_URL_KEY, url.replace(/\/+$/, ''));
}

export async function getStoredLanguage(): Promise<'en' | 'hi' | 'mr'> {
  const val = await getStoredValue(LANG_KEY);
  if (val === 'hi' || val === 'mr' || val === 'en') return val;
  return 'en';
}

export async function setStoredLanguage(lang: 'en' | 'hi' | 'mr'): Promise<void> {
  return setStoredValue(LANG_KEY, lang);
}

type MutationListener = (path: string, method: string) => void;
const mutationListeners = new Set<MutationListener>();

/** Runs after every successful write (POST/PUT/PATCH/DELETE), e.g. to refresh what depends on the data. */
export function onApiMutation(listener: MutationListener): () => void {
  mutationListeners.add(listener);
  return () => {
    mutationListeners.delete(listener);
  };
}

export async function apiRequest<T = any>(
  path: string,
  options: { method?: string; body?: unknown; skipAuth?: boolean } = {}
): Promise<T> {
  const result = await apiRequestOnce<T>(path, options);
  const method = (options.method || 'GET').toUpperCase();
  if (method !== 'GET') {
    for (const listener of mutationListeners) {
      try {
        listener(path, method);
      } catch {
        // a listener must never break the request
      }
    }
  }
  return result;
}

async function apiRequestOnce<T>(
  path: string,
  options: { method?: string; body?: unknown; skipAuth?: boolean }
): Promise<T> {
  const mode = await getAppMode();
  const token = options.skipAuth ? null : await getAuthToken();

  if (mode === 'offline') {
    try {
      return await handleOfflineRequest<T>(path, {
        method: options.method,
        body: options.body,
        token,
      });
    } catch (err) {
      throw translateOfflineError(err);
    }
  }

  const baseUrl = await getApiBaseUrl();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new ApiError('Request timed out. Please check your connection or switch to Offline Mode.', 0);
    }
    throw new ApiError(err?.message || 'Network request failed', 0);
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || 'Unexpected server response' };
  }

  if (!res.ok) {
    throw translateOfflineError(new ApiError(friendlyServerError(data.error) || `Request failed (${res.status})`, res.status));
  }

  return data as T;
}

/**
 * Validation failures come back as the raw list of schema issues (JSON text). Show the first
 * one as "Field: message" instead of a block of JSON.
 */
export function friendlyServerError(error: unknown): string {
  if (typeof error !== 'string') return '';
  const trimmed = error.trim();
  if (!trimmed.startsWith('[')) return trimmed;
  try {
    const issues = JSON.parse(trimmed) as { path?: (string | number)[]; message?: string }[];
    const first = Array.isArray(issues) ? issues[0] : null;
    if (!first?.message) return trimmed;
    const field = (first.path ?? []).filter((p) => typeof p === 'string').pop();
    const label = field ? field.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()) : '';
    return label ? `${label}: ${first.message}` : first.message;
  } catch {
    return trimmed;
  }
}
