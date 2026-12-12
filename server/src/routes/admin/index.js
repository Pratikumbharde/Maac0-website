import { Router } from 'express';
import { requireAuth, csrfGuard, requirePermission } from '../../middleware/auth.js';
import { adminApiLimiter } from '../../middleware/rateLimits.js';
import { crudRouter } from '../../lib/crud.js';
import { audit } from '../../lib/audit.js';
import { HttpError, uniqueSlug } from '../../lib/util.js';
import * as M from '../../models/index.js';
import * as V from '../../validators/schemas.js';
import sections from './sections.js';
import builder from './builder.js';
import media from './media.js';
import leads from './leads.js';
import users from './users.js';
import system from './system.js';
import importRoutes from './import.js';
import portal, { productOwnerScope } from './portal.js';
import projects from './projects.js';

const r = Router();
r.use(adminApiLimiter, requireAuth, csrfGuard);
// Product owners may only use the product portal (and upload pictures for it): checked before every other route.
r.use(productOwnerScope);
r.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Products: duplicate (copies sections too, as a draft)
r.post('/products/:id/duplicate', requirePermission('products:write'), async (req, res) => {
  const src = await M.Product.findById(req.params.id).lean();
  if (!src) throw new HttpError(404, 'Not found');
  const { _id, createdAt, updatedAt, publishedAt, __v, ...rest } = src; // eslint-disable-line no-unused-vars
  const copy = await M.Product.create({
    ...rest,
    name: `${src.name} (copy)`,
    slug: await uniqueSlug(M.Product, `${src.slug}-copy`),
    status: 'draft',
    featured: false,
  });
  const secs = await M.Section.find({ ownerType: 'Product', owner: src._id }).lean();
  if (secs.length) {
    await M.Section.insertMany(
      secs.map(({ _id: _s, createdAt: _c, updatedAt: _u, ...s }) => ({ ...s, owner: copy._id })), // eslint-disable-line no-unused-vars
    );
  }
  await audit(req, 'duplicate', 'products', copy._id, `${src.name} → ${copy.name}`);
  res.status(201).json(copy);
});

// Products: own look (theme builder → "Theme for: <product>"). Stores only the overrides of the website theme;
// `{ theme: null }` or an empty object clears them so the page follows the website theme again.
r.put('/products/:id/theme', requirePermission('products:write'), async (req, res) => {
  const parsed = V.productThemeSchema.parse(req.body?.theme ?? null) || {};
  const theme = {};
  for (const mode of ['light', 'dark']) if (parsed[mode] && Object.keys(parsed[mode]).length) theme[mode] = parsed[mode];
  for (const k of ['fontFamily', 'headingFont', 'fontSize', 'headingWeight', 'radius', 'buttonRadius', 'shadow']) {
    if (parsed[k] === undefined || (k === 'fontFamily' && !parsed[k])) continue;
    theme[k] = parsed[k];
  }
  const doc = await M.Product.findById(req.params.id);
  if (!doc) throw new HttpError(404, 'Not found');
  const has = Object.keys(theme).length > 0;
  doc.set('theme', has ? theme : undefined);
  doc.markModified('theme');
  await doc.save();
  await audit(req, 'update', 'products', doc._id, `${doc.name} (look: ${has ? 'own theme' : 'website theme'})`);
  res.json({ _id: doc._id, name: doc.name, slug: doc.slug, status: doc.status, theme: has ? theme : null });
});

const deleteSections = (ownerType) => (doc) =>
  Promise.all([
    M.Section.deleteMany({ ownerType, owner: doc._id }),
    M.BuilderDraft.deleteMany({ ownerType, owner: doc._id }),
    M.ContentVersion.deleteMany({ ownerType, owner: doc._id }),
  ]);

r.use('/products', crudRouter(M.Product, {
  resource: 'products', schema: V.productSchema,
  searchFields: ['name', 'tagline', 'slug', 'tags'],
  filterFields: ['status', 'maturity', 'featured', 'category'],
  populate: { path: 'category', select: 'name slug' },
  onDelete: deleteSections('Product'),
}));
r.use('/categories', crudRouter(M.Category, {
  resource: 'categories', schema: V.categorySchema,
  onDelete: async (doc) => {
    const n = await M.Product.countDocuments({ category: doc._id });
    if (n) throw new HttpError(409, `Category is used by ${n} product(s). Reassign them first.`);
    await deleteSections('Category')(doc);
  },
}));
r.use('/demos', crudRouter(M.Demo, {
  resource: 'demos', schema: V.demoSchema, slugFrom: 'title',
  searchFields: ['title', 'summary', 'slug'], filterFields: ['status', 'type', 'product'],
  defaultSort: { order: 1, updatedAt: -1 }, sortFields: ['createdAt', 'updatedAt', 'order', 'title'],
  populate: { path: 'product', select: 'name slug' },
}));
r.use('/solutions', crudRouter(M.Solution, {
  resource: 'solutions', schema: V.solutionSchema, searchFields: ['name', 'summary', 'slug'], filterFields: ['status'],
  onDelete: deleteSections('Solution'),
}));
r.use('/integrations', crudRouter(M.Integration, {
  resource: 'integrations', schema: V.integrationSchema,
  searchFields: ['name', 'summary', 'category'], filterFields: ['status', 'kind', 'availability'],
}));
r.use('/pricing', crudRouter(M.PricingPlan, {
  resource: 'pricing', schema: V.pricingPlanSchema, filterFields: ['product', 'status'],
  populate: { path: 'product', select: 'name slug' },
}));
r.use('/testimonials', crudRouter(M.Testimonial, {
  resource: 'testimonials', schema: V.testimonialSchema, slugFrom: 'author',
  searchFields: ['author', 'company', 'quote'], filterFields: ['approved', 'product'],
  sortFields: ['createdAt', 'updatedAt', 'order', 'author'],
  populate: { path: 'product', select: 'name slug' },
}));
r.use('/case-studies', crudRouter(M.CaseStudy, {
  resource: 'caseStudies', schema: V.caseStudySchema, slugFrom: 'title',
  searchFields: ['title', 'customer', 'summary'], filterFields: ['status', 'verified'],
  sortFields: ['createdAt', 'updatedAt', 'order', 'title'],
}));
r.use('/blog', crudRouter(M.BlogPost, {
  resource: 'blog', schema: V.blogPostSchema, slugFrom: 'title',
  searchFields: ['title', 'excerpt', 'slug'], filterFields: ['status', 'type'],
  defaultSort: { updatedAt: -1 }, sortFields: ['createdAt', 'updatedAt', 'publishedAt', 'title'],
}));
r.use('/builder', builder);
r.use('/pages', crudRouter(M.Page, {
  resource: 'pages', schema: V.pageSchema, slugFrom: 'title',
  searchFields: ['title', 'slug', 'path'], filterFields: ['status', 'parent'],
  defaultSort: { path: 1 }, sortFields: ['createdAt', 'updatedAt', 'order', 'title', 'path'],
  onDelete: async (doc) => {
    if (doc.system) throw new HttpError(409, 'Built-in pages cannot be deleted. Hide them by setting them to draft instead.');
    const kids = await M.Page.countDocuments({ parent: doc.path });
    if (kids) throw new HttpError(409, `${kids} page(s) sit beneath this page. Move or delete them first.`);
    await deleteSections('Page')(doc);
  },
}));

r.use('/import', importRoutes);
r.use('/', portal);
r.use('/', projects);
r.use('/sections', sections);
r.use('/media', media);
r.use('/leads', leads);
r.use('/', users);
r.use('/', system);

export default r;
