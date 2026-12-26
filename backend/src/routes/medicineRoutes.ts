import crypto from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { patchOf } from '../validation.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  decryptText,
  encryptText,
  hashMobile,
  maskMobile,
  normalizeIndianMobile,
} from '../security.js';
import { addDays, getNowIstTime, getTodayIstDate } from '../../../shared/src/dateUtils.js';
import {
  ALLOWED_FOOD_INSTRUCTIONS,
  ALLOWED_FREQUENCY_TYPES,
  formatFoodInstructionLabel,
  MAX_REMINDER_TIMES,
  MISSED_DOSE_SAFETY_MESSAGE,
  validateFrequencyAndTimes,
  type FoodInstruction,
  type FrequencyType,
} from '../../../shared/src/medicineSchedule.js';
import { syncMedicineDoses } from '../services/medicineScheduler.js';
import { checkMedicineEntry } from '../../../shared/src/inputRules.js';
import { dispatchFamilyAlertIfAuthorized } from '../services/notificationEngine.js';

const medicineFormEnum = z.enum([
  'Tablet',
  'Capsule',
  'Syrup',
  'Injection',
  'Drops',
  'Powder',
  'Sachet',
  'Other',
]);

const createMedicineSchema = z.object({
  medicineName: z.string().min(1, 'Medicine name is required').max(150),
  brandName: z.string().max(150).optional().default(''),
  category: z.string().max(100).optional().default(''),
  // Optional: left empty when she does not know it
  strength: z.string().max(80).default(''),
  form: medicineFormEnum,
  customForm: z.string().max(80).optional().default(''),
  routeOfAdministration: z.string().max(80).optional().default(''),
  quantityValue: z.string().min(1, 'Quantity is required').max(30),
  quantityUnit: z.string().min(1, 'Quantity unit is required').max(40),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  foodInstruction: z.enum(ALLOWED_FOOD_INSTRUCTIONS),
  frequencyType: z.enum(ALLOWED_FREQUENCY_TYPES),
  frequencyConfig: z
    .object({
      weekdays: z.array(z.number().int().min(0).max(6)).optional(),
      intervalDays: z.number().int().min(1).max(365).optional(),
      intervalHours: z.number().int().min(1).max(168).optional(),
      monthDays: z.array(z.number().int().min(1).max(31)).optional(),
      customDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
      activeDays: z.number().int().min(1).max(180).optional(),
      restDays: z.number().int().min(1).max(60).optional(),
    })
    .optional()
    .default({}),
  reminderTimes: z.array(z.string().regex(/^\d{2}:\d{2}$/)).min(1).max(MAX_REMINDER_TIMES),
  doctorName: z.string().max(150).optional().default(''),
  notes: z.string().max(1000).optional().default(''),
  journeyContext: z
    .enum(['general', 'pre_pregnancy', 'ivf', 'post_transfer', 'iui', 'pregnancy', 'child_care'])
    .optional()
    .default('general'),
  forMemberType: z.enum(['self', 'child', 'family']).optional().default('self'),
  forMemberId: z.string().max(100).optional().default(''),
  forMemberName: z.string().max(150).optional().default(''),
});

export function createMedicineRouter(db: DatabaseSync) {
  const router = Router();
  router.use(requireAuth(db));

  router.get('/medicines', (req: AuthenticatedRequest, res) => {
    const uid = req.userId!;
    const rows = db
      .prepare('SELECT * FROM medicines WHERE user_id = ? ORDER BY created_at DESC')
      .all(uid) as Array<Record<string, unknown>>;

    const today = getTodayIstDate();
    const formatted = rows.map((r) => {
      const m = formatMedicineRow(r);
      if (m.status === 'active' && m.endDate < today) {
        db.prepare(`UPDATE medicines SET status = 'completed', updated_at = ? WHERE id = ?`).run(new Date().toISOString(), m.id);
        m.status = 'completed';
      }
      return m;
    });

    return res.json({
      active: formatted.filter((m) => m.status === 'active'),
      paused: formatted.filter((m) => m.status === 'paused'),
      completedOrDiscontinued: formatted.filter((m) => m.status === 'completed' || m.status === 'discontinued'),
      all: formatted,
    });
  });

  router.post('/medicines', (req: AuthenticatedRequest, res) => {
    try {
      const p = parseNewMedicine(req.body);
      const id = insertMedicine(db, req.userId!, p);
      return res.status(201).json(medicineWithDoses(db, id));
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create medicine' });
    }
  });

  // Several medicines saved together (a scanned prescription's "Save & Finish"): every entry is
  // checked first and all are written in one transaction, so a bad entry never leaves half of
  // the list added.
  router.post('/medicines/batch', (req: AuthenticatedRequest, res) => {
    const list: unknown[] = Array.isArray(req.body?.medicines) ? req.body.medicines : [];
    if (list.length === 0) return res.status(400).json({ error: 'No medicines to save' });
    if (list.length > MAX_BATCH_MEDICINES) {
      return res.status(400).json({ error: `At most ${MAX_BATCH_MEDICINES} medicines can be saved at once.` });
    }
    let parsed: NewMedicine[];
    try {
      parsed = list.map((b) => parseNewMedicine(b));
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save medicines' });
    }
    const ids: string[] = [];
    db.exec('BEGIN');
    try {
      for (const p of parsed) ids.push(insertMedicine(db, req.userId!, p));
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save medicines' });
    }
    return res.status(201).json({ medicines: ids.map((id) => medicineWithDoses(db, id)) });
  });

  router.put('/medicines/:id', (req: AuthenticatedRequest, res) => {
    try {
      const existing = db
        .prepare('SELECT * FROM medicines WHERE id = ? AND user_id = ?')
        .get(String(req.params.id), req.userId!) as Record<string, unknown> | undefined;
      if (!existing) return res.status(404).json({ error: 'Medicine not found' });

      const p = patchOf(createMedicineSchema).parse(req.body);
      const nextForm = p.form ?? String(existing.form);
      const nextCustomForm = p.customForm !== undefined ? p.customForm : String(existing.custom_form);
      if (nextForm === 'Other' && !nextCustomForm.trim()) {
        return res.status(400).json({ error: 'Custom medicine form is required when Other is selected.' });
      }

      const startDate = p.startDate ?? String(existing.start_date);
      const endDate = p.endDate ?? String(existing.end_date);
      const frequencyType = (p.frequencyType ?? String(existing.frequency_type)) as FrequencyType;
      const frequencyConfig = p.frequencyConfig ?? JSON.parse(String(existing.frequency_config_json || '{}'));
      const reminderTimes = p.reminderTimes ?? JSON.parse(String(existing.reminder_times_json || '[]'));
      // Same entry rules as a new medicine when the checked fields change
      if (
        ['quantityValue', 'forMemberType', 'forMemberId', 'forMemberName', 'frequencyType', 'frequencyConfig'].some(
          (k) => (p as Record<string, unknown>)[k] !== undefined
        )
      ) {
        checkMedicineEntry({
          quantityValue: p.quantityValue ?? String(existing.quantity_value),
          forMemberType: p.forMemberType ?? String(existing.for_member_type || 'self'),
          forMemberId: p.forMemberId ?? String(existing.for_member_id || ''),
          forMemberName: p.forMemberName ?? String(existing.for_member_name || ''),
          frequencyType,
          frequencyConfig,
        });
      }

      validateFrequencyAndTimes({
        startDate,
        endDate,
        frequencyType,
        frequencyConfig,
        reminderTimes,
      });

      const now = new Date().toISOString();
      db.prepare(
        `UPDATE medicines SET
          medicine_name = ?, brand_name = ?, category = ?, strength = ?, form = ?, custom_form = ?, route_of_administration = ?,
          quantity_value = ?, quantity_unit = ?, start_date = ?, end_date = ?, food_instruction = ?,
          frequency_type = ?, frequency_config_json = ?, reminder_times_json = ?, doctor_name = ?,
          notes_encrypted = ?, journey_context = ?, for_member_type = ?, for_member_id = ?, for_member_name = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        p.medicineName ?? String(existing.medicine_name),
        p.brandName ?? String(existing.brand_name),
        p.category ?? String(existing.category),
        p.strength ?? String(existing.strength),
        nextForm,
        nextCustomForm,
        p.routeOfAdministration ?? String(existing.route_of_administration || ''),
        p.quantityValue ?? String(existing.quantity_value),
        p.quantityUnit ?? String(existing.quantity_unit),
        startDate,
        endDate,
        p.foodInstruction ?? String(existing.food_instruction),
        frequencyType,
        JSON.stringify(frequencyConfig),
        JSON.stringify([...new Set(reminderTimes)].sort()),
        p.doctorName ?? String(existing.doctor_name),
        p.notes !== undefined ? encryptText(p.notes) : (existing.notes_encrypted as string | null),
        p.journeyContext ?? String(existing.journey_context),
        p.forMemberType ?? String(existing.for_member_type || 'self'),
        p.forMemberId ?? String(existing.for_member_id || ''),
        p.forMemberName ?? String(existing.for_member_name || ''),
        now,
        String(req.params.id),
        req.userId!
      );

      syncMedicineDoses(db, String(req.params.id));

      const updated = db.prepare('SELECT * FROM medicines WHERE id = ?').get(String(req.params.id)) as Record<string, unknown>;
      return res.json({ medicine: formatMedicineRow(updated), upcomingDoses: getUpcomingDoses(db, String(req.params.id)) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update medicine' });
    }
  });

  router.post('/medicines/:id/pause', (req: AuthenticatedRequest, res) => {
    const med = db.prepare('SELECT * FROM medicines WHERE id = ? AND user_id = ?').get(String(req.params.id), req.userId!);
    if (!med) return res.status(404).json({ error: 'Medicine not found' });

    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';
    const now = new Date().toISOString();
    db.prepare(`UPDATE medicines SET status = 'paused', status_reason = ?, updated_at = ? WHERE id = ?`).run(
      reason,
      now,
      String(req.params.id)
    );
    syncMedicineDoses(db, String(req.params.id));

    const updated = db.prepare('SELECT * FROM medicines WHERE id = ?').get(String(req.params.id)) as Record<string, unknown>;
    return res.json({ medicine: formatMedicineRow(updated) });
  });

  router.post('/medicines/:id/resume', (req: AuthenticatedRequest, res) => {
    const med = db.prepare('SELECT * FROM medicines WHERE id = ? AND user_id = ?').get(String(req.params.id), req.userId!) as Record<string, unknown> | undefined;
    if (!med) return res.status(404).json({ error: 'Medicine not found' });

    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';
    const now = new Date().toISOString();
    db.prepare(`UPDATE medicines SET status = 'active', status_reason = ?, updated_at = ? WHERE id = ?`).run(
      reason,
      now,
      String(req.params.id)
    );
    syncMedicineDoses(db, String(req.params.id));

    const updated = db.prepare('SELECT * FROM medicines WHERE id = ?').get(String(req.params.id)) as Record<string, unknown>;
    return res.json({ medicine: formatMedicineRow(updated), upcomingDoses: getUpcomingDoses(db, String(req.params.id)) });
  });

  router.post('/medicines/:id/discontinue', (req: AuthenticatedRequest, res) => {
    const med = db.prepare('SELECT * FROM medicines WHERE id = ? AND user_id = ?').get(String(req.params.id), req.userId!);
    if (!med) return res.status(404).json({ error: 'Medicine not found' });

    const now = new Date().toISOString();
    db.prepare(`UPDATE medicines SET status = 'discontinued', updated_at = ? WHERE id = ?`).run(now, String(req.params.id));
    syncMedicineDoses(db, String(req.params.id));

    const updated = db.prepare('SELECT * FROM medicines WHERE id = ?').get(String(req.params.id)) as Record<string, unknown>;
    return res.json({ medicine: formatMedicineRow(updated) });
  });

  router.delete('/medicines/:id', (req: AuthenticatedRequest, res) => {
    const med = db.prepare('SELECT id FROM medicines WHERE id = ? AND user_id = ?').get(String(req.params.id), req.userId!);
    if (!med) return res.status(404).json({ error: 'Medicine not found' });

    // Cancel all queued/sent medicine notifications and delete medicine (cascades future doses)
    db.prepare(`DELETE FROM notification_logs WHERE ref_id = ? AND category = 'medicine'`).run(String(req.params.id));
    db.prepare('DELETE FROM medicines WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
    return res.json({ ok: true, cancelledNotifications: true });
  });

  router.get('/medicines/doses/today', (req: AuthenticatedRequest, res) => {
    const targetDate = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : getTodayIstDate();

    const rows = db
      .prepare(
        `SELECT d.*, m.medicine_name, m.brand_name, m.strength, m.form, m.custom_form, m.route_of_administration,
                m.quantity_value, m.quantity_unit, m.food_instruction, m.status AS medicine_status, m.journey_context,
                m.for_member_type, m.for_member_id, m.for_member_name
         FROM medicine_doses d
         JOIN medicines m ON m.id = d.medicine_id
         WHERE d.user_id = ? AND d.scheduled_date = ?
           AND (m.status = 'active' OR d.status IN ('taken', 'skipped', 'missed'))
         ORDER BY d.scheduled_time ASC`
      )
      .all(req.userId!, targetDate) as Array<Record<string, unknown>>;

    return res.json({
      date: targetDate,
      doses: rows.map(formatDoseRow),
    });
  });

  router.get('/medicines/history', (req: AuthenticatedRequest, res) => {
    const limit = Math.min(500, Math.max(10, Number(req.query.limit || 100)));
    // Newest first, a page at a time (?offset=)
    const offset = Math.max(0, Number(req.query.offset || 0) || 0);
    const rows = db
      .prepare(
        `SELECT d.*, m.medicine_name, m.brand_name, m.strength, m.form, m.custom_form, m.route_of_administration,
                m.quantity_value, m.quantity_unit, m.food_instruction, m.status AS medicine_status, m.journey_context,
                m.for_member_type, m.for_member_id, m.for_member_name
         FROM medicine_doses d
         JOIN medicines m ON m.id = d.medicine_id
         WHERE d.user_id = ? AND d.status IN ('taken', 'skipped', 'missed')
         ORDER BY d.scheduled_date DESC, d.scheduled_time DESC
         LIMIT ? OFFSET ?`
      )
      .all(req.userId!, limit, offset) as Array<Record<string, unknown>>;

    const totalRow = db
      .prepare(
        `SELECT COUNT(*) AS total FROM medicine_doses d
         JOIN medicines m ON m.id = d.medicine_id
         WHERE d.user_id = ? AND d.status IN ('taken', 'skipped', 'missed')`
      )
      .get(req.userId!) as { total: number };

    return res.json({ history: rows.map(formatDoseRow), total: Number(totalRow.total), offset });
  });

  router.post('/medicines/doses/:doseId/action', (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      action: z.enum(['taken', 'snooze', 'skip', 'missed']),
      // Up to 4 hours: Alphi's snooze offers up to 240 minutes
      snoozeMinutes: z.number().int().min(5).max(240).optional().default(15),
      notes: z.string().max(300).optional(),
      /** Taken late: when she says she took it (ISO). Ignored unless between the due time and now. */
      takenAt: z.string().max(40).optional(),
      skipScope: z.enum(['single', 'today', 'until_date']).optional().default('single'),
      skipUntilDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      /** Custom time: with skipUntilDate, doses on that date before this time are skipped too */
      skipUntilTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    });
    try {
      const parsed = schema.parse(req.body);
      const dose = db
        .prepare(
          `SELECT d.*, m.medicine_name
           FROM medicine_doses d
           JOIN medicines m ON m.id = d.medicine_id
           WHERE d.id = ? AND d.user_id = ?`
        )
        .get(String(req.params.doseId), req.userId!) as Record<string, unknown> | undefined;

      if (!dose) return res.status(404).json({ error: 'Medicine dose not found' });
      const now = new Date();
      const nowIso = now.toISOString();
      const skippedIds: string[] = [];

      if (parsed.action === 'snooze') {
        const snoozeUntil = new Date(now.getTime() + parsed.snoozeMinutes * 60_000).toISOString();
        db.prepare(
          `UPDATE medicine_doses SET status = 'snoozed', snooze_until = ?, action_at = ?, notes = ?, updated_at = ? WHERE id = ?`
        ).run(snoozeUntil, nowIso, parsed.notes || '', nowIso, String(req.params.doseId));
      } else {
        const mapped = parsed.action === 'skip' ? 'skipped' : parsed.action;
        db.prepare(
          `UPDATE medicine_doses SET status = ?, snooze_until = NULL, action_at = ?, notes = ?, updated_at = ? WHERE id = ?`
        ).run(mapped, nowIso, parsed.notes || '', nowIso, String(req.params.doseId));
        if (mapped === 'skipped') skippedIds.push(String(dose.id));
        // Taken late: keep the time she gave, never before the dose was due or in the future
        if (mapped === 'taken' && parsed.takenAt) {
          const at = Date.parse(parsed.takenAt);
          const due = Date.parse(String(dose.scheduled_at));
          if (Number.isFinite(at) && at <= now.getTime() && (!Number.isFinite(due) || at >= due)) {
            db.prepare('UPDATE medicine_doses SET action_at = ? WHERE id = ?').run(new Date(at).toISOString(), String(dose.id));
          }
        }

        if (mapped === 'skipped' && parsed.skipScope !== 'single') {
          const doseDate = String(dose.scheduled_date);
          const doseTime = String(dose.scheduled_time);
          const endDate = parsed.skipScope === 'today' ? doseDate : parsed.skipUntilDate || doseDate;
          // Custom time: "until 18:00" on the end date skips the doses before 18:00 that day (no time: the whole day)
          const endTime = parsed.skipScope === 'until_date' ? parsed.skipUntilTime || '' : '';
          if (endDate >= doseDate) {
            const extra = db
              .prepare(
                `SELECT id FROM medicine_doses
                 WHERE medicine_id = ? AND user_id = ? AND id != ?
                   AND status IN ('pending', 'snoozed')
                   AND (
                     (scheduled_date = ? AND scheduled_time >= ?)
                     OR (scheduled_date > ? AND scheduled_date <= ?)
                   )
                   AND (scheduled_date < ? OR ? = '' OR scheduled_time < ?)`
              )
              .all(
                String(dose.medicine_id),
                req.userId!,
                String(dose.id),
                doseDate,
                doseTime,
                doseDate,
                endDate,
                endDate,
                endTime,
                endTime
              ) as Array<{ id: string }>;
            const upd = db.prepare(
              `UPDATE medicine_doses SET status = 'skipped', snooze_until = NULL, action_at = ?, notes = ?, updated_at = ? WHERE id = ?`
            );
            for (const row of extra) {
              upd.run(nowIso, parsed.notes || '', nowIso, row.id);
              skippedIds.push(row.id);
            }
            // Doses past the generated horizon do not exist yet: remember the window for them
            // (whole days only: with a time, the end date itself is partly skipped, so the day before)
            const lastWholeDay = endTime ? addDays(endDate, -1) : endDate;
            if (parsed.skipScope === 'until_date' && lastWholeDay > doseDate) {
              db.prepare(
                `UPDATE medicines SET skip_until_date = MAX(skip_until_date, ?), updated_at = ? WHERE id = ? AND user_id = ?`
              ).run(lastWholeDay, nowIso, String(dose.medicine_id), req.userId!);
            }
          }
        }

        if (mapped === 'missed') {
          dispatchFamilyAlertIfAuthorized(
            db,
            req.userId!,
            String(dose.medicine_id),
            String(dose.id),
            'missed_dose',
            `Missed medicine dose (${String(dose.scheduled_date)} ${String(dose.scheduled_time)}): ${String(dose.medicine_name)}.`
          );
        }
      }

      const updated = db
        .prepare(
          `SELECT d.*, m.medicine_name, m.brand_name, m.strength, m.form, m.custom_form, m.route_of_administration,
                  m.quantity_value, m.quantity_unit, m.food_instruction, m.status AS medicine_status, m.journey_context,
                  m.for_member_type, m.for_member_id, m.for_member_name
           FROM medicine_doses d
           JOIN medicines m ON m.id = d.medicine_id
           WHERE d.id = ?`
        )
        .get(String(req.params.doseId)) as Record<string, unknown>;

      return res.json({
        dose: formatDoseRow(updated),
        ...(skippedIds.length > 0 ? { skippedIds } : {}),
        ...(parsed.action === 'missed' || parsed.action === 'skip'
          ? { safetyGuidance: MISSED_DOSE_SAFETY_MESSAGE }
          : {}),
      });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update dose action' });
    }
  });

  // ---------------- H. FAMILY MEDICINE REMINDER ----------------
  router.get('/family', (req: AuthenticatedRequest, res) => {
    const uid = req.userId!;
    const outgoing = db
      .prepare('SELECT * FROM family_links WHERE patient_user_id = ? AND status != ? ORDER BY created_at DESC')
      .all(uid, 'revoked') as Array<Record<string, unknown>>;

    const user = db.prepare('SELECT mobile_hash FROM users WHERE id = ?').get(uid) as { mobile_hash: string };
    const incoming = db
      .prepare(
        `SELECT fl.*, u.full_name AS patient_name
         FROM family_links fl
         JOIN users u ON u.id = fl.patient_user_id
         WHERE fl.family_mobile_hash = ? AND fl.status != 'revoked'
         ORDER BY fl.created_at DESC`
      )
      .all(user.mobile_hash) as Array<Record<string, unknown>>;

    const alerts = db
      .prepare(
        `SELECT fa.*
         FROM family_alerts fa
         JOIN family_links fl ON fl.id = fa.family_link_id
         WHERE fl.family_mobile_hash = ? AND fl.status = 'accepted' AND fl.patient_permission_granted = 1
         ORDER BY fa.created_at DESC
         LIMIT 50`
      )
      .all(user.mobile_hash);

    return res.json({
      caregivers: outgoing.map((l) => ({
        id: String(l.id),
        familyName: String(l.family_name),
        relationship: String(l.relationship),
        familyMobileMasked: maskMobile(decryptText(l.family_mobile_encrypted as string | null) || ''),
        status: String(l.status),
        patientPermissionGranted: Boolean(l.patient_permission_granted),
        permissions: JSON.parse(String(l.permissions_json || '{}')),
        createdAt: l.created_at,
      })),
      monitoringPatients: incoming.map((l) => ({
        id: String(l.id),
        patientName: String(l.patient_name),
        relationship: String(l.relationship),
        status: String(l.status),
        patientPermissionGranted: Boolean(l.patient_permission_granted),
        permissions: JSON.parse(String(l.permissions_json || '{}')),
      })),
      alerts,
      careProfiles: (
        db
          .prepare('SELECT * FROM family_care_profiles WHERE user_id = ? ORDER BY created_at DESC')
          .all(uid) as Array<Record<string, unknown>>
      ).map((p) => ({
        id: String(p.id),
        name: String(p.name),
        relationship: String(p.relationship || ''),
        mobileMasked: String(p.mobile_masked || ''),
        createdAt: p.created_at,
      })),
    });
  });

  router.post('/family/profiles', (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      name: z.string().min(1).max(120),
      relationship: z.string().max(80).optional().default(''),
      mobile: z.string().max(20).optional().default(''),
    });
    try {
      const p = schema.parse(req.body);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const masked = p.mobile.trim() ? maskMobile(normalizeIndianMobile(p.mobile.trim())) : '';
      db.prepare(
        `INSERT INTO family_care_profiles (id, user_id, name, relationship, mobile_masked, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(id, req.userId!, p.name.trim(), p.relationship.trim(), masked, now, now);
      return res.status(201).json({
        profile: { id, name: p.name.trim(), relationship: p.relationship.trim(), mobileMasked: masked, createdAt: now },
      });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to add family profile' });
    }
  });

  router.delete('/family/profiles/:id', (req: AuthenticatedRequest, res) => {
    const info = db
      .prepare('DELETE FROM family_care_profiles WHERE id = ? AND user_id = ?')
      .run(String(req.params.id), req.userId!);
    if (!info.changes) return res.status(404).json({ error: 'Family profile not found' });
    return res.json({ ok: true });
  });

  router.post('/family/invite', (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      familyMobile: z.string().min(10).max(20),
      familyName: z.string().min(1).max(100),
      relationship: z.string().min(1).max(60),
      patientPermissionGranted: z.boolean(),
      permissions: z
        .object({
          missedMedicineAlerts: z.boolean().default(true),
          unconfirmedDoseAlerts: z.boolean().default(true),
          shareMedicineNames: z.boolean().default(false),
        })
        .default({ missedMedicineAlerts: true, unconfirmedDoseAlerts: true, shareMedicineNames: false }),
    });
    try {
      const p = schema.parse(req.body);
      if (!p.patientPermissionGranted) {
        return res.status(400).json({
          error: 'Explicit patient permission is required before sharing medicine alerts with a family member.',
        });
      }
      const normalized = normalizeIndianMobile(p.familyMobile);
      const mHash = hashMobile(normalized);
      const inviteCode = String(crypto.randomInt(100000, 999999));
      const inviteCodeHash = crypto.createHash('sha256').update(inviteCode).digest('hex');
      const id = crypto.randomUUID();
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO family_links (
          id, patient_user_id, family_mobile_hash, family_mobile_encrypted, family_name,
          relationship, invite_code_hash, status, permissions_json, patient_permission_granted, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
      ).run(
        id,
        req.userId!,
        mHash,
        encryptText(normalized),
        p.familyName.trim(),
        p.relationship.trim(),
        inviteCodeHash,
        JSON.stringify(p.permissions),
        1,
        now,
        now
      );

      return res.status(201).json({
        id,
        inviteCode,
        familyMobileMasked: maskMobile(normalized),
        status: 'pending',
      });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to invite family member' });
    }
  });

  router.post('/family/:id/accept', (req: AuthenticatedRequest, res) => {
    const schema = z.object({ inviteCode: z.string().regex(/^\d{6}$/).optional() });
    try {
      const p = schema.parse(req.body || {});
      const link = db.prepare('SELECT * FROM family_links WHERE id = ?').get(String(req.params.id)) as Record<string, unknown> | undefined;
      if (!link || link.status === 'revoked') return res.status(404).json({ error: 'Invitation not found' });

      const user = db.prepare('SELECT mobile_hash FROM users WHERE id = ?').get(req.userId!) as { mobile_hash: string };
      if (user.mobile_hash !== String(link.family_mobile_hash)) {
        return res.status(403).json({ error: 'Only the invited mobile number can accept this invitation.' });
      }
      if (p.inviteCode) {
        const providedHash = crypto.createHash('sha256').update(p.inviteCode).digest('hex');
        if (providedHash !== String(link.invite_code_hash)) {
          return res.status(401).json({ error: 'Invalid invitation code.' });
        }
      }

      const now = new Date().toISOString();
      db.prepare(`UPDATE family_links SET status = 'accepted', accepted_by_user_id = ?, updated_at = ? WHERE id = ?`).run(
        req.userId!,
        now,
        String(req.params.id)
      );
      return res.json({ ok: true, status: 'accepted' });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to accept invitation' });
    }
  });

  router.put('/family/:id/permissions', (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      patientPermissionGranted: z.boolean().optional(),
      permissions: z
        .object({
          missedMedicineAlerts: z.boolean().optional(),
          unconfirmedDoseAlerts: z.boolean().optional(),
          shareMedicineNames: z.boolean().optional(),
        })
        .optional(),
    });
    try {
      const p = schema.parse(req.body);
      const link = db
        .prepare('SELECT * FROM family_links WHERE id = ? AND patient_user_id = ?')
        .get(String(req.params.id), req.userId!) as Record<string, unknown> | undefined;
      if (!link) return res.status(404).json({ error: 'Family link not found' });

      const currentPerms = JSON.parse(String(link.permissions_json || '{}'));
      const nextPerms = p.permissions ? { ...currentPerms, ...p.permissions } : currentPerms;
      const nextConsent =
        p.patientPermissionGranted !== undefined ? (p.patientPermissionGranted ? 1 : 0) : Number(link.patient_permission_granted);

      db.prepare(
        `UPDATE family_links SET permissions_json = ?, patient_permission_granted = ?, updated_at = ? WHERE id = ?`
      ).run(JSON.stringify(nextPerms), nextConsent, new Date().toISOString(), String(req.params.id));

      return res.json({ ok: true, permissions: nextPerms, patientPermissionGranted: Boolean(nextConsent) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update privacy settings' });
    }
  });

  router.delete('/family/:id', (req: AuthenticatedRequest, res) => {
    const info = db
      .prepare(`UPDATE family_links SET status = 'revoked', patient_permission_granted = 0, updated_at = ? WHERE id = ? AND patient_user_id = ?`)
      .run(new Date().toISOString(), String(req.params.id), req.userId!);
    if (!info.changes) return res.status(404).json({ error: 'Family link not found' });
    return res.json({ ok: true, status: 'revoked' });
  });

  return router;
}

type NewMedicine = z.infer<typeof createMedicineSchema>;

/** Most medicines one batch save may add (a prescription has a handful). */
const MAX_BATCH_MEDICINES = 30;

/** A new medicine from a form, Alphi card or scan, checked by every rule. Throws on a bad entry. */
function parseNewMedicine(body: unknown): NewMedicine {
  const p = createMedicineSchema.parse(body);
  if (p.form === 'Other' && !p.customForm.trim()) {
    throw new Error('Please specify the custom medicine form when selecting Other.');
  }
  checkMedicineEntry(p);
  validateFrequencyAndTimes({
    startDate: p.startDate,
    endDate: p.endDate,
    frequencyType: p.frequencyType,
    frequencyConfig: p.frequencyConfig,
    reminderTimes: p.reminderTimes,
  });
  return p;
}

/** Inserts a checked medicine for the user and generates its doses. Returns the new id. */
function insertMedicine(db: DatabaseSync, userId: string, p: NewMedicine): string {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO medicines (
      id, user_id, medicine_name, brand_name, category, strength, form, custom_form, route_of_administration,
      quantity_value, quantity_unit, start_date, end_date, food_instruction,
      frequency_type, frequency_config_json, reminder_times_json, doctor_name,
      notes_encrypted, status, journey_context, for_member_type, for_member_id, for_member_name, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    p.medicineName.trim(),
    p.brandName.trim(),
    p.category.trim(),
    p.strength.trim(),
    p.form,
    p.customForm.trim(),
    p.routeOfAdministration.trim(),
    p.quantityValue.trim(),
    p.quantityUnit.trim(),
    p.startDate,
    p.endDate,
    p.foodInstruction,
    p.frequencyType,
    JSON.stringify(p.frequencyConfig),
    JSON.stringify([...new Set(p.reminderTimes)].sort()),
    p.doctorName.trim(),
    encryptText(p.notes.trim()),
    p.journeyContext,
    p.forMemberType,
    p.forMemberId.trim(),
    p.forMemberName.trim(),
    now,
    now
  );
  syncMedicineDoses(db, id);
  return id;
}

/** A medicine as the app gets it, with its next pending doses for on-device reminders. */
export function medicineWithDoses(db: DatabaseSync, id: string) {
  const row = db.prepare('SELECT * FROM medicines WHERE id = ?').get(id) as Record<string, unknown>;
  return { medicine: formatMedicineRow(row), upcomingDoses: getUpcomingDoses(db, id) };
}

export function formatMedicineRow(row: Record<string, unknown>) {
  const form = String(row.form);
  const customForm = String(row.custom_form || '');
  const foodInstruction = String(row.food_instruction) as FoodInstruction;
  return {
    id: String(row.id),
    medicineName: String(row.medicine_name),
    brandName: String(row.brand_name || ''),
    category: String(row.category || ''),
    strength: String(row.strength),
    form,
    customForm,
    displayForm: form === 'Other' && customForm ? customForm : form,
    routeOfAdministration: String(row.route_of_administration || ''),
    quantityValue: String(row.quantity_value),
    quantityUnit: String(row.quantity_unit),
    startDate: String(row.start_date),
    endDate: String(row.end_date),
    foodInstruction,
    foodInstructionLabel: formatFoodInstructionLabel(foodInstruction),
    frequencyType: String(row.frequency_type),
    frequencyConfig: JSON.parse(String(row.frequency_config_json || '{}')),
    reminderTimes: JSON.parse(String(row.reminder_times_json || '[]')),
    doctorName: String(row.doctor_name || ''),
    notes: decryptText(row.notes_encrypted as string | null) || '',
    status: String(row.status),
    statusReason: String(row.status_reason || ''),
    journeyContext: String(row.journey_context || 'general'),
    forMemberType: String(row.for_member_type || 'self'),
    forMemberId: String(row.for_member_id || ''),
    forMemberName: String(row.for_member_name || ''),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function formatDoseRow(row: Record<string, unknown>) {
  const form = String(row.form);
  const customForm = String(row.custom_form || '');
  const foodInstruction = String(row.food_instruction) as FoodInstruction;
  return {
    id: String(row.id),
    medicineId: String(row.medicine_id),
    medicineName: String(row.medicine_name),
    brandName: String(row.brand_name || ''),
    strength: String(row.strength || ''),
    form: form === 'Other' && customForm ? customForm : form,
    routeOfAdministration: String(row.route_of_administration || ''),
    quantity: `${String(row.quantity_value)} ${String(row.quantity_unit)}`,
    foodInstruction,
    foodInstructionLabel: formatFoodInstructionLabel(foodInstruction),
    scheduledDate: String(row.scheduled_date),
    scheduledTime: String(row.scheduled_time),
    scheduledAt: String(row.scheduled_at),
    status: String(row.status),
    actionAt: row.action_at,
    snoozeUntil: row.snooze_until,
    notes: String(row.notes || ''),
    medicineStatus: String(row.medicine_status || 'active'),
    journeyContext: String(row.journey_context || 'general'),
    forMemberType: String(row.for_member_type || 'self'),
    forMemberId: String(row.for_member_id || ''),
    forMemberName: String(row.for_member_name || ''),
  };
}

/** Next pending doses of a medicine (raw rows), used by the app to schedule on-device reminders. */
export function getUpcomingDoses(db: DatabaseSync, medicineId: string) {
  const today = getTodayIstDate();
  return db
    .prepare(
      `SELECT * FROM medicine_doses
       WHERE medicine_id = ? AND status = 'pending'
         AND (scheduled_date > ? OR (scheduled_date = ? AND scheduled_time > ?))
       ORDER BY scheduled_date ASC, scheduled_time ASC LIMIT 20`
    )
    .all(medicineId, today, today, getNowIstTime());
}
