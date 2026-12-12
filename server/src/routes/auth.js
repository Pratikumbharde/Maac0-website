import { Router } from 'express';
import { z } from 'zod';
import env from '../config/env.js';
import { User, Product, AuthToken } from '../models/index.js';
import { HttpError, hashPassword, verifyPassword } from '../lib/util.js';
import { loginSchema, changePasswordSchema } from '../validators/schemas.js';
import { createSession, destroySession, requireAuth, csrfGuard } from '../middleware/auth.js';
import { loginLimiter, passwordEmailLimiter, setPasswordLimiter } from '../middleware/rateLimits.js';
import { isProductOwner } from '../lib/permissions.js';
import { peekToken, consumeToken, sendReset } from '../lib/accountTokens.js';
import { audit } from '../lib/audit.js';
import { Session } from '../models/index.js';

const r = Router();
r.use(csrfGuard);

export const serializeUser = (u) => ({
  _id: u._id,
  name: u.name,
  email: u.email,
  role: u.role ? { _id: u.role._id, key: u.role.key, name: u.role.name } : null,
  ...(isProductOwner(u) && { products: (u.products || []).map((p) => p?._id || p) }),
  // Where this person starts after signing in: product owners only use the product portal.
  home: isProductOwner(u) ? '/admin/my-products' : '/admin',
});

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

r.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await User.findOne({ email }).select('+passwordHash +failedLogins +lockedUntil').populate('role');
  const generic = new HttpError(401, 'Invalid email or password');
  if (!user || !user.active || user.invitePending || !user.passwordHash) {
    await verifyPassword(password, 'scrypt$16384$8$1$AAAA$AAAA'); // equalise timing
    throw generic;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new HttpError(423, 'Account temporarily locked after repeated failed attempts. Try again later.');
  }
  if (!(await verifyPassword(password, user.passwordHash))) {
    user.failedLogins = (user.failedLogins || 0) + 1;
    if (user.failedLogins >= MAX_FAILS) {
      user.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60000);
      user.failedLogins = 0;
    }
    await user.save();
    await audit({ ip: req.ip }, 'login_failed', 'auth', user._id, email);
    throw generic;
  }
  user.failedLogins = 0;
  user.lockedUntil = undefined;
  user.lastLoginAt = new Date();
  await user.save();
  await createSession(res, user, req);
  req.user = user;
  await audit(req, 'login', 'auth', user._id, email);
  res.json({ user: serializeUser(user), permissions: user.role.permissions });
});

r.post('/logout', async (req, res) => {
  if (req.user) await audit(req, 'logout', 'auth', req.user._id, req.user.email);
  await destroySession(req, res);
  res.json({ ok: true });
});

r.get('/me', requireAuth, (req, res) => {
  res.json({ user: serializeUser(req.user), permissions: req.permissions });
});

r.post('/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await verifyPassword(currentPassword, user.passwordHash))) throw new HttpError(400, 'Current password is incorrect');
  user.passwordHash = await hashPassword(newPassword);
  await user.save();
  // Revoke every other session for this user.
  await Session.deleteMany({ user: user._id, _id: { $ne: req.sessionId } });
  await audit(req, 'change_password', 'users', user._id, user.email);
  res.json({ ok: true });
});

// ---------- one-time email links: invitation ("set your password") and "forgot password" ----------
const tokenSchema = z.string().trim().min(20).max(200);
const expired = () => new HttpError(410, 'This link has expired or was already used. Ask for a new one with “Forgot password?” on the sign-in page, or ask the person who invited you to send the invitation again.');

/** Check a link before showing the form (does not use it up). */
r.get('/password-link', async (req, res) => {
  const t = await peekToken(String(req.query.token || ''));
  if (!t) throw expired();
  const user = await User.findById(t.user).populate('role', 'key name').lean();
  if (!user) throw expired();
  const products = isProductOwner(user) && user.products?.length ? await Product.find({ _id: { $in: user.products } }).select('name').lean() : [];
  res.json({ purpose: t.purpose, name: user.name, email: user.email, products: products.map((p) => p.name), expiresAt: t.expiresAt });
});

const setPasswordSchema = z.object({ token: tokenSchema, password: changePasswordSchema.shape.newPassword });

/** Choose a password from an invitation or "forgot password" link. Signs the person in and ends their other sessions. */
r.post('/set-password', setPasswordLimiter, async (req, res) => {
  const { token, password } = setPasswordSchema.parse(req.body);
  const t = await consumeToken(token);
  if (!t) throw expired();
  const user = await User.findById(t.user).populate('role');
  if (!user || !user.role || (!user.active && !user.invitePending)) throw expired();
  const wasInvite = user.invitePending || t.purpose === 'invite';
  user.passwordHash = await hashPassword(password);
  user.invitePending = false;
  user.active = true;
  user.failedLogins = 0;
  user.lockedUntil = undefined;
  user.lastLoginAt = new Date();
  await user.save();
  // A used link ends every other session and cancels any other open link for this person.
  await Session.deleteMany({ user: user._id });
  await AuthToken.deleteMany({ user: user._id });
  await createSession(res, user, req);
  req.user = user;
  await audit(req, 'set_password', 'users', user._id, `${user.email} (${wasInvite ? 'accepted invitation' : 'forgot password link'})`);
  res.json({ user: serializeUser(user), permissions: user.role.permissions });
});

const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email().max(200) });
const FORGOT_ANSWER = 'If that email has an account, we’ve sent a link to choose a new password. It works for 1 hour. Check your spam folder if it does not arrive in a few minutes.';

/** Always the same answer, so it never shows whether an account exists. */
r.post('/forgot-password', passwordEmailLimiter, async (req, res) => {
  const { email } = forgotSchema.parse(req.body);
  const user = await User.findOne({ email, active: true, invitePending: { $ne: true } }).lean();
  if (user) {
    // Not awaited (outside tests) so the answer takes the same time whether or not the account exists.
    const job = sendReset(req, user)
      .then(() => audit({ ip: req.ip }, 'forgot_password', 'users', user._id, email))
      .catch((e) => console.error('forgot password email failed', e.message));
    if (env.isTest) await job;
  }
  res.json({ ok: true, message: FORGOT_ANSWER });
});

export default r;
