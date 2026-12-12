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
// "Import from a website" fetches other websites from the server: keep it modest.
export const importLimiter = rateLimit(opts(10 * 60 * 1000, 40, 'Too many website imports. Please wait a few minutes and try again.'));
// "Forgot password?" and "set your password" links: few requests per address, so nobody can flood inboxes or guess links.
export const passwordEmailLimiter = rateLimit(opts(60 * 60 * 1000, 5, 'Too many requests. Please wait an hour and try again.'));
export const setPasswordLimiter = rateLimit(opts(15 * 60 * 1000, 20, 'Too many attempts. Please wait 15 minutes and try again.'));
// Remote MCP (/api/mcp): a developer's Claude calls this with its key. Generous for normal work, stops runaway loops.
export const mcpLimiter = rateLimit(opts(60 * 1000, 120, 'Too many requests from Claude. Please wait a minute and try again.'));
