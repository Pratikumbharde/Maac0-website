import { Router } from 'express';
import { User } from '../models/index.js';
import { HttpError, hashPassword, verifyPassword } from '../lib/util.js';
import { loginSchema, changePasswordSchema } from '../validators/schemas.js';
import { createSession, destroySession, requireAuth, csrfGuard } from '../middleware/auth.js';
import { loginLimiter } from '../middleware/rateLimits.js';
import { audit } from '../lib/audit.js';
import { Session } from '../models/index.js';

const r = Router();
r.use(csrfGuard);

export const serializeUser = (u) => ({
  _id: u._id,
  name: u.name,
  email: u.email,
  role: u.role ? { _id: u.role._id, key: u.role.key, name: u.role.name } : null,
});

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

r.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await User.findOne({ email }).select('+passwordHash +failedLogins +lockedUntil').populate('role');
  const generic = new HttpError(401, 'Invalid email or password');
  if (!user || !user.active) {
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

export default r;
