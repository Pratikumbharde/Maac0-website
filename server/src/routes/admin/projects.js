// Projects: a product + the developer who fills in its details with their own Claude (Claude Code).
//
// Admin (users:read to look; users:write AND products:write to change):
//   GET  /api/admin/projects                          → { items: [project] } with a plain status
//   POST /api/admin/projects                          ← { name, category?, product? (existing id; empty = new hidden product),
//                                                        developerName, developerEmail }
//   POST /api/admin/projects/:id/resend-invite        new "set your password" link (only before they signed in)
//   POST /api/admin/projects/:id/turn-off-claude      every Claude key for the product stops working
//   POST /api/admin/projects/:id/remove-developer     unlinks the developer from the product and turns off their keys
// Product owner ("Connect with Claude" box on their product):
//   GET    /api/admin/portal/products/:id/claude      → { on, key: { prefix, createdAt, lastUsedAt } | null, mcpUrl, command }
//   POST   /api/admin/portal/products/:id/claude      → { key, command, … } the key is shown ONCE; an older key stops working
//   DELETE /api/admin/portal/products/:id/claude      turn off
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import * as M from '../../models/index.js';
import { requirePermission } from '../../middleware/auth.js';
import { HttpError, uniqueSlug } from '../../lib/util.js';
import { audit } from '../../lib/audit.js';
import { PRODUCT_OWNER } from '../../lib/permissions.js';
import { appUrl, sendInvite } from '../../lib/accountTokens.js';
import { getSettings } from '../../lib/site.js';
import { sendMail, projectAddedEmail } from '../../lib/mailer.js';
import { createClaudeKey, revokeClaudeKeys, activeKey, mcpUrl, connectCommand, projectStatus, projectLastUsed, PROJECT_STATUS_LABEL, PROJECT_STEPS } from '../../lib/projects.js';
import { inviteUser, inviteSummary } from './users.js';
import { ownProduct, submissionOut } from './portal.js';

const r = Router();
const read = requirePermission('users:read');
const write = [requirePermission('users:write'), requirePermission('products:write')];

/* ---------------- list ---------------- */
const hasProduct = (user, productId) => !!user && (user.products || []).some((p) => String(p) === String(productId));

async function projectsOut(projects) {
  const productIds = projects.map((p) => p.product);
  const devIds = projects.map((p) => p.developer).filter(Boolean);
  const [products, devs, keys] = await Promise.all([
    M.Product.find({ _id: { $in: productIds } }).select('+submission').populate('category', 'name').lean(),
    M.User.find({ _id: { $in: devIds } }).select('name email invitePending active lastLoginAt products').lean(),
    M.ClaudeKey.find({ product: { $in: productIds }, revokedAt: null }).sort({ createdAt: -1 }).lean(),
  ]);
  const byId = (list) => new Map(list.map((x) => [String(x._id), x]));
  const P = byId(products);
  const U = byId(devs);
  return projects
    .map((pr) => {
      const product = P.get(String(pr.product));
      if (!product) return null;
      const found = pr.developer && U.get(String(pr.developer));
      // Someone unlinked from the product on the Team page no longer counts as the developer.
      const dev = found && hasProduct(found, product._id) ? found : null;
      const key = dev && keys.find((k) => String(k.product) === String(product._id) && String(k.user) === String(dev._id));
      const status = projectStatus(pr, dev, product.submission);
      const submission = submissionOut(product.submission, product);
      return {
        _id: pr._id,
        product: { _id: product._id, name: product.name, slug: product.slug, status: product.status, logo: product.logo, category: product.category?.name || '' },
        developer: dev ? { _id: dev._id, name: dev.name, email: dev.email, invitePending: !!dev.invitePending, active: dev.active !== false } : null,
        status,
        // "Update in progress" / "Update waiting for review" when the product was approved before or is live.
        statusLabel: ['draft', 'submitted', 'changes_requested'].includes(status) ? submission.label : PROJECT_STATUS_LABEL[status],
        isUpdate: submission.isUpdate,
        step: PROJECT_STEPS.indexOf(status), // -1 when there is no developer
        steps: PROJECT_STEPS.map((s) => PROJECT_STATUS_LABEL[s]),
        claude: { on: !!key, prefix: key?.prefix || '', lastUsedAt: key?.lastUsedAt || null },
        connectedAt: pr.connectedAt || null,
        claudeLastUsedAt: pr.lastUsedAt || null,
        lastUsedAt: projectLastUsed(pr, dev, product.submission),
        submission,
        startedAt: pr.startedAt || pr.createdAt,
        createdAt: pr.createdAt,
      };
    })
    .filter(Boolean);
}

r.get('/projects', read, async (req, res) => {
  const projects = await M.Project.find().sort({ createdAt: -1 }).lean();
  res.json({ items: await projectsOut(projects) });
});

async function oneProject(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid id');
  const project = await M.Project.findById(id);
  if (!project) throw new HttpError(404, 'This project no longer exists.');
  return project;
}
const projectOut = async (project) => (await projectsOut([project.toObject ? project.toObject() : project]))[0];

/* ---------------- new project ---------------- */
const optionalId = z
  .union([z.string().refine((v) => mongoose.isValidObjectId(v), 'Please choose an item from the list'), z.literal(''), z.null()])
  .optional()
  .transform((v) => v || null);
const projectSchema = z
  .object({
    name: z.string().trim().max(120).optional().default(''),
    category: optionalId,
    product: optionalId, // empty = make a new hidden product
    developerName: z.string().trim().min(1, 'Please write the developer’s name.').max(120),
    developerEmail: z.string().trim().toLowerCase().email('Please enter a valid email address, like name@company.com').max(200),
  })
  .superRefine((v, ctx) => {
    if (!v.product && !v.name) ctx.addIssue({ code: 'custom', path: ['name'], message: 'Please write the name of the product.' });
  });

r.post('/projects', ...write, async (req, res) => {
  const data = projectSchema.parse(req.body);
  const ownerRole = await M.Role.findOne({ key: PRODUCT_OWNER }).lean();
  if (!ownerRole) throw new HttpError(500, 'The Product owner access level is missing. Please restart the website.');

  // 1. Check the developer first, so nothing is created when the email can't be used.
  const existing = await M.User.findOne({ email: data.developerEmail }).populate('role', 'key name');
  if (existing && existing.role?.key !== PRODUCT_OWNER) {
    throw new HttpError(409, 'This email belongs to someone on your team.', [
      { path: 'developerEmail', message: `${existing.name} already uses this email with the access level “${existing.role?.name || 'unknown'}”. Please use the developer’s own email.` },
    ]);
  }

  // 2. The product: an existing one, or a new hidden one.
  let product;
  let project = null;
  if (data.product) {
    product = await M.Product.findById(data.product);
    if (!product) throw new HttpError(400, 'The chosen product no longer exists.', [{ path: 'product', message: 'Please choose another product.' }]);
    project = await M.Project.findOne({ product: product._id });
    const current = project?.developer && (await M.User.findById(project.developer).lean());
    if (current && hasProduct(current, product._id)) {
      const same = String(current._id) === String(existing?._id);
      throw new HttpError(409, same ? `${current.name} is already the developer of ${product.name}.` : `${product.name} already has a developer: ${current.name}. Remove them from the project first.`, [
        { path: 'product', message: same ? 'This project already exists. Use “Resend invitation” in the list if they need a new link.' : `Already assigned to ${current.name} (${current.email}).` },
      ]);
    }
  } else {
    if (data.category && !(await M.Category.exists({ _id: data.category }))) throw new HttpError(400, 'The chosen category no longer exists.', [{ path: 'category', message: 'Please choose another category.' }]);
    product = await M.Product.create({ name: data.name, slug: await uniqueSlug(M.Product, data.name), status: 'draft', ...(data.category && { category: data.category }) });
    await audit(req, 'create', 'products', product._id, `${product.name} (hidden, for a new project)`);
  }

  // 3. The project record (one per product). Re-assigning starts the status again.
  const saveProject = async (developer) => {
    const fields = { developer: developer._id, startedAt: new Date(), connectedAt: undefined, lastUsedAt: undefined };
    if (project) {
      project.set(fields);
      await project.save();
    } else project = await M.Project.create({ product: product._id, createdBy: req.user._id, ...fields });
  };

  // 4. The developer: invite them, or link the product to their existing account and tell them.
  let result;
  if (!existing) {
    const invited = await inviteUser(req, { name: data.developerName, email: data.developerEmail, role: ownerRole._id, products: [product._id] }, saveProject);
    const { user, ...rest } = invited; // eslint-disable-line no-unused-vars
    result = rest;
  } else {
    await M.User.updateOne({ _id: existing._id }, { $addToSet: { products: product._id } });
    existing.products.addToSet(product._id);
    await saveProject(existing);
    if (existing.invitePending) {
      result = await sendInvite(req, existing); // a fresh link that lists all their products
      await audit(req, 'resend_invite', 'users', existing._id, inviteSummary(existing, result));
    } else {
      const settings = await getSettings();
      const link = `${appUrl(req)}/admin/my-products/${product._id}`;
      const sent = await sendMail({ to: existing.email, ...projectAddedEmail({ siteName: settings.siteName || 'MAAC0', name: existing.name, invitedBy: req.user.name, productName: product.name, link }) });
      result = { emailSent: sent.sent, reason: sent.reason, ...(!sent.sent && { link }) };
    }
  }
  await audit(req, 'create', 'projects', project._id, `${product.name} → ${data.developerEmail}${result.emailSent ? '' : ' (email not sent; link shown to the admin)'}`);
  res.status(201).json({ project: await projectOut(project), ...result });
});

/* ---------------- actions ---------------- */
async function projectDeveloper(project) {
  const dev = project.developer && (await M.User.findById(project.developer));
  if (!dev || !hasProduct(dev, project.product)) throw new HttpError(400, 'This project has no developer at the moment.');
  return dev;
}

r.post('/projects/:id/resend-invite', ...write, async (req, res) => {
  const project = await oneProject(req.params.id);
  const dev = await projectDeveloper(project);
  if (!dev.invitePending) throw new HttpError(400, `${dev.name} has already chosen a password and can sign in. If they forgot it, they can use “Forgot password?” on the sign-in page.`);
  const result = await sendInvite(req, dev); // the earlier link stops working
  await audit(req, 'resend_invite', 'users', dev._id, inviteSummary(dev, result));
  res.json({ project: await projectOut(project), ...result, user: { name: dev.name, email: dev.email } });
});

r.post('/projects/:id/turn-off-claude', ...write, async (req, res) => {
  const project = await oneProject(req.params.id);
  const n = await revokeClaudeKeys({ product: project.product });
  const product = await M.Product.findById(project.product).select('name').lean();
  await audit(req, 'turn_off_claude', 'projects', project._id, `${product?.name || 'product'}: ${n} key(s) turned off`);
  res.json({ ok: true, turnedOff: n, project: await projectOut(project) });
});

r.post('/projects/:id/remove-developer', ...write, async (req, res) => {
  const project = await oneProject(req.params.id);
  const dev = project.developer && (await M.User.findById(project.developer));
  await revokeClaudeKeys({ product: project.product, ...(dev && { user: dev._id }) });
  let summary = 'no developer';
  if (dev) {
    dev.products = (dev.products || []).filter((p) => String(p) !== String(project.product));
    if (dev.invitePending && !dev.products.length) {
      // Never signed in and has nothing else: the invitation is cancelled.
      await M.AuthToken.deleteMany({ user: dev._id });
      await M.Session.deleteMany({ user: dev._id });
      await dev.deleteOne();
      summary = `${dev.email} (invitation cancelled)`;
    } else {
      await dev.save();
      summary = dev.email;
    }
  }
  project.developer = undefined;
  project.connectedAt = undefined;
  project.lastUsedAt = undefined;
  await project.save();
  const product = await M.Product.findById(project.product).select('name').lean();
  await audit(req, 'remove_developer', 'projects', project._id, `${product?.name || 'product'}: ${summary}`);
  res.json({ ok: true, project: await projectOut(project) });
});

/* ---------------- product owner: "Connect with Claude" ---------------- */
const keyOut = (k) => (k ? { prefix: k.prefix, createdAt: k.createdAt, lastUsedAt: k.lastUsedAt || null } : null);

r.get('/portal/products/:id/claude', async (req, res) => {
  const product = await ownProduct(req);
  const key = await activeKey(req.user._id, product._id);
  const url = mcpUrl(req);
  res.json({ on: !!key, key: keyOut(key), mcpUrl: url, command: connectCommand(url, '<your key>') });
});

r.post('/portal/products/:id/claude', async (req, res) => {
  const product = await ownProduct(req);
  const raw = await createClaudeKey(req.user, product._id);
  const key = await activeKey(req.user._id, product._id);
  await audit(req, 'create_claude_key', 'products', product._id, `${product.name}: new Claude key ${key.prefix}… (any older key stopped working)`);
  const url = mcpUrl(req);
  res.status(201).json({ on: true, key: keyOut(key), secret: raw, mcpUrl: url, command: connectCommand(url, raw) });
});

r.delete('/portal/products/:id/claude', async (req, res) => {
  const product = await ownProduct(req);
  const n = await revokeClaudeKeys({ user: req.user._id, product: product._id });
  await audit(req, 'turn_off_claude', 'products', product._id, `${product.name}: ${n} key(s) turned off by the product team`);
  const url = mcpUrl(req);
  res.json({ on: false, key: null, mcpUrl: url, command: connectCommand(url, '<your key>') });
});

export default r;
