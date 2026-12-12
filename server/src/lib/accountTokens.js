// One-time email links: invitations ("set your password", 7 days) and "forgot password" links (1 hour).
// Only the SHA-256 hash of a token is stored; a token is deleted the moment it is used, so it works once.
import env from '../config/env.js';
import { AuthToken, User, Role, Product, Project } from '../models/index.js';
import { randomToken, sha256 } from './util.js';
import { getSettings } from './site.js';
import { sendMail, inviteEmail, resetEmail } from './mailer.js';

export const TOKEN_TTL = { invite: 7 * 24 * 3600 * 1000, reset: 3600 * 1000 };

/** Replace any earlier link of the same kind for this person with a new one. Returns the raw token. */
export async function issueToken(user, purpose, createdBy) {
  await AuthToken.deleteMany({ user: user._id, purpose });
  const token = randomToken(32);
  await AuthToken.create({ tokenHash: sha256(token), user: user._id, purpose, expiresAt: new Date(Date.now() + TOKEN_TTL[purpose]), createdBy });
  return token;
}

const validHash = (raw) => (typeof raw === 'string' && raw.length >= 20 && raw.length <= 200 ? sha256(raw) : null);

/** Look at a token without using it. → AuthToken (lean) or null. */
export async function peekToken(raw) {
  const tokenHash = validHash(raw);
  if (!tokenHash) return null;
  return AuthToken.findOne({ tokenHash, expiresAt: { $gt: new Date() } }).lean();
}

/** Use a token: removed atomically, so two requests can never both succeed. → AuthToken or null. */
export async function consumeToken(raw) {
  const tokenHash = validHash(raw);
  if (!tokenHash) return null;
  return AuthToken.findOneAndDelete({ tokenHash, expiresAt: { $gt: new Date() } }).lean();
}

/**
 * Address of the website for links in emails: CLIENT_URL when it is set, otherwise the address the admin is using
 * (the request origin when it is an allowed one, else this server's own host).
 */
export function appUrl(req) {
  if (process.env.CLIENT_URL) return process.env.CLIENT_URL.replace(/\/$/, '');
  const origin = req?.get?.('origin');
  if (origin && env.allowedOrigins.includes(origin)) return origin;
  if (req?.get?.('host')) return `${req.protocol}://${req.get('host')}`;
  return env.clientUrl.replace(/\/$/, '');
}

export const setPasswordLink = (req, token) => `${appUrl(req)}/account/set-password?token=${encodeURIComponent(token)}`;

/**
 * Create a fresh invitation link for an invited person and email it.
 * → { emailSent, reason, link? } — the link is only returned when the email could not be sent, so the admin can pass it on.
 */
export async function sendInvite(req, user) {
  const token = await issueToken(user, 'invite', req.user?._id);
  const link = setPasswordLink(req, token);
  const [settings, role, products, project] = await Promise.all([
    getSettings(),
    Role.findById(user.role).lean(),
    user.products?.length ? Product.find({ _id: { $in: user.products } }).select('name').lean() : [],
    // Developers invited to a project also learn about "Connect with Claude".
    user.products?.length ? Project.exists({ developer: user._id, product: { $in: user.products } }) : null,
  ]);
  const mail = inviteEmail({
    siteName: settings.siteName || 'MAAC0',
    name: user.name,
    invitedBy: req.user?.name,
    productNames: role?.key === 'product_owner' ? products.map((p) => p.name) : [],
    claude: role?.key === 'product_owner' && !!project,
    link,
  });
  const res = await sendMail({ to: user.email, ...mail });
  await User.updateOne({ _id: user._id }, { $set: { invitedAt: new Date(), invitedBy: req.user?._id } });
  return { emailSent: res.sent, reason: res.reason, ...(!res.sent && { link }) };
}

/** Email a "forgot password" link. Returns nothing: callers must answer the same way whether or not the account exists. */
export async function sendReset(req, user) {
  const token = await issueToken(user, 'reset');
  const link = setPasswordLink(req, token);
  const settings = await getSettings();
  await sendMail({ to: user.email, ...resetEmail({ siteName: settings.siteName || 'MAAC0', name: user.name, link }) });
}
