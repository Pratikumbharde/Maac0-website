import 'dotenv/config';
import { fileURLToPath } from 'node:url';

const list = (v) => (v || '').split(',').map((s) => s.trim()).filter(Boolean);

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
  port: Number(process.env.PORT || 5000),
  // MONGODB_URI is accepted too (the name Vercel's MongoDB Atlas integration uses).
  mongoUri: process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/onewebsite',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  publicSiteUrl: (process.env.PUBLIC_SITE_URL || process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, ''),
  allowedOrigins: list(process.env.ALLOWED_ORIGINS || process.env.CLIENT_URL || 'http://localhost:5173'),
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || 12),
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : process.env.NODE_ENV === 'production',
  isServerless: !!process.env.VERCEL,
  // Vercel always sits behind a proxy; needed for correct req.ip / https detection.
  trustProxy: process.env.TRUST_PROXY === 'true' || !!process.env.VERCEL,
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 8),
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || process.env.EMAIL_FROM || process.env.SMTP_USER || 'no-reply@example.com',
  },
  leadNotifyTo: list(process.env.LEAD_NOTIFY_TO),
  seedAdmin: {
    name: process.env.SEED_ADMIN_NAME || 'Super Admin',
    email: process.env.SEED_ADMIN_EMAIL || '',
    password: process.env.SEED_ADMIN_PASSWORD || '',
  },
  // Resolved from this file so it works regardless of the working directory (local or Vercel).
  clientDist: process.env.CLIENT_DIST || fileURLToPath(new URL('../../../client/dist', import.meta.url)),
};

export default env;
