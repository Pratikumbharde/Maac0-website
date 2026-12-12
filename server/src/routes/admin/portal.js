// Product owner portal and review.
//
// Product owners (access level "Product owner") use ONLY these endpoints, plus picture upload:
//   GET  /api/admin/portal/products                 their products with the state of their form
//   GET  /api/admin/portal/products/:id             { product, form, submission }
//   PUT  /api/admin/portal/products/:id             ← { data }  "Save draft" (the live product is not touched)
//   POST /api/admin/portal/products/:id/submit      ← { data }  "Send for review" (emails the reviewers)
//   POST /api/admin/portal/products/:id/withdraw    take it back from review to change something
// Reviewers (products:read to look, products:write to decide):
//   GET  /api/admin/reviews                         products waiting for review → { items, count }
//   GET  /api/admin/reviews/:id                     { product, current, submitted, submission, sections }
//   POST /api/admin/reviews/:id/approve             ← { mode: 'live'|'draft' }
//   POST /api/admin/reviews/:id/request-changes     ← { note }
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import env from '../../config/env.js';
import * as M from '../../models/index.js';
import { requirePermission } from '../../middleware/auth.js';
import { HttpError } from '../../lib/util.js';
import { audit } from '../../lib/audit.js';
import { isProductOwner } from '../../lib/permissions.js';
import { getSettings } from '../../lib/site.js';
import { appUrl } from '../../lib/accountTokens.js';
import { sendMail, submittedEmail, approvedEmail, changesRequestedEmail } from '../../lib/mailer.js';
import { productFormSchema, compactForm, submitIssues, formFromProduct, productFieldsFromForm, sectionPatchesFromForm, mergeSections } from '../../lib/productForm.js';
import { clean, snapshot } from './builder.js';

const r = Router();

/* ---------------- server-side scope for product owners ---------------- */
const OWNER_ALLOWED = [
  (m, p) => p === '/portal' || p.startsWith('/portal/'),
  // Pictures for their form: list their own uploads and upload new ones (see media.js for the scoping).
  (m, p) => m === 'GET' && (p === '/media' || p === '/media/folders'),
  (m, p) => m === 'POST' && p === '/media/upload',
];
/** Product owners can use nothing else in the admin API, whatever their access level's ticks say. */
export function productOwnerScope(req, res, next) {
  if (!isProductOwner(req.user)) return next();
  const path = req.path.replace(/\/+$/, '') || '/';
  if (OWNER_ALLOWED.some((ok) => ok(req.method, path))) return next();
  throw new HttpError(403, 'This part of the admin is not available to product teams. Use “My products” to work on your product.');
}

/* ---------------- helpers ---------------- */
const STATUS_LABEL = { draft: 'Draft saved', submitted: 'Waiting for review', changes_requested: 'Changes requested', approved: 'Approved' };
const productSections = (id) => M.Section.find({ ownerType: 'Product', owner: id }).sort({ order: 1, createdAt: 1 }).lean();
const validId = (id) => {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid id');
  return id;
};
const parseForm = (data) => compactForm(productFormSchema.parse(data ?? {}));
export const submissionOut = (s) =>
  s ? { status: s.status, label: STATUS_LABEL[s.status], note: s.note || '', updatedAt: s.updatedAt, submittedAt: s.submittedAt, reviewedAt: s.reviewedAt } : { status: 'not_started', label: 'Not started', note: '' };

/** Load one of the signed-in product owner's own products (403 for any other product). */
export async function ownProduct(req) {
  if (!isProductOwner(req.user)) throw new HttpError(403, 'Only product teams use this page.');
  const id = validId(req.params.id);
  if (!(req.user.products || []).some((p) => String(p) === String(id))) throw new HttpError(403, 'This product is not linked to your account.');
  const product = await M.Product.findById(id).select('+submission');
  if (!product) throw new HttpError(404, 'This product no longer exists. Please contact the website team.');
  return product;
}

/** The form to show: the saved draft/submission, or (when there is none, or it was approved) the live product. */
export async function formFor(product) {
  const s = product.submission;
  if (s && s.status !== 'approved' && s.data && Object.keys(s.data).length) return productFormSchema.parse(s.data);
  return formFromProduct(product.toObject ? product.toObject() : product, await productSections(product._id));
}

const portalProduct = (p) => ({ _id: p._id, name: p.name, slug: p.slug, logo: p.logo, tagline: p.tagline, status: p.status, maturity: p.maturity });

async function reviewerEmails() {
  const settings = await getSettings();
  const list = [...(settings.leadNotifyEmails || []), ...env.leadNotifyTo].filter(Boolean);
  if (list.length) return list;
  const role = await M.Role.findOne({ key: 'super_admin' }).lean();
  const admins = role ? await M.User.find({ role: role._id, active: true, invitePending: { $ne: true } }).select('email').lean() : [];
  return admins.map((a) => a.email);
}

/* ---------------- product owner: portal ---------------- */
r.get('/portal/products', async (req, res) => {
  if (!isProductOwner(req.user)) throw new HttpError(403, 'Only product teams use this page.');
  const items = await M.Product.find({ _id: { $in: req.user.products || [] } }).select('+submission').sort({ name: 1 }).lean();
  res.json({ items: items.map((p) => ({ ...portalProduct(p), submission: submissionOut(p.submission) })) });
});

r.get('/portal/products/:id', async (req, res) => {
  const product = await ownProduct(req);
  res.json({ product: portalProduct(product), form: await formFor(product), submission: submissionOut(product.submission) });
});

/**
 * "Save draft" for a product owner's product (also used by their Claude through /api/mcp). The live product is not touched.
 * `via` is added to the activity history, e.g. ' via Claude'.
 */
export async function saveDraft(req, product, raw, via = '') {
  if (product.submission?.status === 'submitted') throw new HttpError(409, 'This is waiting for review, so it can’t be changed right now. Use “Take back to make changes” first.');
  const data = parseForm(raw);
  const prev = product.submission?.status;
  product.submission = {
    ...(product.submission?.toObject?.() || {}),
    data,
    // A note asking for changes stays visible until the form is sent again.
    status: prev === 'changes_requested' ? 'changes_requested' : 'draft',
    updatedAt: new Date(),
    by: req.user._id,
  };
  product.markModified('submission');
  await product.save();
  await audit(req, 'save_draft', 'products', product._id, `${product.name} (product team form${via})`);
  return { form: data, submission: submissionOut(product.submission) };
}

/** "Send for review": checks the form, locks it and emails the reviewers (also used through /api/mcp). */
export async function sendForReview(req, product, raw, via = '') {
  if (product.submission?.status === 'submitted') throw new HttpError(409, 'This is already waiting for review.');
  const data = parseForm(raw);
  const issues = submitIssues(data);
  if (issues.length) throw new z.ZodError(issues);
  const now = new Date();
  product.submission = { data, status: 'submitted', note: '', updatedAt: now, submittedAt: now, by: req.user._id };
  product.markModified('submission');
  await product.save();
  await audit(req, 'submit_for_review', 'products', product._id, `${product.name}${via}`);
  const settings = await getSettings();
  const mail = submittedEmail({ siteName: settings.siteName || 'MAAC0', productName: product.name, byName: req.user.name, link: `${appUrl(req)}/admin/reviews/${product._id}` });
  const sent = await sendMail({ to: await reviewerEmails(), replyTo: req.user.email, ...mail });
  return { form: data, submission: submissionOut(product.submission), emailSent: sent.sent };
}

r.put('/portal/products/:id', async (req, res) => {
  res.json(await saveDraft(req, await ownProduct(req), req.body?.data));
});

r.post('/portal/products/:id/submit', async (req, res) => {
  res.json(await sendForReview(req, await ownProduct(req), req.body?.data));
});

r.post('/portal/products/:id/withdraw', async (req, res) => {
  const product = await ownProduct(req);
  if (product.submission?.status !== 'submitted') throw new HttpError(409, 'This is not waiting for review.');
  product.submission.status = 'draft';
  product.submission.updatedAt = new Date();
  product.markModified('submission');
  await product.save();
  await audit(req, 'withdraw_from_review', 'products', product._id, product.name);
  res.json({ submission: submissionOut(product.submission) });
});

/* ---------------- reviewers ---------------- */
r.get('/reviews', requirePermission('products:read'), async (req, res) => {
  const items = await M.Product.find({ 'submission.status': 'submitted' })
    .select('name slug logo status submission')
    .populate('submission.by', 'name email')
    .sort({ 'submission.submittedAt': 1 })
    .lean();
  res.json({
    count: items.length,
    items: items.map((p) => ({ _id: p._id, name: p.name, slug: p.slug, logo: p.logo, status: p.status, submittedAt: p.submission.submittedAt, by: p.submission.by ? { name: p.submission.by.name, email: p.submission.by.email } : null })),
  });
});

async function reviewProduct(id) {
  const product = await M.Product.findById(validId(id)).select('+submission').populate('submission.by', 'name email');
  if (!product) throw new HttpError(404, 'Not found');
  return product;
}

r.get('/reviews/:id', requirePermission('products:read'), async (req, res) => {
  const product = await reviewProduct(req.params.id);
  const s = product.submission;
  const sections = await productSections(product._id);
  const draft = await M.BuilderDraft.exists({ ownerType: 'Product', owner: product._id });
  res.json({
    product: { ...portalProduct(product), category: product.category },
    current: formFromProduct(product.toObject(), sections),
    submitted: s?.data && Object.keys(s.data).length ? productFormSchema.parse(s.data) : null,
    submission: { ...submissionOut(s), by: s?.by?.name ? { name: s.by.name, email: s.by.email } : null },
    hasPageDraft: !!draft,
  });
});

const approveSchema = z.object({ mode: z.enum(['live', 'draft']) });

r.post('/reviews/:id/approve', requirePermission('products:write'), async (req, res) => {
  const { mode } = approveSchema.parse(req.body);
  const product = await reviewProduct(req.params.id);
  if (product.submission?.status !== 'submitted') throw new HttpError(409, 'There is nothing waiting for review for this product.');
  const data = compactForm(productFormSchema.parse(product.submission.data));
  const owner = product.submission.by;
  const fields = productFieldsFromForm(data);
  const patches = sectionPatchesFromForm(data);

  const live = (await productSections(product._id)).map(clean);
  const draft = await M.BuilderDraft.findOne({ ownerType: 'Product', owner: product._id });
  let changes;
  if (mode === 'live') {
    const merged = mergeSections(live, patches);
    changes = merged.changes;
    if (changes.length) {
      await snapshot('Product', product._id, req.user.name, 'Before product team changes were approved');
      // Insert the new list first, then remove the old one, so a failure never leaves the page empty.
      const oldIds = (await M.Section.find({ ownerType: 'Product', owner: product._id }).select('_id').lean()).map((x) => x._id);
      await M.Section.insertMany(merged.sections.map((x, i) => ({ ...x, ownerType: 'Product', owner: product._id, order: i })));
      if (oldIds.length) await M.Section.deleteMany({ _id: { $in: oldIds } });
      // Someone's unpublished page edits get the same changes, so publishing them later does not undo this.
      if (draft) {
        draft.sections = mergeSections(draft.sections || [], patches).sections;
        draft.markModified('sections');
        await draft.save();
      }
    }
  } else {
    const merged = mergeSections(draft ? draft.sections || [] : live, patches);
    changes = merged.changes;
    await M.BuilderDraft.findOneAndUpdate(
      { ownerType: 'Product', owner: product._id },
      { $set: { sections: merged.sections, fields: {}, by: req.user.name } },
      { upsert: true, new: true },
    );
  }

  // Product fields go live in both cases. Visibility (draft/live) is never changed here.
  product.set(fields);
  product.submission.status = 'approved';
  product.submission.note = '';
  product.submission.reviewedAt = new Date();
  product.submission.reviewedBy = req.user._id;
  product.markModified('submission');
  await product.save();
  if (mode === 'live' && changes.length) await snapshot('Product', product._id, req.user.name, 'Approved product team changes');

  const summary = changes.map((c) => `${c.type} ${c.action}`).join(', ') || 'no page sections';
  await audit(req, 'approve_submission', 'products', product._id, `${product.name}: ${mode === 'live' ? 'page changes live' : 'page changes saved as draft'} (${summary})`);

  let emailSent = false;
  if (owner?.email) {
    const settings = await getSettings();
    const mail = approvedEmail({ siteName: settings.siteName || 'MAAC0', productName: product.name, name: owner.name, link: `${appUrl(req)}/admin/my-products/${product._id}`, live: mode === 'live' });
    emailSent = (await sendMail({ to: owner.email, ...mail })).sent;
  }
  res.json({ ok: true, mode, changes, emailSent, editUrl: `/admin/builder/Product/${product._id}`, product: { ...portalProduct(product) } });
});

const changesSchema = z.object({ note: z.string().trim().min(1, 'Please write what needs to change.').max(2000) });

r.post('/reviews/:id/request-changes', requirePermission('products:write'), async (req, res) => {
  const { note } = changesSchema.parse(req.body);
  const product = await reviewProduct(req.params.id);
  if (product.submission?.status !== 'submitted') throw new HttpError(409, 'There is nothing waiting for review for this product.');
  const owner = product.submission.by;
  product.submission.status = 'changes_requested';
  product.submission.note = note;
  product.submission.reviewedAt = new Date();
  product.submission.reviewedBy = req.user._id;
  product.markModified('submission');
  await product.save();
  await audit(req, 'request_changes', 'products', product._id, `${product.name}: ${note}`);
  let emailSent = false;
  if (owner?.email) {
    const settings = await getSettings();
    const mail = changesRequestedEmail({ siteName: settings.siteName || 'MAAC0', productName: product.name, name: owner.name, note, link: `${appUrl(req)}/admin/my-products/${product._id}` });
    emailSent = (await sendMail({ to: owner.email, ...mail })).sent;
  }
  res.json({ ok: true, emailSent, submission: submissionOut(product.submission) });
});

export default r;
