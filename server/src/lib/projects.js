// Projects and "Connect with Claude" keys.
//
// A key looks like maac0_<random>. It is shown once; only its SHA-256 hash and a short prefix are stored.
// It works for ONE person and ONE product. It stops working when:
//   - it is turned off (by the developer or an admin), or a new key is made for the same product;
//   - the person is removed, switched off, or no longer a Product owner of that product;
//   - the product is deleted.
import { ClaudeKey, Project, User, Product } from '../models/index.js';
import { randomToken, sha256 } from './util.js';
import { isProductOwner } from './permissions.js';
import { appUrl } from './accountTokens.js';

export const KEY_PREFIX = 'maac0_';
const PREFIX_LEN = KEY_PREFIX.length + 6;

/** Make a new key for this person and product. Any earlier key for the same person + product stops working. → raw key */
export async function createClaudeKey(user, productId, createdBy) {
  await revokeClaudeKeys({ user: user._id, product: productId });
  const key = `${KEY_PREFIX}${randomToken(32)}`;
  await ClaudeKey.create({ keyHash: sha256(key), prefix: key.slice(0, PREFIX_LEN), user: user._id, product: productId, createdBy: createdBy || user._id });
  return key;
}

/** Turn off every key that matches (e.g. { user, product } or { product }). → number turned off */
export async function revokeClaudeKeys(filter) {
  const res = await ClaudeKey.updateMany({ ...filter, revokedAt: null }, { $set: { revokedAt: new Date() } });
  return res.modifiedCount || 0;
}

/** The key in use for this person and product (lean), or null. */
export const activeKey = (userId, productId) => ClaudeKey.findOne({ user: userId, product: productId, revokedAt: null }).sort({ createdAt: -1 }).lean();

/**
 * Check a raw key from "Authorization: Bearer …". → { key, user, product } or null.
 * Every successful check records the time on the key and on the project ("Connected to Claude" the first time).
 */
export async function authenticateClaudeKey(raw) {
  if (typeof raw !== 'string' || !raw.startsWith(KEY_PREFIX) || raw.length < 30 || raw.length > 200) return null;
  const key = await ClaudeKey.findOne({ keyHash: sha256(raw), revokedAt: null });
  if (!key) return null;
  const user = await User.findById(key.user).populate('role');
  if (!user || !user.active || user.invitePending || !isProductOwner(user)) return null;
  if (!(user.products || []).some((p) => String(p) === String(key.product))) return null;
  const product = await Product.findById(key.product).select('+submission');
  if (!product) return null;
  const now = new Date();
  key.lastUsedAt = now;
  await key.save();
  await Project.updateOne({ product: product._id, developer: user._id }, { $set: { lastUsedAt: now }, $min: { connectedAt: now } });
  return { key, user, product };
}

/** Address of the remote MCP endpoint, the same base address as the links in emails. */
export const mcpUrl = (req) => `${appUrl(req)}/api/mcp`;

/** The command a developer pastes in a terminal (inside their project folder). */
export const connectCommand = (url, key) => `claude mcp add --transport http maac0 ${url} --header "Authorization: Bearer ${key}"`;

/* ---------------- plain status of a project ---------------- */
export const PROJECT_STEPS = ['invited', 'signed_in', 'connected', 'draft', 'submitted', 'changes_requested', 'approved'];
export const PROJECT_STATUS_LABEL = {
  no_developer: 'No developer',
  invited: 'Invited',
  signed_in: 'Signed in',
  connected: 'Connected to Claude',
  draft: 'Draft saved',
  submitted: 'Waiting for review',
  changes_requested: 'Changes requested',
  approved: 'Approved',
};

const latest = (...dates) => dates.filter(Boolean).map((d) => new Date(d)).sort((a, b) => b - a)[0] || null;

/**
 * Status of a project from the developer, the Claude connection and the product's form.
 * The form only counts when it was worked on after the project started (an older approval is not this project's).
 */
export function projectStatus(project, developer, submission) {
  if (!developer) return 'no_developer';
  const s = submission;
  const touched = s && latest(s.updatedAt, s.submittedAt, s.reviewedAt);
  if (s?.status && touched && touched >= new Date(project.startedAt || project.createdAt)) return s.status;
  if (project.connectedAt) return 'connected';
  if (!developer.invitePending) return 'signed_in';
  return 'invited';
}

/** When anyone last did something on the project: Claude, signing in, or saving the form. */
export const projectLastUsed = (project, developer, submission) => latest(project.lastUsedAt, developer?.lastLoginAt, submission?.updatedAt, submission?.submittedAt);
