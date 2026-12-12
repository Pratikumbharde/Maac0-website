// Product owner portal and review.
//
// Product owners (access level "Product owner") use ONLY these endpoints, plus picture upload:
//   GET  /api/admin/portal/products                 their products with the state of their form
//   GET  /api/admin/portal/products/:id             { product, form, submission }
//   PUT  /api/admin/portal/products/:id             ← { data }  "Save draft" (the live product is not touched)
//   POST /api/admin/portal/products/:id/submit      ← { data, changeNote? }  "Send for review" (emails the reviewers)
//   POST /api/admin/portal/products/:id/withdraw    take it back from review to change something
// Reviewers (products:read to look, products:write to decide):
//   GET  /api/admin/reviews                         products waiting for review → { items, count }
//   GET  /api/admin/reviews/:id                     { product, current, submitted, submission, sections }
//   POST /api/admin/reviews/:id/approve             ← { mode: 'live'|'draft' }
//   POST /api/admin/reviews/:id/request-changes     ← { note }
//   POST /api/admin/reviews/:id/undo-approval       go back to the version before the last approval (products:write)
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
import {
  productFormSchema, compactForm, submitIssues, formFromProduct, productFieldsFromForm, sectionPatchesFromForm, mergeSections, teamRecordsFromForm, PRODUCT_FORM_FIELDS,
} from '../../lib/productForm.js';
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
// When the product already had an approved form, or is live, a new form is an update of what is on the website.
const UPDATE_LABEL = { draft: 'Update in progress', submitted: 'Update waiting for review', changes_requested: 'Changes requested for the update' };
/** Is a new form for this product an update (it had an approved form before, or it is live on the website)? */
export const isUpdate = (product) => !!(product?.submission?.approvedAt || product?.submission?.status === 'approved' || product?.status === 'published');
const productSections = (id) => M.Section.find({ ownerType: 'Product', owner: id }).sort({ order: 1, createdAt: 1 }).lean();
const validId = (id) => {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid id');
  return id;
};
const parseForm = (data) => compactForm(productFormSchema.parse(data ?? {}));
/** Review state in plain words. Pass the product (with its submission) to get the "Update …" wording when it applies. */
export const submissionOut = (s, product) => {
  const update = product ? isUpdate(product) : !!s?.approvedAt;
  if (!s) return { status: 'not_started', label: 'Not started', note: '', changeNote: '', isUpdate: update };
  return {
    status: s.status,
    label: (update && UPDATE_LABEL[s.status]) || STATUS_LABEL[s.status],
    note: s.note || '',
    changeNote: s.changeNote || '',
    isUpdate: update,
    updatedAt: s.updatedAt,
    submittedAt: s.submittedAt,
    reviewedAt: s.reviewedAt,
    approvedAt: s.approvedAt,
  };
};

/** The product team's own pricing plans and customer quotes (made from an approved form). */
export async function teamRecords(productId) {
  const [plans, testimonials] = await Promise.all([
    M.PricingPlan.find({ product: productId, fromProductTeam: true }).sort({ order: 1 }).lean(),
    M.Testimonial.find({ product: productId, fromProductTeam: true }).sort({ order: 1 }).lean(),
  ]);
  return { plans, testimonials };
}
/** The form as the product, its page and its records are now. */
export async function liveForm(product) {
  const [sections, records] = await Promise.all([productSections(product._id), teamRecords(product._id)]);
  return formFromProduct(product.toObject ? product.toObject() : product, sections, records);
}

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
  return liveForm(product);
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
  res.json({ items: items.map((p) => ({ ...portalProduct(p), submission: submissionOut(p.submission, p) })) });
});

r.get('/portal/products/:id', async (req, res) => {
  const product = await ownProduct(req);
  res.json({ product: portalProduct(product), form: await formFor(product), submission: submissionOut(product.submission, product) });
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
  return { form: data, submission: submissionOut(product.submission, product) };
}

export const changeNoteSchema = z.string().trim().max(1000, 'Please keep the note about what changed under 1000 characters.').optional().default('');

/** "Send for review": checks the form, locks it and emails the reviewers (also used through /api/mcp). */
export async function sendForReview(req, product, raw, via = '', note = '') {
  if (product.submission?.status === 'submitted') throw new HttpError(409, 'This is already waiting for review.');
  const data = parseForm(raw);
  const issues = submitIssues(data);
  let changeNote = '';
  const n = changeNoteSchema.safeParse(note ?? '');
  if (n.success) changeNote = n.data;
  else issues.push({ code: 'custom', path: ['changeNote'], message: n.error.issues[0].message });
  if (issues.length) throw new z.ZodError(issues);
  const update = isUpdate(product);
  const now = new Date();
  const approvedAt = product.submission?.approvedAt;
  product.submission = { data, status: 'submitted', note: '', changeNote, updatedAt: now, submittedAt: now, by: req.user._id, ...(approvedAt && { approvedAt }) };
  product.markModified('submission');
  await product.save();
  await audit(req, 'submit_for_review', 'products', product._id, `${product.name}${update ? ' (update)' : ''}${via}${changeNote ? `: ${changeNote.slice(0, 200)}` : ''}`);
  const settings = await getSettings();
  const mail = submittedEmail({ siteName: settings.siteName || 'MAAC0', productName: product.name, byName: req.user.name, link: `${appUrl(req)}/admin/reviews/${product._id}`, isUpdate: update, changeNote });
  const sent = await sendMail({ to: await reviewerEmails(), replyTo: req.user.email, ...mail });
  return { form: data, submission: submissionOut(product.submission, product), emailSent: sent.sent };
}

r.put('/portal/products/:id', async (req, res) => {
  res.json(await saveDraft(req, await ownProduct(req), req.body?.data));
});

r.post('/portal/products/:id/submit', async (req, res) => {
  res.json(await sendForReview(req, await ownProduct(req), req.body?.data, '', req.body?.changeNote));
});

r.post('/portal/products/:id/withdraw', async (req, res) => {
  const product = await ownProduct(req);
  if (product.submission?.status !== 'submitted') throw new HttpError(409, 'This is not waiting for review.');
  product.submission.status = 'draft';
  product.submission.updatedAt = new Date();
  product.markModified('submission');
  await product.save();
  await audit(req, 'withdraw_from_review', 'products', product._id, product.name);
  res.json({ submission: submissionOut(product.submission, product) });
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
    items: items.map((p) => ({
      _id: p._id, name: p.name, slug: p.slug, logo: p.logo, status: p.status, submittedAt: p.submission.submittedAt,
      isUpdate: isUpdate(p), label: submissionOut(p.submission, p).label, changeNote: p.submission.changeNote || '',
      by: p.submission.by ? { name: p.submission.by.name, email: p.submission.by.email } : null,
    })),
  });
});

async function reviewProduct(id) {
  const product = await M.Product.findById(validId(id)).select('+submission').populate('submission.by', 'name email');
  if (!product) throw new HttpError(404, 'Not found');
  return product;
}

/** The restore point saved just before the last approval, if it can still be used to go back. */
async function undoPoint(productId) {
  const v = await M.ContentVersion.findOne({ ownerType: 'Product', owner: productId, 'snapshot.beforeApproval': true }).sort({ createdAt: -1 }).lean();
  return v && !v.snapshot.undoneAt ? v : null;
}

r.get('/reviews/:id', requirePermission('products:read'), async (req, res) => {
  const product = await reviewProduct(req.params.id);
  const s = product.submission;
  const [draft, undo] = await Promise.all([M.BuilderDraft.exists({ ownerType: 'Product', owner: product._id }), undoPoint(product._id)]);
  res.json({
    product: { ...portalProduct(product), category: product.category },
    current: await liveForm(product),
    submitted: s?.data && Object.keys(s.data).length ? productFormSchema.parse(s.data) : null,
    submission: { ...submissionOut(s, product), by: s?.by?.name ? { name: s.by.name, email: s.by.email } : null },
    hasPageDraft: !!draft,
    undo: undo ? { available: true, approvedAt: undo.createdAt, by: undo.by || '' } : { available: false },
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
  const records = teamRecordsFromForm(data);

  const live = (await productSections(product._id)).map(clean);
  const draft = await M.BuilderDraft.findOne({ ownerType: 'Product', owner: product._id });
  // A restore point with everything the approval may change, for "Go back to the version before the last approval".
  const before = await teamRecords(product._id);
  await snapshot('Product', product._id, req.user.name, 'Before product team changes were approved', {
    beforeApproval: true,
    mode,
    productFields: Object.fromEntries(PRODUCT_FORM_FIELDS.map((k) => [k, product.toObject()[k] ?? null])),
    draftSections: draft ? (draft.toObject().sections || []).map(clean) : null,
    teamPlans: before.plans.map(recordCopy),
    teamTestimonials: before.testimonials.map(recordCopy),
  });
  let changes;
  if (mode === 'live') {
    const merged = mergeSections(live, patches);
    changes = merged.changes;
    if (changes.length) {
      await replaceSections(product._id, merged.sections);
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

  // Pricing plans and customer quotes are records, not page sections: they apply in both cases, like product fields.
  await replaceTeamRecords(product._id, records);

  // Product fields go live in both cases. Visibility (draft/live) is never changed here.
  product.set(fields);
  product.submission.approvedAt = new Date();
  product.submission.status = 'approved';
  product.submission.note = '';
  product.submission.reviewedAt = new Date();
  product.submission.reviewedBy = req.user._id;
  product.markModified('submission');
  await product.save();
  if (mode === 'live' && changes.length) await snapshot('Product', product._id, req.user.name, 'Approved product team changes');

  const summary = [...changes.map((c) => `${c.type} ${c.action}`), ...(records.plans ? [`${records.plans.length} price plan(s)`] : []), ...(records.testimonials ? [`${records.testimonials.length} customer quote(s)`] : [])].join(', ') || 'no page sections';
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
  res.json({ ok: true, emailSent, submission: submissionOut(product.submission, product) });
});

/* ---------------- go back to the version before the last approval ---------------- */
const recordCopy = (x) => {
  const { _id, __v, createdAt, updatedAt, ...rest } = x; // eslint-disable-line no-unused-vars
  return rest;
};

/** Replace a product's page sections: insert the new list first, then remove the old one, so a failure never leaves the page empty. */
async function replaceSections(productId, sections) {
  const oldIds = (await M.Section.find({ ownerType: 'Product', owner: productId }).select('_id').lean()).map((x) => x._id);
  if (sections.length) await M.Section.insertMany(sections.map((x, i) => ({ ...clean(x), ownerType: 'Product', owner: productId, order: i })));
  if (oldIds.length) await M.Section.deleteMany({ _id: { $in: oldIds } });
}

/** Replace the product team's own plans / quotes (null = leave them). The website team's own records are never touched. */
async function replaceTeamRecords(productId, { plans, testimonials }) {
  if (plans) {
    await M.PricingPlan.deleteMany({ product: productId, fromProductTeam: true });
    if (plans.length) await M.PricingPlan.insertMany(plans.map((x) => ({ ...x, product: productId, fromProductTeam: true })));
  }
  if (testimonials) {
    await M.Testimonial.deleteMany({ product: productId, fromProductTeam: true });
    if (testimonials.length) await M.Testimonial.insertMany(testimonials.map((x) => ({ ...x, product: productId, fromProductTeam: true })));
  }
}

r.post('/reviews/:id/undo-approval', requirePermission('products:write'), async (req, res) => {
  const product = await reviewProduct(req.params.id);
  const v = await undoPoint(product._id);
  if (!v) throw new HttpError(409, 'There is no approval to go back from. It may have been undone already.');
  const snap = v.snapshot;
  // First keep the page as it is now, so this can be reversed from "Versions" in the page editor.
  await snapshot('Product', product._id, req.user.name, 'Before going back to the version before the last approval');

  const fields = {};
  for (const k of PRODUCT_FORM_FIELDS) if (snap.productFields && k in snap.productFields) fields[k] = snap.productFields[k] ?? undefined;
  product.set(fields);
  await product.save();
  await replaceSections(product._id, snap.sections || []);
  if (snap.draftSections) {
    await M.BuilderDraft.findOneAndUpdate({ ownerType: 'Product', owner: product._id }, { $set: { sections: snap.draftSections, fields: {}, by: req.user.name } }, { upsert: true });
  } else {
    await M.BuilderDraft.deleteOne({ ownerType: 'Product', owner: product._id });
  }
  await replaceTeamRecords(product._id, { plans: snap.teamPlans || [], testimonials: snap.teamTestimonials || [] });
  await M.ContentVersion.updateOne({ _id: v._id }, { $set: { 'snapshot.undoneAt': new Date(), 'snapshot.undoneBy': req.user.name } });
  await snapshot('Product', product._id, req.user.name, 'Went back to the version before the last approval');
  await audit(req, 'undo_approval', 'products', product._id, `${product.name}: went back to the version from ${new Date(v.createdAt).toISOString().slice(0, 16).replace('T', ' ')} (before the approval)`);
  res.json({ ok: true, product: portalProduct(product), sections: (snap.sections || []).length });
});

export default r;
