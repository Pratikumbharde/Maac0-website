// Visual website builder API: one editing flow for pages, products, solutions and categories.
//   GET    /api/admin/builder/:ownerType/:id              → { owner, sections, draft, versions }
//   PUT    /api/admin/builder/:ownerType/:id/draft        ← { sections, fields }   autosaved working copy
//   DELETE /api/admin/builder/:ownerType/:id/draft        discard the working copy
//   POST   /api/admin/builder/:ownerType/:id/publish      ← { sections, fields, status? } validates and goes live
//   GET    /api/admin/builder/:ownerType/:id/versions     published snapshots, newest first
//   POST   /api/admin/builder/:ownerType/:id/restore/:vid loads a snapshot into the draft
//   POST   /api/admin/builder/pages                       ← { title, path, status?, sections } create a page
//   POST   /api/admin/builder/pages/:id/duplicate         copy a page (as draft) with its sections
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import * as M from '../../models/index.js';
import { requirePermission } from '../../middleware/auth.js';
import { HttpError, uniqueSlug } from '../../lib/util.js';
import { audit } from '../../lib/audit.js';
import { sectionSchema, pageSchema, pagePath } from '../../validators/schemas.js';
import { OWNERS, permFor } from './sections.js';
import { SECTION_TYPES } from '../../models/catalog.js';

const r = Router();
const MAX_SECTIONS = 80;
const KEEP_VERSIONS = 30;

/** Page fields editable from the builder's "Page settings". */
const pageFieldsSchema = pageSchema.pick({ title: true, path: true, navLabel: true, summary: true, image: true, seo: true }).partial();

const draftSchema = z.object({
  sections: z
    .array(z.object({ type: z.enum(SECTION_TYPES), name: z.string().max(120).optional(), enabled: z.boolean().optional(), data: z.record(z.string(), z.any()).optional() }).passthrough())
    .max(MAX_SECTIONS),
  fields: z.record(z.string(), z.any()).optional().default({}),
});

function ownerOf(req) {
  const { ownerType, id } = req.params;
  if (!OWNERS[ownerType]) throw new HttpError(404, 'Unknown content type');
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid id');
  return { ownerType, id, Model: OWNERS[ownerType], perm: permFor(ownerType) };
}
const can = (perm, mode) => (req, res, next) => requirePermission(`${perm}:${mode}`)(req, res, next);
const withPerm = (mode) => (req, res, next) => {
  const { perm } = ownerOf(req);
  return can(perm, mode)(req, res, next);
};
export const clean = (s) => ({ type: s.type, name: s.name || '', enabled: s.enabled !== false, data: s.data || {} });

/** Validate every section; collect errors as sections.<i>.data.<field> so the editor can point at them. */
function validateSections(list, ownerType, owner) {
  const issues = [];
  const out = list.map((s, i) => {
    const res = sectionSchema.safeParse({ ownerType, owner, type: s.type, name: s.name || undefined, enabled: s.enabled !== false, order: i, data: s.data || {} });
    if (!res.success) res.error.issues.forEach((x) => issues.push({ ...x, path: ['sections', i, ...x.path] }));
    return res.success ? res.data : null;
  });
  if (issues.length) throw new z.ZodError(issues);
  return out;
}

/** Save a version of the live sections (shown in "Versions"). `extra` is stored with it (e.g. the product approval restore point). */
export async function snapshot(ownerType, owner, by, note, extra = {}) {
  const sections = await M.Section.find({ ownerType, owner }).sort({ order: 1 }).lean();
  const doc = await OWNERS[ownerType].findById(owner).lean();
  const fields = ownerType === 'Page' ? Object.fromEntries(Object.keys(pageFieldsSchema.shape).map((k) => [k, doc?.[k]])) : {};
  await M.ContentVersion.create({ ownerType, owner, by, note, snapshot: { ...extra, sections: sections.map(clean), fields, status: doc?.status } });
  const old = await M.ContentVersion.find({ ownerType, owner }).sort({ createdAt: -1 }).skip(KEEP_VERSIONS).select('_id').lean();
  if (old.length) await M.ContentVersion.deleteMany({ _id: { $in: old.map((o) => o._id) } });
}

async function assertFreePath(path, exceptId) {
  const clash = await M.Page.findOne({ path, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).select('title').lean();
  if (clash) throw new HttpError(409, `The address ${path} is already used by “${clash.title}”`);
}

// ---------- pages: create & duplicate ----------
const createPageSchema = z.object({
  title: z.string().trim().min(1).max(200),
  path: pagePath,
  status: z.enum(['draft', 'published']).optional().default('draft'),
  summary: z.string().max(1000).optional(),
  sections: draftSchema.shape.sections.optional().default([]),
});

r.post('/pages', requirePermission('pages:write'), async (req, res) => {
  const data = createPageSchema.parse(req.body);
  if (data.path === '/') throw new HttpError(400, 'The home page already exists');
  await assertFreePath(data.path);
  const lastSeg = data.path.split('/').pop();
  const page = new M.Page({ title: data.title, path: data.path, status: data.status, summary: data.summary, slug: await uniqueSlug(M.Page, lastSeg) });
  const sections = validateSections(data.sections, 'Page', String(page._id));
  await page.save();
  if (sections.length) await M.Section.insertMany(sections.map((s) => ({ ...s, owner: page._id })));
  await audit(req, 'create', 'pages', page._id, `${page.title} (${page.path})`);
  res.status(201).json(page);
});

r.post('/pages/:id/duplicate', requirePermission('pages:write'), async (req, res) => {
  const src = await M.Page.findById(req.params.id).lean();
  if (!src) throw new HttpError(404, 'Page not found');
  let path = src.path === '/' ? '/home-copy' : `${src.path}-copy`;
  for (let n = 2; await M.Page.exists({ path }); n++) path = `${src.path === '/' ? '/home' : src.path}-copy-${n}`;
  const page = await M.Page.create({
    title: `${src.title} (copy)`, path, summary: src.summary, image: src.image, seo: { ...src.seo, noindex: false }, navLabel: src.navLabel,
    status: 'draft', slug: await uniqueSlug(M.Page, path.split('/').pop()),
  });
  const secs = await M.Section.find({ ownerType: 'Page', owner: src._id }).sort({ order: 1 }).lean();
  if (secs.length) await M.Section.insertMany(secs.map((s, i) => ({ ...clean(s), ownerType: 'Page', owner: page._id, order: i })));
  await audit(req, 'duplicate', 'pages', page._id, `${src.path} → ${page.path}`);
  res.status(201).json(page);
});

// ---------- the editing flow (any owner type) ----------
r.get('/:ownerType/:id', withPerm('read'), async (req, res) => {
  const { ownerType, id, Model } = ownerOf(req);
  const owner = await Model.findById(id).lean();
  if (!owner) throw new HttpError(404, 'Not found');
  const [sections, draft, versions] = await Promise.all([
    M.Section.find({ ownerType, owner: id }).sort({ order: 1, createdAt: 1 }).lean(),
    M.BuilderDraft.findOne({ ownerType, owner: id }).lean(),
    M.ContentVersion.countDocuments({ ownerType, owner: id }),
  ]);
  res.json({ ownerType, owner, sections: sections.map(clean), draft, versions });
});

r.put('/:ownerType/:id/draft', withPerm('write'), async (req, res) => {
  const { ownerType, id, Model } = ownerOf(req);
  const data = draftSchema.parse(req.body);
  if (!(await Model.exists({ _id: id }))) throw new HttpError(404, 'Not found');
  const draft = await M.BuilderDraft.findOneAndUpdate(
    { ownerType, owner: id },
    { $set: { sections: data.sections.map(clean), fields: ownerType === 'Page' ? data.fields : {}, by: req.user.name } },
    { upsert: true, new: true },
  );
  res.json({ ok: true, savedAt: draft.updatedAt });
});

r.delete('/:ownerType/:id/draft', withPerm('write'), async (req, res) => {
  const { ownerType, id } = ownerOf(req);
  await M.BuilderDraft.deleteOne({ ownerType, owner: id });
  res.json({ ok: true });
});

r.post('/:ownerType/:id/publish', withPerm('write'), async (req, res) => {
  const { ownerType, id, Model } = ownerOf(req);
  const body = draftSchema.extend({ status: z.enum(['draft', 'published']).optional() }).parse(req.body);
  const doc = await Model.findById(id);
  if (!doc) throw new HttpError(404, 'Not found');
  const sections = validateSections(body.sections, ownerType, id);

  if (ownerType === 'Page') {
    let fields;
    try {
      fields = pageFieldsSchema.parse(body.fields || {});
    } catch (e) {
      if (e instanceof z.ZodError) throw new z.ZodError(e.issues.map((i) => ({ ...i, path: ['fields', ...i.path] })));
      throw e;
    }
    if (doc.system) delete fields.path;
    if (fields.path && fields.path !== doc.path) {
      if (fields.path === '/') throw new HttpError(400, 'Only the home page can use the address /');
      await assertFreePath(fields.path, doc._id);
    }
    doc.set(fields);
  }
  if (body.status && doc.schema.path('status')) doc.status = body.status;
  await doc.save();

  // Insert the new sections first, then remove the old ones, so a failure never leaves the page empty.
  const oldIds = (await M.Section.find({ ownerType, owner: id }).select('_id').lean()).map((s) => s._id);
  if (sections.length) await M.Section.insertMany(sections);
  if (oldIds.length) await M.Section.deleteMany({ _id: { $in: oldIds } });
  await M.BuilderDraft.deleteOne({ ownerType, owner: id });

  const label = doc.title || doc.name;
  const note = body.status === 'draft' ? 'Hidden from visitors' : 'Published';
  await snapshot(ownerType, id, req.user.name, note);
  await audit(req, 'publish', permFor(ownerType), id, `${label}: ${sections.length} sections${body.status ? ` (${body.status})` : ''}`);
  res.json({ owner: doc.toObject(), sections: (await M.Section.find({ ownerType, owner: id }).sort({ order: 1 }).lean()).map(clean) });
});

r.get('/:ownerType/:id/versions', withPerm('read'), async (req, res) => {
  const { ownerType, id } = ownerOf(req);
  const items = await M.ContentVersion.find({ ownerType, owner: id }).sort({ createdAt: -1 }).limit(KEEP_VERSIONS).lean();
  res.json({ items: items.map((v) => ({ _id: v._id, note: v.note, by: v.by, createdAt: v.createdAt, sections: v.snapshot?.sections?.length || 0 })) });
});

r.post('/:ownerType/:id/restore/:vid', withPerm('write'), async (req, res) => {
  const { ownerType, id } = ownerOf(req);
  if (!mongoose.isValidObjectId(req.params.vid)) throw new HttpError(400, 'Invalid version');
  const v = await M.ContentVersion.findOne({ _id: req.params.vid, ownerType, owner: id }).lean();
  if (!v) throw new HttpError(404, 'Version not found');
  // The page keeps its current address: restoring content must not silently move the page (and its sub-pages) back.
  const { path: _oldPath, ...fields } = v.snapshot.fields || {};
  const draft = await M.BuilderDraft.findOneAndUpdate(
    { ownerType, owner: id },
    { $set: { sections: v.snapshot.sections || [], fields, by: req.user.name } },
    { upsert: true, new: true },
  ).lean();
  await audit(req, 'restore', permFor(ownerType), id, `version ${v._id}`);
  res.json({ draft });
});

export default r;
