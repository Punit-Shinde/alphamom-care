import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { config } from './config.js';

export function normalizeIndianMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) {
    return `+${digits}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  throw new Error('Invalid mobile number format. Please enter a valid 10-digit Indian mobile number.');
}

export function hashMobile(normalizedMobile: string): string {
  return crypto
    .createHmac('sha256', config.otpPepper)
    .update(normalizedMobile)
    .digest('hex');
}

export function maskMobile(normalizedMobile: string): string {
  if (normalizedMobile.length <= 4) return '****';
  return `${normalizedMobile.slice(0, 3)}******${normalizedMobile.slice(-4)}`;
}

export function encryptText(plain: string | null | undefined): string | null {
  if (plain === null || plain === undefined || plain === '') return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', config.encryptionKey, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
}

export function decryptText(ciphertext: string | null | undefined): string | null {
  if (!ciphertext) return null;
  const parts = ciphertext.split('.');
  if (parts.length !== 3) return null;
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const data = Buffer.from(dataB64, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', config.encryptionKey, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

export function encryptJson<T>(obj: T | null | undefined): string | null {
  if (obj === null || obj === undefined) return null;
  return encryptText(JSON.stringify(obj));
}

export function decryptJson<T>(ciphertext: string | null | undefined, fallback: T): T {
  if (!ciphertext) return fallback;
  try {
    const raw = decryptText(ciphertext);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function generateOtp(): { otp: string; salt: string; hash: string } {
  const otp = String(crypto.randomInt(100000, 999999));
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashOtp(otp, salt);
  return { otp, salt, hash };
}

export function hashOtp(otp: string, salt: string): string {
  return crypto
    .createHmac('sha256', config.otpPepper)
    .update(`${salt}:${otp}`)
    .digest('hex');
}

export function verifyOtpHash(otp: string, salt: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashOtp(otp, salt), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export interface TokenPayload {
  sub: string;
  jti: string;
  iat: number;
  exp: number;
}

export function signAuthToken(userId: string, ttlSeconds = 60 * 60 * 24 * 30): { token: string; jti: string; expiresAt: string } {
  const now = Math.floor(Date.now() / 1000);
  const jti = crypto.randomUUID();
  const payload: TokenPayload = {
    sub: userId,
    jti,
    iat: now,
    exp: now + ttlSeconds,
  };
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');
  return {
    token: `${headerB64}.${payloadB64}.${sig}`,
    jti,
    expiresAt: new Date(payload.exp * 1000).toISOString(),
  };
}

export function verifyAuthToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.sub || !payload.jti || !payload.exp) return null;
    if (Math.floor(Date.now() / 1000) > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function hashTokenId(jti: string): string {
  return crypto.createHash('sha256').update(jti).digest('hex');
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
let lastPrune = 0;

/** Drops expired buckets now and then, so the map does not grow with every IP ever seen. */
function pruneRateBuckets(now: number) {
  if (now - lastPrune < 60_000) return;
  lastPrune = now;
  for (const [key, entry] of rateBuckets) if (now > entry.resetAt) rateBuckets.delete(key);
}

/**
 * Fixed-window limit per client IP. `scope` names the bucket; without it each path counts on
 * its own. Behind a reverse proxy set TRUST_PROXY so req.ip is the real client, not the proxy.
 */
export function createRateLimiter(maxRequests: number, windowMs: number, scope?: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'local'}:${scope ?? req.path}`;
    const now = Date.now();
    pruneRateBuckets(now);
    const entry = rateBuckets.get(key);
    if (!entry || now > entry.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (entry.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
    }
    entry.count += 1;
    return next();
  };
}
