import { Router } from 'express';
import mongoose from 'mongoose';
import * as M from '../models/index.js';
import { HttpError, escapeRegex } from '../lib/util.js';
import { parseListQuery } from '../lib/crud.js';
import { hasPermission } from '../lib/permissions.js';
import { getSettings, getNavigation, publicSettings } from '../lib/site.js';
import { leadPublicSchema } from '../validators/schemas.js';
import { leadLimiter, trackLimiter, publicApiLimiter } from '../middleware/rateLimits.js';
import { sendLeadNotification } from '../lib/mailer.js';
import env from '../config/env.js';

const r = Router();
r.use(publicApiLimiter);

const PUBLISHED = { status: 'published' };
const LISTED_PRODUCT = { status: 'published', maturity: { $ne: 'internal' } };
const CARD = 'name slug tagline logo coverImage category maturity featured tags demoUrl websiteUrl';
const catPop = { path: 'category', select: 'name slug icon' };
const rx = (q) => new RegExp(escapeRegex(String(q).slice(0, 100)), 'i');

/** Short client cache for public GETs; previews are never cached. */
r.use((req, res, next) => {
  if (req.method === 'GET') res.set('Cache-Control', req.query.preview ? 'no-store' : 'no-cache' /* always revalidate (ETag → 304) so admin edits show immediately */);
  next();
});

const canPreview = (req, resource) => req.query.preview && req.user && hasPermission(req.permissions, `${resource}:read`);

/** Mark which products have at least one published demo. */
async function withDemoFlags(products) {
  if (!products.length) return products;
  const demos = await M.Demo.find({ ...PUBLISHED, product: { $in: products.map((p) => p._id) } }).select('slug product').lean();
  const map = {};
  for (const d of demos) map[String(d.product)] ??= d.slug;
  return products.map((p) => ({ ...p, demoSlug: map[String(p._id)] || null }));
}

// ---------- layout bootstrap ----------
r.get('/bootstrap', async (req, res) => {
  const [settings, navigation, categories, counts, megaProducts, solutions] = await Promise.all([
    getSettings(),
    getNavigation(),
    M.Category.find().sort({ order: 1, name: 1 }).select('name slug icon description').lean(),
    M.Product.aggregate([{ $match: LISTED_PRODUCT }, { $group: { _id: '$category', n: { $sum: 1 } } }]),
    M.Product.find(LISTED_PRODUCT).sort({ featured: -1, order: 1, name: 1 }).select('name slug tagline logo category maturity').populate(catPop).lean(),
    M.Solution.find(PUBLISHED).sort({ order: 1, name: 1 }).select('name slug icon summary').lean(),
  ]);
  const byCat = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  res.json({
    settings: publicSettings(settings),
    navigation,
    categories: categories.map((c) => ({ ...c, productCount: byCat[String(c._id)] || 0 })).filter((c) => c.productCount > 0),
    megaProducts,
    solutions,
  });
});

// ---------- home ----------
r.get('/home', async (req, res) => {
  const [featured, categories, solutions, demos, integrations, testimonials, caseStudies, resources, productCount] = await Promise.all([
    M.Product.find({ ...LISTED_PRODUCT, featured: true }).sort({ order: 1, name: 1 }).limit(12).select(CARD).populate(catPop).lean(),
    M.Category.find().sort({ order: 1, name: 1 }).select('name slug icon description').lean(),
    M.Solution.find(PUBLISHED).sort({ order: 1 }).limit(8).select('name slug icon summary').lean(),
    M.Demo.find(PUBLISHED).sort({ featured: -1, order: 1 }).limit(6).select('title slug type summary poster duration product steps.image').populate({ path: 'product', select: 'name slug logo' }).lean(),
    M.Integration.find(PUBLISHED).sort({ order: 1, name: 1 }).limit(12).select('name slug logo summary kind availability category').lean(),
    M.Testimonial.find({ approved: true }).sort({ order: 1 }).limit(6).populate({ path: 'product', select: 'name slug' }).lean(),
    M.CaseStudy.find({ ...PUBLISHED, verified: true }).sort({ order: 1 }).limit(3).select('title slug customer summary coverImage').lean(),
    M.BlogPost.find(PUBLISHED).sort({ publishedAt: -1 }).limit(3).select('title slug type excerpt coverImage publishedAt').lean(),
    M.Product.countDocuments(LISTED_PRODUCT),
  ]);
  const counts = await M.Product.aggregate([{ $match: LISTED_PRODUCT }, { $group: { _id: '$category', n: { $sum: 1 } } }]);
  const byCat = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  res.json({
    featuredProducts: await withDemoFlags(featured),
    categories: categories.map((c) => ({ ...c, productCount: byCat[String(c._id)] || 0 })).filter((c) => c.productCount),
    solutions,
    demos: demos.map((d) => ({ ...d, poster: d.poster || d.steps?.[0]?.image || '', steps: undefined })),
    integrations,
    testimonials,
    caseStudies,
    resources,
    productCount,
  });
});

// ---------- products ----------
r.get('/products', async (req, res) => {
  const { page, limit, skip } = parseListQuery(req.query, { defaultLimit: 24, maxLimit: 100 });
  const filter = { ...LISTED_PRODUCT };
  const [cat, ind] = await Promise.all([
    req.query.category ? M.Category.findOne({ slug: String(req.query.category) }).select('_id').lean() : null,
    req.query.industry ? M.Solution.findOne({ slug: String(req.query.industry), ...PUBLISHED }).select('_id').lean() : null,
  ]);
  if (req.query.category) filter.category = cat?._id || new mongoose.Types.ObjectId();
  if (req.query.industry) filter.industries = ind?._id || new mongoose.Types.ObjectId();
  if (['live', 'beta', 'coming_soon'].includes(req.query.maturity)) filter.maturity = req.query.maturity;
  if (req.query.featured === 'true') filter.featured = true;
  // Website builder product grids: hand-picked products or a category chosen by id.
  if (req.query.ids) filter._id = { $in: String(req.query.ids).split(',').filter((x) => mongoose.isValidObjectId(x)).slice(0, 48) };
  if (req.query.categoryId && mongoose.isValidObjectId(String(req.query.categoryId))) filter.category = String(req.query.categoryId);
  if (req.query.q) {
    const q = rx(req.query.q);
    filter.$or = [{ name: q }, { tagline: q }, { tags: q }, { description: q }];
  }
  const sort = { name: { name: 1 }, newest: { publishedAt: -1, createdAt: -1 } }[req.query.sort] || { featured: -1, order: 1, name: 1 };
  const [items, total, categories, industries] = await Promise.all([
    M.Product.find(filter).sort(sort).skip(skip).limit(limit).select(CARD).populate(catPop).lean(),
    M.Product.countDocuments(filter),
    M.Category.find().sort({ order: 1, name: 1 }).select('name slug').lean(),
    M.Solution.find(PUBLISHED).sort({ order: 1, name: 1 }).select('name slug').lean(),
  ]);
  res.json({ items: await withDemoFlags(items), total, page, pages: Math.ceil(total / limit) || 1, limit, facets: { categories, industries } });
});

async function loadSections(ownerType, owner, ctx = {}) {
  const sections = await M.Section.find({ ownerType, owner, enabled: true }).sort({ order: 1 }).lean();
  for (const s of sections) {
    if (s.type === 'interactiveDemo' && s.data?.demo) {
      s.data.demoDoc = await M.Demo.findOne({ _id: s.data.demo, ...(ctx.preview ? {} : PUBLISHED) })
        .select('title slug type summary poster duration steps.image')
        .lean();
      if (s.data.demoDoc) s.data.demoDoc.poster ||= s.data.demoDoc.steps?.[0]?.image || '';
    }
  }
  return sections;
}

r.get('/products/:slug', async (req, res) => {
  const preview = canPreview(req, 'products');
  const product = await M.Product.findOne({ slug: req.params.slug, ...(preview ? {} : LISTED_PRODUCT) })
    .populate(catPop)
    .populate({ path: 'industries', match: PUBLISHED, select: 'name slug icon' })
    .populate({ path: 'integrations', match: PUBLISHED, select: 'name slug logo summary kind availability dataFlow' })
    .lean();
  if (!product) throw new HttpError(404, 'Product not found');
  const relatedIds = product.relatedProducts || [];
  const [sections, plans, demos, testimonials, relatedPicked, sameCat] = await Promise.all([
    loadSections('Product', product._id, { preview }),
    M.PricingPlan.find({ product: product._id, status: 'published' }).sort({ order: 1 }).lean(),
    M.Demo.find({ product: product._id, ...PUBLISHED }).sort({ featured: -1, order: 1 }).select('title slug type summary poster duration steps.image').lean(),
    M.Testimonial.find({ product: product._id, approved: true }).sort({ order: 1 }).lean(),
    M.Product.find({ _id: { $in: relatedIds }, ...LISTED_PRODUCT }).select(CARD).populate(catPop).lean(),
    product.category
      ? M.Product.find({ ...LISTED_PRODUCT, category: product.category._id, _id: { $ne: product._id } }).limit(4).select(CARD).populate(catPop).lean()
      : [],
  ]);
  const seen = new Set(relatedPicked.map((p) => String(p._id)));
  const related = [...relatedPicked, ...sameCat.filter((p) => !seen.has(String(p._id)))].slice(0, 4);
  delete product.relatedProducts;
  res.json({
    product,
    sections,
    plans,
    demos: demos.map((d) => ({ ...d, poster: d.poster || d.steps?.[0]?.image || '', steps: undefined })),
    testimonials,
    related,
  });
});

// ---------- categories ----------
r.get('/categories/:slug', async (req, res) => {
  const category = await M.Category.findOne({ slug: req.params.slug }).lean();
  if (!category) throw new HttpError(404, 'Category not found');
  const products = await M.Product.find({ ...LISTED_PRODUCT, category: category._id }).sort({ featured: -1, order: 1, name: 1 }).select(CARD).populate(catPop).lean();
  res.json({ category, products: await withDemoFlags(products), sections: await loadSections('Category', category._id) });
});

// ---------- solutions ----------
r.get('/solutions', async (req, res) => {
  const items = await M.Solution.find(PUBLISHED).sort({ order: 1, name: 1 }).select('name slug icon summary products').lean();
  res.json({ items: items.map((s) => ({ ...s, productCount: s.products?.length || 0, products: undefined })) });
});

r.get('/solutions/:slug', async (req, res) => {
  const preview = canPreview(req, 'solutions');
  const solution = await M.Solution.findOne({ slug: req.params.slug, ...(preview ? {} : PUBLISHED) })
    .populate({ path: 'products', match: LISTED_PRODUCT, select: CARD, populate: catPop })
    .lean();
  if (!solution) throw new HttpError(404, 'Solution not found');
  const productIds = (solution.products || []).map((p) => p._id);
  const [sections, caseStudies, demos] = await Promise.all([
    loadSections('Solution', solution._id, { preview }),
    M.CaseStudy.find({ ...PUBLISHED, verified: true, industry: solution._id }).select('title slug customer summary coverImage').lean(),
    M.Demo.find({ ...PUBLISHED, product: { $in: productIds } }).limit(4).select('title slug type summary poster product steps.image').populate({ path: 'product', select: 'name slug' }).lean(),
  ]);
  solution.products = await withDemoFlags(solution.products || []);
  res.json({ solution, sections, caseStudies, demos: demos.map((d) => ({ ...d, poster: d.poster || d.steps?.[0]?.image || '', steps: undefined })) });
});

// ---------- demos ----------
r.get('/demos', async (req, res) => {
  const filter = { ...PUBLISHED };
  if (['video', 'walkthrough', 'sandbox'].includes(req.query.type)) filter.type = req.query.type;
  const productFilter = { ...LISTED_PRODUCT };
  if (req.query.product) productFilter.slug = String(req.query.product);
  if (req.query.category) {
    const cat = await M.Category.findOne({ slug: String(req.query.category) }).select('_id').lean();
    productFilter.category = cat?._id || new mongoose.Types.ObjectId();
  }
  const products = await M.Product.find(LISTED_PRODUCT).select('name slug logo category').populate(catPop).sort({ name: 1 }).lean();
  const matching = req.query.product || req.query.category ? await M.Product.find(productFilter).select('_id').lean() : null;
  if (matching) filter.product = { $in: matching.map((p) => p._id) };
  const items = await M.Demo.find(filter)
    .sort({ featured: -1, order: 1, title: 1 })
    .select('title slug type summary poster duration featured product steps.image')
    .populate({ path: 'product', select: 'name slug logo category', populate: catPop })
    .lean();
  const withDemo = new Set((await M.Demo.distinct('product', PUBLISHED)).map(String));
  const prods = products.filter((p) => withDemo.has(String(p._id)));
  const categories = [...new Map(prods.filter((p) => p.category).map((p) => [p.category.slug, p.category])).values()];
  res.json({
    items: items.map((d) => ({ ...d, poster: d.poster || d.steps?.[0]?.image || '', steps: undefined })),
    products: prods.map(({ name, slug, logo }) => ({ name, slug, logo })),
    categories,
  });
});

r.get('/demos/:slug', async (req, res) => {
  const preview = canPreview(req, 'demos');
  const demo = await M.Demo.findOne({ slug: req.params.slug, ...(preview ? {} : PUBLISHED) }).lean();
  if (!demo) throw new HttpError(404, 'Demo not found');
  const product = demo.product ? await M.Product.findOne({ _id: demo.product, ...LISTED_PRODUCT }).select(CARD).populate(catPop).lean() : null;
  const related = await M.Demo.find({ ...PUBLISHED, _id: { $ne: demo._id }, ...(demo.product ? { product: demo.product } : {}) })
    .limit(3)
    .select('title slug type summary poster steps.image')
    .lean();
  res.json({ demo, product, related: related.map((d) => ({ ...d, poster: d.poster || d.steps?.[0]?.image || '', steps: undefined })) });
});

// ---------- integrations ----------
r.get('/integrations', async (req, res) => {
  const filter = { ...PUBLISHED };
  if (req.query.category) filter.category = String(req.query.category);
  if (['native', 'partner', 'api', 'planned'].includes(req.query.kind)) filter.kind = req.query.kind;
  if (req.query.q) filter.$or = [{ name: rx(req.query.q) }, { summary: rx(req.query.q) }, { category: rx(req.query.q) }];
  const [items, categories] = await Promise.all([
    M.Integration.find(filter).sort({ order: 1, name: 1 }).select('name slug logo summary category kind availability products').populate({ path: 'products', match: LISTED_PRODUCT, select: 'name slug' }).lean(),
    M.Integration.distinct('category', PUBLISHED),
  ]);
  res.json({ items, categories: categories.filter(Boolean).sort() });
});

r.get('/integrations/:slug', async (req, res) => {
  const integration = await M.Integration.findOne({ slug: req.params.slug, ...PUBLISHED })
    .populate({ path: 'products', match: LISTED_PRODUCT, select: CARD, populate: catPop })
    .lean();
  if (!integration) throw new HttpError(404, 'Integration not found');
  res.json({ integration });
});

// ---------- pricing ----------
r.get('/pricing', async (req, res) => {
  const plans = await M.PricingPlan.find({ status: 'published' }).sort({ order: 1 }).lean();
  const products = await M.Product.find({ ...LISTED_PRODUCT, _id: { $in: plans.map((p) => p.product).filter(Boolean) } })
    .sort({ featured: -1, order: 1, name: 1 })
    .select('name slug logo tagline')
    .lean();
  res.json({ groups: products.map((product) => ({ product, plans: plans.filter((p) => String(p.product) === String(product._id)) })) });
});

// ---------- resources ----------
r.get('/resources', async (req, res) => {
  const { page, limit, skip } = parseListQuery(req.query, { defaultLimit: 12, maxLimit: 50 });
  const filter = { ...PUBLISHED };
  if (M.RESOURCE_TYPES.includes(req.query.type)) filter.type = req.query.type;
  if (req.query.q) filter.$or = [{ title: rx(req.query.q) }, { excerpt: rx(req.query.q) }, { tags: rx(req.query.q) }];
  const [items, total] = await Promise.all([
    M.BlogPost.find(filter).sort({ publishedAt: -1 }).skip(skip).limit(limit).select('title slug type excerpt coverImage author publishedAt tags externalUrl').lean(),
    M.BlogPost.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) || 1, limit });
});

r.get('/resources/:slug', async (req, res) => {
  const preview = canPreview(req, 'blog');
  const post = await M.BlogPost.findOne({ slug: req.params.slug, ...(preview ? {} : PUBLISHED) })
    .populate({ path: 'products', match: LISTED_PRODUCT, select: 'name slug logo tagline' })
    .lean();
  if (!post) throw new HttpError(404, 'Resource not found');
  const related = await M.BlogPost.find({ ...PUBLISHED, _id: { $ne: post._id }, type: post.type }).sort({ publishedAt: -1 }).limit(3).select('title slug type excerpt coverImage publishedAt').lean();
  res.json({ post, related });
});

// ---------- case studies ----------
r.get('/case-studies', async (req, res) => {
  const items = await M.CaseStudy.find({ ...PUBLISHED, verified: true })
    .sort({ order: 1, publishedAt: -1 })
    .select('title slug customer summary coverImage industry products')
    .populate({ path: 'industry', select: 'name slug' })
    .populate({ path: 'products', select: 'name slug' })
    .lean();
  res.json({ items });
});

r.get('/case-studies/:slug', async (req, res) => {
  const caseStudy = await M.CaseStudy.findOne({ slug: req.params.slug, ...PUBLISHED, verified: true })
    .populate({ path: 'industry', select: 'name slug' })
    .populate({ path: 'products', match: LISTED_PRODUCT, select: 'name slug logo tagline' })
    .lean();
  if (!caseStudy) throw new HttpError(404, 'Case study not found');
  res.json({ caseStudy });
});

// ---------- CMS pages ----------
/** Any builder page by its web address, e.g. ?path=/about/team. Also returns its published sub-pages. */
r.get('/page', async (req, res) => {
  const path = '/' + String(req.query.path || '/').trim().toLowerCase().replace(/^\/+|\/+$/g, '').slice(0, 200);
  const preview = canPreview(req, 'pages');
  const page = await M.Page.findOne({ path, ...(preview ? {} : PUBLISHED) }).lean();
  if (!page) throw new HttpError(404, 'Page not found');
  const [sections, children, parent] = await Promise.all([
    loadSections('Page', page._id, { preview }),
    M.Page.find({ parent: page.path === '/' ? '__none__' : page.path, ...PUBLISHED }).sort({ order: 1, title: 1 }).select('title navLabel path summary image').lean(),
    page.parent ? M.Page.findOne({ path: page.parent, ...PUBLISHED }).select('title navLabel path').lean() : null,
  ]);
  res.json({ page, sections, children, parent });
});

r.get('/pages/:slug', async (req, res) => {
  const preview = canPreview(req, 'pages');
  const page = await M.Page.findOne({ slug: req.params.slug, ...(preview ? {} : PUBLISHED) }).lean();
  if (!page) throw new HttpError(404, 'Page not found');
  res.json({ page, sections: await loadSections('Page', page._id, { preview }) });
});

// ---------- global search ----------
r.get('/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json({ products: [], solutions: [], integrations: [], resources: [], demos: [] });
  const x = rx(q);
  const [products, solutions, integrations, resources, demos] = await Promise.all([
    M.Product.find({ ...LISTED_PRODUCT, $or: [{ name: x }, { tagline: x }, { tags: x }] }).limit(8).select('name slug tagline logo maturity category').populate(catPop).lean(),
    M.Solution.find({ ...PUBLISHED, $or: [{ name: x }, { summary: x }] }).limit(5).select('name slug summary icon').lean(),
    M.Integration.find({ ...PUBLISHED, $or: [{ name: x }, { summary: x }] }).limit(5).select('name slug summary logo').lean(),
    M.BlogPost.find({ ...PUBLISHED, $or: [{ title: x }, { excerpt: x }] }).limit(5).select('title slug type excerpt').lean(),
    M.Demo.find({ ...PUBLISHED, $or: [{ title: x }, { summary: x }] }).limit(5).select('title slug type summary').lean(),
  ]);
  res.json({ products, solutions, integrations, resources, demos });
});

// ---------- leads ----------
r.post('/leads', leadLimiter, async (req, res) => {
  const data = leadPublicSchema.parse(req.body);
  delete data.website;
  let product = null;
  if (data.product) {
    product = await M.Product.findOne({ _id: data.product, status: 'published' }).select('name').lean();
    if (!product) data.product = null;
  }
  const lead = await M.Lead.create({ ...data, consent: true, sourcePage: data.sourcePage?.slice(0, 300) });
  // Never fail the visitor's submission because of email. On serverless hosts (Vercel) the function
  // is frozen after responding, so the email is awaited there; elsewhere it runs in the background.
  const notify = getSettings()
    .then((s) =>
      sendLeadNotification(lead, {
        recipients: [...(s.leadNotifyEmails || []), ...env.leadNotifyTo],
        productName: product?.name,
        siteName: s.siteName || 'Website',
        adminUrl: `${env.publicSiteUrl}/admin/leads?open=${lead._id}`,
      }),
    )
    .catch((e) => console.error('lead notification failed:', e.message));
  if (env.isServerless) await notify;
  res.status(201).json({ ok: true });
});

// ---------- analytics ----------
r.post('/track', trackLimiter, async (req, res) => {
  const path = typeof req.body?.path === 'string' ? req.body.path.split('?')[0].slice(0, 200) : '';
  if (path.startsWith('/') && !path.startsWith('/admin')) {
    const date = new Date().toISOString().slice(0, 10);
    await M.PageView.updateOne({ date, path }, { $inc: { count: 1 } }, { upsert: true });
  }
  res.status(204).end();
});

export default r;
