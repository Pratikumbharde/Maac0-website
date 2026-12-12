import { Router } from 'express';
import mongoose from 'mongoose';
import { Section, Product, Page, Solution, Category } from '../../models/index.js';
import { requirePermission } from '../../middleware/auth.js';
import { HttpError } from '../../lib/util.js';
import { audit } from '../../lib/audit.js';
import { sectionSchema, sectionUpdateSchema, sectionDataSchemas, reorderSchema } from '../../validators/schemas.js';

const r = Router();
export const OWNERS = { Product, Page, Solution, Category };

// group: content | media | catalog | module — used by the "Add section" gallery.
export const SECTION_TYPE_INFO = [
  { type: 'hero', group: 'content', label: 'Hero', description: 'Big headline, intro text, image and buttons.' },
  { type: 'richText', group: 'content', label: 'Text', description: 'Headings, paragraphs, lists and links.' },
  { type: 'textImage', group: 'media', label: 'Text & image', description: 'Text and bullet points beside a picture.' },
  { type: 'image', group: 'media', label: 'Image', description: 'A single picture with an optional caption.' },
  { type: 'banner', group: 'media', label: 'Image banner', description: 'Full-width background image with text and buttons.' },
  { type: 'gallery', group: 'media', label: 'Image gallery', description: 'A grid of pictures that open in a lightbox.' },
  { type: 'cards', group: 'media', label: 'Cards', description: 'Cards with an image or icon, title, text and link.' },
  { type: 'logos', group: 'media', label: 'Logo strip', description: 'A row of logos (partners, certifications).' },
  { type: 'video', group: 'media', label: 'Video', description: 'YouTube, Vimeo, Loom or uploaded video.' },
  { type: 'featuresGrid', group: 'content', label: 'Features', description: 'Key capabilities with icons.' },
  { type: 'benefits', group: 'content', label: 'Benefits', description: 'Business outcomes as a numbered list.' },
  { type: 'workflow', group: 'content', label: 'Step by step', description: 'A numbered process.' },
  { type: 'stats', group: 'content', label: 'Key figures', description: 'Large numbers with labels (verified only).' },
  { type: 'table', group: 'content', label: 'Table', description: 'Rows and columns of information.' },
  { type: 'specs', group: 'content', label: 'Specifications', description: 'Label and value list.' },
  { type: 'quote', group: 'content', label: 'Quote', description: 'A highlighted quotation with its author.' },
  { type: 'faq', group: 'content', label: 'Questions & answers', description: 'Questions that open to show answers.' },
  { type: 'cta', group: 'content', label: 'Call to action', description: 'A banner inviting visitors to act.' },
  { type: 'leadForm', group: 'content', label: 'Enquiry form', description: 'A contact form; enquiries go to Leads.' },
  { type: 'spacer', group: 'content', label: 'Spacer / divider', description: 'Extra space or a line between sections.' },
  { type: 'productGrid', group: 'catalog', label: 'Products', description: 'Featured, all, by category or hand-picked products.' },
  { type: 'productMarquee', group: 'catalog', label: 'Product marquee', description: 'A scrolling strip of product logos.' },
  { type: 'categoryGrid', group: 'catalog', label: 'Categories', description: 'All product categories with counts.' },
  { type: 'solutionGrid', group: 'catalog', label: 'Industry solutions', description: 'Published industry solutions.' },
  { type: 'demoGrid', group: 'catalog', label: 'Demos', description: 'Latest published demos.' },
  { type: 'integrationGrid', group: 'catalog', label: 'Integrations', description: 'Published integrations.' },
  { type: 'testimonialGrid', group: 'catalog', label: 'Testimonials', description: 'Approved testimonials only.' },
  { type: 'caseStudyGrid', group: 'catalog', label: 'Case studies', description: 'Verified case studies only.' },
  { type: 'resourceGrid', group: 'catalog', label: 'Latest resources', description: 'Newest articles and guides.' },
  { type: 'ecosystem', group: 'catalog', label: 'Ecosystem band', description: 'Dark band showing categories and product count.' },
  { type: 'showcase', group: 'catalog', label: 'Product showcase', description: 'A flagship product with its screenshot.' },
  { type: 'interactiveDemo', group: 'catalog', label: 'Interactive demo', description: 'Embed a guided walkthrough.' },
  { type: 'integrations', group: 'catalog', label: "This product's integrations", description: 'On product pages: its integrations.' },
  { type: 'pricing', group: 'catalog', label: "This product's pricing", description: 'On product pages: its pricing plans.' },
  { type: 'testimonials', group: 'catalog', label: "This product's testimonials", description: 'On product pages: its testimonials.' },
  { type: 'module', group: 'module', label: 'Directory / app module', description: 'Product finder, demo center, pricing table, contact form…' },
];
export const MODULE_INFO = [
  { module: 'productDirectory', label: 'Product directory with search and filters' },
  { module: 'demoCenter', label: 'Demo center with filters' },
  { module: 'solutionList', label: 'Industry solutions list' },
  { module: 'integrationDirectory', label: 'Integration directory with filters' },
  { module: 'pricingTable', label: 'Pricing plans by product' },
  { module: 'resourceLibrary', label: 'Resource library with filters' },
  { module: 'caseStudyList', label: 'Case study list' },
  { module: 'contactForm', label: 'Contact form with enquiry types' },
];

// Section edits are product/page/solution content edits.
export const permFor = (ownerType) => ({ Product: 'products', Page: 'pages', Solution: 'solutions', Category: 'categories' })[ownerType];
const canEdit = (req, ownerType) => requirePermission(`${permFor(ownerType)}:write`)(req, null, () => {});

r.get('/types', requirePermission('sections:read'), (req, res) => res.json({ types: SECTION_TYPE_INFO, modules: MODULE_INFO }));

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
