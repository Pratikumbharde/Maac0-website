import { Router } from 'express';
import * as M from '../../models/index.js';
import { requirePermission } from '../../middleware/auth.js';
import { audit } from '../../lib/audit.js';
import { parseListQuery } from '../../lib/crud.js';
import { settingsSchema, navigationSchema } from '../../validators/schemas.js';
import { HOME_SECTIONS, PAGE_HEADERS, LABELS, THEME, THEME_FIELDS } from '../../lib/siteDefaults.js';
import { getSettings, getNavigation } from '../../lib/site.js';

const r = Router();

// ---- dashboard ----
r.get('/dashboard', requirePermission('dashboard:read'), async (req, res) => {
  const canLeads = req.permissions.includes('*') || req.permissions.some((p) => p.startsWith('leads:'));
  const days = [...Array(14)].map((_, i) => new Date(Date.now() - (13 - i) * 86400000).toISOString().slice(0, 10));
  const [products, published, drafts, categories, demoRequests, enquiries, newLeads, recentLeads, recentProducts, views, topPages] = await Promise.all([
    M.Product.countDocuments(),
    M.Product.countDocuments({ status: 'published' }),
    M.Product.countDocuments({ status: 'draft' }),
    M.Category.countDocuments(),
    canLeads ? M.Lead.countDocuments({ enquiryType: 'demo' }) : null,
    canLeads ? M.Lead.countDocuments() : null,
    canLeads ? M.Lead.countDocuments({ status: 'new' }) : null,
    canLeads ? M.Lead.find().sort({ createdAt: -1 }).limit(6).populate('product', 'name slug').lean() : [],
    M.Product.find().sort({ updatedAt: -1 }).limit(6).select('name slug status maturity updatedAt createdAt logo').lean(),
    M.PageView.aggregate([{ $match: { date: { $in: days } } }, { $group: { _id: '$date', count: { $sum: '$count' } } }]),
    M.PageView.aggregate([
      { $match: { date: { $in: days } } },
      { $group: { _id: '$path', count: { $sum: '$count' } } },
      { $sort: { count: -1 } },
      { $limit: 8 },
    ]),
  ]);
  const byDay = Object.fromEntries(views.map((v) => [v._id, v.count]));
  res.json({
    counts: { products, published, drafts, categories, demoRequests, enquiries, newLeads },
    recentLeads,
    recentProducts,
    activity: days.map((date) => ({ date, count: byDay[date] || 0 })),
    topPages: topPages.map((p) => ({ path: p._id, count: p.count })),
  });
});

// ---- options for select inputs ----
r.get('/options', async (req, res) => {
  const [categories, products, solutions, integrations, demos, users] = await Promise.all([
    M.Category.find().sort({ order: 1, name: 1 }).select('name slug').lean(),
    M.Product.find().sort({ name: 1 }).select('name slug status').lean(),
    M.Solution.find().sort({ order: 1, name: 1 }).select('name slug').lean(),
    M.Integration.find().sort({ name: 1 }).select('name slug').lean(),
    M.Demo.find().sort({ title: 1 }).select('title slug type').lean(),
    M.User.find({ active: true }).sort({ name: 1 }).select('name email').lean(),
  ]);
  res.json({ categories, products, solutions, integrations, demos, users });
});

// ---- settings ----
r.get('/settings', requirePermission('settings:read'), async (req, res) => res.json(await getSettings()));
r.get('/settings/defaults', requirePermission('settings:read'), (req, res) => res.json({ homeSections: HOME_SECTIONS, pageHeaders: PAGE_HEADERS, labels: LABELS, theme: THEME, themeFields: THEME_FIELDS }));
r.put('/settings', requirePermission('settings:write'), async (req, res) => {
  const data = settingsSchema.parse(req.body);
  const doc = await M.SiteSettings.findOneAndUpdate({ key: 'site' }, { $set: data }, { new: true, upsert: true });
  await audit(req, 'update', 'settings', doc._id, Object.keys(data).join(', '));
  res.json(await getSettings());
});

// ---- navigation ----
r.get('/navigation', requirePermission('navigation:read'), async (req, res) => res.json(await getNavigation()));
r.put('/navigation', requirePermission('navigation:write'), async (req, res) => {
  const data = navigationSchema.parse(req.body);
  const doc = await M.Navigation.findOneAndUpdate({ key: 'main' }, { $set: data }, { new: true, upsert: true });
  await audit(req, 'update', 'navigation', doc._id, 'header/footer');
  res.json(doc);
});

// ---- SEO overview ----
const SEO_SOURCES = [
  { type: 'product', Model: M.Product, name: 'name', path: (d) => `/products/${d.slug}`, desc: 'tagline' },
  { type: 'category', Model: M.Category, name: 'name', path: (d) => `/categories/${d.slug}`, desc: 'description' },
  { type: 'solution', Model: M.Solution, name: 'name', path: (d) => `/solutions/${d.slug}`, desc: 'summary' },
  { type: 'integration', Model: M.Integration, name: 'name', path: (d) => `/integrations/${d.slug}`, desc: 'summary' },
  { type: 'demo', Model: M.Demo, name: 'title', path: (d) => `/demo/${d.slug}`, desc: 'summary' },
  { type: 'page', Model: M.Page, name: 'title', path: (d) => `/${d.slug}`, desc: 'summary' },
  { type: 'resource', Model: M.BlogPost, name: 'title', path: (d) => `/resources/${d.slug}`, desc: 'excerpt' },
  { type: 'caseStudy', Model: M.CaseStudy, name: 'title', path: (d) => `/case-studies/${d.slug}`, desc: 'summary' },
];

r.get('/seo', requirePermission('seo:read'), async (req, res) => {
  const items = [];
  for (const s of SEO_SOURCES) {
    const docs = await s.Model.find().select(`${s.name} slug status seo ${s.desc} updatedAt`).lean();
    for (const d of docs) {
      const seo = d.seo || {};
      const title = seo.title || d[s.name] || '';
      const description = seo.description || d[s.desc] || '';
      const issues = [];
      if (!seo.title) issues.push('No title for Google yet (the name is used instead)');
      if (!seo.description) issues.push(description ? 'No description for Google yet (the summary is used instead)' : 'No description for Google');
      if (title.length > 60) issues.push('Title for Google is longer than 60 letters, so Google may cut it off');
      if (description.length > 160) issues.push('Description for Google is longer than 160 letters, so Google may cut it off');
      if (description && description.length < 50) issues.push('Description for Google is very short (under 50 letters)');
      if (seo.noindex) issues.push('Hidden from Google');
      items.push({ type: s.type, _id: d._id, name: d[s.name], slug: d.slug, path: s.path(d), status: d.status || 'published', seo, issues, updatedAt: d.updatedAt });
    }
  }
  res.json({ items });
});

// ---- audit log ----
r.get('/audit', requirePermission('audit:read'), async (req, res) => {
  const { page, limit, skip } = parseListQuery(req.query, { defaultLimit: 50 });
  const filter = {};
  if (req.query.action) filter.action = String(req.query.action);
  if (req.query.resource) filter.resource = String(req.query.resource);
  const [items, total] = await Promise.all([
    M.AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('user', 'name email').lean(),
    M.AuditLog.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) || 1, limit });
});

export default r;
