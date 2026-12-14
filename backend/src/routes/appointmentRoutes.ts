import crypto from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { patchOf } from '../validation.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { decryptText, encryptText } from '../security.js';

export const APPOINTMENT_TYPES = [
  'Gynecologist',
  'IVF Specialist',
  'IUI Treatment',
  'Embryo Transfer',
  'Pregnancy Checkups',
  'Ultrasound and Scans',
  'Blood Tests',
  'Pediatrician',
  'Vaccination Appointments',
  'Other Doctor Appointments',
] as const;

const appointmentSchema = z.object({
  childId: z.string().nullable().optional(),
  appointmentType: z.enum(APPOINTMENT_TYPES),
  doctorName: z.string().min(1).max(150),
  clinicOrHospital: z.string().max(150).optional().default(''),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  appointmentTime: z.string().regex(/^\d{2}:\d{2}$/),
  purpose: z.string().max(300).optional().default(''),
  notes: z.string().max(1000).optional().default(''),
  reminderOffsets: z
    .array(z.union([z.literal(5), z.literal(4), z.literal(3), z.literal(0)]))
    .default([5, 4, 3, 0]),
  status: z.enum(['scheduled', 'completed', 'cancelled']).optional().default('scheduled'),
});

export function createAppointmentRouter(db: DatabaseSync) {
  const router = Router();
  router.use(requireAuth(db));

  router.get('/appointments', (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM appointments WHERE user_id = ? ORDER BY appointment_date ASC, appointment_time ASC')
      .all(req.userId!) as Array<Record<string, unknown>>;

    return res.json({
      appointments: rows.map(formatAppointmentRow),
      supportedTypes: APPOINTMENT_TYPES,
    });
  });

  router.post('/appointments', (req: AuthenticatedRequest, res) => {
    try {
      const p = appointmentSchema.parse(req.body);
      if (p.childId && !userOwnsChild(db, req.userId!, p.childId)) {
        return res.status(400).json({ error: 'Child not found' });
      }
      const id = crypto.randomUUID();
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO appointments (
          id, user_id, child_id, appointment_type, doctor_name, clinic_or_hospital,
          appointment_date, appointment_time, purpose, notes_encrypted, reminder_offsets_json, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        req.userId!,
        p.childId ?? null,
        p.appointmentType,
        p.doctorName.trim(),
        p.clinicOrHospital.trim(),
        p.appointmentDate,
        p.appointmentTime,
        p.purpose.trim(),
        encryptText(p.notes.trim()),
        JSON.stringify([...new Set(p.reminderOffsets)].sort((a, b) => b - a)),
        p.status,
        now,
        now
      );

      const created = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id) as Record<string, unknown>;
      return res.status(201).json({ appointment: formatAppointmentRow(created) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create appointment' });
    }
  });

  router.put('/appointments/:id', (req: AuthenticatedRequest, res) => {
    try {
      const existing = db
        .prepare('SELECT * FROM appointments WHERE id = ? AND user_id = ?')
        .get(String(req.params.id), req.userId!) as Record<string, unknown> | undefined;
      if (!existing) return res.status(404).json({ error: 'Appointment not found' });

      const p = patchOf(appointmentSchema).parse(req.body);
      if (p.childId && !userOwnsChild(db, req.userId!, p.childId)) {
        return res.status(400).json({ error: 'Child not found' });
      }
      const now = new Date().toISOString();

      db.prepare(
        `UPDATE appointments SET
          child_id = ?, appointment_type = ?, doctor_name = ?, clinic_or_hospital = ?,
          appointment_date = ?, appointment_time = ?, purpose = ?, notes_encrypted = ?,
          reminder_offsets_json = ?, status = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        p.childId !== undefined ? p.childId : (existing.child_id as string | null),
        p.appointmentType ?? String(existing.appointment_type),
        p.doctorName ?? String(existing.doctor_name),
        p.clinicOrHospital ?? String(existing.clinic_or_hospital),
        p.appointmentDate ?? String(existing.appointment_date),
        p.appointmentTime ?? String(existing.appointment_time),
        p.purpose ?? String(existing.purpose),
        p.notes !== undefined ? encryptText(p.notes) : (existing.notes_encrypted as string | null),
        p.reminderOffsets !== undefined
          ? JSON.stringify([...new Set(p.reminderOffsets)].sort((a, b) => b - a))
          : String(existing.reminder_offsets_json),
        p.status ?? String(existing.status),
        now,
        String(req.params.id),
        req.userId!
      );

      const updated = db.prepare('SELECT * FROM appointments WHERE id = ?').get(String(req.params.id)) as Record<string, unknown>;
      return res.json({ appointment: formatAppointmentRow(updated) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update appointment' });
    }
  });

  router.delete('/appointments/:id', (req: AuthenticatedRequest, res) => {
    const info = db.prepare('DELETE FROM appointments WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
    if (!info.changes) return res.status(404).json({ error: 'Appointment not found' });
    db.prepare(`DELETE FROM notification_logs WHERE ref_id = ? AND category = 'appointment' AND user_id = ?`).run(
      String(req.params.id),
      req.userId!
    );
    return res.json({ ok: true });
  });

  return router;
}

function userOwnsChild(db: DatabaseSync, userId: string, childId: string): boolean {
  return !!db.prepare('SELECT id FROM children WHERE id = ? AND user_id = ?').get(childId, userId);
}

export function formatAppointmentRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    childId: row.child_id ? String(row.child_id) : null,
    appointmentType: String(row.appointment_type),
    doctorName: String(row.doctor_name),
    clinicOrHospital: String(row.clinic_or_hospital || ''),
    appointmentDate: String(row.appointment_date),
    appointmentTime: String(row.appointment_time),
    purpose: String(row.purpose || ''),
    notes: decryptText(row.notes_encrypted as string | null) || '',
    reminderOffsets: JSON.parse(String(row.reminder_offsets_json || '[5,4,3,0]')) as number[],
    status: String(row.status),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
