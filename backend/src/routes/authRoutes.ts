import crypto from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { config } from '../config.js';
import { MEDICAL_DISCLAIMER_TEXT, MEDICAL_DISCLAIMER_TITLE } from '../constants/disclaimer.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  createRateLimiter,
  decryptJson,
  decryptText,
  encryptJson,
  encryptText,
  generateOtp,
  hashMobile,
  hashTokenId,
  maskMobile,
  normalizeIndianMobile,
  signAuthToken,
  verifyOtpHash,
} from '../security.js';

const requestOtpSchema = z.object({
  mobile: z.string().min(10).max(20),
  purpose: z.enum(['register', 'login']).default('login'),
});

const verifyOtpSchema = z.object({
  sessionId: z.string().min(1),
  mobile: z.string().min(10).max(20),
  otp: z.string().regex(/^\d{6}$/),
  fullName: z.string().max(120).optional(),
  language: z.enum(['en', 'hi', 'mr']).optional(),
  activeJourney: z.enum(['planning', 'ivf', 'iui', 'embryo_transfer', 'pregnancy', 'child_care']).optional(),
  acceptDpdpConsent: z.boolean().optional(),
  acceptDisclaimer: z.boolean().optional(),
});

const updateProfileSchema = z.object({
  fullName: z.string().min(1).max(120).optional(),
  email: z.string().email().max(120).optional().or(z.literal('')),
  language: z.enum(['en', 'hi', 'mr']).optional(),
  activeJourney: z.enum(['planning', 'ivf', 'iui', 'embryo_transfer', 'pregnancy', 'child_care']).optional(),
  privacySettings: z
    .object({
      allowFamilyAlerts: z.boolean().optional(),
      hideSensitiveConditionsInDashboard: z.boolean().optional(),
      localBiometricLock: z.boolean().optional(),
    })
    .optional(),
});

export function createAuthRouter(db: DatabaseSync) {
  const router = Router();
  const otpLimiter = createRateLimiter(15, 5 * 60 * 1000);

  router.get('/disclaimer', (_req, res) => {
    res.json({
      title: MEDICAL_DISCLAIMER_TITLE,
      text: MEDICAL_DISCLAIMER_TEXT,
      version: config.disclaimerVersion,
      dpdpNotice:
        'AlphaMom Care processes sensitive health and child data only with your explicit consent under India’s Digital Personal Data Protection (DPDP) Act. You may export or permanently delete your data at any time.',
    });
  });

  router.post('/auth/request-otp', otpLimiter, (req, res) => {
    try {
      const parsed = requestOtpSchema.parse(req.body);
      const normalized = normalizeIndianMobile(parsed.mobile);
      const mHash = hashMobile(normalized);

      const existingUser = db.prepare('SELECT id FROM users WHERE mobile_hash = ?').get(mHash) as { id: string } | undefined;
      if (parsed.purpose === 'register' && existingUser) {
        return res.status(409).json({ error: 'This mobile number is already registered. Please log in instead.' });
      }

      const { otp, salt, hash } = generateOtp();
      const sessionId = crypto.randomUUID();
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();

      db.prepare(
        `INSERT INTO otp_sessions (id, mobile_hash, otp_hash, salt, purpose, attempts, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
      ).run(sessionId, mHash, hash, salt, parsed.purpose, expiresAt, now.toISOString());

      // Pluggable SMS provider hook: in local/offline mode without SMS gateway keys, devOtp is returned cleanly when EXPOSE_DEV_OTP != 'false'
      if (config.smsProvider === 'console') {
        console.log(`[AlphaMom Care OTP] Mobile ${maskMobile(normalized)} -> OTP: ${otp}`);
      }

      return res.json({
        sessionId,
        maskedMobile: maskMobile(normalized),
        isExistingUser: Boolean(existingUser),
        expiresAt,
        deliveryMode: config.smsProvider,
        ...(config.exposeDevOtp ? { devOtp: otp } : {}),
      });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid request' });
    }
  });

  router.post('/auth/verify-otp', otpLimiter, (req, res) => {
    try {
      const parsed = verifyOtpSchema.parse(req.body);
      const normalized = normalizeIndianMobile(parsed.mobile);
      const mHash = hashMobile(normalized);

      const otpRow = db
        .prepare('SELECT * FROM otp_sessions WHERE id = ? AND mobile_hash = ?')
        .get(parsed.sessionId, mHash) as Record<string, unknown> | undefined;

      if (!otpRow) {
        return res.status(400).json({ error: 'OTP session not found. Please request a new OTP.' });
      }
      if (otpRow.verified_at) {
        return res.status(400).json({ error: 'OTP has already been used.' });
      }
      if (new Date(String(otpRow.expires_at)).getTime() < Date.now()) {
        return res.status(400).json({ error: 'OTP has expired. Please request a new OTP.' });
      }
      if (Number(otpRow.attempts) >= 5) {
        return res.status(429).json({ error: 'Maximum OTP attempts exceeded. Please request a new OTP.' });
      }

      const valid = verifyOtpHash(parsed.otp, String(otpRow.salt), String(otpRow.otp_hash));
      if (!valid) {
        db.prepare('UPDATE otp_sessions SET attempts = attempts + 1 WHERE id = ?').run(parsed.sessionId);
        return res.status(401).json({ error: 'Incorrect OTP. Please try again.' });
      }

      const now = new Date().toISOString();
      db.prepare('UPDATE otp_sessions SET verified_at = ? WHERE id = ?').run(now, parsed.sessionId);

      let user = db.prepare('SELECT * FROM users WHERE mobile_hash = ?').get(mHash) as Record<string, unknown> | undefined;
      if (!user) {
        if (!parsed.acceptDpdpConsent || !parsed.acceptDisclaimer) {
          return res.status(400).json({
            error: 'Explicit DPDP data consent and Medical Disclaimer acceptance are required to register.',
          });
        }
        const userId = crypto.randomUUID();
        db.prepare(
          `INSERT INTO users (
            id, mobile_hash, mobile_encrypted, full_name, language, active_journey,
            dpdp_consent_at, dpdp_consent_version, disclaimer_accepted_at, disclaimer_version,
            privacy_settings_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          userId,
          mHash,
          encryptText(normalized),
          (parsed.fullName || 'AlphaMom User').trim(),
          parsed.language || 'en',
          parsed.activeJourney || 'planning',
          now,
          config.dpdpConsentVersion,
          now,
          config.disclaimerVersion,
          JSON.stringify({ allowFamilyAlerts: true, hideSensitiveConditionsInDashboard: false }),
          now,
          now
        );
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
      }

      const { token, jti, expiresAt } = signAuthToken(String(user.id));
      db.prepare(
        `INSERT INTO auth_tokens (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(crypto.randomUUID(), String(user.id), hashTokenId(jti), expiresAt, now);

      db.prepare(
        `INSERT INTO audit_logs (id, user_id, action, entity_type, entity_id, details_json, created_at)
         VALUES (?, ?, 'login', 'user', ?, ?, ?)`
      ).run(crypto.randomUUID(), String(user.id), String(user.id), JSON.stringify({ method: 'otp' }), now);

      return res.json({
        token,
        expiresAt,
        user: formatUser(user),
      });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'OTP verification failed' });
    }
  });

  const authMiddleware = requireAuth(db);

  router.post('/auth/logout', authMiddleware, (req: AuthenticatedRequest, res) => {
    const now = new Date().toISOString();
    if (req.tokenJti) {
      db.prepare('UPDATE auth_tokens SET revoked_at = ? WHERE token_hash = ?').run(now, hashTokenId(req.tokenJti));
    }
    return res.json({ ok: true });
  });

  router.get('/account/profile', authMiddleware, (req: AuthenticatedRequest, res) => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId!) as Record<string, unknown>;
    return res.json({ user: formatUser(user) });
  });

  router.put('/account/profile', authMiddleware, (req: AuthenticatedRequest, res) => {
    try {
      const parsed = updateProfileSchema.parse(req.body);
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId!) as Record<string, unknown>;
      const now = new Date().toISOString();

      const existingPrivacy = JSON.parse(String(user.privacy_settings_json || '{}'));
      const mergedPrivacy = parsed.privacySettings ? { ...existingPrivacy, ...parsed.privacySettings } : existingPrivacy;

      db.prepare(
        `UPDATE users
         SET full_name = ?, email_encrypted = ?, language = ?, active_journey = ?, privacy_settings_json = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        parsed.fullName ?? String(user.full_name),
        parsed.email !== undefined ? (parsed.email ? encryptText(parsed.email) : null) : (user.email_encrypted as string | null),
        parsed.language ?? String(user.language),
        parsed.activeJourney ?? String(user.active_journey),
        JSON.stringify(mergedPrivacy),
        now,
        req.userId!
      );

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId!) as Record<string, unknown>;
      return res.json({ user: formatUser(updated) });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Update failed' });
    }
  });

  router.post('/account/push-token', authMiddleware, (req: AuthenticatedRequest, res) => {
    const schema = z.object({ token: z.string().min(5), platform: z.string().default('expo') });
    try {
      const parsed = schema.parse(req.body);
      const now = new Date().toISOString();
      db.prepare(
        `INSERT OR IGNORE INTO push_tokens (id, user_id, token, platform, created_at) VALUES (?, ?, ?, ?, ?)`
      ).run(crypto.randomUUID(), req.userId!, parsed.token, parsed.platform, now);
      return res.json({ ok: true });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid push token' });
    }
  });

  router.get('/account/backup', authMiddleware, (req: AuthenticatedRequest, res) => {
    const uid = req.userId!;
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid) as Record<string, unknown>;
    const backup = {
      exportedAt: new Date().toISOString(),
      schemaVersion: '1.0',
      user: formatUser(user),
      fertilityProfile: db.prepare('SELECT * FROM fertility_profiles WHERE user_id = ?').get(uid),
      periodCycles: db.prepare('SELECT * FROM period_cycles WHERE user_id = ?').all(uid),
      ivfCycles: db.prepare('SELECT * FROM ivf_cycles WHERE user_id = ?').all(uid),
      iuiCycles: db.prepare('SELECT * FROM iui_cycles WHERE user_id = ?').all(uid),
      pregnancies: db.prepare('SELECT * FROM pregnancies WHERE user_id = ?').all(uid),
      medicines: db.prepare('SELECT * FROM medicines WHERE user_id = ?').all(uid),
      medicineDoses: db.prepare('SELECT * FROM medicine_doses WHERE user_id = ?').all(uid),
      children: db.prepare('SELECT * FROM children WHERE user_id = ?').all(uid),
      vaccineRecords: db.prepare('SELECT * FROM vaccine_records WHERE user_id = ?').all(uid),
      growthRecords: db.prepare('SELECT * FROM growth_records WHERE user_id = ?').all(uid),
      appointments: db.prepare('SELECT * FROM appointments WHERE user_id = ?').all(uid),
    };
    return res.json(backup);
  });

  router.post('/account/restore', authMiddleware, (req: AuthenticatedRequest, res) => {
    try {
      const b = req.body as Record<string, any>;
      if (!b || typeof b !== 'object' || !b.schemaVersion) {
        return res.status(400).json({ error: 'Invalid backup JSON format.' });
      }
      const uid = req.userId!;
      const now = new Date().toISOString();
      let restoredCounts = { periodCycles: 0, appointments: 0, children: 0, medicines: 0 };

      if (Array.isArray(b.periodCycles)) {
        const stmt = db.prepare(
          `INSERT OR IGNORE INTO period_cycles (id, user_id, start_date, end_date, cycle_length, is_irregular, notes_encrypted, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const c of b.periodCycles) {
          if (!c?.start_date) continue;
          const info = stmt.run(c.id || crypto.randomUUID(), uid, String(c.start_date), c.end_date ?? null, c.cycle_length ?? null, c.is_irregular ? 1 : 0, c.notes_encrypted ?? null, c.created_at || now, now);
          restoredCounts.periodCycles += Number(info.changes);
        }
      }
      if (Array.isArray(b.children)) {
        const stmt = db.prepare(
          `INSERT OR IGNORE INTO children (id, user_id, name, dob, gender, birth_weight_kg, birth_height_cm, blood_group, pediatrician_name, hospital_name, medical_history_encrypted, is_je_endemic_district, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const ch of b.children) {
          if (!ch?.name || !ch?.dob) continue;
          const info = stmt.run(ch.id || crypto.randomUUID(), uid, String(ch.name), String(ch.dob), String(ch.gender || ''), ch.birth_weight_kg ?? null, ch.birth_height_cm ?? null, String(ch.blood_group || ''), String(ch.pediatrician_name || ''), String(ch.hospital_name || ''), ch.medical_history_encrypted ?? null, ch.is_je_endemic_district ? 1 : 0, ch.created_at || now, now);
          restoredCounts.children += Number(info.changes);
        }
      }
      if (Array.isArray(b.medicines)) {
        const stmt = db.prepare(
          `INSERT OR IGNORE INTO medicines (id, user_id, medicine_name, brand_name, category, strength, form, custom_form, quantity_value, quantity_unit, start_date, end_date, food_instruction, frequency_type, frequency_config_json, reminder_times_json, doctor_name, notes_encrypted, status, journey_context, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const m of b.medicines) {
          if (!m?.medicine_name || !m?.start_date || !m?.end_date) continue;
          const info = stmt.run(m.id || crypto.randomUUID(), uid, String(m.medicine_name), String(m.brand_name || ''), String(m.category || ''), String(m.strength || ''), String(m.form || 'Tablet'), String(m.custom_form || ''), String(m.quantity_value || '1'), String(m.quantity_unit || 'Tablet'), String(m.start_date), String(m.end_date), String(m.food_instruction || 'no_instruction'), String(m.frequency_type || 'once_daily'), String(m.frequency_config_json || '{}'), String(m.reminder_times_json || '["08:00"]'), String(m.doctor_name || ''), m.notes_encrypted ?? null, String(m.status || 'active'), String(m.journey_context || 'general'), m.created_at || now, now);
          restoredCounts.medicines += Number(info.changes);
        }
      }
      if (Array.isArray(b.appointments)) {
        const stmt = db.prepare(
          `INSERT OR IGNORE INTO appointments (id, user_id, child_id, appointment_type, doctor_name, clinic_or_hospital, appointment_date, appointment_time, purpose, notes_encrypted, reminder_offsets_json, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const a of b.appointments) {
          if (!a?.doctor_name || !a?.appointment_date) continue;
          const info = stmt.run(a.id || crypto.randomUUID(), uid, a.child_id ?? null, String(a.appointment_type || 'Other Doctor Appointments'), String(a.doctor_name), String(a.clinic_or_hospital || ''), String(a.appointment_date), String(a.appointment_time || '10:00'), String(a.purpose || ''), a.notes_encrypted ?? null, String(a.reminder_offsets_json || '[5,4,3,0]'), String(a.status || 'scheduled'), a.created_at || now, now);
          restoredCounts.appointments += Number(info.changes);
        }
      }

      return res.json({ ok: true, restoredCounts });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Restore failed' });
    }
  });

  router.delete('/account', authMiddleware, (req: AuthenticatedRequest, res) => {
    const uid = req.userId!;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO audit_logs (id, user_id, action, entity_type, entity_id, details_json, created_at)
       VALUES (?, NULL, 'secure_account_deletion', 'user', NULL, ?, ?)`
    ).run(crypto.randomUUID(), JSON.stringify({ deletedAt: now }), now);

    // Cascades to all child tables (medicines, doses, fertility, ivf, iui, pregnancies, children, vaccines, growth, appointments, tokens, family_links, notifications)
    db.prepare('DELETE FROM users WHERE id = ?').run(uid);
    return res.json({
      ok: true,
      message: 'Your AlphaMom Care account and all associated personal and health data have been permanently deleted.',
    });
  });

  return router;
}

export function formatUser(row: Record<string, unknown>) {
  const mobile = decryptText(row.mobile_encrypted as string | null) || '';
  const email = decryptText(row.email_encrypted as string | null) || '';
  return {
    id: String(row.id),
    mobileMasked: maskMobile(mobile),
    mobile,
    fullName: String(row.full_name || ''),
    email,
    language: String(row.language || 'en') as 'en' | 'hi' | 'mr',
    activeJourney: String(row.active_journey || 'planning'),
    dpdpConsentAt: row.dpdp_consent_at,
    disclaimerAcceptedAt: row.disclaimer_accepted_at,
    privacySettings: decryptJsonOrRaw(row.privacy_settings_json),
    createdAt: row.created_at,
  };
}

function decryptJsonOrRaw(val: unknown): Record<string, unknown> {
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return decryptJson(val, {});
    }
  }
  return {};
}
