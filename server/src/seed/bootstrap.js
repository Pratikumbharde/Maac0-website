import env from '../config/env.js';
import { Role, User } from '../models/index.js';
import { DEFAULT_ROLES, PRODUCT_OWNER } from '../lib/permissions.js';
import { hashPassword } from '../lib/util.js';
import { ensureSystemPages } from './systemPages.js';

/**
 * Idempotent baseline: built-in roles exist, and a Super Admin is created from
 * SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD when no Super Admin exists yet.
 * Credentials are never hardcoded.
 */
export async function ensureBaseline({ quiet = env.isTest } = {}) {
  // Only insert missing roles — admins may have customised permissions since. Run in parallel: on
  // serverless hosting this runs at every cold start.
  await Promise.all(DEFAULT_ROLES.map((role) => Role.updateOne({ key: role.key }, { $setOnInsert: role }, { upsert: true })));
  // Super Admin permissions are always full.
  await Role.updateOne({ key: 'super_admin' }, { $set: { permissions: ['*'] } });
  // Product owners are fixed too: what they can do is decided by the product portal, not by ticks.
  const po = DEFAULT_ROLES.find((x) => x.key === PRODUCT_OWNER);
  await Role.updateOne({ key: PRODUCT_OWNER }, { $set: { permissions: po.permissions, name: po.name, description: po.description } });
  // Website builder: built-in pages (home, directories…) always exist.
  await ensureSystemPages();

  const superRole = await Role.findOne({ key: 'super_admin' });
  if (await User.exists({ role: superRole._id })) return;

  const { email, password, name } = env.seedAdmin;
  if (!email || !password) {
    if (!quiet) console.warn('⚠  No Super Admin exists. Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in server/.env and restart.');
    return;
  }
  if (password.length < 10) {
    console.warn('⚠  SEED_ADMIN_PASSWORD must be at least 10 characters; Super Admin not created.');
    return;
  }
  await User.create({ name, email: email.toLowerCase(), passwordHash: await hashPassword(password), role: superRole._id });
  if (!quiet) console.log(`✔ Super Admin created for ${email}. Remove SEED_ADMIN_PASSWORD from .env after first login.`);
}
