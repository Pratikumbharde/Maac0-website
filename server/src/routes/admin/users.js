import { Router } from 'express';
import { User, Role, Session, AuthToken, Product } from '../../models/index.js';
import { requirePermission } from '../../middleware/auth.js';
import { HttpError, hashPassword } from '../../lib/util.js';
import { audit } from '../../lib/audit.js';
import { RESOURCES, ALL_PERMISSIONS, PRODUCT_OWNER } from '../../lib/permissions.js';
import { userCreateSchema, userUpdateSchema, userInviteSchema, roleSchema } from '../../validators/schemas.js';
import { sendInvite } from '../../lib/accountTokens.js';

const r = Router();
const read = requirePermission('users:read');
const write = requirePermission('users:write');

r.get('/permissions', read, (req, res) => res.json({ resources: RESOURCES, all: ALL_PERMISSIONS }));

// ---- users ----
r.get('/users', read, async (req, res) => {
  const items = await User.find().sort({ createdAt: 1 }).populate('role', 'key name').populate('products', 'name slug').lean();
  res.json({ items, total: items.length, page: 1, pages: 1, limit: items.length });
});

/**
 * Product owners must be linked to at least one existing product; other access levels have none.
 * → the product ids to store.
 */
async function productsFor(roleId, products) {
  const role = await Role.findById(roleId).lean();
  if (!role) throw new HttpError(400, 'Unknown role');
  if (role.key !== PRODUCT_OWNER) return [];
  const list = [...new Set((products || []).map(String))];
  if (!list.length) throw new HttpError(400, 'Please choose the product(s) this person looks after.', [{ path: 'products', message: 'Please choose at least one product.' }]);
  if ((await Product.countDocuments({ _id: { $in: list } })) !== list.length) throw new HttpError(400, 'One of the chosen products no longer exists.');
  return list;
}

r.post('/users', write, async (req, res) => {
  const { password, ...data } = userCreateSchema.parse(req.body);
  data.products = await productsFor(data.role, data.products);
  const user = await User.create({ ...data, passwordHash: await hashPassword(password) });
  await audit(req, 'create', 'users', user._id, user.email);
  res.status(201).json(await user.populate('role', 'key name'));
});

// ---- invitations: the person chooses their own password from an email link ----
const userOut = async (user) => (await user.populate('role', 'key name')).populate('products', 'name slug');
export const inviteSummary = (user, r) => `${user.email}${r.emailSent ? '' : ` (email not sent: ${r.reason === 'not_configured' ? 'email is not set up' : 'sending failed'}; link shown to the admin)`}`;

/**
 * Add someone who chooses their own password from an emailed link (also used by Projects → New project).
 * `beforeEmail(user)` runs after the person is created and before the email is composed.
 * → { user, emailSent, reason, link? }
 */
export async function inviteUser(req, data, beforeEmail) {
  if (await User.exists({ email: data.email })) throw new HttpError(409, 'This email address is already used.', [{ path: 'email', message: 'Someone with this email address is already on the team.' }]);
  const user = await User.create({ ...data, active: false, invitePending: true, invitedAt: new Date(), invitedBy: req.user._id });
  if (beforeEmail) await beforeEmail(user);
  const result = await sendInvite(req, user);
  await audit(req, 'invite', 'users', user._id, inviteSummary(user, result));
  return { user, ...result };
}

r.post('/users/invite', write, async (req, res) => {
  const data = userInviteSchema.parse(req.body);
  data.products = await productsFor(data.role, data.products);
  const { user, ...result } = await inviteUser(req, data);
  res.status(201).json({ user: await userOut(user), ...result });
});

async function pendingInvite(id) {
  const user = await User.findById(id);
  if (!user) throw new HttpError(404, 'Not found');
  if (!user.invitePending) throw new HttpError(400, 'This person has already accepted the invitation and chosen a password.');
  return user;
}

r.post('/users/:id/resend-invite', write, async (req, res) => {
  const user = await pendingInvite(req.params.id);
  const result = await sendInvite(req, user); // the earlier link stops working
  await audit(req, 'resend_invite', 'users', user._id, inviteSummary(user, result));
  res.json({ user: await userOut(user), ...result });
});

r.post('/users/:id/cancel-invite', write, async (req, res) => {
  const user = await pendingInvite(req.params.id);
  await AuthToken.deleteMany({ user: user._id });
  await Session.deleteMany({ user: user._id });
  await user.deleteOne();
  await audit(req, 'cancel_invite', 'users', user._id, user.email);
  res.json({ ok: true });
});

async function superAdminCount(excludeId) {
  const role = await Role.findOne({ key: 'super_admin' });
  if (!role) return 0;
  return User.countDocuments({ role: role._id, active: true, invitePending: { $ne: true }, _id: { $ne: excludeId } });
}

r.put('/users/:id', write, async (req, res) => {
  const { password, ...data } = userUpdateSchema.parse(req.body);
  const user = await User.findById(req.params.id).populate('role');
  if (!user) throw new HttpError(404, 'Not found');
  const losingSuper = user.role?.key === 'super_admin' && ((data.role && String(data.role) !== String(user.role._id)) || data.active === false);
  if (losingSuper && (await superAdminCount(user._id)) === 0) throw new HttpError(400, 'At least one active Super Admin is required');
  if (data.role && !(await Role.exists({ _id: data.role }))) throw new HttpError(400, 'Unknown role');
  if (data.role || data.products) data.products = await productsFor(data.role || user.role._id, data.products ?? user.products);
  if (user.invitePending && data.active !== undefined && !password) delete data.active; // stays off until the invitation is accepted
  user.set(data);
  if (password) {
    user.passwordHash = await hashPassword(password);
    if (user.invitePending) {
      // The admin chose a password for them instead: the invitation is no longer needed.
      user.invitePending = false;
      user.active = data.active ?? true;
      await AuthToken.deleteMany({ user: user._id, purpose: 'invite' });
    }
  }
  await user.save();
  if (password || data.active === false) await Session.deleteMany({ user: user._id });
  await audit(req, 'update', 'users', user._id, `${user.email}${password ? ' (password reset)' : ''}${data.role ? ' (role changed)' : ''}`);
  res.json(await user.populate('role', 'key name'));
});

r.delete('/users/:id', write, async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) throw new HttpError(400, 'You cannot delete your own account');
  const user = await User.findById(req.params.id).populate('role');
  if (!user) throw new HttpError(404, 'Not found');
  if (user.role?.key === 'super_admin' && (await superAdminCount(user._id)) === 0) throw new HttpError(400, 'At least one active Super Admin is required');
  await Session.deleteMany({ user: user._id });
  await AuthToken.deleteMany({ user: user._id });
  await user.deleteOne();
  await audit(req, 'delete', 'users', user._id, user.email);
  res.json({ ok: true });
});

// ---- roles ----
r.get('/roles', read, async (req, res) => {
  const roles = await Role.find().sort({ system: -1, name: 1 }).lean();
  const counts = await User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]);
  const byRole = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  const items = roles.map((x) => ({ ...x, userCount: byRole[String(x._id)] || 0 }));
  res.json({ items, total: items.length, page: 1, pages: 1, limit: items.length });
});

const cleanPerms = (perms) => perms.filter((p) => p === '*' || ALL_PERMISSIONS.includes(p));

r.post('/roles', write, async (req, res) => {
  const data = roleSchema.parse(req.body);
  const role = await Role.create({ ...data, permissions: cleanPerms(data.permissions).filter((p) => p !== '*'), system: false });
  await audit(req, 'create', 'roles', role._id, role.key);
  res.status(201).json(role);
});

r.put('/roles/:id', write, async (req, res) => {
  const data = roleSchema.partial().parse(req.body);
  const role = await Role.findById(req.params.id);
  if (!role) throw new HttpError(404, 'Not found');
  if (role.key === 'super_admin') throw new HttpError(400, 'The Super Admin role always has full access and cannot be edited');
  if (role.key === PRODUCT_OWNER) throw new HttpError(400, 'The Product owner access level is fixed: these people can only fill in their own product details and send them for review.');
  if (role.system) delete data.key;
  if (data.permissions) data.permissions = cleanPerms(data.permissions).filter((p) => p !== '*');
  role.set(data);
  await role.save();
  await audit(req, 'update', 'roles', role._id, `${role.key}: ${role.permissions.length} permissions`);
  res.json(role);
});

r.delete('/roles/:id', write, async (req, res) => {
  const role = await Role.findById(req.params.id);
  if (!role) throw new HttpError(404, 'Not found');
  if (role.system) throw new HttpError(400, 'Built-in roles cannot be deleted');
  if (await User.exists({ role: role._id })) throw new HttpError(409, 'Role is assigned to users');
  await role.deleteOne();
  await audit(req, 'delete', 'roles', role._id, role.key);
  res.json({ ok: true });
});

export default r;
