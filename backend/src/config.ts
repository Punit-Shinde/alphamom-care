import path from 'node:path';
import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const defaultMasterSecret = 'alphamom-care-local-dev-master-key-change-in-production-2026';

export const config = {
  port: Number(process.env.PORT || 4000),
  dbPath: process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'alphamom.sqlite'),
  jwtSecret: process.env.JWT_SECRET || crypto.createHash('sha256').update(defaultMasterSecret + ':jwt').digest('hex'),
  encryptionKey: crypto
    .createHash('sha256')
    .update(process.env.ENCRYPTION_KEY || defaultMasterSecret + ':aes')
    .digest(),
  otpPepper: process.env.OTP_PEPPER || 'alphamom-otp-pepper-2026',
  exposeDevOtp: process.env.EXPOSE_DEV_OTP !== 'false',
  smsProvider: process.env.SMS_PROVIDER || 'console',
  dpdpConsentVersion: '2026.1',
  disclaimerVersion: '2026.1',
  corsOrigins: process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',') : '*',
};
