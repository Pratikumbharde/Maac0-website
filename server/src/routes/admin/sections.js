import { Router } from 'express';
import mongoose from 'mongoose';
import { Section, Product, Page, Solution } from '../../models/index.js';
import { requirePermission } from '../../middleware/auth.js';
import { HttpError } from '../../lib/util.js';
import { audit } from '../../lib/audit.js';
import { sectionSchema, sectionUpdateSchema, sectionDataSchemas, reorderSchema } from '../../validators/schemas.js';

const r = Router();
const OWNERS = { Product, Page, Solution };

export const SECTION_TYPE_INFO = [
  { type: 'hero', label: 'Hero', description: 'Headline, intro, image and call-to-action buttons.' },
  { type: 'richText', label: 'Rich text', description: 'Long-form text with headings, lists and links (Markdown).' },
  { type: 'textImage', label: 'Text & image', description: 'Copy with bullet points beside a screenshot.' },
  { type: 'featuresGrid', label: 'Features grid', description: 'Key capabilities as a grid of cards.' },
  { type: 'gallery', label: 'Screenshot gallery', description: 'Real product screenshots with captions and lightbox.' },
  { type: 'video', label: 'Video', description: 'YouTube, Vimeo, Loom or hosted video with transcript.' },
  { type: 'interactiveDemo', label: 'Interactive demo', description: 'Link a guided walkthrough or sandbox demo.' },
  { type: 'stats', label: 'Statistics', description: 'Verified figures only — each with a source.' },
  { type: 'benefits', label: 'Benefits', description: 'Business outcomes and use cases.' },
  { type: 'workflow', label: 'Workflow / how it works', description: 'Numbered steps explaining the process.' },
  { type: 'specs', label: 'Technical & security specs', description: 'Label/value list of specifications.' },
  { type: 'integrations', label: 'Integrations', description: "Shows the product's linked integrations." },
  { type: 'pricing', label: 'Pricing', description: "Shows the product's published pricing plans." },
  { type: 'testimonials', label: 'Testimonials', description: 'Shows approved testimonials for the product.' },
  { type: 'faq', label: 'FAQs', description: 'Questions and answers (adds FAQ structured data).' },
  { type: 'cta', label: 'Call to action', description: 'Closing banner with buttons.' },
];

// Section edits are product/page/solution content edits.
const permFor = (ownerType) => ({ Product: 'products', Page: 'pages', Solution: 'solutions' })[ownerType];
const canEdit = (req, ownerType) => requirePermission(`${permFor(ownerType)}:write`)(req, null, () => {});

r.get('/types', requirePermission('sections:read'), (req, res) => res.json({ types: SECTION_TYPE_INFO }));

r.get('/', requirePermission('sections:read'), async (req, res) => {
  const { ownerType, owner } = req.query;
  if (!OWNERS[ownerType] || !mongoose.isValidObjectId(owner)) throw new HttpError(400, 'ownerType and owner are required');
  const items = await Section.find({ ownerType, owner }).sort({ order: 1, createdAt: 1 }).lean();
  res.json({ items });
});

r.post('/', requirePermission('sections:write'), async (req, res) => {
  const data = sectionSchema.parse(req.body);
  canEdit(req, data.ownerType);
  if (!(await OWNERS[data.ownerType].exists({ _id: data.owner }))) throw new HttpError(404, 'Owner not found');
  if (data.order === undefined) {
    const last = await Section.findOne({ ownerType: data.ownerType, owner: data.owner }).sort({ order: -1 });
    data.order = last ? last.order + 1 : 0;
  }
  const doc = await Section.create(data);
  await audit(req, 'create', 'sections', doc._id, `${data.type} on ${data.ownerType} ${data.owner}`);
  res.status(201).json(doc);
});

r.post('/reorder', requirePermission('sections:write'), async (req, res) => {
  const { ids } = reorderSchema.parse(req.body);
  const secs = await Section.find({ _id: { $in: ids } }, 'ownerType owner');
  if (secs.length !== ids.length) throw new HttpError(400, 'Unknown section id');
  const owners = new Set(secs.map((s) => `${s.ownerType}:${s.owner}`));
  if (owners.size > 1) throw new HttpError(400, 'Sections must belong to the same owner');
  canEdit(req, secs[0]?.ownerType || 'Product');
  await Section.bulkWrite(ids.map((id, i) => ({ updateOne: { filter: { _id: id }, update: { $set: { order: i } } } })));
  await audit(req, 'reorder', 'sections', null, [...owners][0]);
  res.json({ ok: true });
});

r.put('/:id', requirePermission('sections:write'), async (req, res) => {
  const patch = sectionUpdateSchema.parse(req.body);
  const doc = await Section.findById(req.params.id);
  if (!doc) throw new HttpError(404, 'Not found');
  canEdit(req, doc.ownerType);
  if (patch.data) doc.data = sectionDataSchemas[doc.type].parse(patch.data);
  if (patch.name !== undefined) doc.name = patch.name;
  if (patch.enabled !== undefined) doc.enabled = patch.enabled;
  doc.markModified('data');
  await doc.save();
  await audit(req, 'update', 'sections', doc._id, `${doc.type}${patch.enabled !== undefined ? ` enabled=${patch.enabled}` : ''}`);
  res.json(doc);
});

r.post('/:id/duplicate', requirePermission('sections:write'), async (req, res) => {
  const src = await Section.findById(req.params.id).lean();
  if (!src) throw new HttpError(404, 'Not found');
  canEdit(req, src.ownerType);
  await Section.updateMany({ ownerType: src.ownerType, owner: src.owner, order: { $gt: src.order } }, { $inc: { order: 1 } });
  const { _id, createdAt, updatedAt, ...rest } = src; // eslint-disable-line no-unused-vars
  const doc = await Section.create({ ...rest, name: rest.name ? `${rest.name} (copy)` : undefined, order: src.order + 1 });
  await audit(req, 'duplicate', 'sections', doc._id, src.type);
  res.status(201).json(doc);
});

r.delete('/:id', requirePermission('sections:write'), async (req, res) => {
  const doc = await Section.findById(req.params.id);
  if (!doc) throw new HttpError(404, 'Not found');
  canEdit(req, doc.ownerType);
  await doc.deleteOne();
  await audit(req, 'delete', 'sections', doc._id, doc.type);
  res.json({ ok: true });
});

export default r;
