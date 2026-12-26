import type { DatabaseSync } from 'node:sqlite';
import {
  deriveActiveMode,
  journeyAfterClose,
  modeToJourney,
  predictionsPausedFor,
  type ActiveMode,
} from '../../../shared/src/activeMode.js';
import { getPhaseProfile, isModuleVisible, type PhaseModule, type PhaseProfile } from '../../../shared/src/phaseProfile.js';

/** The rows the active-mode rule needs, in the shape the shared rule reads. */
export function loadModeRecords(db: DatabaseSync, uid: string) {
  const pregnancies = (db.prepare('SELECT is_active, conception_method FROM pregnancies WHERE user_id = ? AND is_active = 1').all(uid) as Array<Record<string, unknown>>)
    .map((r) => ({ isActive: Number(r.is_active) === 1, conceptionMethod: r.conception_method ? String(r.conception_method) : null }));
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
export function settleJourneyAfterClose(db: DatabaseSync, uid: string, closedJourneys: string[]) {
  const stored = storedJourney(db, uid);
  if (!closedJourneys.includes(stored)) return;
  const plan = db.prepare('SELECT trying_to_conceive, conception_method FROM users WHERE id = ?').get(uid) as Record<string, unknown> | undefined;
  const next = journeyAfterClose(loadModeRecords(db, uid), {
    tryingToConceive: Number(plan?.trying_to_conceive ?? 0) === 1,
    conceptionMethod: plan?.conception_method ? String(plan.conception_method) : null,
  });
  db.prepare('UPDATE users SET active_journey = ?, updated_at = ? WHERE id = ?').run(next, new Date().toISOString(), uid);
}

/** Phase fields of a users row, as the app sees them (onboarding_completed NULL = older account). */
export function phaseUserFields(row: Record<string, unknown> | undefined) {
  return {
    onboardingCompleted: row?.onboarding_completed === null || row?.onboarding_completed === undefined ? true : Number(row.onboarding_completed) === 1,
    hasChildren: Number(row?.has_children ?? 0) === 1,
    tryingToConceive: Number(row?.trying_to_conceive ?? 0) === 1,
    conceptionMethod: row?.conception_method ? String(row.conception_method) : null,
  };
}

/** Same phase profile the phone works out (shared/src/phaseProfile.ts). */
export function phaseProfileFor(db: DatabaseSync, uid: string): PhaseProfile {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(uid) as Record<string, unknown> | undefined;
  return getPhaseProfile(
    { activeJourney: String(row?.active_journey || 'planning'), ...phaseUserFields(row) },
    loadModeRecords(db, uid)
  );
}

export function moduleVisibleFor(db: DatabaseSync, uid: string, module: PhaseModule): boolean {
  return isModuleVisible(phaseProfileFor(db, uid), module);
}
