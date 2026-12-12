import fs from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';
import * as M from '../models/index.js';
import env from '../config/env.js';
import { getSettings } from '../lib/site.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const abs = (u) => (!u ? '' : /^https?:\/\//.test(u) ? u : `${env.publicSiteUrl}${u.startsWith('/') ? '' : '/'}${u}`);

const PUB = { status: 'published' };
const LISTED = { status: 'published', maturity: { $ne: 'internal' } };

/** Route → entity resolvers used for both the sitemap and crawler meta injection. */
const ROUTES = [
  { re: /^\/products\/([^/]+)$/, Model: M.Product, q: LISTED, name: 'name', desc: 'tagline', img: 'coverImage', type: 'product' },
  { re: /^\/categories\/([^/]+)$/, Model: M.Category, q: {}, name: 'name', desc: 'description' },
  { re: /^\/solutions\/([^/]+)$/, Model: M.Solution, q: PUB, name: 'name', desc: 'summary' },
  { re: /^\/integrations\/([^/]+)$/, Model: M.Integration, q: PUB, name: 'name', desc: 'summary', img: 'logo' },
  { re: /^\/demo\/([^/]+)$/, Model: M.Demo, q: PUB, name: 'title', desc: 'summary', img: 'poster' },
  { re: /^\/resources\/([^/]+)$/, Model: M.BlogPost, q: PUB, name: 'title', desc: 'excerpt', img: 'coverImage', type: 'article' },
  { re: /^\/case-studies\/([^/]+)$/, Model: M.CaseStudy, q: { ...PUB, verified: true }, name: 'title', desc: 'summary', img: 'coverImage', type: 'article' },
  { re: /^\/([^/]+)$/, Model: M.Page, q: PUB, name: 'title', desc: 'summary' },
];

const STATIC = {
  '/': null,
  '/products': ['Products', 'Browse every product in the ecosystem by category, industry and status.'],
  '/demos': ['Product demos', 'Watch product videos and explore guided, sample-data walkthroughs.'],
  '/solutions': ['Industry solutions', 'Software solutions organised by industry and business need.'],
  '/integrations': ['Integrations', 'Native, partner and API integrations across our products.'],
  '/pricing': ['Pricing', 'Plans and pricing for our products.'],
  '/resources': ['Resources', 'Guides, tutorials, announcements and documentation.'],
  '/case-studies': ['Case studies', 'Verified customer stories.'],
  '/contact': ['Contact us', 'Talk to sales, request a demo or contact support.'],
};

async function resolveMeta(urlPath, settings) {
  const site = settings.siteName || 'MAA0';
  const base = {
    title: settings.seo?.defaultTitle || `${site}${settings.tagline ? ` — ${settings.tagline}` : ''}`,
    description: settings.seo?.defaultDescription || '',
    image: settings.seo?.ogImage || '',
    type: 'website',
    noindex: urlPath.startsWith('/admin'),
  };
  if (urlPath in STATIC) {
    const s = STATIC[urlPath];
    return s ? { ...base, title: `${s[0]} | ${site}`, description: s[1] } : base;
  }
  for (const r of ROUTES) {
    const m = r.re.exec(urlPath);
    if (!m) continue;
    const doc = await r.Model.findOne({ slug: decodeURIComponent(m[1]), ...r.q }).lean();
    if (!doc) continue;
    return {
      title: `${doc.seo?.title || doc[r.name]} | ${site}`,
      description: doc.seo?.description || doc[r.desc] || base.description,
      image: doc.seo?.ogImage || (r.img && doc[r.img]) || base.image,
      canonical: doc.seo?.canonical,
      noindex: !!doc.seo?.noindex,
      type: r.type === 'article' ? 'article' : 'website',
    };
  }
  return base;
}

function renderHead(meta, urlPath) {
  const canonical = abs(meta.canonical || urlPath);
  return [
    `<title>${esc(meta.title)}</title>`,
    meta.description && `<meta name="description" content="${esc(meta.description)}" />`,
    meta.noindex && `<meta name="robots" content="noindex,nofollow" />`,
    `<link rel="canonical" href="${esc(canonical)}" />`,
    `<meta property="og:type" content="${meta.type}" />`,
    `<meta property="og:title" content="${esc(meta.title)}" />`,
    meta.description && `<meta property="og:description" content="${esc(meta.description)}" />`,
    `<meta property="og:url" content="${esc(canonical)}" />`,
    meta.image && `<meta property="og:image" content="${esc(abs(meta.image))}" />`,
    `<meta name="twitter:card" content="${meta.image ? 'summary_large_image' : 'summary'}" />`,
  ]
    .filter(Boolean)
    .join('\n    ');
}

export function seoRouter() {
  const r = Router();

  r.get('/robots.txt', (req, res) => {
    res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${env.publicSiteUrl}/sitemap.xml\n`);
  });

  r.get('/sitemap.xml', async (req, res) => {
    const urls = Object.keys(STATIC).map((p) => ({ loc: p, priority: p === '/' ? '1.0' : '0.8' }));
    const add = async (Model, q, prefix, priority) => {
      const docs = await Model.find({ ...q, 'seo.noindex': { $ne: true } }).select('slug updatedAt').lean();
      docs.forEach((d) => urls.push({ loc: `${prefix}${d.slug}`, lastmod: d.updatedAt, priority }));
    };
    await add(M.Product, LISTED, '/products/', '0.9');
    await add(M.Category, {}, '/categories/', '0.7');
    await add(M.Solution, PUB, '/solutions/', '0.8');
    await add(M.Integration, PUB, '/integrations/', '0.6');
    await add(M.Demo, PUB, '/demo/', '0.7');
    await add(M.BlogPost, { ...PUB, externalUrl: { $in: [null, ''] } }, '/resources/', '0.6');
    await add(M.CaseStudy, { ...PUB, verified: true }, '/case-studies/', '0.6');
    await add(M.Page, PUB, '/', '0.5');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map(
        (u) =>
          `  <url><loc>${esc(abs(u.loc))}</loc>${u.lastmod ? `<lastmod>${new Date(u.lastmod).toISOString().slice(0, 10)}</lastmod>` : ''}<priority>${u.priority}</priority></url>`,
      )
      .join('\n')}\n</urlset>\n`;
    res.set('Cache-Control', 'public, max-age=3600').type('application/xml').send(xml);
  });

  return r;
}

/**
 * Production: serve the built React app. Every HTML response gets page-specific
 * <title>, description, canonical and Open Graph tags injected so crawlers and
 * link previews see real metadata without SSR.
 */
export function spaRouter() {
  const r = Router();
  const dist = path.resolve(env.clientDist);
  const indexFile = path.join(dist, 'index.html');
  // Re-read index.html when a new build replaces it (no restart needed after `npm run build`).
  let cache = { mtime: 0, html: '' };
  const template = () => {
    const { mtimeMs } = fs.statSync(indexFile);
    if (mtimeMs !== cache.mtime) cache = { mtime: mtimeMs, html: fs.readFileSync(indexFile, 'utf8') };
    return cache.html;
  };
  if (!fs.existsSync(indexFile)) {
    if (env.isProd && !env.isServerless) console.warn(`⚠  Client build not found at ${indexFile}. Run \`npm run build\`.`);
    return r;
  }

  r.use(express.static(dist, { index: false, maxAge: '1y', immutable: true, setHeaders: (res, p) => p.endsWith('.html') && res.set('Cache-Control', 'no-cache') }));
  r.get(/^\/(?!api\/|uploads\/).*/, async (req, res, next) => {
    try {
      const settings = await getSettings();
      const meta = await resolveMeta(req.path.replace(/\/$/, '') || '/', settings);
      const html = template().replace(/<!--seo-->[\s\S]*<!--\/seo-->/, renderHead(meta, req.path));
      res.set('Cache-Control', 'no-cache').type('html').send(html);
    } catch (e) {
      next(e);
    }
  });
  return r;
}
