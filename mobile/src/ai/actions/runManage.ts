import { apiRequest } from '../../api/client';
import {
  applyDoseActionToLocalNotification,
  cancelMedicineLocalNotifications,
  scheduleUpcomingMedicineDoses,
} from '../../services/localNotifications';
import { requestLanguage } from '../store';
import { invalidateHealthSnapshot } from '../tools/snapshot';
import type { ManageDraftData } from './draftTypes';

/** How long the Undo button stays after a change from chat. */
export const UNDO_WINDOW_MS = 2 * 60 * 1000;

/**
 * Carries out a confirmed manage card and returns it with what Undo needs. Throws on failure,
 * so the card can say so. Reminders on the phone follow every change (cancelled, re-armed).
 */
export async function runManage(m: ManageDraftData, currentLang: 'en' | 'hi' | 'mr'): Promise<ManageDraftData> {
  const id = m.recordId;
  let undo: ManageDraftData['undo'] = null;
  if (m.action === 'delete' || (m.action === 'cancel' && m.target === 'appointment')) {
    // A copy first, so Undo can put it back exactly (same ids, same history)
    const kind = m.target === 'appointment' ? 'appointment' : m.target === 'note' ? 'note' : 'medicine';
    const snap = await apiRequest<{ rows: Record<string, any[]> }>('/alphi/snapshot', { method: 'POST', body: { kind, id } });
    const path = kind === 'appointment' ? `/appointments/${id}` : kind === 'note' ? `/notes/${id}` : `/medicines/${id}`;
    await apiRequest(path, { method: 'DELETE' });
    if (kind === 'medicine') await cancelMedicineLocalNotifications(id).catch(() => {});
    undo = { kind: 'restore', rows: snap.rows };
  } else if (m.action === 'pause') {
    await apiRequest(`/medicines/${id}/pause`, { method: 'POST', body: {} });
    await cancelMedicineLocalNotifications(id).catch(() => {});
    undo = { kind: 'post', path: `/medicines/${id}/resume` };
  } else if (m.action === 'resume') {
    const res = await apiRequest<{ medicine: any; upcomingDoses: any[] }>(`/medicines/${id}/resume`, { method: 'POST', body: {} });
    await scheduleUpcomingMedicineDoses(res.medicine, res.upcomingDoses).catch(() => {});
    undo = { kind: 'post', path: `/medicines/${id}/pause` };
  } else if (m.action === 'snooze') {
    const minutes = Math.max(5, Math.min(240, Number(m.value) || 15));
    const today = await apiRequest<{ doses?: any[] }>('/medicines/doses/today').catch(() => ({ doses: [] as any[] }));
    await apiRequest(`/medicines/doses/${id}/action`, { method: 'POST', body: { action: 'snooze', snoozeMinutes: minutes } });
    const dose = (today.doses ?? []).find((d) => d.id === id);
    if (dose) await applyDoseActionToLocalNotification(dose, 'snooze', minutes).catch(() => {});
    undo = null; // the reminder comes back on its own; nothing to put back
  } else if (m.action === 'periodEnd') {
    const fert = await apiRequest<{ periodHistory?: any[] }>('/fertility');
    const before = (fert.periodHistory ?? []).find((c) => c.id === id);
    await apiRequest(`/fertility/cycles/${id}`, { method: 'PUT', body: { endDate: m.value } });
    undo = { kind: 'put', path: `/fertility/cycles/${id}`, body: { endDate: before?.endDate ?? null } };
  } else if (m.action === 'language') {
    const next = m.value as 'en' | 'hi' | 'mr';
    if (!(await requestLanguage(next))) throw new Error('language');
    undo = { kind: 'language', value: currentLang };
  }
  invalidateHealthSnapshot();
  const doneAt = Date.now();
  return { ...m, undo, doneAt, undoUntil: undo ? doneAt + UNDO_WINDOW_MS : undefined, undone: false };
}

/** Puts a change back as it was. True when it worked. */
export async function undoManage(m: ManageDraftData): Promise<boolean> {
  const u = m.undo;
  if (!u || m.undone || !m.undoUntil || Date.now() > m.undoUntil) return false;
  try {
    if (u.kind === 'restore') {
      const res = await apiRequest<{ medicine: any; upcomingDoses: any[] }>('/alphi/restore', { method: 'POST', body: { rows: u.rows } });
      if (res.medicine && res.medicine.status !== 'paused') await scheduleUpcomingMedicineDoses(res.medicine, res.upcomingDoses).catch(() => {});
    } else if (u.kind === 'post') {
      const res = await apiRequest<{ medicine: any; upcomingDoses?: any[] }>(u.path, { method: 'POST', body: {} });
      if (u.path.endsWith('/resume')) await scheduleUpcomingMedicineDoses(res.medicine, res.upcomingDoses).catch(() => {});
      else await cancelMedicineLocalNotifications(m.recordId).catch(() => {});
    } else if (u.kind === 'put') {
      await apiRequest(u.path, { method: 'PUT', body: u.body });
    } else if (u.kind === 'language') {
      if (!(await requestLanguage(u.value as 'en' | 'hi' | 'mr'))) return false;
    }
    invalidateHealthSnapshot();
    return true;
  } catch {
    return false;
  }
}
