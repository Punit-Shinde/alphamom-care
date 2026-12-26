import crypto from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { patchOf } from '../validation.js';
import { checkGrowthReading, checkPastDate, checkVaccineReminder } from '../../../shared/src/inputRules.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { settleJourneyAfterClose } from '../services/activeMode.js';
import { decryptJson, decryptText, encryptJson, encryptText } from '../security.js';
import { diffDays } from '../../../shared/src/dateUtils.js';
import {
  classifyVaccineStatus,
  computeDueDateFromDob,
  DEVELOPMENTAL_MILESTONES_INFO,
  GOVERNMENT_SCHEDULE_METADATA,
  MOHFW_MAHARASHTRA_NIS_SCHEDULE,
  WHO_GROWTH_REFERENCE,
} from '../../../shared/src/vaccinationData.js';

const childSchema = z.object({
  name: z.string().min(1).max(120),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  gender: z.enum(['', 'female', 'male', 'other']).optional().default(''),
  birthWeightKg: z.number().min(0.3).max(10).nullable().optional(),
  birthHeightCm: z.number().min(20).max(80).nullable().optional(),
  bloodGroup: z.string().max(10).optional().default(''),
  pediatricianName: z.string().max(120).optional().default(''),
  hospitalName: z.string().max(150).optional().default(''),
  medicalHistory: z.string().max(1500).optional().default(''),
  isJeEndemicDistrict: z.boolean().optional().default(false),
  avatarUrl: z.string().max(900000).optional().default(''),
});

export function createChildRouter(db: DatabaseSync) {
  const router = Router();
  router.use(requireAuth(db));

  router.get('/children', (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM children WHERE user_id = ? ORDER BY dob DESC, created_at DESC')
      .all(req.userId!) as Array<Record<string, unknown>>;

    return res.json({
      children: rows.map(formatChildRow),
    });
  });

  router.post('/children', (req: AuthenticatedRequest, res) => {
    try {
      const p = childSchema.parse(req.body);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO children (
          id, user_id, name, dob, gender, birth_weight_kg, birth_height_cm, blood_group,
          pediatrician_name, hospital_name, medical_history_encrypted, is_je_endemic_district, avatar_url, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        req.userId!,
        p.name.trim(),
        p.dob,
        p.gender,
        p.birthWeightKg ?? null,
        p.birthHeightCm ?? null,
        p.bloodGroup.trim(),
        p.pediatricianName.trim(),
        p.hospitalName.trim(),
        encryptText(p.medicalHistory.trim()),
        p.isJeEndemicDistrict ? 1 : 0,
        p.avatarUrl || '',
        now,
        now
      );

      // Populate MoHFW/NHM National Immunization Schedule for this child
      seedGovernmentVaccinesForChild(db, id, req.userId!, p.dob, p.isJeEndemicDistrict);

      // Also record birth growth point if weight or height provided
      if (p.birthWeightKg || p.birthHeightCm) {
        db.prepare(
          `INSERT INTO growth_records (id, child_id, user_id, recorded_date, weight_kg, height_cm, milestones_json, notes_encrypted, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          crypto.randomUUID(),
          id,
          req.userId!,
          p.dob,
          p.birthWeightKg ?? null,
          p.birthHeightCm ?? null,
          JSON.stringify(['Birth measurements']),
          encryptText('Recorded at birth'),
          now
        );
      }

      const created = db.prepare('SELECT * FROM children WHERE id = ?').get(id) as Record<string, unknown>;
      // A child turns the Child tab on; her stage (periods, trying, pregnant) stays as it is
      db.prepare(`UPDATE users SET has_children = 1, updated_at = ? WHERE id = ?`).run(now, req.userId!);
      return res.status(201).json({ child: formatChildRow(created) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create child profile' });
    }
  });

  router.put('/children/:childId', (req: AuthenticatedRequest, res) => {
    try {
      const existing = db
        .prepare('SELECT * FROM children WHERE id = ? AND user_id = ?')
        .get(String(req.params.childId), req.userId!) as Record<string, unknown> | undefined;
      if (!existing) return res.status(404).json({ error: 'Child profile not found' });

      const p = patchOf(childSchema).parse(req.body);
      const now = new Date().toISOString();
      const nextDob = p.dob ?? String(existing.dob);
      const nextJe = p.isJeEndemicDistrict !== undefined ? p.isJeEndemicDistrict : Boolean(existing.is_je_endemic_district);

      db.prepare(
        `UPDATE children SET
          name = ?, dob = ?, gender = ?, birth_weight_kg = ?, birth_height_cm = ?, blood_group = ?,
          pediatrician_name = ?, hospital_name = ?, medical_history_encrypted = ?, is_je_endemic_district = ?, avatar_url = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        p.name ?? String(existing.name),
        nextDob,
        p.gender ?? String(existing.gender),
        p.birthWeightKg !== undefined ? p.birthWeightKg : (existing.birth_weight_kg as number | null),
        p.birthHeightCm !== undefined ? p.birthHeightCm : (existing.birth_height_cm as number | null),
        p.bloodGroup ?? String(existing.blood_group),
        p.pediatricianName ?? String(existing.pediatrician_name),
        p.hospitalName ?? String(existing.hospital_name),
        p.medicalHistory !== undefined ? encryptText(p.medicalHistory) : (existing.medical_history_encrypted as string | null),
        nextJe ? 1 : 0,
        p.avatarUrl !== undefined ? p.avatarUrl : String(existing.avatar_url || ''),
        now,
        String(req.params.childId),
        req.userId!
      );

      if (p.dob && p.dob !== String(existing.dob)) {
        // Recompute uncompleted government due dates when DOB changes
        const govRows = db
          .prepare(`SELECT id, gov_vaccine_id FROM vaccine_records WHERE child_id = ? AND source_type = 'government' AND actual_date IS NULL`)
          .all(String(req.params.childId)) as Array<{ id: string; gov_vaccine_id: string }>;
        for (const gr of govRows) {
          const tpl = MOHFW_MAHARASHTRA_NIS_SCHEDULE.find((t) => t.govVaccineId === gr.gov_vaccine_id);
          if (tpl) {
            const newDue = computeDueDateFromDob(nextDob, tpl);
            db.prepare(`UPDATE vaccine_records SET recommended_date = ?, reminder_date = ?, updated_at = ? WHERE id = ?`).run(
              newDue,
              newDue,
              now,
              gr.id
            );
          }
        }
      }

      // Renamed: her medicines and their doses show the new name (it is copied onto each medicine)
      if (p.name && p.name !== String(existing.name)) {
        db.prepare(
          `UPDATE medicines SET for_member_name = ?, updated_at = ? WHERE user_id = ? AND for_member_type = 'child' AND for_member_id = ?`
        ).run(p.name, now, req.userId!, String(req.params.childId));
      }

      // JE on: add any JE doses missing (also repairs a child saved with JE on before the sync
      // existed, stuck at 34). JE switched off: drop the ones not given yet.
      if (nextJe || Boolean(existing.is_je_endemic_district)) {
        syncJeVaccinesForChild(db, String(req.params.childId), req.userId!, nextDob, nextJe);
      }

      const updated = db.prepare('SELECT * FROM children WHERE id = ?').get(String(req.params.childId)) as Record<string, unknown>;
      return res.json({ child: formatChildRow(updated) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update child profile' });
    }
  });

  // Vaccines and growth readings go with the child (foreign keys); appointments stay without it.
  // Medicines and their dose history stay too, keeping the child's name, so no health record is
  // lost silently (same as the app).
  router.delete('/children/:childId', (req: AuthenticatedRequest, res) => {
    const childId = String(req.params.childId);
    const child = db.prepare('SELECT name FROM children WHERE id = ? AND user_id = ?').get(childId, req.userId!) as
      | { name: string }
      | undefined;
    if (!child) return res.status(404).json({ error: 'Child profile not found' });
    db.prepare(
      `UPDATE medicines SET for_member_id = '', for_member_name = CASE WHEN for_member_name = '' THEN ? ELSE for_member_name END, updated_at = ?
       WHERE user_id = ? AND for_member_type = 'child' AND for_member_id = ?`
    ).run(String(child.name), new Date().toISOString(), req.userId!, childId);
    db.prepare('DELETE FROM children WHERE id = ? AND user_id = ?').run(childId, req.userId!);
    // The last child gone: a child-only account moves on like the app does (no empty Child tab)
    const left = db.prepare('SELECT COUNT(*) AS n FROM children WHERE user_id = ?').get(req.userId!) as { n: number };
    if (Number(left.n) === 0) settleJourneyAfterClose(db, req.userId!, ['child_care']);
    return res.json({ ok: true });
  });

  // ---------------- VACCINATIONS (STRICT SEPARATION: GOVERNMENT vs CUSTOM) ----------------
  router.get('/children/:childId/vaccines', (req: AuthenticatedRequest, res) => {
    const child = db
      .prepare('SELECT * FROM children WHERE id = ? AND user_id = ?')
      .get(String(req.params.childId), req.userId!) as Record<string, unknown> | undefined;
    if (!child) return res.status(404).json({ error: 'Child profile not found' });

    const rows = db
      .prepare('SELECT * FROM vaccine_records WHERE child_id = ? ORDER BY recommended_date ASC, vaccine_name ASC')
      .all(String(req.params.childId)) as Array<Record<string, unknown>>;

    const formatted = rows.map(formatVaccineRow);
    return res.json({
      governmentMetadata: GOVERNMENT_SCHEDULE_METADATA,
      governmentSchedule: formatted.filter((v) => v.sourceType === 'government'),
      customVaccines: formatted.filter((v) => v.sourceType === 'custom'),
    });
  });

  const customVaccineSchema = z.object({
    vaccineName: z.string().min(1).max(150),
    brandName: z.string().max(120).optional().default(''),
    doseNumber: z.string().min(1).max(40),
    recommendedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    recommendedAgeLabel: z.string().min(1).max(80),
    reminderDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    hospitalOrClinic: z.string().max(150).optional().default(''),
    doctorName: z.string().max(120).optional().default(''),
    notes: z.string().max(1000).optional().default(''),
  });

  router.post('/children/:childId/vaccines/custom', (req: AuthenticatedRequest, res) => {
    try {
      const child = db.prepare('SELECT id FROM children WHERE id = ? AND user_id = ?').get(String(req.params.childId), req.userId!);
      if (!child) return res.status(404).json({ error: 'Child profile not found' });

      const p = customVaccineSchema.parse(req.body);
      checkVaccineReminder(p.recommendedDate, p.reminderDate);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const reminderDate = p.reminderDate || p.recommendedDate;
      const status = classifyVaccineStatus(p.recommendedDate, null);

      db.prepare(
        `INSERT INTO vaccine_records (
          id, child_id, user_id, source_type, vaccine_name, brand_name, dose_number,
          recommended_age_label, recommended_date, reminder_date, status,
          hospital_or_clinic, doctor_name, notes_encrypted, created_at, updated_at
        ) VALUES (?, ?, ?, 'custom', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        String(req.params.childId),
        req.userId!,
        p.vaccineName.trim(),
        p.brandName.trim(),
        p.doseNumber.trim(),
        p.recommendedAgeLabel.trim(),
        p.recommendedDate,
        reminderDate,
        status,
        p.hospitalOrClinic.trim(),
        p.doctorName.trim(),
        encryptText(p.notes.trim()),
        now,
        now
      );

      const created = db.prepare('SELECT * FROM vaccine_records WHERE id = ?').get(id) as Record<string, unknown>;
      return res.status(201).json({ vaccine: formatVaccineRow(created) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to add custom vaccine' });
    }
  });

  router.put('/children/:childId/vaccines/:vaccineId', (req: AuthenticatedRequest, res) => {
    try {
      const existing = db
        .prepare('SELECT * FROM vaccine_records WHERE id = ? AND child_id = ? AND user_id = ?')
        .get(String(req.params.vaccineId), String(req.params.childId), req.userId!) as Record<string, unknown> | undefined;
      if (!existing) return res.status(404).json({ error: 'Vaccine record not found' });

      if (String(existing.source_type) === 'government') {
        return res.status(403).json({
          error: 'Government National Immunization Schedule definitions cannot be altered. Use the complete endpoint to record administration.',
        });
      }

      const p = patchOf(customVaccineSchema).parse(req.body);
      const now = new Date().toISOString();
      const recDate = p.recommendedDate ?? String(existing.recommended_date);
      checkVaccineReminder(recDate, p.reminderDate ?? String(existing.reminder_date || recDate));
      const actualDate = existing.actual_date ? String(existing.actual_date) : null;

      db.prepare(
        `UPDATE vaccine_records SET
          vaccine_name = ?, brand_name = ?, dose_number = ?, recommended_age_label = ?,
          recommended_date = ?, reminder_date = ?, hospital_or_clinic = ?, doctor_name = ?,
          notes_encrypted = ?, status = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        p.vaccineName ?? String(existing.vaccine_name),
        p.brandName ?? String(existing.brand_name),
        p.doseNumber ?? String(existing.dose_number),
        p.recommendedAgeLabel ?? String(existing.recommended_age_label),
        recDate,
        p.reminderDate ?? String(existing.reminder_date || recDate),
        p.hospitalOrClinic ?? String(existing.hospital_or_clinic),
        p.doctorName ?? String(existing.doctor_name),
        p.notes !== undefined ? encryptText(p.notes) : (existing.notes_encrypted as string | null),
        classifyVaccineStatus(recDate, actualDate),
        now,
        String(req.params.vaccineId)
      );

      const updated = db.prepare('SELECT * FROM vaccine_records WHERE id = ?').get(String(req.params.vaccineId)) as Record<string, unknown>;
      return res.json({ vaccine: formatVaccineRow(updated) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update custom vaccine' });
    }
  });

  router.post('/children/:childId/vaccines/:vaccineId/complete', (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      actualDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      hospitalOrClinic: z.string().max(150).optional(),
      doctorName: z.string().max(120).optional(),
      notes: z.string().max(1000).optional(),
    });
    try {
      const existing = db
        .prepare('SELECT * FROM vaccine_records WHERE id = ? AND child_id = ? AND user_id = ?')
        .get(String(req.params.vaccineId), String(req.params.childId), req.userId!) as Record<string, unknown> | undefined;
      if (!existing) return res.status(404).json({ error: 'Vaccine record not found' });

      const p = schema.parse(req.body);
      // Given on a real day: not in the future, not before the child was born
      const dob = (db.prepare('SELECT dob FROM children WHERE id = ?').get(String(req.params.childId)) as { dob: string } | undefined)?.dob;
      checkPastDate(p.actualDate, dob);
      const now = new Date().toISOString();
      db.prepare(
        `UPDATE vaccine_records SET
          actual_date = ?, status = 'completed', hospital_or_clinic = ?, doctor_name = ?, notes_encrypted = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        p.actualDate,
        p.hospitalOrClinic ?? String(existing.hospital_or_clinic || ''),
        p.doctorName ?? String(existing.doctor_name || ''),
        p.notes !== undefined ? encryptText(p.notes) : (existing.notes_encrypted as string | null),
        now,
        String(req.params.vaccineId)
      );

      const updated = db.prepare('SELECT * FROM vaccine_records WHERE id = ?').get(String(req.params.vaccineId)) as Record<string, unknown>;
      return res.json({ vaccine: formatVaccineRow(updated) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to mark vaccine completed' });
    }
  });

  // Marked done by mistake: back to not done (due / upcoming / missed from its date)
  router.post('/children/:childId/vaccines/:vaccineId/uncomplete', (req: AuthenticatedRequest, res) => {
    const existing = db
      .prepare('SELECT * FROM vaccine_records WHERE id = ? AND child_id = ? AND user_id = ?')
      .get(String(req.params.vaccineId), String(req.params.childId), req.userId!) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: 'Vaccine record not found' });
    db.prepare(`UPDATE vaccine_records SET actual_date = NULL, status = ?, updated_at = ? WHERE id = ?`).run(
      classifyVaccineStatus(String(existing.recommended_date), null),
      new Date().toISOString(),
      String(req.params.vaccineId)
    );
    const updated = db.prepare('SELECT * FROM vaccine_records WHERE id = ?').get(String(req.params.vaccineId)) as Record<string, unknown>;
    return res.json({ vaccine: formatVaccineRow(updated) });
  });

  router.delete('/children/:childId/vaccines/:vaccineId', (req: AuthenticatedRequest, res) => {
    const existing = db
      .prepare('SELECT source_type FROM vaccine_records WHERE id = ? AND child_id = ? AND user_id = ?')
      .get(String(req.params.vaccineId), String(req.params.childId), req.userId!) as { source_type: string } | undefined;
    if (!existing) return res.status(404).json({ error: 'Vaccine record not found' });
    if (existing.source_type === 'government') {
      return res.status(403).json({ error: 'Government schedule vaccines cannot be deleted.' });
    }
    db.prepare('DELETE FROM vaccine_records WHERE id = ?').run(String(req.params.vaccineId));
    return res.json({ ok: true });
  });

  // ---------------- CHILD GROWTH TRACKING & WHO REFERENCE ----------------
  router.get('/children/:childId/growth', (req: AuthenticatedRequest, res) => {
    const child = db
      .prepare('SELECT * FROM children WHERE id = ? AND user_id = ?')
      .get(String(req.params.childId), req.userId!) as Record<string, unknown> | undefined;
    if (!child) return res.status(404).json({ error: 'Child profile not found' });

    const records = db
      .prepare('SELECT * FROM growth_records WHERE child_id = ? ORDER BY recorded_date ASC')
      .all(String(req.params.childId)) as Array<Record<string, unknown>>;

    return res.json({
      child: formatChildRow(child),
      records: records.map((r) => ({
        id: String(r.id),
        recordedDate: String(r.recorded_date),
        weightKg: r.weight_kg !== null ? Number(r.weight_kg) : null,
        heightCm: r.height_cm !== null ? Number(r.height_cm) : null,
        headCircumferenceCm: r.head_circumference_cm !== null ? Number(r.head_circumference_cm) : null,
        milestones: decryptJsonOrArray(r.milestones_json),
        notes: decryptText(r.notes_encrypted as string | null) || '',
      })),
      whoReference: WHO_GROWTH_REFERENCE,
      developmentalMilestonesInfo: DEVELOPMENTAL_MILESTONES_INFO,
      informationalDisclaimer:
        'WHO Child Growth Standards and Indian pediatric growth references are provided strictly as informational tracking tools and are NOT medical diagnoses. Always consult your pediatrician.',
    });
  });

  router.post('/children/:childId/growth', (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      recordedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      weightKg: z.number().min(0.3).max(80).nullable().optional(),
      heightCm: z.number().min(20).max(180).nullable().optional(),
      headCircumferenceCm: z.number().min(20).max(70).nullable().optional(),
      milestones: z.array(z.string()).optional().default([]),
      notes: z.string().max(1000).optional().default(''),
    });
    try {
      const child = db.prepare('SELECT id, dob FROM children WHERE id = ? AND user_id = ?').get(String(req.params.childId), req.userId!) as
        | { id: string; dob: string }
        | undefined;
      if (!child) return res.status(404).json({ error: 'Child profile not found' });
      const p = schema.parse(req.body);
      // At least one measurement, on a day between the birth and today
      checkGrowthReading(p);
      checkPastDate(p.recordedDate, child.dob);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO growth_records (id, child_id, user_id, recorded_date, weight_kg, height_cm, head_circumference_cm, milestones_json, notes_encrypted, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        String(req.params.childId),
        req.userId!,
        p.recordedDate,
        p.weightKg ?? null,
        p.heightCm ?? null,
        p.headCircumferenceCm ?? null,
        JSON.stringify(p.milestones),
        encryptText(p.notes),
        now
      );

      return res.status(201).json({ id });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to log growth measurement' });
    }
  });

  // One growth reading: PUT corrects it (same checks as a new one), DELETE removes it
  router.put('/children/:childId/growth/:recordId', (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      recordedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      weightKg: z.number().nullable().optional(),
      heightCm: z.number().nullable().optional(),
      headCircumferenceCm: z.number().nullable().optional(),
      milestones: z.array(z.string()).optional(),
      notes: z.string().max(1000).optional(),
    });
    try {
      const child = db.prepare('SELECT dob FROM children WHERE id = ? AND user_id = ?').get(String(req.params.childId), req.userId!) as
        | { dob: string }
        | undefined;
      if (!child) return res.status(404).json({ error: 'Child profile not found' });
      const existing = db
        .prepare('SELECT * FROM growth_records WHERE id = ? AND child_id = ? AND user_id = ?')
        .get(String(req.params.recordId), String(req.params.childId), req.userId!) as Record<string, unknown> | undefined;
      if (!existing) return res.status(404).json({ error: 'Growth record not found' });
      const p = schema.parse(req.body);
      const pick = (v: number | null | undefined, old: unknown) => (v !== undefined ? v : old !== null && old !== undefined ? Number(old) : null);
      const next = checkGrowthReading({
        weightKg: pick(p.weightKg, existing.weight_kg),
        heightCm: pick(p.heightCm, existing.height_cm),
        headCircumferenceCm: pick(p.headCircumferenceCm, existing.head_circumference_cm),
      });
      const recordedDate = checkPastDate(p.recordedDate ?? String(existing.recorded_date), child.dob);
      db.prepare(
        `UPDATE growth_records SET recorded_date = ?, weight_kg = ?, height_cm = ?, head_circumference_cm = ?,
           milestones_json = COALESCE(?, milestones_json), notes_encrypted = COALESCE(?, notes_encrypted)
         WHERE id = ?`
      ).run(
        recordedDate,
        next.weightKg,
        next.heightCm,
        next.headCircumferenceCm,
        p.milestones !== undefined ? JSON.stringify(p.milestones) : null,
        p.notes !== undefined ? encryptText(p.notes) : null,
        String(req.params.recordId)
      );
      return res.json({
        record: { id: String(req.params.recordId), childId: String(req.params.childId), recordedDate, ...next },
      });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update growth measurement' });
    }
  });

  router.delete('/children/:childId/growth/:recordId', (req: AuthenticatedRequest, res) => {
    const info = db
      .prepare('DELETE FROM growth_records WHERE id = ? AND child_id = ? AND user_id = ?')
      .run(String(req.params.recordId), String(req.params.childId), req.userId!);
    if (!info.changes) return res.status(404).json({ error: 'Growth record not found' });
    return res.json({ ok: true });
  });

  return router;
}

export function seedGovernmentVaccinesForChild(
  db: DatabaseSync,
  childId: string,
  userId: string,
  dob: string,
  isJeEndemicDistrict: boolean
): void {
  const now = new Date().toISOString();
  const stmt = db.prepare(
    `INSERT INTO vaccine_records (
      id, child_id, user_id, source_type, gov_vaccine_id, vaccine_name, dose_number,
      recommended_age_label, recommended_date, reminder_date, status, notes_encrypted, created_at, updated_at
    ) VALUES (?, ?, ?, 'government', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const tpl of MOHFW_MAHARASHTRA_NIS_SCHEDULE) {
    if (tpl.maharashtraEndemicOnly && !isJeEndemicDistrict) continue;
    const dueDate = computeDueDateFromDob(dob, tpl);
    const status = classifyVaccineStatus(dueDate, null);
    stmt.run(
      crypto.randomUUID(),
      childId,
      userId,
      tpl.govVaccineId,
      tpl.vaccineName,
      tpl.doseNumber,
      tpl.recommendedAgeLabel,
      dueDate,
      dueDate,
      status,
      encryptText(tpl.notes),
      now,
      now
    );
  }
}

/** Adds the JE-district doses a child lacks, or removes the ones not given yet. */
function syncJeVaccinesForChild(db: DatabaseSync, childId: string, userId: string, dob: string, isJe: boolean): void {
  const jeTemplates = MOHFW_MAHARASHTRA_NIS_SCHEDULE.filter((t) => t.maharashtraEndemicOnly);
  if (!isJe) {
    for (const tpl of jeTemplates) {
      db.prepare(
        `DELETE FROM vaccine_records WHERE child_id = ? AND user_id = ? AND source_type = 'government' AND gov_vaccine_id = ? AND actual_date IS NULL`
      ).run(childId, userId, tpl.govVaccineId);
    }
    return;
  }
  const now = new Date().toISOString();
  for (const tpl of jeTemplates) {
    const has = db
      .prepare(`SELECT id FROM vaccine_records WHERE child_id = ? AND source_type = 'government' AND gov_vaccine_id = ?`)
      .get(childId, tpl.govVaccineId);
    if (has) continue;
    const dueDate = computeDueDateFromDob(dob, tpl);
    db.prepare(
      `INSERT INTO vaccine_records (
        id, child_id, user_id, source_type, gov_vaccine_id, vaccine_name, dose_number,
        recommended_age_label, recommended_date, reminder_date, status, notes_encrypted, created_at, updated_at
      ) VALUES (?, ?, ?, 'government', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(), childId, userId, tpl.govVaccineId, tpl.vaccineName, tpl.doseNumber, tpl.recommendedAgeLabel,
      dueDate, dueDate, classifyVaccineStatus(dueDate, null), encryptText(tpl.notes), now, now
    );
  }
}

function formatChildRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    name: String(row.name),
    dob: String(row.dob),
    gender: String(row.gender || ''),
    birthWeightKg: row.birth_weight_kg !== null ? Number(row.birth_weight_kg) : null,
    birthHeightCm: row.birth_height_cm !== null ? Number(row.birth_height_cm) : null,
    bloodGroup: String(row.blood_group || ''),
    pediatricianName: String(row.pediatrician_name || ''),
    hospitalName: String(row.hospital_name || ''),
    medicalHistory: decryptText(row.medical_history_encrypted as string | null) || '',
    isJeEndemicDistrict: Boolean(row.is_je_endemic_district),
    avatarUrl: String(row.avatar_url || ''),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function formatVaccineRow(row: Record<string, unknown>) {
  const actualDate = row.actual_date ? String(row.actual_date) : null;
  const recommendedDate = String(row.recommended_date);
  const status = classifyVaccineStatus(recommendedDate, actualDate);
  const isCatchUp =
    status === 'missed' ||
    Boolean(actualDate && diffDays(recommendedDate, actualDate) > 14);
  return {
    id: String(row.id),
    childId: String(row.child_id),
    sourceType: String(row.source_type) as 'government' | 'custom',
    govVaccineId: row.gov_vaccine_id ? String(row.gov_vaccine_id) : null,
    vaccineName: String(row.vaccine_name),
    brandName: String(row.brand_name || ''),
    doseNumber: String(row.dose_number || ''),
    recommendedAgeLabel: String(row.recommended_age_label || ''),
    recommendedDate,
    reminderDate: row.reminder_date ? String(row.reminder_date) : recommendedDate,
    actualDate,
    status,
    isCatchUp,
    hospitalOrClinic: String(row.hospital_or_clinic || ''),
    doctorName: String(row.doctor_name || ''),
    notes: decryptText(row.notes_encrypted as string | null) || '',
  };
}

function decryptJsonOrArray(val: unknown): string[] {
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return decryptJson<string[]>(val, []);
    }
  }
  return [];
}
