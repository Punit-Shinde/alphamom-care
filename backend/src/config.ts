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
  // Only the 'console' provider exists (it logs the OTP to the server log), so OTP login cannot
  // work in production until a real SMS gateway is integrated.
  throw new Error('No SMS gateway is integrated: OTP login cannot run in production yet.');
}

export const config = {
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
