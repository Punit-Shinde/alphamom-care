import crypto from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { patchOf } from '../validation.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { decryptJson, decryptText, encryptJson, encryptText } from '../security.js';
import { addDays, getTodayIstDate } from '../../../shared/src/dateUtils.js';
import { activeModeFor, predictionsPausedForUser, settleJourneyAfterClose } from '../services/activeMode.js';
import type { ConceptionMethod } from '../../../shared/src/phaseProfile.js';
import { checkIuiCycle, checkIvfCycle, checkPeriodEntry, checkPregnancyDates } from '../../../shared/src/inputRules.js';
import {
  buildIuiTimeline,
  buildIvfTimeline,
  calculateFertilityEstimates,
  calculateLmpFromEdd,
  calculateLmpFromWeekDay,
  calculatePregnancyProgress,
  computeEffectiveCycleLength,
  isPositiveTestResult,
  lmpFromPositiveTreatment,
} from '../../../shared/src/pregnancyEngine.js';

export function createPregnancyRouter(db: DatabaseSync) {
  const router = Router();
  router.use(requireAuth(db));

  /**
   * Closes the user's active pregnancy (if any) with a real outcome. It must never stay
   * status 'active' once is_active is 0: the history would show two "Active" pregnancies.
   */
  const closeActivePregnancy = (uid: string, outcome: 'delivered' | 'ended', exceptId = '') => {
    db.prepare(
      `UPDATE pregnancies SET is_active = 0, status = ?, ended_at = COALESCE(ended_at, ?), updated_at = ?
       WHERE user_id = ? AND is_active = 1 AND id <> ?`
    ).run(outcome, getTodayIstDate(), new Date().toISOString(), uid, exceptId);
  };

  /**
   * Makes a new active pregnancy (closing any other) and switches the journey to it. How she
   * conceived is kept on the pregnancy and the user (the stage's method); trying ends.
   */
  const insertPregnancy = (
    uid: string,
    lmpDate: string,
    startDate: string,
    eddDate: string,
    notes: string,
    previousOutcome: 'delivered' | 'ended' = 'ended',
    conceptionMethod: ConceptionMethod = 'natural',
    sourceCycleId: string | null = null
  ) => {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const hadActive = !!db.prepare(`SELECT id FROM pregnancies WHERE user_id = ? AND is_active = 1 LIMIT 1`).get(uid);
    closeActivePregnancy(uid, previousOutcome);
    db.prepare(
      `INSERT INTO pregnancies (
        id, user_id, is_active, lmp_date, pregnancy_start_date, edd_date, status,
        mother_health_records_encrypted, ultrasound_records_encrypted, milestones_encrypted, notes_encrypted, created_at, updated_at,
        conception_method, source_cycle_id
      ) VALUES (?, ?, 1, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, uid, lmpDate, startDate, eddDate, encryptJson([]), encryptJson([]), encryptJson([]), encryptText(notes), now, now, conceptionMethod, sourceCycleId);
    db.prepare(
      `UPDATE users SET active_journey = 'pregnancy', conception_method = ?, trying_to_conceive = 0,
       has_children = CASE WHEN ? = 1 THEN 1 ELSE has_children END, updated_at = ? WHERE id = ?`
    ).run(conceptionMethod, hadActive && previousOutcome === 'delivered' ? 1 : 0, now, uid);
    return id;
  };

  /**
   * A test result that has just turned positive starts Pregnancy Mode (unless one is already
   * active) and completes the treatment cycle. Returns true when a pregnancy was started.
   */
  const startPregnancyFromPositiveTest = (
    uid: string,
    table: 'ivf_cycles' | 'iui_cycles',
    cycleId: string,
    lmpDate: string,
    testDate: string | null
  ): boolean => {
    if (db.prepare(`SELECT id FROM pregnancies WHERE user_id = ? AND is_active = 1 LIMIT 1`).get(uid)) return false;
    const today = getTodayIstDate();
    const method = table === 'ivf_cycles' ? 'ivf' : 'iui';
    insertPregnancy(uid, lmpDate, testDate && testDate <= today ? testDate : today, addDays(lmpDate, 280), '', 'ended', method, cycleId);
    db.prepare(`UPDATE ${table} SET status = 'completed', updated_at = ? WHERE id = ? AND user_id = ? AND status = 'active'`).run(
      new Date().toISOString(),
      cycleId,
      uid
    );
    return true;
  };

  // ---------------- A. BEFORE PREGNANCY – PERIOD & FERTILITY ----------------
  const periodStartsOf = (uid: string) =>
    (db.prepare('SELECT id, start_date, end_date FROM period_cycles WHERE user_id = ?').all(uid) as Array<Record<string, unknown>>).map(
      (r) => ({ id: String(r.id), startDate: String(r.start_date), endDate: r.end_date ? String(r.end_date) : null })
    );

  router.get('/fertility', (req: AuthenticatedRequest, res) => {
    const uid = req.userId!;
    const profile = db.prepare('SELECT * FROM fertility_profiles WHERE user_id = ?').get(uid) as Record<string, unknown> | undefined;
    const cycles = db
      .prepare('SELECT * FROM period_cycles WHERE user_id = ? ORDER BY start_date DESC')
      .all(uid) as Array<Record<string, unknown>>;

    const activePreg = db
      .prepare(`SELECT id, lmp_date, pregnancy_start_date FROM pregnancies WHERE user_id = ? AND is_active = 1 LIMIT 1`)
      .get(uid) as Record<string, unknown> | undefined;
    const hasActivePregnancy = Boolean(activePreg);
    // Natural period predictions pause during a pregnancy and during IVF, Transfer and IUI
    const pausedFor = predictionsPausedForUser(db, uid);

    const lmpDate = profile?.lmp_date ? String(profile.lmp_date) : cycles[0]?.start_date ? String(cycles[0].start_date) : null;
    const avgCycleLength = profile ? Number(profile.avg_cycle_length) : 28;
    const irregularCycles = profile ? Boolean(profile.irregular_cycles) : false;

    const estimates = lmpDate && !pausedFor ? calculateFertilityEstimates(lmpDate, avgCycleLength, irregularCycles) : null;

    return res.json({
      hasActivePregnancy,
      predictionsPausedFor: pausedFor,
      profile: profile
        ? {
            lmpDate: profile.lmp_date,
            avgCycleLength: Number(profile.avg_cycle_length),
            avgPeriodDuration: Number(profile.avg_period_duration),
            irregularCycles: Boolean(profile.irregular_cycles),
            notes: decryptText(profile.notes_encrypted as string | null) || '',
            updatedAt: profile.updated_at,
          }
        : null,
      estimates,
      periodHistory: cycles.map((c) => ({
        id: String(c.id),
        startDate: String(c.start_date),
        endDate: c.end_date ? String(c.end_date) : null,
        cycleLength: c.cycle_length !== null ? Number(c.cycle_length) : null,
        isIrregular: Boolean(c.is_irregular),
        flowIntensity: String(c.flow_intensity || ''),
        symptoms: (() => {
          try {
            return JSON.parse(String(c.symptoms_json || '[]')) as string[];
          } catch {
            return [];
          }
        })(),
        notes: decryptText(c.notes_encrypted as string | null) || '',
        createdAt: c.created_at,
      })),
    });
  });

  router.put('/fertility/profile', (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      lmpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      avgCycleLength: z.number().int().min(20).max(45).default(28),
      avgPeriodDuration: z.number().int().min(1).max(15).default(5),
      irregularCycles: z.boolean().default(false),
      notes: z.string().max(1000).optional(),
    });
    try {
      const parsed = schema.parse(req.body);
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO fertility_profiles (user_id, lmp_date, avg_cycle_length, avg_period_duration, irregular_cycles, notes_encrypted, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           lmp_date = excluded.lmp_date,
           avg_cycle_length = excluded.avg_cycle_length,
           avg_period_duration = excluded.avg_period_duration,
           irregular_cycles = excluded.irregular_cycles,
           notes_encrypted = excluded.notes_encrypted,
           updated_at = excluded.updated_at`
      ).run(
        req.userId!,
        parsed.lmpDate ?? null,
        parsed.avgCycleLength,
        parsed.avgPeriodDuration,
        parsed.irregularCycles ? 1 : 0,
        encryptText(parsed.notes || ''),
        now
      );
      const estimates = parsed.lmpDate
        ? calculateFertilityEstimates(parsed.lmpDate, parsed.avgCycleLength, parsed.irregularCycles)
        : null;
      return res.json({ ok: true, estimates });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid fertility profile' });
    }
  });

  router.post('/fertility/cycles', (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      cycleLength: z.number().int().min(15).max(90).nullable().optional(),
      isIrregular: z.boolean().default(false),
      flowIntensity: z.enum(['', 'low', 'medium', 'heavy']).optional().default(''),
      symptoms: z.array(z.string().max(40)).max(15).optional().default([]),
      notes: z.string().max(500).optional(),
    });
    try {
      const parsed = schema.parse(req.body);
      checkPeriodEntry(parsed, periodStartsOf(req.userId!));
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO period_cycles (
          id, user_id, start_date, end_date, cycle_length, is_irregular, flow_intensity, symptoms_json, notes_encrypted, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        req.userId!,
        parsed.startDate,
        parsed.endDate ?? null,
        parsed.cycleLength ?? null,
        parsed.isIrregular ? 1 : 0,
        parsed.flowIntensity,
        JSON.stringify(parsed.symptoms),
        encryptText(parsed.notes || ''),
        now,
        now
      );

      // Recalculate LMP & effective cycle length based on all logged cycles + new input
      const allCycles = db
        .prepare('SELECT start_date, cycle_length FROM period_cycles WHERE user_id = ? ORDER BY start_date DESC')
        .all(req.userId!) as Array<{ start_date: string; cycle_length: number | null }>;
      const profile = db.prepare('SELECT avg_cycle_length FROM fertility_profiles WHERE user_id = ?').get(req.userId!) as
        | { avg_cycle_length: number }
        | undefined;
      const effectiveCycle = computeEffectiveCycleLength(
        allCycles.map((c) => ({ startDate: c.start_date, cycleLength: c.cycle_length })),
        parsed.cycleLength ?? profile?.avg_cycle_length ?? 28
      );
      const latestStart = allCycles[0]?.start_date || parsed.startDate;

      db.prepare(
        `INSERT INTO fertility_profiles (user_id, lmp_date, avg_cycle_length, avg_period_duration, irregular_cycles, updated_at)
         VALUES (?, ?, ?, 5, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           lmp_date = ?,
           avg_cycle_length = ?,
           updated_at = excluded.updated_at`
      ).run(req.userId!, latestStart, effectiveCycle, parsed.isIrregular ? 1 : 0, now, latestStart, effectiveCycle);

      return res.status(201).json({ id, avgCycleLength: effectiveCycle });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to log period cycle' });
    }
  });

  router.put('/fertility/cycles/:id', (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      cycleLength: z.number().int().min(15).max(90).nullable().optional(),
      isIrregular: z.boolean().optional(),
      flowIntensity: z.enum(['', 'low', 'medium', 'heavy']).optional(),
      symptoms: z.array(z.string().max(40)).max(15).optional(),
      notes: z.string().max(500).optional(),
    });
    try {
      const parsed = schema.parse(req.body);
      checkPeriodEntry({ id: String(req.params.id), ...parsed }, periodStartsOf(req.userId!));
      const now = new Date().toISOString();
      const info = db
        .prepare(
          `UPDATE period_cycles
           SET start_date = ?, end_date = ?, cycle_length = COALESCE(?, cycle_length),
               is_irregular = COALESCE(?, is_irregular),
               flow_intensity = COALESCE(?, flow_intensity),
               symptoms_json = COALESCE(?, symptoms_json),
               notes_encrypted = COALESCE(?, notes_encrypted), updated_at = ?
           WHERE id = ? AND user_id = ?`
        )
        .run(
          parsed.startDate,
          parsed.endDate ?? null,
          parsed.cycleLength ?? null,
          parsed.isIrregular !== undefined ? (parsed.isIrregular ? 1 : 0) : null,
          parsed.flowIntensity ?? null,
          parsed.symptoms !== undefined ? JSON.stringify(parsed.symptoms) : null,
          parsed.notes !== undefined ? encryptText(parsed.notes) : null,
          now,
          String(req.params.id),
          req.userId!
        );
      if (!info.changes) return res.status(404).json({ error: 'Period record not found' });
      const allCycles = db
        .prepare('SELECT start_date, cycle_length FROM period_cycles WHERE user_id = ? ORDER BY start_date DESC')
        .all(req.userId!) as Array<{ start_date: string; cycle_length: number | null }>;
      const profile = db.prepare('SELECT avg_cycle_length FROM fertility_profiles WHERE user_id = ?').get(req.userId!) as
        | { avg_cycle_length: number }
        | undefined;
      if (allCycles.length > 0) {
        const effectiveCycle = computeEffectiveCycleLength(
          allCycles.map((c) => ({ startDate: c.start_date, cycleLength: c.cycle_length })),
          parsed.cycleLength ?? profile?.avg_cycle_length ?? 28
        );
        db.prepare('UPDATE fertility_profiles SET lmp_date = ?, avg_cycle_length = ?, updated_at = ? WHERE user_id = ?').run(
          allCycles[0].start_date,
          effectiveCycle,
          now,
          req.userId!
        );
      }
      return res.json({ ok: true });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update period cycle' });
    }
  });

  router.delete('/fertility/cycles/:id', (req: AuthenticatedRequest, res) => {
    const info = db.prepare('DELETE FROM period_cycles WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
    if (!info.changes) return res.status(404).json({ error: 'Period record not found' });
    const allCycles = db
      .prepare('SELECT start_date, cycle_length FROM period_cycles WHERE user_id = ? ORDER BY start_date DESC')
      .all(req.userId!) as Array<{ start_date: string; cycle_length: number | null }>;
    const profile = db.prepare('SELECT avg_cycle_length FROM fertility_profiles WHERE user_id = ?').get(req.userId!) as
      | { avg_cycle_length: number }
      | undefined;
    const effectiveCycle = allCycles.length
      ? computeEffectiveCycleLength(
          allCycles.map((c) => ({ startDate: c.start_date, cycleLength: c.cycle_length })),
          profile?.avg_cycle_length ?? 28
        )
      : profile?.avg_cycle_length ?? 28;
    db.prepare('UPDATE fertility_profiles SET lmp_date = ?, avg_cycle_length = ?, updated_at = ? WHERE user_id = ?').run(
      allCycles[0] ? allCycles[0].start_date : null,
      effectiveCycle,
      new Date().toISOString(),
      req.userId!
    );
    return res.json({ ok: true });
  });

  // ---------------- B & C. IVF & EMBRYO TRANSFER TRACKER ----------------
  const ivfSchema = z.object({
    // null when only the transfer is known (e.g. a frozen transfer logged on its own)
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    clinicName: z.string().max(150).default(''),
    doctorName: z.string().max(150).default(''),
    stimulationStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    stimulationPhaseNotes: z.string().max(1000).optional(),
    follicleRecords: z.array(z.object({ date: z.string(), summary: z.string(), count: z.string().optional() })).optional(),
    ultrasoundBloodRecords: z.array(z.object({ date: z.string(), type: z.string(), result: z.string() })).optional(),
    eggRetrievalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    eggsRetrieved: z.number().int().min(0).max(100).nullable().optional(),
    fertilizationUpdates: z.string().max(1000).optional(),
    embryoDevelopment: z.array(z.object({ day: z.string(), count: z.string(), grade: z.string().optional(), notes: z.string().optional() })).optional(),
    embryosFrozen: z.number().int().min(0).max(100).nullable().optional(),
    freezingDetails: z.string().max(1000).optional(),
    transferType: z.enum(['fresh', 'frozen', 'none']).default('none'),
    embryoAge: z.enum(['day3', 'day5', 'none']).default('none'),
    embryoTransferDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    embryoTransferDetails: z.string().max(1000).optional(),
    betaHcgDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    betaHcgResult: z.string().max(200).optional(),
    status: z.enum(['active', 'completed', 'cancelled']).default('active'),
    notes: z.string().max(1500).optional(),
  });

  router.get('/ivf', (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM ivf_cycles WHERE user_id = ? ORDER BY start_date DESC')
      .all(req.userId!) as Array<Record<string, unknown>>;
    return res.json({ cycles: rows.map(formatIvfRow) });
  });

  router.post('/ivf', (req: AuthenticatedRequest, res) => {
    try {
      const p = ivfSchema.parse(req.body);
      checkIvfCycle(p);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const computedBeta =
        p.betaHcgDate ||
        (p.embryoTransferDate ? addDays(p.embryoTransferDate, p.embryoAge === 'day3' ? 13 : 11) : null);
      // Without a real start date, a stand-in keeps the list order; it is never shown
      const storedStart = p.startDate || p.stimulationStartDate || p.eggRetrievalDate || p.embryoTransferDate || getTodayIstDate();

      db.prepare(
        `INSERT INTO ivf_cycles (
          id, user_id, start_date, clinic_name, doctor_name, stimulation_start_date,
          stimulation_phase_notes_encrypted, follicle_records_encrypted, ultrasound_blood_records_encrypted,
          egg_retrieval_date, eggs_retrieved, fertilization_updates_encrypted, embryo_development_encrypted,
          embryos_frozen, freezing_details_encrypted, transfer_type, embryo_age, embryo_transfer_date,
          embryo_transfer_details_encrypted, beta_hcg_date, beta_hcg_result, status, notes_encrypted, created_at, updated_at,
          start_date_known
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        req.userId!,
        storedStart,
        p.clinicName,
        p.doctorName,
        p.stimulationStartDate ?? null,
        encryptText(p.stimulationPhaseNotes || ''),
        encryptJson(p.follicleRecords || []),
        encryptJson(p.ultrasoundBloodRecords || []),
        p.eggRetrievalDate ?? null,
        p.eggsRetrieved ?? null,
        encryptText(p.fertilizationUpdates || ''),
        encryptJson(p.embryoDevelopment || []),
        p.embryosFrozen ?? null,
        encryptText(p.freezingDetails || ''),
        p.transferType,
        p.embryoAge,
        p.embryoTransferDate ?? null,
        encryptText(p.embryoTransferDetails || ''),
        computedBeta,
        p.betaHcgResult || '',
        p.status,
        encryptText(p.notes || ''),
        now,
        now,
        p.startDate ? 1 : 0
      );
      const activePreg = db.prepare(`SELECT id FROM pregnancies WHERE user_id = ? AND is_active = 1 LIMIT 1`).get(req.userId!);
      if (!activePreg) {
        const nextJourney = p.embryoTransferDate ? 'embryo_transfer' : 'ivf';
        db.prepare(`UPDATE users SET active_journey = ?, updated_at = ? WHERE id = ?`).run(nextJourney, now, req.userId!);
      }
      const pregnancyActivated =
        isPositiveTestResult(p.betaHcgResult) &&
        startPregnancyFromPositiveTest(
          req.userId!,
          'ivf_cycles',
          id,
          lmpFromPositiveTreatment({ embryoTransferDate: p.embryoTransferDate, embryoAge: p.embryoAge, testDate: computedBeta }),
          computedBeta
        );
      const created = db.prepare('SELECT * FROM ivf_cycles WHERE id = ?').get(id) as Record<string, unknown>;
      return res.status(201).json({ cycle: formatIvfRow(created), pregnancyActivated });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid IVF cycle data' });
    }
  });

  router.put('/ivf/:id', (req: AuthenticatedRequest, res) => {
    try {
      const existing = db.prepare('SELECT * FROM ivf_cycles WHERE id = ? AND user_id = ?').get(String(req.params.id), req.userId!) as Record<string, unknown> | undefined;
      if (!existing) return res.status(404).json({ error: 'IVF cycle not found' });
      const p = patchOf(ivfSchema).parse(req.body);
      const now = new Date().toISOString();
      // Dates and counts are checked as they will be saved; closing an older cycle (status only) is always allowed
      if (['startDate', 'stimulationStartDate', 'eggRetrievalDate', 'embryoTransferDate', 'transferType', 'eggsRetrieved', 'embryosFrozen'].some((k) => (p as Record<string, unknown>)[k] !== undefined)) {
        const old = formatIvfRow(existing);
        checkIvfCycle({
          startDate: p.startDate !== undefined ? p.startDate : old.startDate,
          stimulationStartDate: p.stimulationStartDate !== undefined ? p.stimulationStartDate : old.stimulationStartDate,
          eggRetrievalDate: p.eggRetrievalDate !== undefined ? p.eggRetrievalDate : old.eggRetrievalDate,
          embryoTransferDate: p.embryoTransferDate !== undefined ? p.embryoTransferDate : old.embryoTransferDate,
          transferType: p.transferType ?? old.transferType,
          eggsRetrieved: p.eggsRetrieved !== undefined ? p.eggsRetrieved : old.eggsRetrieved,
          embryosFrozen: p.embryosFrozen !== undefined ? p.embryosFrozen : old.embryosFrozen,
        });
      }

      const transferDate = p.embryoTransferDate !== undefined ? p.embryoTransferDate : (existing.embryo_transfer_date as string | null);
      const embryoAge = p.embryoAge ?? String(existing.embryo_age);
      const betaDate =
        p.betaHcgDate !== undefined
          ? p.betaHcgDate
          : existing.beta_hcg_date
          ? String(existing.beta_hcg_date)
          : transferDate
          ? addDays(transferDate, embryoAge === 'day3' ? 13 : 11)
          : null;
      // startDate null clears a start that was never really known; the stored stand-in stays for sorting
      const startKnown = p.startDate !== undefined ? (p.startDate ? 1 : 0) : Number(existing.start_date_known ?? 1);

      db.prepare(
        `UPDATE ivf_cycles SET
          start_date = ?, start_date_known = ?, clinic_name = ?, doctor_name = ?, stimulation_start_date = ?,
          stimulation_phase_notes_encrypted = ?, follicle_records_encrypted = ?, ultrasound_blood_records_encrypted = ?,
          egg_retrieval_date = ?, eggs_retrieved = ?, fertilization_updates_encrypted = ?, embryo_development_encrypted = ?,
          embryos_frozen = ?, freezing_details_encrypted = ?, transfer_type = ?, embryo_age = ?, embryo_transfer_date = ?,
          embryo_transfer_details_encrypted = ?, beta_hcg_date = ?, beta_hcg_result = ?, status = ?, notes_encrypted = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        p.startDate || String(existing.start_date),
        startKnown,
        p.clinicName ?? String(existing.clinic_name),
        p.doctorName ?? String(existing.doctor_name),
        p.stimulationStartDate !== undefined ? p.stimulationStartDate : (existing.stimulation_start_date as string | null),
        p.stimulationPhaseNotes !== undefined ? encryptText(p.stimulationPhaseNotes) : (existing.stimulation_phase_notes_encrypted as string | null),
        p.follicleRecords !== undefined ? encryptJson(p.follicleRecords) : (existing.follicle_records_encrypted as string | null),
        p.ultrasoundBloodRecords !== undefined ? encryptJson(p.ultrasoundBloodRecords) : (existing.ultrasound_blood_records_encrypted as string | null),
        p.eggRetrievalDate !== undefined ? p.eggRetrievalDate : (existing.egg_retrieval_date as string | null),
        p.eggsRetrieved !== undefined ? p.eggsRetrieved : (existing.eggs_retrieved as number | null),
        p.fertilizationUpdates !== undefined ? encryptText(p.fertilizationUpdates) : (existing.fertilization_updates_encrypted as string | null),
        p.embryoDevelopment !== undefined ? encryptJson(p.embryoDevelopment) : (existing.embryo_development_encrypted as string | null),
        p.embryosFrozen !== undefined ? p.embryosFrozen : (existing.embryos_frozen as number | null),
        p.freezingDetails !== undefined ? encryptText(p.freezingDetails) : (existing.freezing_details_encrypted as string | null),
        p.transferType ?? String(existing.transfer_type),
        embryoAge,
        transferDate,
        p.embryoTransferDetails !== undefined ? encryptText(p.embryoTransferDetails) : (existing.embryo_transfer_details_encrypted as string | null),
        betaDate,
        p.betaHcgResult !== undefined ? p.betaHcgResult : String(existing.beta_hcg_result || ''),
        p.status ?? String(existing.status),
        p.notes !== undefined ? encryptText(p.notes) : (existing.notes_encrypted as string | null),
        now,
        String(req.params.id),
        req.userId!
      );

      let updated = db.prepare('SELECT * FROM ivf_cycles WHERE id = ?').get(String(req.params.id)) as Record<string, unknown>;
      if (String(existing.status) === 'active' && String(updated.status) !== 'active') {
        settleJourneyAfterClose(db, req.userId!, ['ivf', 'embryo_transfer']);
      }
      const pregnancyActivated =
        !isPositiveTestResult(existing.beta_hcg_result as string | null) &&
        isPositiveTestResult(updated.beta_hcg_result as string | null) &&
        startPregnancyFromPositiveTest(
          req.userId!,
          'ivf_cycles',
          String(req.params.id),
          lmpFromPositiveTreatment({ embryoTransferDate: transferDate, embryoAge, testDate: betaDate }),
          betaDate
        );
      if (pregnancyActivated) {
        updated = db.prepare('SELECT * FROM ivf_cycles WHERE id = ?').get(String(req.params.id)) as Record<string, unknown>;
      }
      return res.json({ cycle: formatIvfRow(updated), pregnancyActivated });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update IVF cycle' });
    }
  });

  // A cycle logged by mistake; the journey it set falls back to what the records say
  router.delete('/ivf/:id', (req: AuthenticatedRequest, res) => {
    const info = db.prepare('DELETE FROM ivf_cycles WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
    if (!info.changes) return res.status(404).json({ error: 'IVF cycle not found' });
    settleJourneyAfterClose(db, req.userId!, ['ivf', 'embryo_transfer']);
    return res.json({ ok: true });
  });

  // ---------------- D. IUI TREATMENT TRACKER ----------------
  const iuiSchema = z.object({
    // null when the cycle start is not known; a stand-in date keeps the list order
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    clinicName: z.string().max(150).default(''),
    doctorName: z.string().max(150).default(''),
    follicleMonitoring: z.array(z.object({ date: z.string(), details: z.string() })).optional(),
    ovulationMonitoring: z.array(z.object({ date: z.string(), details: z.string() })).optional(),
    triggerInjectionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    triggerInjectionTime: z.string().max(10).nullable().optional(),
    iuiProcedureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    pregnancyTestDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    pregnancyTestResult: z.string().max(200).optional(),
    status: z.enum(['active', 'completed', 'cancelled']).default('active'),
    notes: z.string().max(1500).optional(),
  });

  router.get('/iui', (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM iui_cycles WHERE user_id = ? ORDER BY start_date DESC')
      .all(req.userId!) as Array<Record<string, unknown>>;
    return res.json({ cycles: rows.map(formatIuiRow) });
  });

  router.post('/iui', (req: AuthenticatedRequest, res) => {
    try {
      const p = iuiSchema.parse(req.body);
      checkIuiCycle(p);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const testDate = p.pregnancyTestDate || (p.iuiProcedureDate ? addDays(p.iuiProcedureDate, 14) : null);
      const storedStart = p.startDate || p.triggerInjectionDate || p.iuiProcedureDate || getTodayIstDate();

      db.prepare(
        `INSERT INTO iui_cycles (
          id, user_id, start_date, clinic_name, doctor_name, follicle_monitoring_encrypted,
          ovulation_monitoring_encrypted, trigger_injection_date, trigger_injection_time,
          iui_procedure_date, pregnancy_test_date, pregnancy_test_result, status, notes_encrypted, created_at, updated_at,
          start_date_known
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        req.userId!,
        storedStart,
        p.clinicName,
        p.doctorName,
        encryptJson(p.follicleMonitoring || []),
        encryptJson(p.ovulationMonitoring || []),
        p.triggerInjectionDate ?? null,
        p.triggerInjectionTime ?? null,
        p.iuiProcedureDate ?? null,
        testDate,
        p.pregnancyTestResult || '',
        p.status,
        encryptText(p.notes || ''),
        now,
        now,
        p.startDate ? 1 : 0
      );
      const activePreg = db.prepare(`SELECT id FROM pregnancies WHERE user_id = ? AND is_active = 1 LIMIT 1`).get(req.userId!);
      if (!activePreg) {
        db.prepare(`UPDATE users SET active_journey = 'iui', updated_at = ? WHERE id = ?`).run(now, req.userId!);
      }
      const pregnancyActivated =
        isPositiveTestResult(p.pregnancyTestResult) &&
        startPregnancyFromPositiveTest(
          req.userId!,
          'iui_cycles',
          id,
          lmpFromPositiveTreatment({ iuiProcedureDate: p.iuiProcedureDate, testDate }),
          testDate
        );
      const created = db.prepare('SELECT * FROM iui_cycles WHERE id = ?').get(id) as Record<string, unknown>;
      return res.status(201).json({ cycle: formatIuiRow(created), pregnancyActivated });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid IUI data' });
    }
  });

  router.put('/iui/:id', (req: AuthenticatedRequest, res) => {
    try {
      const existing = db.prepare('SELECT * FROM iui_cycles WHERE id = ? AND user_id = ?').get(String(req.params.id), req.userId!) as Record<string, unknown> | undefined;
      if (!existing) return res.status(404).json({ error: 'IUI cycle not found' });
      const p = patchOf(iuiSchema).parse(req.body);
      const now = new Date().toISOString();
      if (['startDate', 'triggerInjectionDate', 'iuiProcedureDate'].some((k) => (p as Record<string, unknown>)[k] !== undefined)) {
        const old = formatIuiRow(existing);
        checkIuiCycle({
          startDate: p.startDate !== undefined ? p.startDate : old.startDate,
          triggerInjectionDate: p.triggerInjectionDate !== undefined ? p.triggerInjectionDate : old.triggerInjectionDate,
          iuiProcedureDate: p.iuiProcedureDate !== undefined ? p.iuiProcedureDate : old.iuiProcedureDate,
        });
      }
      const procDate = p.iuiProcedureDate !== undefined ? p.iuiProcedureDate : (existing.iui_procedure_date as string | null);
      const testDate =
        p.pregnancyTestDate !== undefined
          ? p.pregnancyTestDate
          : existing.pregnancy_test_date
          ? String(existing.pregnancy_test_date)
          : procDate
          ? addDays(procDate, 14)
          : null;
      const startKnown = p.startDate !== undefined ? (p.startDate ? 1 : 0) : Number(existing.start_date_known ?? 1);

      db.prepare(
        `UPDATE iui_cycles SET
          start_date = ?, start_date_known = ?, clinic_name = ?, doctor_name = ?, follicle_monitoring_encrypted = ?,
          ovulation_monitoring_encrypted = ?, trigger_injection_date = ?, trigger_injection_time = ?,
          iui_procedure_date = ?, pregnancy_test_date = ?, pregnancy_test_result = ?, status = ?, notes_encrypted = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        p.startDate || String(existing.start_date),
        startKnown,
        p.clinicName ?? String(existing.clinic_name),
        p.doctorName ?? String(existing.doctor_name),
        p.follicleMonitoring !== undefined ? encryptJson(p.follicleMonitoring) : (existing.follicle_monitoring_encrypted as string | null),
        p.ovulationMonitoring !== undefined ? encryptJson(p.ovulationMonitoring) : (existing.ovulation_monitoring_encrypted as string | null),
        p.triggerInjectionDate !== undefined ? p.triggerInjectionDate : (existing.trigger_injection_date as string | null),
        p.triggerInjectionTime !== undefined ? p.triggerInjectionTime : (existing.trigger_injection_time as string | null),
        procDate,
        testDate,
        p.pregnancyTestResult !== undefined ? p.pregnancyTestResult : String(existing.pregnancy_test_result || ''),
        p.status ?? String(existing.status),
        p.notes !== undefined ? encryptText(p.notes) : (existing.notes_encrypted as string | null),
        now,
        String(req.params.id),
        req.userId!
      );

      let updated = db.prepare('SELECT * FROM iui_cycles WHERE id = ?').get(String(req.params.id)) as Record<string, unknown>;
      if (String(existing.status) === 'active' && String(updated.status) !== 'active') {
        settleJourneyAfterClose(db, req.userId!, ['iui']);
      }
      const pregnancyActivated =
        !isPositiveTestResult(existing.pregnancy_test_result as string | null) &&
        isPositiveTestResult(updated.pregnancy_test_result as string | null) &&
        startPregnancyFromPositiveTest(
          req.userId!,
          'iui_cycles',
          String(req.params.id),
          lmpFromPositiveTreatment({ iuiProcedureDate: procDate, testDate }),
          testDate
        );
      if (pregnancyActivated) {
        updated = db.prepare('SELECT * FROM iui_cycles WHERE id = ?').get(String(req.params.id)) as Record<string, unknown>;
      }
      return res.json({ cycle: formatIuiRow(updated), pregnancyActivated });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update IUI cycle' });
    }
  });

  router.delete('/iui/:id', (req: AuthenticatedRequest, res) => {
    const info = db.prepare('DELETE FROM iui_cycles WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
    if (!info.changes) return res.status(404).json({ error: 'IUI cycle not found' });
    settleJourneyAfterClose(db, req.userId!, ['iui']);
    return res.json({ ok: true });
  });

  // ---------------- E. PREGNANCY TRACKER ----------------
  router.get('/pregnancy', (req: AuthenticatedRequest, res) => {
    // Rows from an older backup can still be switched off but marked 'active'
    db.prepare(`UPDATE pregnancies SET status = 'ended' WHERE user_id = ? AND is_active = 0 AND status = 'active'`).run(req.userId!);
    const rows = db
      .prepare('SELECT * FROM pregnancies WHERE user_id = ? ORDER BY created_at DESC')
      .all(req.userId!) as Array<Record<string, unknown>>;
    const formatted = rows.map(formatPregnancyRow);
    const active = formatted.find((p) => p.isActive) || null;
    return res.json({
      activePregnancy: active,
      history: formatted,
    });
  });

  router.post('/pregnancy', (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      lmpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      // Completed weeks, as on a scan report: 11w5d is currentWeek 11, currentDay 5
      currentWeek: z.number().int().min(0).max(42).optional(),
      currentDay: z.number().int().min(0).max(6).optional().default(0),
      pregnancyStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      eddDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      notes: z.string().max(1500).optional(),
      /** How the pregnancy that is still active ended (the app asks before starting a new one) */
      previousOutcome: z.enum(['delivered', 'ended']).optional(),
      /** How she conceived; without it: the open IVF / IUI cycle's method, else natural */
      conceptionMethod: z.enum(['natural', 'ivf', 'iui']).optional(),
    });
    try {
      const p = schema.parse(req.body);
      const today = getTodayIstDate();
      const lmpDate =
        p.lmpDate ||
        (p.currentWeek !== undefined
          ? calculateLmpFromWeekDay(p.currentWeek, p.currentDay ?? 0, today)
          : p.eddDate
            ? calculateLmpFromEdd(p.eddDate)
            : null);
      if (!lmpDate) {
        return res.status(400).json({ error: 'Provide LMP date, current week, or Expected Delivery Date.' });
      }
      checkPregnancyDates({ lmpDate, eddDate: p.eddDate ?? null }, today);
      const eddDate = p.eddDate || addDays(lmpDate, 280);
      const mode = activeModeFor(db, req.userId!).mode;
      const conceptionMethod: ConceptionMethod =
        p.conceptionMethod ?? (mode === 'ivf' || mode === 'transfer' ? 'ivf' : mode === 'iui' ? 'iui' : 'natural');
      const id = insertPregnancy(
        req.userId!,
        lmpDate,
        p.pregnancyStartDate || (p.currentWeek !== undefined || p.eddDate ? today : lmpDate),
        eddDate,
        p.notes || '',
        p.previousOutcome ?? 'ended',
        conceptionMethod
      );

      const created = db.prepare('SELECT * FROM pregnancies WHERE id = ?').get(id) as Record<string, unknown>;
      return res.status(201).json({ pregnancy: formatPregnancyRow(created) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to activate Pregnancy Mode' });
    }
  });

  router.put('/pregnancy/:id', (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      lmpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      pregnancyStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      eddDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      status: z.enum(['active', 'delivered', 'ended', 'archived']).optional(),
      isActive: z.boolean().optional(),
      /** Ending it: a live birth or ended (older callers send isActive false + status) */
      outcome: z.enum(['live_birth', 'ended']).optional(),
      conceptionMethod: z.enum(['natural', 'ivf', 'iui']).optional(),
      endedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      motherHealthRecords: z
        .array(
          z.object({
            date: z.string(),
            weightKg: z.string().optional(),
            bloodPressure: z.string().optional(),
            bloodSugar: z.string().optional(),
            symptoms: z.string().optional(),
            notes: z.string().optional(),
          })
        )
        .optional(),
      ultrasoundRecords: z
        .array(z.object({ id: z.string().optional(), date: z.string(), scanType: z.string(), findings: z.string() }))
        .optional(),
      milestones: z
        .array(z.object({ id: z.string().optional(), date: z.string(), title: z.string(), notes: z.string().optional() }))
        .optional(),
      notes: z.string().max(1500).optional(),
    });

    try {
      const existing = db.prepare('SELECT * FROM pregnancies WHERE id = ? AND user_id = ?').get(String(req.params.id), req.userId!) as Record<string, unknown> | undefined;
      if (!existing) return res.status(404).json({ error: 'Pregnancy record not found' });
      const p = schema.parse(req.body);
      const now = new Date().toISOString();
      if (p.outcome) {
        p.isActive = false;
        p.status = p.outcome === 'live_birth' ? 'delivered' : 'ended';
      }

      const lmpDate = p.lmpDate ?? String(existing.lmp_date);
      const eddDate = p.eddDate ?? (p.lmpDate ? addDays(p.lmpDate, 280) : String(existing.edd_date));
      const wasActive = Number(existing.is_active) === 1;
      const isActive = p.isActive !== undefined ? p.isActive : wasActive;
      // New dates for a running pregnancy must make sense (history keeps its old dates)
      if (isActive && (p.lmpDate || p.eddDate)) {
        checkPregnancyDates({ lmpDate: p.lmpDate || (p.eddDate ? calculateLmpFromEdd(p.eddDate) : null), eddDate: p.eddDate ?? null });
      }
      // Every milestone and scan gets an id, so one can be changed or removed on its own
      for (const list of [p.milestones, p.ultrasoundRecords]) for (const item of list ?? []) item.id = item.id || crypto.randomUUID();
      // Active and status always agree: restarting clears the end, closing needs a real outcome
      let status = p.status ?? String(existing.status);
      let endedAt = (existing.ended_at as string | null) ?? null;
      if (isActive) {
        status = 'active';
        endedAt = null;
      } else {
        if (status === 'active') status = 'ended';
        endedAt = p.endedAt ?? endedAt ?? getTodayIstDate();
      }
      // Restarting one that ended by mistake: only one pregnancy can be active
      if (isActive && !wasActive) closeActivePregnancy(req.userId!, 'ended', String(req.params.id));

      db.prepare(
        `UPDATE pregnancies SET
          is_active = ?, lmp_date = ?, pregnancy_start_date = ?, edd_date = ?, status = ?, ended_at = ?,
          mother_health_records_encrypted = ?, ultrasound_records_encrypted = ?, milestones_encrypted = ?, notes_encrypted = ?, updated_at = ?,
          conception_method = COALESCE(?, conception_method)
         WHERE id = ? AND user_id = ?`
      ).run(
        isActive ? 1 : 0,
        lmpDate,
        p.pregnancyStartDate ?? String(existing.pregnancy_start_date),
        eddDate,
        status,
        endedAt,
        p.motherHealthRecords !== undefined ? encryptJson(p.motherHealthRecords) : (existing.mother_health_records_encrypted as string | null),
        p.ultrasoundRecords !== undefined ? encryptJson(p.ultrasoundRecords) : (existing.ultrasound_records_encrypted as string | null),
        p.milestones !== undefined ? encryptJson(p.milestones) : (existing.milestones_encrypted as string | null),
        p.notes !== undefined ? encryptText(p.notes) : (existing.notes_encrypted as string | null),
        now,
        p.conceptionMethod ?? null,
        String(req.params.id),
        req.userId!
      );
      const updated = db.prepare('SELECT * FROM pregnancies WHERE id = ?').get(String(req.params.id)) as Record<string, unknown>;
      if (wasActive && !isActive) {
        settleJourneyAfterClose(db, req.userId!, ['pregnancy']);
        // Back to period tracking; the method stays as history. A live birth turns the Child tab on.
        db.prepare(
          `UPDATE users SET trying_to_conceive = 0, has_children = CASE WHEN ? = 1 THEN 1 ELSE has_children END, updated_at = ? WHERE id = ?`
        ).run(String(updated.status) === 'delivered' ? 1 : 0, now, req.userId!);
      }
      if (!wasActive && isActive) {
        db.prepare(`UPDATE users SET active_journey = 'pregnancy', updated_at = ? WHERE id = ?`).run(now, req.userId!);
      }
      return res.json({ pregnancy: formatPregnancyRow(updated) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update pregnancy record' });
    }
  });

  // One milestone or scan on the Pregnancy page: PUT changes it, DELETE removes it
  const logItemRoute = (kind: 'milestones' | 'scans') => (req: AuthenticatedRequest, res: import('express').Response) => {
    try {
      const existing = db.prepare('SELECT * FROM pregnancies WHERE id = ? AND user_id = ?').get(String(req.params.id), req.userId!) as
        | Record<string, unknown>
        | undefined;
      if (!existing) return res.status(404).json({ error: 'Pregnancy record not found' });
      const column = kind === 'milestones' ? 'milestones_encrypted' : 'ultrasound_records_encrypted';
      const list = withItemIds(decryptJson<Array<Record<string, string>>>(existing[column] as string | null, []));
      const idx = list.findIndex((x) => x.id === String(req.params.itemId));
      if (idx === -1) return res.status(404).json({ error: kind === 'milestones' ? 'Milestone not found' : 'Scan not found' });
      if (req.method === 'DELETE') {
        list.splice(idx, 1);
      } else {
        const fields = kind === 'milestones' ? ['date', 'title', 'notes'] : ['date', 'scanType', 'findings'];
        const next = { ...list[idx] };
        for (const f of fields) if (typeof req.body?.[f] === 'string') next[f] = req.body[f].trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(next.date || ''))) return res.status(400).json({ error: 'Please pick a valid date.' });
        if (!String((kind === 'milestones' ? next.title : next.scanType) || '').trim()) {
          return res.status(400).json({ error: kind === 'milestones' ? 'Milestone title is required' : 'Scan type is required' });
        }
        list[idx] = next;
      }
      db.prepare(`UPDATE pregnancies SET ${column} = ?, updated_at = ? WHERE id = ?`).run(encryptJson(list), new Date().toISOString(), String(req.params.id));
      const updated = db.prepare('SELECT * FROM pregnancies WHERE id = ?').get(String(req.params.id)) as Record<string, unknown>;
      return res.json({ pregnancy: formatPregnancyRow(updated) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update pregnancy record' });
    }
  };
  router.put('/pregnancy/:id/milestones/:itemId', logItemRoute('milestones'));
  router.delete('/pregnancy/:id/milestones/:itemId', logItemRoute('milestones'));
  router.put('/pregnancy/:id/scans/:itemId', logItemRoute('scans'));
  router.delete('/pregnancy/:id/scans/:itemId', logItemRoute('scans'));

  return router;
}

/** Older milestones and scans have no id: they get a stable one from their place in the list. */
function withItemIds(list: Array<Record<string, string>>): Array<Record<string, string>> {
  return list.map((x, i) => (x && !x.id ? { ...x, id: `legacy-${i}` } : x));
}

function formatIvfRow(row: Record<string, unknown>) {
  // Unknown start (only the transfer was logged): the stored date is a stand-in, never shown
  const startDate = Number(row.start_date_known ?? 1) === 0 ? null : String(row.start_date);
  const stimulationStartDate = row.stimulation_start_date ? String(row.stimulation_start_date) : null;
  const eggRetrievalDate = row.egg_retrieval_date ? String(row.egg_retrieval_date) : null;
  const embryoTransferDate = row.embryo_transfer_date ? String(row.embryo_transfer_date) : null;
  const embryoAge = String(row.embryo_age || 'none');
  const transferType = String(row.transfer_type || 'none');
  const betaHcgDate = row.beta_hcg_date ? String(row.beta_hcg_date) : null;
  const betaHcgResult = row.beta_hcg_result ? String(row.beta_hcg_result) : '';

  return {
    id: String(row.id),
    startDate,
    clinicName: String(row.clinic_name || ''),
    doctorName: String(row.doctor_name || ''),
    stimulationStartDate,
    stimulationPhaseNotes: decryptText(row.stimulation_phase_notes_encrypted as string | null) || '',
    follicleRecords: decryptJson<Array<Record<string, string>>>(row.follicle_records_encrypted as string | null, []),
    ultrasoundBloodRecords: decryptJson<Array<Record<string, string>>>(row.ultrasound_blood_records_encrypted as string | null, []),
    eggRetrievalDate,
    eggsRetrieved: row.eggs_retrieved !== null ? Number(row.eggs_retrieved) : null,
    fertilizationUpdates: decryptText(row.fertilization_updates_encrypted as string | null) || '',
    embryoDevelopment: decryptJson<Array<Record<string, string>>>(row.embryo_development_encrypted as string | null, []),
    embryosFrozen: row.embryos_frozen !== null ? Number(row.embryos_frozen) : null,
    freezingDetails: decryptText(row.freezing_details_encrypted as string | null) || '',
    transferType,
    embryoAge,
    embryoTransferDate,
    embryoTransferDetails: decryptText(row.embryo_transfer_details_encrypted as string | null) || '',
    betaHcgDate,
    betaHcgResult,
    status: String(row.status),
    notes: decryptText(row.notes_encrypted as string | null) || '',
    timeline: buildIvfTimeline({
      startDate,
      stimulationStartDate,
      eggRetrievalDate,
      embryoTransferDate,
      embryoAge,
      transferType,
      betaHcgDate,
      betaHcgResult,
    }),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function formatIuiRow(row: Record<string, unknown>) {
  const startDate = Number(row.start_date_known ?? 1) === 0 ? null : String(row.start_date);
  const triggerInjectionDate = row.trigger_injection_date ? String(row.trigger_injection_date) : null;
  const iuiProcedureDate = row.iui_procedure_date ? String(row.iui_procedure_date) : null;
  const pregnancyTestDate = row.pregnancy_test_date ? String(row.pregnancy_test_date) : null;
  const pregnancyTestResult = row.pregnancy_test_result ? String(row.pregnancy_test_result) : '';

  return {
    id: String(row.id),
    startDate,
    clinicName: String(row.clinic_name || ''),
    doctorName: String(row.doctor_name || ''),
    follicleMonitoring: decryptJson<Array<Record<string, string>>>(row.follicle_monitoring_encrypted as string | null, []),
    ovulationMonitoring: decryptJson<Array<Record<string, string>>>(row.ovulation_monitoring_encrypted as string | null, []),
    triggerInjectionDate,
    triggerInjectionTime: row.trigger_injection_time ? String(row.trigger_injection_time) : null,
    iuiProcedureDate,
    pregnancyTestDate,
    pregnancyTestResult,
    status: String(row.status),
    notes: decryptText(row.notes_encrypted as string | null) || '',
    timeline: buildIuiTimeline({
      startDate,
      triggerInjectionDate,
      iuiProcedureDate,
      pregnancyTestDate,
      pregnancyTestResult,
    }),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function formatPregnancyRow(row: Record<string, unknown>) {
  const lmpDate = String(row.lmp_date);
  const pregnancyStartDate = String(row.pregnancy_start_date);
  const eddDate = String(row.edd_date);
  return {
    id: String(row.id),
    isActive: Boolean(row.is_active),
    lmpDate,
    pregnancyStartDate,
    eddDate,
    status: String(row.status),
    endedAt: row.ended_at ? String(row.ended_at) : null,
    conceptionMethod: row.conception_method ? String(row.conception_method) : null,
    sourceCycleId: row.source_cycle_id ? String(row.source_cycle_id) : null,
    progress: calculatePregnancyProgress(lmpDate, pregnancyStartDate, eddDate),
    motherHealthRecords: decryptJson<Array<Record<string, string>>>(row.mother_health_records_encrypted as string | null, []),
    ultrasoundRecords: withItemIds(decryptJson<Array<Record<string, string>>>(row.ultrasound_records_encrypted as string | null, [])),
    milestones: withItemIds(decryptJson<Array<Record<string, string>>>(row.milestones_encrypted as string | null, [])),
    notes: decryptText(row.notes_encrypted as string | null) || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
