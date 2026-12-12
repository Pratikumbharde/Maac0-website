import { rateLimit } from 'express-rate-limit';
import env from '../config/env.js';

const opts = (windowMs, limit, message) => ({
  windowMs,
  limit: env.isTest ? 10000 : limit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message },
});

export const loginLimiter = rateLimit({ ...opts(15 * 60 * 1000, 10, 'Too many login attempts. Please wait 15 minutes.'), skipSuccessfulRequests: true });
export const leadLimiter = rateLimit(opts(60 * 60 * 1000, 8, 'Too many submissions. Please try again later.'));
export const trackLimiter = rateLimit(opts(60 * 1000, 60, 'Too many requests.'));
export const publicApiLimiter = rateLimit(opts(60 * 1000, 300, 'Too many requests. Please slow down.'));
export const adminApiLimiter = rateLimit(opts(60 * 1000, 600, 'Too many requests.'));
