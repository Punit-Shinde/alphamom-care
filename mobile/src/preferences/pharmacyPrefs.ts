import { useEffect } from 'react';
import { create } from 'zustand';
import { getStoredValue, removeStoredValue, setStoredValue } from '../api/deviceStorage';
import { useAppStore } from '../stores/app';

/**
 * Her own pharmacy (name, phone, email, address), added and edited on the Your Pharmacy page.
 * Saved on this phone only, one per account, and empty until she adds one: there is no
 * built-in store. The server has no pharmacy record, so it is not part of the cloud data.
 */
export interface PharmacyInfo {
  name: string;
  phone: string;
  /** A different WhatsApp number; empty means the phone number */
  whatsapp?: string;
  email?: string;
  address?: string;
}

const KEY_PREFIX = 'alphamom_pharmacy';
const keyFor = (userId: unknown) => (userId ? `${KEY_PREFIX}:${String(userId)}` : KEY_PREFIX);

type State = {
  /** Storage key of the signed-in account */
  activeKey: string;
  /** Loaded pharmacies by storage key; null = none saved. A missing key is not loaded yet. */
  byKey: Record<string, PharmacyInfo | null>;
};

const usePharmacyStore = create<State>(() => ({ activeKey: KEY_PREFIX, byKey: {} }));
const loading = new Set<string>();

function sanitize(raw: any): PharmacyInfo | null {
  const name = String(raw?.name || '').trim();
  const phone = String(raw?.phone || '').trim();
  if (!name && !phone) return null;
  return {
    name,
    phone,
    whatsapp: String(raw?.whatsapp || '').trim(),
    email: String(raw?.email || '').trim(),
    address: String(raw?.address || '').trim(),
  };
}

async function load(key: string) {
  if (loading.has(key) || key in usePharmacyStore.getState().byKey) return;
  loading.add(key);
  let value: PharmacyInfo | null = null;
  try {
    const raw = await getStoredValue(key);
    value = raw ? sanitize(JSON.parse(raw)) : null;
  } catch {
    value = null;
  }
  loading.delete(key);
  // A save made while loading wins
  if (!(key in usePharmacyStore.getState().byKey)) {
    usePharmacyStore.setState((s) => ({ byKey: { ...s.byKey, [key]: value } }));
  }
}

/** The signed-in account's pharmacy. `loaded` is false until it has been read from the phone. */
export function usePharmacy(): { pharmacy: PharmacyInfo | null; loaded: boolean } {
  const userId = useAppStore().user?.id;
  const key = keyFor(userId);
  const entry = usePharmacyStore((s) => s.byKey[key]);
  const loaded = usePharmacyStore((s) => key in s.byKey);
  useEffect(() => {
    if (usePharmacyStore.getState().activeKey !== key) usePharmacyStore.setState({ activeKey: key });
    void load(key);
  }, [key]);
  return { pharmacy: entry ?? null, loaded };
}

/** The pharmacy last shown for the signed-in account, for code outside React (null = none). */
export function getCurrentPharmacy(): PharmacyInfo | null {
  const { activeKey, byKey } = usePharmacyStore.getState();
  return byKey[activeKey] ?? null;
}

export async function savePharmacy(info: PharmacyInfo): Promise<void> {
  const key = usePharmacyStore.getState().activeKey;
  const next = sanitize(info);
  usePharmacyStore.setState((s) => ({ byKey: { ...s.byKey, [key]: next } }));
  if (next) await setStoredValue(key, JSON.stringify(next));
  else await removeStoredValue(key);
}

export async function removePharmacy(): Promise<void> {
  const key = usePharmacyStore.getState().activeKey;
  usePharmacyStore.setState((s) => ({ byKey: { ...s.byKey, [key]: null } }));
  await removeStoredValue(key);
}

/** "+91 98765 43210" → "+919876543210", for tel: links. */
export function pharmacyDialNumber(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

/** Digits for wa.me; a 10 digit Indian number gets 91 in front (same as Doctors). */
export function pharmacyWhatsAppNumber(p: PharmacyInfo): string {
  const digits = (p.whatsapp || p.phone || '').replace(/\D/g, '');
  return digits.length === 10 ? `91${digits}` : digits;
}
