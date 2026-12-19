import type { DatabaseSync } from 'node:sqlite';
import {
  deriveActiveMode,
  journeyAfterClose,
  modeToJourney,
  predictionsPausedFor,
  type ActiveMode,
} from '../../../shared/src/activeMode.js';

/** The rows the active-mode rule needs, in the shape the shared rule reads. */
export function loadModeRecords(db: DatabaseSync, uid: string) {
  const pregnancies = (db.prepare('SELECT is_active FROM pregnancies WHERE user_id = ? AND is_active = 1').all(uid) as Array<Record<string, unknown>>)
    .map((r) => ({ isActive: Number(r.is_active) === 1 }));
  const ivfCycles = (db.prepare(`SELECT status, embryo_transfer_date FROM ivf_cycles WHERE user_id = ? AND status = 'active'`).all(uid) as Array<Record<string, unknown>>)
    .map((r) => ({ status: String(r.status), embryoTransferDate: r.embryo_transfer_date ? String(r.embryo_transfer_date) : null }));
  const iuiCycles = (db.prepare(`SELECT status FROM iui_cycles WHERE user_id = ? AND status = 'active'`).all(uid) as Array<Record<string, unknown>>)
    .map((r) => ({ status: String(r.status) }));
  return { pregnancies, ivfCycles, iuiCycles };
}

export function storedJourney(db: DatabaseSync, uid: string): string {
  const row = db.prepare('SELECT active_journey FROM users WHERE id = ?').get(uid) as Record<string, unknown> | undefined;
  return String(row?.active_journey || 'planning');
}

/** Same app-wide mode the phone works out (shared/src/activeMode.ts). */
export function activeModeFor(db: DatabaseSync, uid: string): { mode: ActiveMode; journey: string; stored: string } {
  const stored = storedJourney(db, uid);
  const mode = deriveActiveMode(loadModeRecords(db, uid), stored);
  return { mode, journey: modeToJourney(mode, stored), stored };
}

export function predictionsPausedForUser(db: DatabaseSync, uid: string) {
  return predictionsPausedFor(activeModeFor(db, uid).mode);
}

/**
 * After a pregnancy is ended or an IVF / IUI cycle closed: if the picked journey was that one,
 * move it on so the app leaves the mode.
 */
export function settleJourneyAfterClose(db: DatabaseSync, uid: string, closedJourneys: string[], delivered = false) {
  const stored = storedJourney(db, uid);
  if (!closedJourneys.includes(stored)) return;
  const next = journeyAfterClose(loadModeRecords(db, uid), delivered);
  db.prepare('UPDATE users SET active_journey = ?, updated_at = ? WHERE id = ?').run(next, new Date().toISOString(), uid);
}
