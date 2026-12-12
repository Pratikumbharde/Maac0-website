import { Router } from 'express';
import { User, Role, Session } from '../../models/index.js';
import { requirePermission } from '../../middleware/auth.js';
import { HttpError, hashPassword } from '../../lib/util.js';
import { audit } from '../../lib/audit.js';
import { RESOURCES, ALL_PERMISSIONS } from '../../lib/permissions.js';
import { userCreateSchema, userUpdateSchema, roleSchema } from '../../validators/schemas.js';

const r = Router();
const read = requirePermission('users:read');
const write = requirePermission('users:write');

r.get('/permissions', read, (req, res) => res.json({ resources: RESOURCES, all: ALL_PERMISSIONS }));

// ---- users ----
r.get('/users', read, async (req, res) => {
  const items = await User.find().sort({ createdAt: 1 }).populate('role', 'key name').lean();
  res.json({ items, total: items.length, page: 1, pages: 1, limit: items.length });
});

r.post('/users', write, async (req, res) => {
  const { password, ...data } = userCreateSchema.parse(req.body);
  if (!(await Role.exists({ _id: data.role }))) throw new HttpError(400, 'Unknown role');
  const user = await User.create({ ...data, passwordHash: await hashPassword(password) });
  await audit(req, 'create', 'users', user._id, user.email);
  res.status(201).json(await user.populate('role', 'key name'));
});

async function superAdminCount(excludeId) {
  const role = await Role.findOne({ key: 'super_admin' });
  if (!role) return 0;
  return User.countDocuments({ role: role._id, active: true, _id: { $ne: excludeId } });
}

r.put('/users/:id', write, async (req, res) => {
  const { password, ...data } = userUpdateSchema.parse(req.body);
  const user = await User.findById(req.params.id).populate('role');
  if (!user) throw new HttpError(404, 'Not found');
  const losingSuper = user.role?.key === 'super_admin' && ((data.role && String(data.role) !== String(user.role._id)) || data.active === false);
  if (losingSuper && (await superAdminCount(user._id)) === 0) throw new HttpError(400, 'At least one active Super Admin is required');
  if (data.role && !(await Role.exists({ _id: data.role }))) throw new HttpError(400, 'Unknown role');
  user.set(data);
  if (password) user.passwordHash = await hashPassword(password);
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
