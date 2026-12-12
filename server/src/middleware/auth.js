import env from '../config/env.js';
import { Session, User } from '../models/index.js';
import { HttpError, randomToken, sha256 } from '../lib/util.js';
import { hasPermission } from '../lib/permissions.js';

export const COOKIE = 'sid';
const cookieOpts = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: env.cookieSecure,
  path: '/',
  maxAge: env.sessionTtlHours * 3600 * 1000,
});

export async function createSession(res, user, req) {
  const token = randomToken();
  await Session.create({
    tokenHash: sha256(token),
    user: user._id,
    expiresAt: new Date(Date.now() + env.sessionTtlHours * 3600 * 1000),
    ip: req.ip,
    userAgent: String(req.get('user-agent') || '').slice(0, 300),
  });
  res.cookie(COOKIE, token, cookieOpts());
}

export async function destroySession(req, res) {
  const token = req.cookies?.[COOKIE];
  if (token) await Session.deleteOne({ tokenHash: sha256(token) });
  const { maxAge, ...rest } = cookieOpts(); // eslint-disable-line no-unused-vars
  res.clearCookie(COOKIE, rest);
}

/** Attach req.user (with role + permissions) when a valid session cookie is present. */
export async function loadUser(req, res, next) {
  const token = req.cookies?.[COOKIE];
  if (!token) return next();
  const session = await Session.findOne({ tokenHash: sha256(token), expiresAt: { $gt: new Date() } });
  if (!session) return next();
  const user = await User.findById(session.user).populate('role');
  if (!user || !user.active || user.invitePending || !user.role) return next();
  req.user = user;
  req.permissions = user.role.permissions || [];
  req.sessionId = session._id;
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) throw new HttpError(401, 'Authentication required');
  next();
}

export const requirePermission = (perm) => (req, res, next) => {
  if (!req.user) throw new HttpError(401, 'Authentication required');
  if (!hasPermission(req.permissions, perm)) throw new HttpError(403, `Missing permission: ${perm}`);
  next();
};

/**
 * CSRF defence for cookie-authenticated, state-changing requests:
 * SameSite=Lax cookie + a required custom header (cannot be sent cross-site without a CORS preflight)
 * + Origin allow-list check whenever the browser sends Origin.
 */
export function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-requested-with') !== 'fetch') throw new HttpError(403, 'Missing CSRF header');
  const origin = req.get('origin');
  if (origin && !env.allowedOrigins.includes(origin) && origin !== `${req.protocol}://${req.get('host')}`) {
    throw new HttpError(403, 'Origin not allowed');
  }
  next();
}
