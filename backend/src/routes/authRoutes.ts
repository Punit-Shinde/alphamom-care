import crypto from 'node:crypto';
import express, { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { config } from '../config.js';
import { MEDICAL_DISCLAIMER_TEXT, MEDICAL_DISCLAIMER_TITLE } from '../../../shared/src/disclaimer.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { checkPersonName } from '../../../shared/src/inputRules.js';
import { buildPortableBackup, restorePortableBackup } from '../services/backupPortable.js';
import { phaseUserFields } from '../services/activeMode.js';
import {
  createRateLimiter,
  decryptJson,
  decryptText,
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
  avatarUrl: z.string().max(900000).optional(),
  // Phase profile (shared/src/phaseProfile.ts profileToUserFields)
  onboardingCompleted: z.boolean().optional(),
  hasChildren: z.boolean().optional(),
  tryingToConceive: z.boolean().optional(),
  conceptionMethod: z.enum(['natural', 'ivf', 'iui']).nullable().optional(),
  // YYYY-MM-DD, not in the future; '' clears it
  dateOfBirth: z
    .union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)])
    .refine((v) => !v || (v >= '1900-01-01' && v <= new Date().toISOString().slice(0, 10)), 'Invalid date of birth.')
    .optional(),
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
    if (config.isProduction && config.smsProvider === 'console') {
      // No SMS gateway yet, and production never logs OTPs: there is no way to deliver one
      return res.status(503).json({ error: 'OTP delivery is not configured on this server.' });
    }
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

      // No SMS gateway is integrated yet: the 'console' provider only logs the OTP, in development only
      if (config.smsProvider === 'console' && !config.isProduction) {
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
            error: 'Explicit DPDP data consent and Terms and Conditions acceptance are required to register.',
          });
        }
        const userId = crypto.randomUUID();
        db.prepare(
          `INSERT INTO users (
            id, mobile_hash, mobile_encrypted, full_name, language, active_journey,
            dpdp_consent_at, dpdp_consent_version, disclaimer_accepted_at, disclaimer_version,
            privacy_settings_json, created_at, updated_at, onboarding_completed
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
        ).run(
          userId,
          mHash,
          encryptText(normalized),
          (parsed.fullName || 'AlphaMom Care User').trim(),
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
      // A name can be changed, never emptied
      if (parsed.fullName !== undefined) parsed.fullName = checkPersonName(parsed.fullName);
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId!) as Record<string, unknown>;
      const now = new Date().toISOString();

      const existingPrivacy = JSON.parse(String(user.privacy_settings_json || '{}'));
      const mergedPrivacy = parsed.privacySettings ? { ...existingPrivacy, ...parsed.privacySettings } : existingPrivacy;

      db.prepare(
        `UPDATE users
         SET full_name = ?, email_encrypted = ?, language = ?, active_journey = ?, avatar_url = ?, date_of_birth = ?, privacy_settings_json = ?, updated_at = ?,
             onboarding_completed = ?, has_children = ?, trying_to_conceive = ?, conception_method = ?
         WHERE id = ?`
      ).run(
        parsed.fullName ?? String(user.full_name),
        parsed.email !== undefined ? (parsed.email ? encryptText(parsed.email) : null) : (user.email_encrypted as string | null),
        parsed.language ?? String(user.language),
        parsed.activeJourney ?? String(user.active_journey),
        parsed.avatarUrl !== undefined ? parsed.avatarUrl : String(user.avatar_url || ''),
        parsed.dateOfBirth !== undefined ? parsed.dateOfBirth : String(user.date_of_birth || ''),
        JSON.stringify(mergedPrivacy),
        now,
        parsed.onboardingCompleted !== undefined ? (parsed.onboardingCompleted ? 1 : 0) : (user.onboarding_completed as number | null),
        parsed.hasChildren !== undefined ? (parsed.hasChildren ? 1 : 0) : Number(user.has_children ?? 0),
        parsed.tryingToConceive !== undefined ? (parsed.tryingToConceive ? 1 : 0) : Number(user.trying_to_conceive ?? 0),
        parsed.conceptionMethod !== undefined ? parsed.conceptionMethod : ((user.conception_method as string | null) ?? null),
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
      schemaVersion: '2.0',
      format: 'portable',
      user: formatUser(user),
      ...buildPortableBackup(db, uid),
    };
    return res.json(backup);
  });

  const restoreLimiter = createRateLimiter(5, 10 * 60 * 1000);
  router.post(
    '/account/restore',
    authMiddleware,
    restoreLimiter,
    express.json({ limit: '10mb' }),
    (req: AuthenticatedRequest, res) => {
      try {
        const b = req.body as Record<string, any>;
        if (!b || typeof b !== 'object' || !b.schemaVersion) {
          return res.status(400).json({ error: 'Invalid backup JSON format.' });
        }
        const restoredCounts = restorePortableBackup(db, req.userId!, b);
        // Restored children turn the Child tab on; a finished onboarding stays finished
        const now = new Date().toISOString();
        if (restoredCounts.children > 0) db.prepare('UPDATE users SET has_children = 1, updated_at = ? WHERE id = ?').run(now, req.userId!);
        if (b.user && b.user.onboardingCompleted === true) {
          db.prepare('UPDATE users SET onboarding_completed = 1, updated_at = ? WHERE id = ?').run(now, req.userId!);
        }
        return res.json({ ok: true, restoredCounts });
      } catch (err) {
        return res.status(400).json({ error: err instanceof Error ? err.message : 'Restore failed' });
      }
    }
  );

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
    avatarUrl: String(row.avatar_url || ''),
    dateOfBirth: String(row.date_of_birth || ''),
    dpdpConsentAt: row.dpdp_consent_at,
    disclaimerAcceptedAt: row.disclaimer_accepted_at,
    privacySettings: decryptJsonOrRaw(row.privacy_settings_json),
    ...phaseUserFields(row),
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
