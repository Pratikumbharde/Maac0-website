// "Import from a website" (see docs/PRODUCT-MANIFEST.md and server/API.md).
//   POST /api/admin/import/read   ← { url }                       reads the project website, saves nothing
//   POST /api/admin/import/apply  ← { url, product, images, sections, source?, productId?, include? }
//        no productId → new hidden product (sections published);  productId → update chosen fields, sections to the editor draft
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import * as M from '../../models/index.js';
import { requirePermission } from '../../middleware/auth.js';
import { importLimiter } from '../../middleware/rateLimits.js';
import { hasPermission } from '../../lib/permissions.js';
import { HttpError, escapeRegex, slugify, uniqueSlug } from '../../lib/util.js';
import { audit } from '../../lib/audit.js';
import { storeImage } from '../../lib/storage.js';
import { readProject, downloadImage, IMPORT_FIELDS, defaultCta } from '../../lib/productImport.js';
import { productSchema, sectionDataSchemas } from '../../validators/schemas.js';
import { SECTION_TYPES } from '../../models/catalog.js';

const r = Router();
const MAX_SECTIONS = 80; // same limit as the visual editor

r.post('/read', importLimiter, requirePermission('products:write'), async (req, res) => {
  const { url } = z.object({ url: z.string().trim().min(1, 'Please paste the link of the website.').max(2000) }).parse(req.body || {});
  res.json(await readProject(url));
});

const httpLink = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => /^https?:\/\//i.test(v), 'Enter a full link starting with https://');
const applySchema = z.object({
  // Optional: a project read from its code folder (e.g. by the MCP) may not have a website yet.
  url: z.union([httpLink, z.literal('')]).optional(),
  source: z.enum(['manifest', 'page', 'folder']).optional(),
  product: z.record(z.string(), z.any()).optional().default({}),
  images: z
    .object({ logo: z.union([httpLink, z.literal(''), z.null()]).optional(), coverImage: z.union([httpLink, z.literal(''), z.null()]).optional() })
    .optional()
    .default({}),
  sections: z
    .array(z.object({ type: z.enum(SECTION_TYPES), name: z.string().trim().max(120).optional(), data: z.record(z.string(), z.any()).optional().default({}) }))
    .max(40)
    .optional()
    .default([]),
  productId: z
    .string()
    .refine((v) => mongoose.isValidObjectId(v), 'Unknown product')
    .optional(),
  include: z
    .object({ fields: z.array(z.string().max(40)).max(40).optional(), images: z.boolean().optional(), sections: z.boolean().optional() })
    .optional()
    .default({}),
});

/** Category by id, slug or name. Never creates one. */
async function resolveCategory(value) {
  const v = typeof value === 'string' ? value.trim() : value && typeof value === 'object' ? String(value._id || value.slug || value.name || '') : '';
  if (!v) return { id: null, label: '' };
  if (mongoose.isValidObjectId(v)) {
    const c = await M.Category.findById(v).select('_id').lean();
    if (c) return { id: String(c._id), label: v };
  }
  const c = (await M.Category.findOne({ slug: slugify(v) }).select('_id').lean()) || (await M.Category.findOne({ name: new RegExp(`^${escapeRegex(v)}$`, 'i') }).select('_id').lean());
  return { id: c ? String(c._id) : null, label: v };
}

const withPath = (prefix) => (e) => {
  if (e instanceof z.ZodError) throw new z.ZodError(e.issues.map((i) => ({ ...i, path: [...prefix, ...i.path] })));
  throw e;
};

r.post('/apply', importLimiter, requirePermission('products:write'), async (req, res) => {
  const body = applySchema.parse(req.body || {});
  const warnings = [];
  const isUpdate = !!body.productId;
  const existing = isUpdate ? await M.Product.findById(body.productId) : null;
  if (isUpdate && !existing) throw new HttpError(404, 'This product no longer exists.');

  // ---- which parts to use ----
  const unknown = (body.include.fields || []).filter((f) => !IMPORT_FIELDS.includes(f));
  if (unknown.length) warnings.push(`These parts cannot be imported and were skipped: ${unknown.join(', ')}.`);
  const fields = body.include.fields ? IMPORT_FIELDS.filter((f) => body.include.fields.includes(f)) : IMPORT_FIELDS;
  if (!isUpdate && !fields.includes('name')) fields.unshift('name'); // a new product always needs its name
  const wantImages = body.include.images !== false;
  const wantSections = body.include.sections !== false;
  const imageJobs = wantImages ? ['logo', 'coverImage'].filter((k) => body.images[k]) : [];
  if (imageJobs.length && !hasPermission(req.permissions, 'media:write')) {
    throw new HttpError(403, 'You may not add pictures (missing permission: media:write). Untick the pictures, or ask an admin.');
  }

  // ---- product fields: validate before anything is written ----
  const p = body.product;
  const data = {};
  for (const f of fields) {
    if (f === 'category') continue;
    const v = p[f];
    if (v === undefined || v === null) continue;
    if (isUpdate && (v === '' || (Array.isArray(v) && !v.length))) continue; // never wipe existing content with an empty value
    data[f] = v;
  }
  if (fields.includes('category')) {
    const { id, label } = await resolveCategory(p.category);
    if (id) data.category = id;
    else if (label) warnings.push(`The category “${label}” does not exist yet, so ${isUpdate ? 'the category was not changed' : 'the product has no category'}. Add it under Products → Categories, then choose it in the product.`);
    else if (!isUpdate) warnings.push('No category chosen — choose one before putting the product live.');
  }
  let parsed;
  try {
    parsed = (isUpdate ? productSchema.partial() : productSchema).parse(data);
  } catch (e) {
    withPath(['product'])(e);
  }
  delete parsed.status; // creating is always hidden; updating never changes visibility
  delete parsed.featured;

  // ---- sections: validate with this project's section schemas ----
  const sections = [];
  if (wantSections) {
    const issues = [];
    body.sections.forEach((s, i) => {
      const r2 = sectionDataSchemas[s.type].safeParse(s.data);
      if (!r2.success) r2.error.issues.forEach((x) => issues.push({ ...x, path: ['sections', i, 'data', ...x.path] }));
      else sections.push({ type: s.type, name: s.name || s.type, enabled: true, data: r2.data });
    });
    if (issues.length) throw new z.ZodError(issues);
  }

  // ---- update: merge nested values with what is there, and work out the new editor draft (before writing anything) ----
  let draftDoc = null;
  let draftSections = null;
  if (isUpdate) {
    const cur = existing.toObject();
    if (parsed.cta) {
      const cta = { ...(cur.cta || {}) };
      for (const k of ['primary', 'secondary']) if (parsed.cta[k]?.label && parsed.cta[k]?.url) cta[k] = parsed.cta[k];
      parsed.cta = cta;
    }
    if (parsed.seo) {
      const seo = { ...(cur.seo || {}) };
      for (const k of ['title', 'description']) if (parsed.seo[k]) seo[k] = parsed.seo[k];
      parsed.seo = seo;
    }
    if (sections.length) {
      draftDoc = await M.BuilderDraft.findOne({ ownerType: 'Product', owner: existing._id }).lean();
      const base = draftDoc
        ? [...(draftDoc.sections || [])]
        : (await M.Section.find({ ownerType: 'Product', owner: existing._id }).sort({ order: 1, createdAt: 1 }).lean()).map((s) => ({ type: s.type, name: s.name || '', enabled: s.enabled !== false, data: s.data || {} }));
      for (const s of sections) {
        const at = base.findIndex((b) => b.type === s.type && b.name === s.name);
        if (at >= 0) base[at] = { ...s, enabled: base[at].enabled !== false };
        else base.push(s);
      }
      if (base.length > MAX_SECTIONS) throw new HttpError(400, `A page can have up to ${MAX_SECTIONS} sections. Remove some in the page editor first.`);
      draftSections = base;
    }
  }

  // ---- pictures: download and store like uploads (sharp → WebP + sizes; Vercel Blob in production) ----
  const label = existing?.name || parsed.name || 'Product';
  const stored = {};
  for (const k of imageJobs) {
    const what = k === 'logo' ? 'logo' : 'main picture';
    try {
      const file = await downloadImage(body.images[k]);
      const img = await storeImage(file);
      const media = await M.Media.create({
        ...img,
        kind: 'image',
        originalName: file.originalname.slice(0, 200),
        alt: `${label} ${what}`.slice(0, 300),
        folder: 'products',
        uploadedBy: req.user._id,
      });
      stored[k] = media.url;
    } catch (e) {
      warnings.push(`The ${what} could not be copied (${e.statusCode && e.statusCode < 500 ? e.message.replace(/\.$/, '') : 'unknown problem'}). Please add it by hand.`);
    }
  }
  if (imageJobs.length) await audit(req, 'upload', 'media', null, `${Object.keys(stored).length} picture(s) imported from ${body.url || 'a project folder'}`);

  const source = { url: body.url || '', importedAt: new Date(), method: body.source || (body.url ? 'page' : 'folder') };

  if (!isUpdate) {
    // ---- create a new hidden product ----
    const wanted = slugify(parsed.slug || parsed.name);
    const slug = await uniqueSlug(M.Product, wanted);
    const cta = parsed.cta || {};
    if (!cta.primary?.label || !cta.primary?.url) cta.primary = defaultCta(slug);
    else if (cta.primary.url === defaultCta(wanted).url) cta.primary.url = defaultCta(slug).url;
    const doc = await M.Product.create({
      ...parsed,
      slug,
      cta,
      websiteUrl: parsed.websiteUrl || body.url || '',
      ...stored,
      status: 'draft',
      source,
    });
    if (slug !== wanted) warnings.push(`The web address “${wanted}” was already used, so this product uses “${slug}”.`);
    if (sections.length) {
      const fixLinks = (s) => (s.type === 'cta' && s.data.primaryCta?.url === defaultCta(wanted).url ? { ...s, data: { ...s.data, primaryCta: { ...s.data.primaryCta, url: defaultCta(slug).url } } } : s);
      const list = sections.map((s, i) => ({ ...fixLinks(s), ownerType: 'Product', owner: doc._id, order: i }));
      await M.Section.insertMany(list);
      await M.ContentVersion.create({
        ownerType: 'Product', owner: doc._id, by: req.user.name, note: 'Imported from website',
        snapshot: { sections: list.map(({ type, name, enabled, data: d }) => ({ type, name, enabled, data: d })), fields: {}, status: 'draft' },
      });
    }
    await audit(req, 'import', 'products', doc._id, `${doc.name} from ${body.url || 'a project folder'} (${source.method}, ${sections.length} sections, hidden)`);
    return res.status(201).json({ productId: String(doc._id), slug: doc.slug, created: true, sectionsAs: 'published', warnings });
  }

  // ---- update an existing product: only the chosen fields; sections go to the editor's draft ----
  if (parsed.slug !== undefined) parsed.slug = await uniqueSlug(M.Product, parsed.slug || existing.name, existing._id);
  // The website's "Request a demo" link names the product by the website's slug: point it at this product instead.
  const fromUrl = defaultCta(slugify(p.slug || p.name || '')).url;
  const toUrl = defaultCta(parsed.slug || existing.slug).url;
  const fixBtn = (b) => (b?.url === fromUrl ? { ...b, url: toUrl } : b);
  if (parsed.cta) parsed.cta = { ...parsed.cta, primary: fixBtn(parsed.cta.primary), secondary: fixBtn(parsed.cta.secondary) };
  if (draftSections) {
    draftSections = draftSections.map((s) => (s.type === 'cta' ? { ...s, data: { ...s.data, primaryCta: fixBtn(s.data?.primaryCta), secondaryCta: fixBtn(s.data?.secondaryCta) } } : s));
  }
  existing.set({ ...parsed, ...stored });
  existing.set('source', source);
  await existing.save();

  if (draftSections) {
    await M.BuilderDraft.findOneAndUpdate(
      { ownerType: 'Product', owner: existing._id },
      { $set: { sections: draftSections, fields: draftDoc?.fields || {}, by: req.user.name } },
      { upsert: true, returnDocument: 'after' },
    );
  }
  const changed = [...Object.keys(parsed), ...Object.keys(stored)];
  await audit(req, 'import', 'products', existing._id, `${existing.name} updated from ${body.url || 'a project folder'}: ${changed.join(', ') || 'no fields'}${sections.length ? `; ${sections.length} sections to draft` : ''}`);
  res.json({ productId: String(existing._id), slug: existing.slug, created: false, sectionsAs: 'draft', warnings });
});

export default r;
