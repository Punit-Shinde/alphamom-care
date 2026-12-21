import crypto from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { patchOf } from '../validation.js';
import { checkDoctorContact, checkPastDate, checkVitals } from '../../../shared/src/inputRules.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { decryptText, encryptText } from '../security.js';
import { getTodayIstDate } from '../../../shared/src/dateUtils.js';

export function createCareExtrasRouter(db: DatabaseSync) {
  const router = Router();
  router.use(requireAuth(db));

  // ---------------- GLOBAL MOTHER HEALTH RECORDS ----------------
  const healthSchema = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    weightKg: z.string().max(20).optional().default(''),
    bloodPressure: z.string().max(30).optional().default(''),
    bloodSugar: z.string().max(30).optional().default(''),
    notes: z.string().max(1000).optional().default(''),
    pregnancyId: z.string().nullable().optional(),
  });

  router.get('/health-records', (req: AuthenticatedRequest, res) => {
    const uid = req.userId!;
    const rows = db
      .prepare('SELECT * FROM mother_health_records WHERE user_id = ? ORDER BY record_date DESC, created_at DESC')
      .all(uid) as Array<Record<string, unknown>>;
    return res.json({ records: rows.map(formatHealthRow) });
  });

  router.post('/health-records', (req: AuthenticatedRequest, res) => {
    try {
      const p = healthSchema.parse(req.body);
      Object.assign(p, checkVitals(p));
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const recordDate = p.date ? checkPastDate(p.date) : getTodayIstDate();
      db.prepare(
        `INSERT INTO mother_health_records (
          id, user_id, pregnancy_id, record_date, weight_kg, blood_pressure, blood_sugar, notes_encrypted, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        req.userId!,
        p.pregnancyId ?? null,
        recordDate,
        p.weightKg.trim(),
        p.bloodPressure.trim(),
        p.bloodSugar.trim(),
        encryptText(p.notes.trim()),
        now,
        now
      );
      const created = db.prepare('SELECT * FROM mother_health_records WHERE id = ?').get(id) as Record<string, unknown>;
      return res.status(201).json({ record: formatHealthRow(created) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save health record' });
    }
  });

  router.put('/health-records/:id', (req: AuthenticatedRequest, res) => {
    try {
      const existing = db
        .prepare('SELECT * FROM mother_health_records WHERE id = ? AND user_id = ?')
        .get(String(req.params.id), req.userId!) as Record<string, unknown> | undefined;
      if (!existing) return res.status(404).json({ error: 'Health record not found' });
      const p = patchOf(healthSchema).parse(req.body);
      checkVitals({
        weightKg: p.weightKg ?? existing.weight_kg,
        bloodPressure: p.bloodPressure ?? existing.blood_pressure,
        bloodSugar: p.bloodSugar ?? existing.blood_sugar,
        notes: p.notes ?? decryptText(existing.notes_encrypted as string | null),
      });
      if (p.date) checkPastDate(p.date);
      const now = new Date().toISOString();
      db.prepare(
        `UPDATE mother_health_records
         SET record_date = ?, weight_kg = ?, blood_pressure = ?, blood_sugar = ?, notes_encrypted = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        p.date ?? String(existing.record_date),
        p.weightKg ?? String(existing.weight_kg),
        p.bloodPressure ?? String(existing.blood_pressure),
        p.bloodSugar ?? String(existing.blood_sugar),
        p.notes !== undefined ? encryptText(p.notes) : (existing.notes_encrypted as string | null),
        now,
        String(req.params.id),
        req.userId!
      );
      const updated = db.prepare('SELECT * FROM mother_health_records WHERE id = ?').get(String(req.params.id)) as Record<string, unknown>;
      return res.json({ record: formatHealthRow(updated) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update health record' });
    }
  });

  router.delete('/health-records/:id', (req: AuthenticatedRequest, res) => {
    const info = db.prepare('DELETE FROM mother_health_records WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
    if (!info.changes) return res.status(404).json({ error: 'Health record not found' });
    return res.json({ ok: true });
  });

  // ---------------- CATEGORIZED CARE NOTES ----------------
  const noteSchema = z.object({
    category: z.enum(['period', 'mood', 'doctor_visit', 'general']).default('general'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    moodTag: z.string().max(40).optional().default(''),
    appointmentId: z.string().nullable().optional(),
    title: z.string().max(150).optional().default(''),
    content: z.string().min(1).max(2000),
  });

  router.get('/notes', (req: AuthenticatedRequest, res) => {
    const cat = typeof req.query.category === 'string' ? req.query.category : null;
    const rows = (
      cat
        ? db
            .prepare('SELECT * FROM care_notes WHERE user_id = ? AND category = ? ORDER BY note_date DESC, created_at DESC')
            .all(req.userId!, cat)
        : db.prepare('SELECT * FROM care_notes WHERE user_id = ? ORDER BY note_date DESC, created_at DESC').all(req.userId!)
    ) as Array<Record<string, unknown>>;
    return res.json({ notes: rows.map(formatNoteRow) });
  });

  router.post('/notes', (req: AuthenticatedRequest, res) => {
    try {
      const p = noteSchema.parse(req.body);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO care_notes (
          id, user_id, category, note_date, mood_tag, appointment_id, title, content_encrypted, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        req.userId!,
        p.category,
        p.date || getTodayIstDate(),
        p.moodTag.trim(),
        p.appointmentId ?? null,
        p.title.trim(),
        encryptText(p.content.trim()),
        now,
        now
      );
      const created = db.prepare('SELECT * FROM care_notes WHERE id = ?').get(id) as Record<string, unknown>;
      return res.status(201).json({ note: formatNoteRow(created) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save note' });
    }
  });

  router.put('/notes/:id', (req: AuthenticatedRequest, res) => {
    try {
      const existing = db
        .prepare('SELECT * FROM care_notes WHERE id = ? AND user_id = ?')
        .get(String(req.params.id), req.userId!) as Record<string, unknown> | undefined;
      if (!existing) return res.status(404).json({ error: 'Note not found' });
      const p = patchOf(noteSchema).parse(req.body);
      const now = new Date().toISOString();
      db.prepare(
        `UPDATE care_notes
         SET category = ?, note_date = ?, mood_tag = ?, appointment_id = ?, title = ?, content_encrypted = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        p.category ?? String(existing.category),
        p.date ?? String(existing.note_date),
        p.moodTag ?? String(existing.mood_tag),
        p.appointmentId !== undefined ? p.appointmentId : (existing.appointment_id as string | null),
        p.title ?? String(existing.title),
        p.content !== undefined ? encryptText(p.content.trim()) : (existing.content_encrypted as string | null),
        now,
        String(req.params.id),
        req.userId!
      );
      const updated = db.prepare('SELECT * FROM care_notes WHERE id = ?').get(String(req.params.id)) as Record<string, unknown>;
      return res.json({ note: formatNoteRow(updated) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update note' });
    }
  });

  router.delete('/notes/:id', (req: AuthenticatedRequest, res) => {
    const info = db.prepare('DELETE FROM care_notes WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
    if (!info.changes) return res.status(404).json({ error: 'Note not found' });
    return res.json({ ok: true });
  });

  // ---------------- DOCTOR CONTACTS ----------------
  const doctorSchema = z.object({
    doctorName: z.string().min(1).max(150),
    specialty: z.string().max(100).optional().default(''),
    clinicOrHospital: z.string().max(150).optional().default(''),
    phone: z.string().max(30).optional().default(''),
    whatsapp: z.string().max(30).optional().default(''),
    email: z.string().max(150).optional().default(''),
    address: z.string().max(300).optional().default(''),
    notes: z.string().max(1000).optional().default(''),
  });

  router.get('/doctors', (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM doctor_contacts WHERE user_id = ? ORDER BY doctor_name ASC')
      .all(req.userId!) as Array<Record<string, unknown>>;
    return res.json({ doctors: rows.map(formatDoctorRow) });
  });

  router.post('/doctors', (req: AuthenticatedRequest, res) => {
    try {
      const p = doctorSchema.parse(req.body);
      checkDoctorContact(p);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO doctor_contacts (
          id, user_id, doctor_name, specialty, clinic_or_hospital, phone, whatsapp, email, address, notes_encrypted, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        req.userId!,
        p.doctorName.trim(),
        p.specialty.trim(),
        p.clinicOrHospital.trim(),
        p.phone.trim(),
        p.whatsapp.trim(),
        p.email.trim(),
        p.address.trim(),
        encryptText(p.notes.trim()),
        now,
        now
      );
      const created = db.prepare('SELECT * FROM doctor_contacts WHERE id = ?').get(id) as Record<string, unknown>;
      return res.status(201).json({ doctor: formatDoctorRow(created) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save doctor contact' });
    }
  });

  router.put('/doctors/:id', (req: AuthenticatedRequest, res) => {
    try {
      const existing = db
        .prepare('SELECT * FROM doctor_contacts WHERE id = ? AND user_id = ?')
        .get(String(req.params.id), req.userId!) as Record<string, unknown> | undefined;
      if (!existing) return res.status(404).json({ error: 'Doctor contact not found' });
      const p = patchOf(doctorSchema).parse(req.body);
      checkDoctorContact({ phone: p.phone ?? existing.phone, whatsapp: p.whatsapp ?? existing.whatsapp, email: p.email ?? existing.email });
      const now = new Date().toISOString();
      db.prepare(
        `UPDATE doctor_contacts
         SET doctor_name = ?, specialty = ?, clinic_or_hospital = ?, phone = ?, whatsapp = ?, email = ?, address = ?, notes_encrypted = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        p.doctorName ?? String(existing.doctor_name),
        p.specialty ?? String(existing.specialty),
        p.clinicOrHospital ?? String(existing.clinic_or_hospital),
        p.phone ?? String(existing.phone),
        p.whatsapp ?? String(existing.whatsapp),
        p.email ?? String(existing.email),
        p.address ?? String(existing.address),
        p.notes !== undefined ? encryptText(p.notes) : (existing.notes_encrypted as string | null),
        now,
        String(req.params.id),
        req.userId!
      );
      const updated = db.prepare('SELECT * FROM doctor_contacts WHERE id = ?').get(String(req.params.id)) as Record<string, unknown>;
      return res.json({ doctor: formatDoctorRow(updated) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update doctor contact' });
    }
  });

  router.delete('/doctors/:id', (req: AuthenticatedRequest, res) => {
    const info = db.prepare('DELETE FROM doctor_contacts WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
    if (!info.changes) return res.status(404).json({ error: 'Doctor contact not found' });
    return res.json({ ok: true });
  });

  return router;
}

function formatHealthRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    pregnancyId: row.pregnancy_id ? String(row.pregnancy_id) : null,
    date: String(row.record_date),
    weightKg: String(row.weight_kg || ''),
    bloodPressure: String(row.blood_pressure || ''),
    bloodSugar: String(row.blood_sugar || ''),
    notes: decryptText(row.notes_encrypted as string | null) || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function formatNoteRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    category: String(row.category || 'general'),
    date: String(row.note_date),
    moodTag: String(row.mood_tag || ''),
    appointmentId: row.appointment_id ? String(row.appointment_id) : null,
    title: String(row.title || ''),
    content: decryptText(row.content_encrypted as string | null) || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function formatDoctorRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    doctorName: String(row.doctor_name),
    specialty: String(row.specialty || ''),
    clinicOrHospital: String(row.clinic_or_hospital || ''),
    phone: String(row.phone || ''),
    whatsapp: String(row.whatsapp || ''),
    email: String(row.email || ''),
    address: String(row.address || ''),
    notes: decryptText(row.notes_encrypted as string | null) || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
