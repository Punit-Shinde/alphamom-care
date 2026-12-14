import path from 'node:path';
import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const defaultMasterSecret = 'alphamom-care-local-dev-master-key-change-in-production-2026';
const isProduction = process.env.NODE_ENV === 'production';

if (isProduction) {
  const missing = ['JWT_SECRET', 'ENCRYPTION_KEY', 'OTP_PEPPER'].filter((k) => !process.env[k]);
  if (missing.length) {
    throw new Error(`Refusing to start in production without: ${missing.join(', ')}`);
  }
  if (process.env.EXPOSE_DEV_OTP === 'true') {
    throw new Error('EXPOSE_DEV_OTP=true is not allowed in production.');
  }
}

// Outside production the keys below fall back to values written in this file, which anyone with
// the repo can read. Say so loudly, so a server deployed without NODE_ENV=production is noticed.
if (!isProduction) {
  const fallback = ['JWT_SECRET', 'ENCRYPTION_KEY', 'OTP_PEPPER'].filter((k) => !process.env[k]);
  if (fallback.length && process.env.NODE_ENV !== 'test') {
    console.warn(
      `[AlphaMom Care] WARNING: using built-in development keys for ${fallback.join(', ')}. ` +
        'Never run a real server like this: set NODE_ENV=production and real secrets.'
    );
  }
}

export const config = {
  isProduction,
  /** Set when the server sits behind a reverse proxy, so rate limits see the real client IP. */
  trustProxy: process.env.TRUST_PROXY || '',
  port: Number(process.env.PORT || 4500),
  dbPath: process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'alphamom.sqlite'),
  jwtSecret: process.env.JWT_SECRET || crypto.createHash('sha256').update(defaultMasterSecret + ':jwt').digest('hex'),
  encryptionKey: crypto
    .createHash('sha256')
    .update(process.env.ENCRYPTION_KEY || defaultMasterSecret + ':aes')
    .digest(),
  otpPepper: process.env.OTP_PEPPER || 'alphamom-otp-pepper-2026',
  // Opt-in only: returning the OTP in the API response lets anyone log in as any number.
  exposeDevOtp: process.env.EXPOSE_DEV_OTP === 'true',
  smsProvider: process.env.SMS_PROVIDER || 'console',
  dpdpConsentVersion: '2026.1',
  disclaimerVersion: '2026.1',
  corsOrigins: process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',') : '*',
};
