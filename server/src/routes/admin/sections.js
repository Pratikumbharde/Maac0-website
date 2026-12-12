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
// Labels and descriptions are shown to non-technical editors: keep them plain and short.
export const SECTION_TYPE_INFO = [
  { type: 'hero', group: 'content', label: 'Top banner', description: 'The big opening of a page: title, short text, picture and buttons.' },
  { type: 'richText', group: 'content', label: 'Text', description: 'Paragraphs with titles, bold text, lists and links.' },
  { type: 'textImage', group: 'media', label: 'Text with picture', description: 'Text and a short list next to a picture.' },
  { type: 'image', group: 'media', label: 'Picture', description: 'One picture, with a caption if you like.' },
  { type: 'banner', group: 'media', label: 'Picture banner', description: 'A wide background picture with text and buttons on top.' },
  { type: 'gallery', group: 'media', label: 'Picture gallery', description: 'Several pictures that open larger when clicked.' },
  { type: 'cards', group: 'media', label: 'Cards', description: 'Boxes with a picture or icon, a title, text and a link.' },
  { type: 'logos', group: 'media', label: 'Logo row', description: 'A row of logos, for example partners or awards.' },
  { type: 'video', group: 'media', label: 'Video', description: 'A YouTube, Vimeo or Loom video, or your own video file.' },
  { type: 'featuresGrid', group: 'content', label: 'Feature cards', description: 'What the product can do, as cards with icons.' },
  { type: 'benefits', group: 'content', label: 'Benefits', description: 'What customers gain, as a numbered list.' },
  { type: 'workflow', group: 'content', label: 'Steps', description: 'Explain how it works in numbered steps.' },
  { type: 'stats', group: 'content', label: 'Numbers', description: 'Big numbers with a short label. Only use real numbers.' },
  { type: 'table', group: 'content', label: 'Table', description: 'Information in rows and columns.' },
  { type: 'specs', group: 'content', label: 'Details list', description: 'Technical or security details as name and value pairs.' },
  { type: 'quote', group: 'content', label: 'Quote', description: 'One highlighted quote with the name of the person.' },
  { type: 'faq', group: 'content', label: 'Questions & answers', description: 'Questions that open to show the answer when clicked.' },
  { type: 'cta', group: 'content', label: 'Call to action banner', description: 'A closing banner that asks visitors to act, e.g. book a demo.' },
  { type: 'leadForm', group: 'content', label: 'Contact form', description: 'A form visitors fill in. Messages arrive under Leads.' },
  { type: 'spacer', group: 'content', label: 'Space or line', description: 'Extra space or a thin line between sections.' },
  { type: 'productGrid', group: 'catalog', label: 'Product list', description: 'Home page products, all products, one category or products you pick.' },
  { type: 'productMarquee', group: 'catalog', label: 'Moving logo strip', description: 'The logos of your products, scrolling across the page.' },
  { type: 'categoryGrid', group: 'catalog', label: 'Category list', description: 'All product categories and how many products each has.' },
  { type: 'solutionGrid', group: 'catalog', label: 'Industry list', description: 'Your live industry pages.' },
  { type: 'demoGrid', group: 'catalog', label: 'Demo list', description: 'Your newest live demos.' },
  { type: 'integrationGrid', group: 'catalog', label: 'Integration list', description: 'The tools your products connect to.' },
  { type: 'testimonialGrid', group: 'catalog', label: 'Customer quotes', description: 'Approved customer quotes only.' },
  { type: 'caseStudyGrid', group: 'catalog', label: 'Customer stories', description: 'Customer stories that were checked with the customer.' },
  { type: 'resourceGrid', group: 'catalog', label: 'Latest articles', description: 'Your newest articles and guides.' },
  { type: 'ecosystem', group: 'catalog', label: 'Overview band', description: 'A dark band showing your categories and how many products you have.' },
  { type: 'showcase', group: 'catalog', label: 'Product spotlight', description: 'One product you choose, with its screenshot.' },
  { type: 'interactiveDemo', group: 'catalog', label: 'Demo tour', description: 'A step-by-step demo tour from your Demos.' },
  { type: 'integrations', group: 'catalog', label: "This product's integrations", description: 'Product pages only: the tools this product connects to.' },
  { type: 'pricing', group: 'catalog', label: "This product's prices", description: 'Product pages only: its price plans.' },
  { type: 'testimonials', group: 'catalog', label: "This product's customer quotes", description: 'Product pages only: its approved quotes.' },
  { type: 'module', group: 'module', label: 'Ready-made list or form', description: 'Product finder, demo list, price table, contact form and more.' },
];
export const MODULE_INFO = [
  { module: 'productDirectory', label: 'Product finder with search and filters' },
  { module: 'demoCenter', label: 'All demos, with filters' },
  { module: 'solutionList', label: 'List of industries' },
  { module: 'integrationDirectory', label: 'All integrations, with filters' },
  { module: 'pricingTable', label: 'Price plans for each product' },
  { module: 'resourceLibrary', label: 'All articles, with filters' },
  { module: 'caseStudyList', label: 'List of customer stories' },
  { module: 'contactForm', label: 'Contact form with a choice of topics' },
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
