// Integration tests. Uses a separate database: MONGO_URI_TEST or onewebsite_test on local MongoDB.
process.env.NODE_ENV = 'test';
process.env.SEED_ADMIN_EMAIL = 'root@test.local';
process.env.SEED_ADMIN_PASSWORD = 'root-password-123';
process.env.UPLOAD_DIR = 'uploads-test';
process.env.SMTP_HOST = ''; // never send real email from tests
process.env.BLOB_READ_WRITE_TOKEN = '';

import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import request from 'supertest';
import mongoose from 'mongoose';

const { default: app } = await import('../src/app.js');
const { default: connectDB } = await import('../src/config/db.js');
const { ensureBaseline } = await import('../src/seed/bootstrap.js');
const M = await import('../src/models/index.js');
const { slugify, hashPassword, verifyPassword, toCsv } = await import('../src/lib/util.js');

const TEST_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/onewebsite_test';

/** Logged-in agent that sends the CSRF header on every request. */
async function login(email, password) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').set('X-Requested-With', 'fetch').send({ email, password });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const wrap = (m) => (url) => agent[m](url).set('X-Requested-With', 'fetch');
  return { agent, get: wrap('get'), post: wrap('post'), put: wrap('put'), del: wrap('delete') };
}

let admin;
before(async () => {
  await connectDB(TEST_URI);
  await mongoose.connection.db.dropDatabase();
  await ensureBaseline();
  admin = await login('root@test.local', 'root-password-123');
});
after(async () => {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
  await fs.rm('uploads-test', { recursive: true, force: true });
});

describe('utilities', () => {
  test('slugify', () => {
    assert.equal(slugify('  MAA0 CRM — Pro!  '), 'maa0-crm-pro');
    assert.equal(slugify('Café Déjà'), 'cafe-deja');
  });
  test('password hashing round-trip', async () => {
    const h = await hashPassword('correct horse battery');
    assert.ok(h.startsWith('scrypt$'));
    assert.equal(await verifyPassword('correct horse battery', h), true);
    assert.equal(await verifyPassword('wrong', h), false);
  });
  test('CSV neutralises formula injection', () => {
    const csv = toCsv([{ a: '=HYPERLINK("x")' }], [{ label: 'A', value: (r) => r.a }]);
    assert.match(csv, /'=HYPERLINK/);
  });
});

describe('auth', () => {
  test('rejects bad credentials with a generic message', async () => {
    const res = await request(app).post('/api/auth/login').set('X-Requested-With', 'fetch').send({ email: 'root@test.local', password: 'nope' });
    assert.equal(res.status, 401);
    assert.equal(res.body.message, 'Invalid email or password');
  });
  test('session cookie is HttpOnly and /me works', async () => {
    const res = await request(app).post('/api/auth/login').set('X-Requested-With', 'fetch').send({ email: 'root@test.local', password: 'root-password-123' });
    assert.match(res.headers['set-cookie'][0], /HttpOnly/i);
    const me = await admin.get('/api/auth/me');
    assert.equal(me.status, 200);
    assert.deepEqual(me.body.permissions, ['*']);
  });
  test('admin API requires a session', async () => {
    const res = await request(app).get('/api/admin/products');
    assert.equal(res.status, 401);
  });
  test('state-changing admin requests require the CSRF header', async () => {
    const res = await admin.agent.post('/api/admin/categories').send({ name: 'No header' });
    assert.equal(res.status, 403);
  });
  test('logout revokes the session', async () => {
    const tmp = await login('root@test.local', 'root-password-123');
    await tmp.post('/api/auth/logout');
    assert.equal((await tmp.get('/api/auth/me')).status, 401);
  });
});

describe('permissions are enforced by the backend', () => {
  let sales;
  before(async () => {
    const role = await M.Role.findOne({ key: 'sales_manager' });
    const res = await admin.post('/api/admin/users').send({ name: 'Sam Sales', email: 'sales@test.local', password: 'sales-password-1', role: String(role._id) });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    sales = await login('sales@test.local', 'sales-password-1');
  });
  test('sales manager can read products and leads', async () => {
    assert.equal((await sales.get('/api/admin/products')).status, 200);
    assert.equal((await sales.get('/api/admin/leads')).status, 200);
  });
  test('sales manager cannot write products, settings or users', async () => {
    assert.equal((await sales.post('/api/admin/products').send({ name: 'Nope' })).status, 403);
    assert.equal((await sales.put('/api/admin/settings').send({ siteName: 'x' })).status, 403);
    assert.equal((await sales.get('/api/admin/users')).status, 403);
  });
  test('super admin role cannot be edited and last super admin cannot be removed', async () => {
    const role = await M.Role.findOne({ key: 'super_admin' });
    assert.equal((await admin.put(`/api/admin/roles/${role._id}`).send({ permissions: [] })).status, 400);
    const me = await admin.get('/api/auth/me');
    assert.equal((await admin.del(`/api/admin/users/${me.body.user._id}`)).status, 400);
  });
});

describe('products, publishing and sections', () => {
  let product, category;
  test('create category and product with auto slug', async () => {
    category = (await admin.post('/api/admin/categories').send({ name: 'Sales & CRM' })).body;
    assert.equal(category.slug, 'sales-crm');
    const res = await admin.post('/api/admin/products').send({ name: 'Test CRM', tagline: 'Leads in one place', category: category._id, maturity: 'beta' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    product = res.body;
    assert.equal(product.slug, 'test-crm');
    assert.equal(product.status, 'draft');
    const dup = await admin.post('/api/admin/products').send({ name: 'Test CRM' });
    assert.equal(dup.body.slug, 'test-crm-2');
  });
  test('validation rejects javascript: URLs', async () => {
    const res = await admin.put(`/api/admin/products/${product._id}`).send({ websiteUrl: 'javascript:alert(1)' });
    assert.equal(res.status, 400);
    assert.equal(res.body.errors[0].path, 'websiteUrl');
  });
  test('drafts are hidden publicly but visible to admins in preview', async () => {
    assert.equal((await request(app).get('/api/public/products/test-crm')).status, 404);
    assert.equal((await request(app).get('/api/public/products/test-crm?preview=1')).status, 404);
    assert.equal((await admin.get('/api/public/products/test-crm?preview=1')).status, 200);
  });
  test('publishing makes it public and stamps publishedAt', async () => {
    const res = await admin.put(`/api/admin/products/${product._id}`).send({ status: 'published' });
    assert.ok(res.body.publishedAt);
    const pub = await request(app).get('/api/public/products/test-crm');
    assert.equal(pub.status, 200);
    const list = await request(app).get('/api/public/products?category=sales-crm');
    assert.equal(list.body.total, 1);
  });
  test('internal products are never listed publicly', async () => {
    await admin.put(`/api/admin/products/${product._id}`).send({ maturity: 'internal' });
    assert.equal((await request(app).get('/api/public/products')).body.total, 0);
    assert.equal((await request(app).get('/api/public/products/test-crm')).status, 404);
    await admin.put(`/api/admin/products/${product._id}`).send({ maturity: 'beta' });
  });
  test('section builder validates data, toggles and reorders', async () => {
    const bad = await admin.post('/api/admin/sections').send({ ownerType: 'Product', owner: product._id, type: 'faq', data: { items: [{ question: 'Q' }] } });
    assert.equal(bad.status, 400);
    const a = (await admin.post('/api/admin/sections').send({ ownerType: 'Product', owner: product._id, type: 'hero', data: { heading: 'Hello' } })).body;
    const b = (await admin.post('/api/admin/sections').send({ ownerType: 'Product', owner: product._id, type: 'faq', data: { items: [{ question: 'Q?', answer: 'A.' }] } })).body;
    const c = (await admin.post('/api/admin/sections').send({ ownerType: 'Product', owner: product._id, type: 'cta', data: { heading: 'Go' } })).body;
    assert.deepEqual([a.order, b.order, c.order], [0, 1, 2]);
    await admin.post('/api/admin/sections/reorder').send({ ids: [c._id, a._id, b._id] });
    await admin.put(`/api/admin/sections/${b._id}`).send({ enabled: false });
    const pub = await request(app).get('/api/public/products/test-crm');
    assert.deepEqual(pub.body.sections.map((s) => s.type), ['cta', 'hero']);
  });
  test('duplicate copies the product and its sections as a draft', async () => {
    const res = await admin.post(`/api/admin/products/${product._id}/duplicate`);
    assert.equal(res.status, 201);
    assert.equal(res.body.status, 'draft');
    const secs = await admin.get(`/api/admin/sections?ownerType=Product&owner=${res.body._id}`);
    assert.equal(secs.body.items.length, 3);
  });
  test('category in use cannot be deleted', async () => {
    assert.equal((await admin.del(`/api/admin/categories/${category._id}`)).status, 409);
  });
  test('product theme: stores only overrides, validates, survives form saves and clears', async () => {
    const url = `/api/admin/products/${product._id}/theme`;
    // no own theme yet
    assert.equal((await request(app).get('/api/public/products/test-crm')).body.product.theme, undefined);
    // same rules as the site theme
    for (const bad of [{ light: { lime: 'red' } }, { light: { notAColour: '#ffffff' } }, { fontSize: 99 }, { shadow: 'huge' }, { fontFamily: 'x;}body{' }]) {
      assert.equal((await admin.put(url).send({ theme: bad })).status, 400, JSON.stringify(bad));
    }
    const res = await admin.put(url).send({ theme: { light: { lime: '#ff0000' }, dark: {}, radius: 4, defaultMode: 'dark' } });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(res.body.theme, { light: { lime: '#ff0000' }, radius: 4 }); // empty sets and defaultMode dropped
    const pub = await request(app).get('/api/public/products/test-crm');
    assert.deepEqual(pub.body.product.theme, { light: { lime: '#ff0000' }, radius: 4 });
    // a normal product form save (even one sending theme) does not touch it
    await admin.put(`/api/admin/products/${product._id}`).send({ tagline: 'Still leads in one place', theme: { light: { lime: '#000000' } } });
    assert.deepEqual((await admin.get(`/api/admin/products/${product._id}`)).body.theme, { light: { lime: '#ff0000' }, radius: 4 });
    // clearing: {} or null → follows the website theme again
    assert.equal((await admin.put(url).send({ theme: {} })).body.theme, null);
    assert.equal((await admin.get(`/api/admin/products/${product._id}`)).body.theme, undefined);
    await admin.put(url).send({ theme: { shadow: 'none' } });
    assert.equal((await admin.put(url).send({ theme: null })).body.theme, null);
    assert.equal((await request(app).get('/api/public/products/test-crm')).body.product.theme, undefined);
    assert.ok((await admin.get('/api/admin/audit?resource=products')).body.items.some((i) => /look: own theme/.test(i.summary || '')));
  });
  test('changes are written to the audit log', async () => {
    const res = await admin.get('/api/admin/audit?resource=products');
    assert.ok(res.body.items.some((i) => i.action === 'create'));
  });
});

describe('leads', () => {
  test('public submission validates input and rejects honeypot spam', async () => {
    assert.equal((await request(app).post('/api/public/leads').send({ name: 'A' })).status, 400);
    assert.equal(
      (await request(app).post('/api/public/leads').send({ name: 'Bot', email: 'b@x.com', consent: true, website: 'spam' })).status,
      400,
    );
    const ok = await request(app).post('/api/public/leads').send({ name: 'Priya Shah', email: 'priya@example.com', company: 'Evergreen', enquiryType: 'demo', consent: true, message: '=cmd' });
    assert.equal(ok.status, 201);
    assert.deepEqual(ok.body, { ok: true }); // nothing about the lead is echoed back
  });
  test('admins can filter, update status, add notes and export CSV', async () => {
    const list = await admin.get('/api/admin/leads?enquiryType=demo&q=priya');
    assert.equal(list.body.total, 1);
    const id = list.body.items[0]._id;
    assert.equal((await admin.put(`/api/admin/leads/${id}`).send({ status: 'contacted' })).body.status, 'contacted');
    const noted = await admin.post(`/api/admin/leads/${id}/notes`).send({ body: 'Called, follow up Friday' });
    assert.equal(noted.body.notes.length, 1);
    const csv = await admin.get('/api/admin/leads/export.csv');
    assert.match(csv.headers['content-type'], /text\/csv/);
    assert.match(csv.text, /Priya Shah/);
    assert.match(csv.text, /'=cmd/);
  });
  test('dashboard reports counts', async () => {
    const res = await admin.get('/api/admin/dashboard');
    assert.equal(res.body.counts.demoRequests, 1);
    assert.equal(res.body.activity.length, 14);
  });
});

describe('media uploads', () => {
  test('rejects non-image files and accepts real images', async () => {
    const bad = await admin.post('/api/admin/media/upload').attach('files', Buffer.from('<?php echo 1;'), { filename: 'x.png', contentType: 'image/png' });
    assert.equal(bad.status, 400);
    const sharp = (await import('sharp')).default;
    const png = await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#d7f969' } }).png().toBuffer();
    const ok = await admin.post('/api/admin/media/upload').field('folder', 'products').attach('files', png, 'shot.png');
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    const m = ok.body.items[0];
    assert.match(m.url, /^\/uploads\/.+\.webp$/);
    assert.equal(m.variants.length, 2); // 480, 960 (1600 > width)
    const served = await request(app).get(m.url);
    assert.equal(served.status, 200);
    assert.equal((await admin.del(`/api/admin/media/${m._id}`)).status, 200);
    assert.equal((await request(app).get(m.url)).status, 404);
  });
});

describe('seo endpoints', () => {
  test('sitemap lists published products only', async () => {
    const res = await request(app).get('/sitemap.xml');
    assert.match(res.text, /\/products\/test-crm</);
    assert.doesNotMatch(res.text, /test-crm-2/);
  });
  test('robots.txt blocks admin', async () => {
    const res = await request(app).get('/robots.txt');
    assert.match(res.text, /Disallow: \/admin/);
  });
});

describe('dynamic site settings', () => {
  test('bootstrap returns defaults for sections, headings, labels and theme', async () => {
    const { body } = await request(app).get('/api/public/bootstrap');
    const s = body.settings;
    assert.equal(s.home.sections[0].key, 'hero');
    assert.ok(s.home.sections.find((x) => x.key === 'featured').title);
    assert.equal(s.pageHeaders.products.title, 'Discover the ecosystem.');
    assert.equal(s.labels.exploreProduct, 'Explore product');
    assert.match(s.theme.light.lime, /^#[0-9a-f]{6}$/i);
    assert.match(s.theme.dark.ink, /^#[0-9a-f]{6}$/i);
    assert.equal(s.leadNotifyEmails, undefined);
  });

  test('admin edits are stored, reordered and merged with defaults', async () => {
    const res = await admin.put('/api/admin/settings').send({
      home: { heroTitle: 'Hello', sections: [{ key: 'resources', enabled: true, title: 'Read more' }, { key: 'hero', enabled: false }, { key: 'bogus', enabled: true }] },
      pageHeaders: { products: { title: 'All our apps' } },
      labels: { exploreProduct: 'Open product' },
      theme: { light: { lime: '#ff0000' }, dark: { footerBg: '#112233' }, radius: '12', shadow: 'strong' },
    });
    assert.equal(res.status, 200);
    const { body } = await request(app).get('/api/public/bootstrap');
    const s = body.settings;
    assert.deepEqual(s.home.sections.slice(0, 2).map((x) => [x.key, x.enabled]), [['resources', true], ['hero', false]]);
    assert.equal(s.home.sections.find((x) => x.key === 'resources').title, 'Read more');
    assert.equal(s.home.sections.find((x) => x.key === 'resources').ctaUrl, '/resources'); // default filled in
    assert.ok(!s.home.sections.some((x) => x.key === 'bogus'));
    assert.equal(s.home.sections.length, 14); // missing sections appended
    assert.equal(s.home.heroTitle, 'Hello');
    assert.equal(s.pageHeaders.products.title, 'All our apps');
    assert.equal(s.pageHeaders.products.overline, 'All products');
    assert.equal(s.labels.exploreProduct, 'Open product');
    assert.equal(s.labels.watchDemo, 'Watch demo');
    assert.equal(s.theme.light.lime, '#ff0000');
    assert.equal(s.theme.dark.footerBg, '#112233');
    assert.equal(s.theme.dark.lime, '#d7f969');
    assert.equal(s.theme.radius, 12);
    assert.equal(s.theme.shadow, 'strong');
    assert.equal(s.theme.light.ink, '#202522');
  });

  test('invalid theme values are rejected', async () => {
    const bad = await admin.put('/api/admin/settings').send({ theme: { light: { lime: 'red;}body{display:none' } } });
    assert.equal(bad.status, 400);
    const unknownKey = await admin.put('/api/admin/settings').send({ theme: { light: { 'x;}': '#ffffff' } } });
    assert.equal(unknownKey.status, 400);
    assert.equal(bad.status, 400);
    const badFont = await admin.put('/api/admin/settings').send({ theme: { fontFamily: 'x;}</style>' } });
    assert.equal(badFont.status, 400);
  });
});

describe('website builder', () => {
  let pageId;
  test('built-in pages exist and are served by address', async () => {
    const home = await request(app).get('/api/public/page?path=/');
    assert.equal(home.status, 200);
    assert.equal(home.body.page.system, 'home');
    assert.ok(home.body.sections.length > 5);
    const products = await request(app).get('/api/public/page?path=/products');
    assert.deepEqual(products.body.sections.map((s) => s.type), ['hero', 'module']);
  });

  test('create a nested page with starter sections', async () => {
    const parent = await admin.post('/api/admin/builder/pages').send({ title: 'About us', path: '/company', status: 'published', sections: [{ type: 'hero', data: { variant: 'simple', heading: 'About' } }] });
    assert.equal(parent.status, 201);
    const res = await admin.post('/api/admin/builder/pages').send({ title: 'Our team', path: 'company/team', sections: [{ type: 'image', data: { image: '/images/x.webp', alt: 'Team' } }] });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.path, '/company/team');
    assert.equal(res.body.parent, '/company');
    assert.equal(res.body.status, 'draft');
    pageId = res.body._id;
    assert.equal((await admin.post('/api/admin/builder/pages').send({ title: 'Dup', path: '/company/team' })).status, 409);
    assert.equal((await admin.post('/api/admin/builder/pages').send({ title: 'Bad', path: '/admin/x' })).status, 400);
    assert.equal((await request(app).get('/api/public/page?path=/company/team')).status, 404); // still a draft
  });

  test('draft autosave, publish with validation, versions and restore', async () => {
    const sections = [
      { type: 'banner', data: { heading: 'Meet the team', image: '/images/b.webp', overlay: 'dark', style: { tone: 'dark' } } },
      { type: 'cards', data: { heading: 'People', columns: 3, items: [{ title: 'Asha', description: 'CTO', image: '/images/a.webp' }] } },
    ];
    assert.equal((await admin.put(`/api/admin/builder/Page/${pageId}/draft`).send({ sections, fields: { title: 'Team' } })).status, 200);
    const got = await admin.get(`/api/admin/builder/Page/${pageId}`);
    assert.equal(got.body.draft.sections.length, 2);

    const bad = await admin.post(`/api/admin/builder/Page/${pageId}/publish`).send({ sections: [{ type: 'image', data: { image: 'javascript:alert(1)' } }] });
    assert.equal(bad.status, 400);
    assert.ok(JSON.stringify(bad.body).includes('sections'));

    const pub = await admin.post(`/api/admin/builder/Page/${pageId}/publish`).send({ sections, fields: { title: 'Team', path: '/company/people' }, status: 'published' });
    assert.equal(pub.status, 200, JSON.stringify(pub.body));
    assert.equal(pub.body.owner.path, '/company/people');
    const live = await request(app).get('/api/public/page?path=/company/people');
    assert.equal(live.status, 200);
    assert.deepEqual(live.body.sections.map((s) => s.type), ['banner', 'cards']);
    assert.equal(live.body.parent.path, '/company');
    assert.equal((await admin.get(`/api/admin/builder/Page/${pageId}`)).body.draft, null);

    await admin.post(`/api/admin/builder/Page/${pageId}/publish`).send({ sections: [sections[0]], fields: {} });
    const versions = (await admin.get(`/api/admin/builder/Page/${pageId}/versions`)).body.items;
    assert.equal(versions.length, 2);
    const restored = await admin.post(`/api/admin/builder/Page/${pageId}/restore/${versions[1]._id}`);
    assert.equal(restored.body.draft.sections.length, 2);
    // children listing on the parent
    const parent = await request(app).get('/api/public/page?path=/company');
    assert.deepEqual(parent.body.children.map((c) => c.path), ['/company/people']);
  });

  test('moving a parent page moves the pages beneath it', async () => {
    const parent = (await admin.get('/api/admin/pages?path=x&q=company')).body.items.find((p) => p.path === '/company');
    const res = await admin.post(`/api/admin/builder/Page/${parent._id}/publish`).send({ sections: [], fields: { path: '/about-us' } });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal((await request(app).get('/api/public/page?path=/about-us/people')).status, 200);
  });

  test('built-in pages cannot be deleted or moved', async () => {
    const home = (await admin.get('/api/admin/pages?q=Home')).body.items.find((p) => p.system === 'home');
    assert.equal((await admin.del(`/api/admin/pages/${home._id}`)).status, 409);
    const moved = await admin.post(`/api/admin/builder/Page/${home._id}/publish`).send({ sections: [{ type: 'hero', data: { heading: 'Hi' } }], fields: { path: '/start' } });
    assert.equal(moved.status, 200);
    assert.equal(moved.body.owner.path, '/');
  });

  test('categories and products use the same builder', async () => {
    const cat = (await admin.post('/api/admin/categories').send({ name: 'Builder cat', image: '/images/c.webp' })).body;
    const pub = await admin.post(`/api/admin/builder/Category/${cat._id}/publish`).send({ sections: [{ type: 'productGrid', data: { source: 'category', category: cat._id, limit: 6 } }] });
    assert.equal(pub.status, 200, JSON.stringify(pub.body));
    const pubCat = await request(app).get(`/api/public/categories/${cat.slug}`);
    assert.equal(pubCat.body.sections[0].type, 'productGrid');
    const salesUser = await login('sales@test.local', 'sales-password-1');
    assert.equal((await salesUser.post(`/api/admin/builder/Category/${cat._id}/publish`).send({ sections: [] })).status, 403);
  });

  test('section appearance options (button/picture/text size, corners, width) publish and are validated', async () => {
    const page = (await admin.post('/api/admin/builder/pages').send({ title: 'Look', path: '/look-test', status: 'published', sections: [] })).body;
    const style = { tone: 'muted', buttonSize: 'large', imageSize: 60, imageCorners: 'round', textSize: 'small', contentWidth: 'narrow' };
    const pub = await admin.post(`/api/admin/builder/Page/${page._id}/publish`).send({
      sections: [{ type: 'textImage', data: { heading: 'Hi', image: '/images/t.webp', cta: { label: 'Go', url: '/contact' }, style } }],
      fields: {},
    });
    assert.equal(pub.status, 200, JSON.stringify(pub.body));
    const live = await request(app).get('/api/public/page?path=/look-test');
    assert.deepEqual(live.body.sections[0].data.style, style);
    // the editor may send the picture size as text; it is stored as a number
    const asText = await admin.post(`/api/admin/builder/Page/${page._id}/publish`).send({ sections: [{ type: 'image', data: { image: '/images/i.webp', style: { imageSize: '75' } } }], fields: {} });
    assert.equal(asText.status, 200, JSON.stringify(asText.body));
    assert.equal(asText.body.sections[0].data.style.imageSize, 75);

    for (const bad of [{ imageSize: 500 }, { imageSize: 10 }, { imageSize: 50.5 }, { buttonSize: 'huge' }, { imageCorners: 'oval' }, { textSize: 'giant' }, { contentWidth: 'half' }]) {
      const res = await admin.post(`/api/admin/builder/Page/${page._id}/publish`).send({ sections: [{ type: 'hero', data: { heading: 'x', style: bad } }], fields: {} });
      assert.equal(res.status, 400, `${JSON.stringify(bad)} should be rejected`);
      const key = Object.keys(bad)[0];
      assert.ok(res.body.errors.some((e) => e.path === `sections.0.data.style.${key}`), JSON.stringify(res.body.errors));
    }
  });

  test('sitemap lists builder pages by address', async () => {
    const res = await request(app).get('/sitemap.xml');
    assert.match(res.text, /\/about-us\/people</);
    assert.match(res.text, /\/products</);
  });
});
