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

describe('import a product from its website', () => {
  let http;
  let server, base, readOnly, sharp, png;
  const html = {};
  const manifest = () => ({
    name: 'Fixture Pilot',
    slug: 'fixture-pilot',
    tagline: 'Plan projects and finish them.',
    description: 'Fixture Pilot keeps work in one place.\n\n- Boards\n- Reports',
    logo: 'img/logo.png',
    coverImage: 'img/cover.png',
    category: 'Import Tools',
    maturity: 'beta',
    tags: ['tasks', 'projects'],
    cta: { primary: { label: 'Request a demo', url: '/contact?type=demo&product=fixture-pilot' }, secondary: { label: 'Visit website', url: 'https://fixture.example' } },
    seo: { title: 'Fixture Pilot — tasks', description: 'Plan projects and finish them.' },
    features: { heading: 'Everything you need', items: [{ icon: '▦', title: 'Boards', description: 'Drag tasks.' }, { title: 'Reports', description: 'One click.' }] },
    steps: [{ title: 'Create', description: 'Make a project.' }, { title: 'Track', description: 'Watch it move.' }],
    faq: [{ question: 'Is it real?', answer: 'No, it is a test.' }],
    banner: { heading: 'Try Fixture Pilot', body: 'Book a walkthrough.' },
  });
  html.manifestSite = `<!doctype html><html><head><title>Fixture Pilot</title><link rel="maac0-manifest" href="maac0.json"></head><body><h1>Fixture Pilot</h1></body></html>`;
  html.plain = `<!doctype html><html><head>
    <title>PlainApp — Invoices without the pain</title>
    <meta name="description" content="PlainApp sends invoices and chases payments for you.">
    <meta property="og:title" content="PlainApp — invoicing">
    <meta property="og:image" content="/p/cover.png">
    <link rel="icon" href="/p/favicon.ico">
    <link rel="apple-touch-icon" href="/p/icon.png">
    <script>window.evil = 1</script>
  </head><body>
    <header><a href="#">Home</a></header>
    <main>
      <section><h1>Invoices<br>without the pain</h1><p class="lead">PlainApp sends invoices, reminds customers and records payments so you get paid on time.</p>
        <a href="https://plainapp.example/demo">Book a demo</a> <a href="#features">See features</a></section>
      <section id="features"><h2>Features</h2>
        <div class="card"><h3>Smart reminders</h3><p>Polite emails before and after the due date.</p></div>
        <div class="card"><h3>Online payments</h3><p>Customers pay by card or bank transfer.</p></div>
        <div class="card"><h3>Reports</h3><p>See who owes what at a glance.</p></div>
      </section>
      <section id="how-it-works"><h2>How it works</h2><ol>
        <li><h3>Connect</h3><p>Link your bank.</p></li><li><h3>Send</h3><p>Send the first invoice.</p></li></ol></section>
      <section id="faq"><h2>FAQ</h2>
        <details><summary>Is there a free plan?</summary><p>Yes, for up to 5 invoices a month.</p></details>
        <details><summary>Can I cancel?</summary><p>Any time.</p></details></section>
      <div class="cta"><h2>Get paid faster</h2><p>Start today.</p><a href="https://plainapp.example/signup">Sign up free</a></div>
    </main></body></html>`;

  before(async () => {
    http = await import('node:http');
    process.env.IMPORT_ALLOW_PRIVATE = '1';
    sharp = (await import('sharp')).default;
    png = await sharp({ create: { width: 640, height: 400, channels: 3, background: '#3b5bdb' } }).png().toBuffer();
    server = http.createServer((req, res) => {
      const p = req.url.split('?')[0];
      const send = (status, type, body) => { res.writeHead(status, { 'content-type': type }); res.end(body); };
      if (p === '/m/' || p === '/m') return send(200, 'text/html; charset=utf-8', html.manifestSite);
      if (p === '/m/maac0.json') return send(200, 'application/json', JSON.stringify(manifest()));
      if (p === '/m/img/logo.png' || p === '/m/img/cover.png' || p === '/p/cover.png' || p === '/p/icon.png') return send(200, 'image/png', png);
      if (p === '/p/' || p === '/p') return send(200, 'text/html', html.plain);
      if (p === '/notimage.png') return send(200, 'text/html', '<p>not an image</p>');
      if (p === '/hop') { res.writeHead(302, { location: '/p/' }); return res.end(); }
      if (p === '/big') { res.writeHead(200, { 'content-type': 'text/html' }); res.end(`<html>${'x'.repeat(2 * 1024 * 1024 + 10)}</html>`); return; }
      return send(404, 'text/html', '<h1>Not found</h1>');
    });
    await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
    base = `http://127.0.0.1:${server.address().port}`;
    const role = await M.Role.findOne({ key: 'sales_manager' });
    await admin.post('/api/admin/users').send({ name: 'Read Only', email: 'readonly@test.local', password: 'readonly-password-1', role: String(role._id) });
    readOnly = await login('readonly@test.local', 'readonly-password-1');
    await admin.post('/api/admin/categories').send({ name: 'Import Tools' });
  });
  after(async () => {
    delete process.env.IMPORT_ALLOW_PRIVATE;
    await new Promise((ok) => server.close(ok));
  });

  let fromManifest;
  test('reads a project from its maac0.json manifest (linked from the page)', async () => {
    const res = await admin.post('/api/admin/import/read').send({ url: `${base}/m/` });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    fromManifest = res.body;
    assert.equal(res.body.source, 'manifest');
    assert.equal(res.body.product.name, 'Fixture Pilot');
    assert.equal(res.body.product.maturity, 'beta');
    assert.equal(res.body.product.category, 'Import Tools');
    assert.equal(res.body.images.logo, `${base}/m/img/logo.png`); // relative to the manifest
    assert.deepEqual(res.body.sections.map((s) => s.type), ['featuresGrid', 'workflow', 'faq', 'cta']);
    assert.equal(res.body.sections[3].data.primaryCta.url, '/contact?type=demo&product=fixture-pilot');
    assert.equal(await M.Product.countDocuments({ name: 'Fixture Pilot' }), 0); // read saves nothing
  });

  test('reads a plain HTML page conservatively, following redirects', async () => {
    const res = await admin.post('/api/admin/import/read').send({ url: `${base}/hop` });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const r = res.body;
    assert.equal(r.source, 'page');
    assert.equal(r.finalUrl, `${base}/p/`);
    assert.equal(r.product.name, 'PlainApp');
    assert.equal(r.product.tagline, 'PlainApp sends invoices and chases payments for you.');
    assert.match(r.product.description, /get paid on time/);
    assert.equal(r.images.logo, `${base}/p/icon.png`); // .ico skipped
    assert.equal(r.images.coverImage, `${base}/p/cover.png`);
    assert.equal(r.product.demoUrl, 'https://plainapp.example/demo');
    assert.equal(r.product.cta.primary.label, 'Book a demo');
    assert.equal(r.product.cta.secondary.url, 'https://plainapp.example/signup');
    const byType = Object.fromEntries(r.sections.map((s) => [s.type, s.data]));
    assert.deepEqual(byType.featuresGrid.items.map((i) => i.title), ['Smart reminders', 'Online payments', 'Reports']);
    assert.deepEqual(byType.workflow.steps.map((i) => i.title), ['Connect', 'Send']);
    assert.equal(byType.faq.items.length, 2);
    assert.equal(byType.cta.heading, 'Get paid faster');
    assert.ok(r.warnings.some((w) => /category/i.test(w)));
    assert.ok(!JSON.stringify(r).includes('evil'));
  });

  test('pages over 2 MB and missing pages give a plain message', async () => {
    const big = await admin.post('/api/admin/import/read').send({ url: `${base}/big` });
    assert.equal(big.status, 400);
    assert.match(big.body.message, /too large/);
    const missing = await admin.post('/api/admin/import/read').send({ url: `${base}/nothing-here` });
    assert.equal(missing.status, 400);
    assert.match(missing.body.message, /404/);
  });

  let created;
  test('apply creates a hidden product with published sections, stored pictures and a unique slug', async () => {
    const res = await admin.post('/api/admin/import/apply').send({ ...fromManifest, url: `${base}/m/` });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.created, true);
    assert.equal(res.body.sectionsAs, 'published');
    created = await M.Product.findById(res.body.productId).populate('category').lean();
    assert.equal(created.status, 'draft');
    assert.equal(created.slug, 'fixture-pilot');
    assert.equal(created.category.name, 'Import Tools');
    assert.equal(created.source.method, 'manifest');
    assert.equal(created.source.url, `${base}/m/`);
    assert.match(created.logo, /^\/uploads\/.+\.webp$/);
    assert.match(created.coverImage, /^\/uploads\/.+\.webp$/);
    assert.equal(await M.Media.countDocuments({ url: { $in: [created.logo, created.coverImage] } }), 2);
    const secs = await M.Section.find({ ownerType: 'Product', owner: created._id }).sort({ order: 1 }).lean();
    assert.deepEqual(secs.map((s) => s.type), ['featuresGrid', 'workflow', 'faq', 'cta']);
    assert.equal((await request(app).get(`/api/public/products/${created.slug}`)).status, 404); // hidden from visitors

    const again = await admin.post('/api/admin/import/apply').send({ ...fromManifest, url: `${base}/m/`, images: {}, product: { ...fromManifest.product, category: 'No Such Category', status: 'published' } });
    assert.equal(again.status, 201, JSON.stringify(again.body));
    assert.equal(again.body.slug, 'fixture-pilot-2');
    assert.ok(again.body.warnings.some((w) => /No Such Category/.test(w)));
    const second = await M.Product.findById(again.body.productId).lean();
    assert.equal(second.status, 'draft'); // never created live
    assert.equal(second.category, undefined);
    assert.equal(second.cta.primary.url, '/contact?type=demo&product=fixture-pilot-2'); // the demo button follows the new address
  });

  test('apply with productId updates only the chosen fields, puts sections in the editor draft and keeps the status', async () => {
    const made = await admin.post('/api/admin/products').send({ name: 'Existing Pilot', tagline: 'Old words', description: 'Keep me', status: 'published', maturity: 'live' });
    assert.equal(made.status, 201);
    const id = made.body._id;
    await admin.post('/api/admin/sections').send({ ownerType: 'Product', owner: id, type: 'richText', data: { heading: 'Our own text', body: 'x' } });
    const body = { ...fromManifest, url: `${base}/m/`, productId: id, include: { fields: ['tagline', 'maturity'], images: false, sections: true } };
    const res = await admin.post('/api/admin/import/apply').send(body);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.created, false);
    assert.equal(res.body.sectionsAs, 'draft');
    const p = await M.Product.findById(id).lean();
    assert.equal(p.tagline, 'Plan projects and finish them.');
    assert.equal(p.maturity, 'beta');
    assert.equal(p.name, 'Existing Pilot');
    assert.equal(p.description, 'Keep me');
    assert.equal(p.status, 'published');
    assert.equal(p.logo, undefined);
    assert.equal(p.source.method, 'manifest');
    const live = await M.Section.find({ ownerType: 'Product', owner: id }).lean();
    assert.deepEqual(live.map((s) => s.type), ['richText']); // nothing published
    const draft = await M.BuilderDraft.findOne({ ownerType: 'Product', owner: id }).lean();
    assert.deepEqual(draft.sections.map((s) => s.type), ['richText', 'featuresGrid', 'workflow', 'faq', 'cta']);
    // Updating again replaces the imported sections instead of adding them twice.
    assert.equal((await admin.post('/api/admin/import/apply').send(body)).status, 200);
    const draft2 = await M.BuilderDraft.findOne({ ownerType: 'Product', owner: id }).lean();
    assert.equal(draft2.sections.length, 5);
    // The website's demo link (product=fixture-pilot) is pointed at this product's own address.
    assert.equal((await admin.post('/api/admin/import/apply').send({ ...body, include: { fields: ['cta'], images: false, sections: true } })).status, 200);
    const p2 = await M.Product.findById(id).lean();
    assert.equal(p2.cta.primary.url, '/contact?type=demo&product=existing-pilot');
    const draft3 = await M.BuilderDraft.findOne({ ownerType: 'Product', owner: id }).lean();
    assert.equal(draft3.sections.find((s) => s.type === 'cta').data.primaryCta.url, '/contact?type=demo&product=existing-pilot');
  });

  test('invalid section data is rejected with the field path', async () => {
    const res = await admin.post('/api/admin/import/apply').send({ url: `${base}/m/`, product: { name: 'Bad Sections' }, sections: [{ type: 'faq', data: { items: [{ question: 'Q?' }] } }] });
    assert.equal(res.status, 400);
    assert.ok(res.body.errors.some((e) => e.path.startsWith('sections.0.data.items.0')));
    assert.equal(await M.Product.countDocuments({ name: 'Bad Sections' }), 0);
  });

  test('a picture link that is not a picture becomes a warning, not a failure', async () => {
    const res = await admin.post('/api/admin/import/apply').send({ url: `${base}/p/`, product: { name: 'No Picture' }, images: { logo: `${base}/notimage.png` } });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.ok(res.body.warnings.some((w) => /logo could not be copied/.test(w)));
  });

  test('read-only roles cannot import', async () => {
    assert.equal((await readOnly.post('/api/admin/import/read').send({ url: `${base}/p/` })).status, 403);
    assert.equal((await readOnly.post('/api/admin/import/apply').send({ url: `${base}/p/`, product: { name: 'Nope' } })).status, 403);
  });

  test('SSRF: only public http(s) links are fetched', async () => {
    const { isPrivateIp, allowPrivateForTests } = await import('../src/lib/safeFetch.js');
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1']) {
      assert.equal(isPrivateIp(ip), true, ip);
    }
    for (const ip of ['8.8.8.8', '76.76.21.21', '2606:4700:4700::1111']) assert.equal(isPrivateIp(ip), false, ip);

    for (const url of ['ftp://example.com/x', 'file:///etc/passwd', 'javascript:alert(1)', 'gopher://example.com']) {
      const res = await admin.post('/api/admin/import/read').send({ url });
      assert.equal(res.status, 400, url);
      assert.match(res.body.message, /https:\/\//);
    }
    process.env.IMPORT_ALLOW_PRIVATE = '0';
    try {
      for (const url of ['http://10.0.0.1/', 'http://169.254.169.254/latest/meta-data/', 'http://127.0.0.1/', 'http://localhost/', 'http://[::1]/', 'http://user:pw@example.com/']) {
        const res = await admin.post('/api/admin/import/read').send({ url });
        assert.equal(res.status, 400, url);
      }
      const local = await admin.post('/api/admin/import/read').send({ url: `${base}/p/` });
      assert.equal(local.status, 400); // the fixture server itself is loopback
      const img = await admin.post('/api/admin/import/apply').send({ url: 'https://example.com/', product: { name: 'Blocked Picture' }, images: { logo: 'http://127.0.0.1/logo.png' } });
      assert.equal(img.status, 201);
      assert.ok(img.body.warnings.some((w) => /logo could not be copied/.test(w)));
    } finally {
      process.env.IMPORT_ALLOW_PRIVATE = '1';
    }
    // The test allowance is ignored outside NODE_ENV=test.
    process.env.NODE_ENV = 'production';
    try {
      assert.equal(allowPrivateForTests(), false);
      const res = await admin.post('/api/admin/import/read').send({ url: 'http://127.0.0.1/' });
      assert.equal(res.status, 400);
      assert.match(res.body.message, /private or internal/);
    } finally {
      process.env.NODE_ENV = 'test';
    }
  });
});

// ---------------- product owner portal: invitations, forgot password, scoping, review ----------------
const mailer = await import('../src/lib/mailer.js');
const { sha256 } = await import('../src/lib/util.js');
const { default: portalEnv } = await import('../src/config/env.js'); // LEAD_NOTIFY_TO (from .env) also gets review emails
const lastMailTo = (email) => [...mailer.outbox].reverse().find((m) => m.to.includes(email));
const tokenFrom = (link) => new URL(link).searchParams.get('token');
const csrf = (req) => req.set('X-Requested-With', 'fetch');

describe('product owner portal', () => {
  let ownerRole, taskpilot, other, owner, ownerId, ownerToken;
  const OWNER = 'asha@taskpilot.test';

  before(async () => {
    ownerRole = await M.Role.findOne({ key: 'product_owner' });
    assert.ok(ownerRole, 'built-in Product owner access level exists');
    taskpilot = (await admin.post('/api/admin/products').send({ name: 'TaskPilot', tagline: 'Old tagline', status: 'draft', maturity: 'beta' })).body;
    other = (await admin.post('/api/admin/products').send({ name: 'Other Product', status: 'published' })).body;
    // An existing feature section whose heading and look must survive approval.
    const sec = await admin.post('/api/admin/sections').send({ ownerType: 'Product', owner: taskpilot._id, type: 'featuresGrid', data: { heading: 'Why teams love it', style: { tone: 'muted' }, items: [{ title: 'Old feature' }] } });
    assert.equal(sec.status, 201, JSON.stringify(sec.body));
    await admin.post('/api/admin/sections').send({ ownerType: 'Product', owner: taskpilot._id, type: 'hero', data: { heading: 'TaskPilot' } });
  });

  test('invite: product owner needs a product; email is sent with a one-time link; token stored hashed for 7 days', async () => {
    const noProduct = await admin.post('/api/admin/users/invite').send({ name: 'Asha', email: OWNER, role: String(ownerRole._id) });
    assert.equal(noProduct.status, 400);
    const res = await admin.post('/api/admin/users/invite').send({ name: 'Asha Rao', email: OWNER, role: String(ownerRole._id), products: [taskpilot._id] });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    ownerId = res.body.user._id;
    // SMTP is not set up in tests: the admin gets the link to pass on, and the message is still composed.
    assert.equal(res.body.emailSent, false);
    assert.equal(res.body.reason, 'not_configured');
    assert.match(res.body.link, /\/account\/set-password\?token=/);
    const mail = lastMailTo(OWNER);
    assert.match(mail.subject, /You've been invited to add TaskPilot to the MAAC0 website — Set your password/);
    assert.ok(mail.html.includes(res.body.link.replace(/&/g, '&amp;')));
    const token = tokenFrom(res.body.link);
    const stored = await M.AuthToken.findOne({ user: ownerId }).lean();
    assert.equal(stored.tokenHash, sha256(token));
    assert.notEqual(stored.tokenHash, token);
    assert.equal(stored.purpose, 'invite');
    const days = (new Date(stored.expiresAt) - Date.now()) / 86400000;
    assert.ok(days > 6.9 && days <= 7, String(days));
    const u = await M.User.findById(ownerId).lean();
    assert.equal(u.invitePending, true);
    assert.equal(u.passwordHash, undefined);
    // Duplicate email
    assert.equal((await admin.post('/api/admin/users/invite').send({ name: 'Again', email: OWNER, role: String(ownerRole._id), products: [taskpilot._id] })).status, 409);
    assert.ok(await M.AuditLog.exists({ action: 'invite', resourceId: ownerId }));
  });

  test('resend replaces the link; set password works once, then sign-in works', async () => {
    const first = (await M.AuthToken.findOne({ user: ownerId }).lean()).tokenHash;
    const again = await admin.post(`/api/admin/users/${ownerId}/resend-invite`);
    assert.equal(again.status, 200, JSON.stringify(again.body));
    ownerToken = tokenFrom(again.body.link);
    assert.notEqual(sha256(ownerToken), first);
    assert.equal(await M.AuthToken.countDocuments({ user: ownerId }), 1); // the old link no longer works
    assert.ok(await M.AuditLog.exists({ action: 'resend_invite', resourceId: ownerId }));

    // Not able to sign in before choosing a password.
    assert.equal((await csrf(request(app).post('/api/auth/login')).send({ email: OWNER, password: 'anything-long-1' })).status, 401);

    const info = await request(app).get(`/api/auth/password-link?token=${ownerToken}`);
    assert.equal(info.status, 200);
    assert.deepEqual(info.body.products, ['TaskPilot']);
    assert.equal(info.body.purpose, 'invite');
    assert.equal((await request(app).get('/api/auth/password-link?token=not-a-real-token-at-all-123')).status, 410);

    assert.equal((await csrf(request(app).post('/api/auth/set-password')).send({ token: ownerToken, password: 'short' })).status, 400);
    const set = await csrf(request(app).post('/api/auth/set-password')).send({ token: ownerToken, password: 'asha-password-1' });
    assert.equal(set.status, 200, JSON.stringify(set.body));
    assert.equal(set.body.user.home, '/admin/my-products');
    assert.match(set.headers['set-cookie'][0], /sid=/);
    assert.equal((await csrf(request(app).post('/api/auth/set-password')).send({ token: ownerToken, password: 'asha-password-2' })).status, 410); // single use
    assert.ok(await M.AuditLog.exists({ action: 'set_password', resourceId: ownerId }));
    owner = await login(OWNER, 'asha-password-1');
    const me = await owner.get('/api/auth/me');
    assert.equal(me.body.user.role.key, 'product_owner');
    assert.deepEqual(me.body.user.products.map(String), [taskpilot._id]);
    // Accepted invitations cannot be resent or cancelled.
    assert.equal((await admin.post(`/api/admin/users/${ownerId}/cancel-invite`)).status, 400);
  });

  test('expired links are refused; cancelling an invitation removes the person and the link', async () => {
    const role = await M.Role.findOne({ key: 'content_manager' });
    const inv = await admin.post('/api/admin/users/invite').send({ name: 'Cancel Me', email: 'cancel@test.local', role: String(role._id) });
    assert.equal(inv.status, 201);
    assert.match(lastMailTo('cancel@test.local').subject, /invited to the MAAC0 website admin/);
    const token = tokenFrom(inv.body.link);
    await M.AuthToken.updateOne({ tokenHash: sha256(token) }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    assert.equal((await csrf(request(app).post('/api/auth/set-password')).send({ token, password: 'cancel-password-1' })).status, 410);
    const res = await admin.post(`/api/admin/users/${inv.body.user._id}/cancel-invite`);
    assert.equal(res.status, 200);
    assert.equal(await M.User.exists({ email: 'cancel@test.local' }), null);
    assert.equal(await M.AuthToken.countDocuments({ user: inv.body.user._id }), 0);
    assert.ok(await M.AuditLog.exists({ action: 'cancel_invite', resourceId: inv.body.user._id }));
  });

  test('forgot password: same answer for unknown emails, link works once and ends other sessions', async () => {
    const before = mailer.outbox.length;
    const unknown = await csrf(request(app).post('/api/auth/forgot-password')).send({ email: 'nobody@test.local' });
    const known = await csrf(request(app).post('/api/auth/forgot-password')).send({ email: OWNER });
    assert.equal(unknown.status, 200);
    assert.equal(known.status, 200);
    assert.deepEqual(unknown.body, known.body); // never reveals whether an account exists
    assert.equal(mailer.outbox.length, before + 1);
    const mail = lastMailTo(OWNER);
    assert.match(mail.subject, /Choose a new password/);
    const token = mail.text.match(/token=([\w-]+)/)[1];
    const stored = await M.AuthToken.findOne({ tokenHash: sha256(token) }).lean();
    assert.equal(stored.purpose, 'reset');
    assert.ok((new Date(stored.expiresAt) - Date.now()) / 60000 <= 60);

    const otherSession = await login(OWNER, 'asha-password-1');
    const res = await csrf(request(app).post('/api/auth/set-password')).send({ token, password: 'asha-password-new' });
    assert.equal(res.status, 200);
    assert.equal((await otherSession.get('/api/auth/me')).status, 401); // other sessions ended
    assert.equal((await csrf(request(app).post('/api/auth/set-password')).send({ token, password: 'asha-password-xyz' })).status, 410);
    assert.equal((await csrf(request(app).post('/api/auth/login')).send({ email: OWNER, password: 'asha-password-1' })).status, 401);
    owner = await login(OWNER, 'asha-password-new');
  });

  test('a product owner can only reach their own product, the portal and picture upload', async () => {
    const list = await owner.get('/api/admin/portal/products');
    assert.equal(list.status, 200);
    assert.deepEqual(list.body.items.map((p) => p.name), ['TaskPilot']);
    assert.equal(list.body.items[0].submission.label, 'Not started');
    assert.equal((await owner.get(`/api/admin/portal/products/${other._id}`)).status, 403);
    assert.equal((await owner.put(`/api/admin/portal/products/${other._id}`).send({ data: { name: 'Hacked' } })).status, 403);
    assert.equal((await owner.post(`/api/admin/portal/products/${other._id}/submit`).send({ data: { name: 'Hacked', tagline: 'x' } })).status, 403);
    for (const url of ['/api/admin/products', `/api/admin/products/${taskpilot._id}`, '/api/admin/settings', '/api/admin/users', '/api/admin/options', '/api/admin/dashboard', `/api/admin/sections?ownerType=Product&owner=${taskpilot._id}`, '/api/admin/reviews', `/api/admin/builder/Product/${taskpilot._id}`, '/api/admin/audit']) {
      assert.equal((await owner.get(url)).status, 403, url);
    }
    assert.equal((await owner.put(`/api/admin/products/${taskpilot._id}`).send({ name: 'x' })).status, 403);
    assert.equal((await owner.post(`/api/admin/builder/Product/${taskpilot._id}/publish`).send({ sections: [] })).status, 403);
    assert.equal((await owner.post(`/api/admin/reviews/${taskpilot._id}/approve`).send({ mode: 'live' })).status, 403);
    assert.equal((await owner.put('/api/admin/settings').send({ siteName: 'x' })).status, 403);
    // Pictures: upload works, and the library only shows their own uploads.
    const sharp = (await import('sharp')).default;
    const png = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#88aaff' } }).png().toBuffer();
    const adminPic = await admin.post('/api/admin/media/upload').attach('files', png, 'admin.png');
    assert.equal(adminPic.status, 201);
    const up = await owner.post('/api/admin/media/upload').attach('files', png, 'taskpilot-board.png');
    assert.equal(up.status, 201, JSON.stringify(up.body));
    const media = await owner.get('/api/admin/media');
    assert.equal(media.status, 200);
    assert.deepEqual(media.body.items.map((m) => m._id), [up.body.items[0]._id]);
    assert.equal((await owner.del(`/api/admin/media/${adminPic.body.items[0]._id}`)).status, 403);
  });

  let shot;
  test('save draft does not touch the product; send for review checks the form and emails reviewers', async () => {
    const open = await owner.get(`/api/admin/portal/products/${taskpilot._id}`);
    assert.equal(open.status, 200);
    assert.equal(open.body.form.name, 'TaskPilot');
    assert.equal(open.body.form.tagline, 'Old tagline');
    assert.deepEqual(open.body.form.features.map((f) => f.title), ['Old feature']); // pre-filled from its sections
    shot = (await owner.get('/api/admin/media')).body.items[0].url;
    const data = {
      ...open.body.form,
      tagline: 'Plan, assign and track team work in one place.',
      description: 'TaskPilot helps small teams plan work.',
      websiteUrl: 'https://taskpilot.example.com',
      features: [{ icon: '✓', title: 'Boards', description: 'Drag tasks between columns.' }, { title: 'Reminders', description: 'Never miss a due date.' }, { title: '', description: '' }],
      steps: [{ title: 'Create a board', description: '' }, { title: 'Invite your team', description: '' }],
      faq: [{ question: 'Is there a free plan?', answer: 'Yes, for up to 5 people.' }],
      screenshots: [{ image: shot, caption: 'The board view' }],
      banner: { heading: 'Ready to try TaskPilot?', body: 'Start in two minutes.' },
      cta: { primary: { label: 'Start free', url: 'https://taskpilot.example.com/signup' }, secondary: { label: '', url: '' } },
      tags: ['tasks', 'teams'],
      maturity: 'live',
    };
    const saved = await owner.put(`/api/admin/portal/products/${taskpilot._id}`).send({ data });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.equal(saved.body.submission.label, 'Draft saved');
    assert.equal(saved.body.form.features.length, 2); // the empty row is dropped
    const live = (await admin.get(`/api/admin/products/${taskpilot._id}`)).body;
    assert.equal(live.tagline, 'Old tagline');
    assert.equal(live.submission, undefined); // never sent with the product
    // Bad input is refused, and send for review needs the basics.
    assert.equal((await owner.put(`/api/admin/portal/products/${taskpilot._id}`).send({ data: { ...data, websiteUrl: 'javascript:alert(1)' } })).status, 400);
    const missing = await owner.post(`/api/admin/portal/products/${taskpilot._id}/submit`).send({ data: { ...data, tagline: '', faq: [{ question: 'Q?', answer: '' }] } });
    assert.equal(missing.status, 400);
    assert.deepEqual(missing.body.errors.map((e) => e.path).sort(), ['faq.0.answer', 'tagline']);

    const before = mailer.outbox.length;
    const sent = await owner.post(`/api/admin/portal/products/${taskpilot._id}/submit`).send({ data });
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    assert.equal(sent.body.submission.label, 'Waiting for review');
    // Nobody in Settings → enquiry emails (and no LEAD_NOTIFY_TO), so the Super Admins are told.
    const note = mailer.outbox.slice(before).find((m) => /waiting for your review/.test(m.subject));
    assert.ok(note);
    assert.deepEqual(note.to, portalEnv.leadNotifyTo.length ? portalEnv.leadNotifyTo : ['root@test.local']);
    // Locked while waiting; taking it back unlocks it.
    assert.equal((await owner.put(`/api/admin/portal/products/${taskpilot._id}`).send({ data })).status, 409);
    assert.equal((await owner.post(`/api/admin/portal/products/${taskpilot._id}/withdraw`)).body.submission.label, 'Draft saved');
    // With people in Settings, they get the email instead.
    await admin.put('/api/admin/settings').send({ leadNotifyEmails: ['reviews@test.local'] });
    assert.equal((await owner.post(`/api/admin/portal/products/${taskpilot._id}/submit`).send({ data })).status, 200);
    assert.deepEqual(lastMailTo('reviews@test.local').to, ['reviews@test.local', ...portalEnv.leadNotifyTo]);
    await admin.put('/api/admin/settings').send({ leadNotifyEmails: [] });
  });

  test('ask for changes: the owner sees the note and gets an email', async () => {
    const list = await admin.get('/api/admin/reviews');
    assert.equal(list.body.count, 1);
    assert.equal(list.body.items[0].by.email, OWNER);
    const review = await admin.get(`/api/admin/reviews/${taskpilot._id}`);
    assert.equal(review.status, 200);
    assert.equal(review.body.current.tagline, 'Old tagline');
    assert.equal(review.body.submitted.tagline, 'Plan, assign and track team work in one place.');
    assert.equal((await admin.post(`/api/admin/reviews/${taskpilot._id}/request-changes`).send({ note: '' })).status, 400);
    const res = await admin.post(`/api/admin/reviews/${taskpilot._id}/request-changes`).send({ note: 'Please add a second screenshot.' });
    assert.equal(res.status, 200);
    const mine = (await owner.get('/api/admin/portal/products')).body.items[0];
    assert.equal(mine.submission.status, 'changes_requested');
    assert.equal(mine.submission.note, 'Please add a second screenshot.');
    const mail = lastMailTo(OWNER);
    assert.match(mail.subject, /TaskPilot: please make a few changes/);
    assert.match(mail.text, /Please add a second screenshot\./);
    assert.equal((await admin.get('/api/admin/reviews')).body.count, 0);
    assert.equal((await admin.post(`/api/admin/reviews/${taskpilot._id}/approve`).send({ mode: 'live' })).status, 409); // nothing waiting
  });

  test('approve and put live: fields and sections are filled in, visibility stays the same', async () => {
    const form = (await owner.get(`/api/admin/portal/products/${taskpilot._id}`)).body.form;
    form.screenshots.push({ image: shot, caption: 'Second view' });
    assert.equal((await owner.post(`/api/admin/portal/products/${taskpilot._id}/submit`).send({ data: form })).status, 200);
    const res = await admin.post(`/api/admin/reviews/${taskpilot._id}/approve`).send({ mode: 'live' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const p = (await admin.get(`/api/admin/products/${taskpilot._id}`)).body;
    assert.equal(p.tagline, 'Plan, assign and track team work in one place.');
    assert.equal(p.maturity, 'live');
    assert.equal(p.websiteUrl, 'https://taskpilot.example.com');
    assert.deepEqual(p.tags, ['tasks', 'teams']);
    assert.equal(p.cta.primary.label, 'Start free');
    assert.equal(p.status, 'draft'); // visibility never changes
    const secs = await M.Section.find({ ownerType: 'Product', owner: taskpilot._id }).sort({ order: 1 }).lean();
    // New sections go in page order (… how it works → numbers → screenshots …); existing ones keep their place.
    assert.deepEqual(secs.map((s) => s.type), ['featuresGrid', 'hero', 'workflow', 'gallery', 'faq', 'cta']);
    const fg = secs[0];
    assert.equal(fg.data.heading, 'Why teams love it'); // kept
    assert.equal(fg.data.style.tone, 'muted'); // kept
    assert.deepEqual(fg.data.items.map((i) => i.title), ['Boards', 'Reminders']);
    assert.equal(secs.find((s) => s.type === 'gallery').data.items.length, 2);
    assert.deepEqual(secs.find((s) => s.type === 'workflow').data.steps.map((s) => s.title), ['Create a board', 'Invite your team']);
    const cta = secs.find((s) => s.type === 'cta').data;
    assert.equal(cta.heading, 'Ready to try TaskPilot?');
    assert.equal(cta.primaryCta.url, 'https://taskpilot.example.com/signup');
    assert.match(lastMailTo(OWNER).subject, /Your changes to TaskPilot were approved/);
    assert.equal((await owner.get('/api/admin/portal/products')).body.items[0].submission.label, 'Approved');
    assert.ok(await M.ContentVersion.exists({ ownerType: 'Product', owner: taskpilot._id })); // a restore point in "Versions"
    assert.equal(await M.BuilderDraft.exists({ ownerType: 'Product', owner: taskpilot._id }), null);
  });

  test('approve, check the page first: section changes wait in the page editor draft', async () => {
    const form = (await owner.get(`/api/admin/portal/products/${taskpilot._id}`)).body.form;
    assert.equal(form.tagline, 'Plan, assign and track team work in one place.'); // starts from the approved product
    form.features = [{ icon: '', title: 'Calendar', description: 'See every due date.' }];
    form.tagline = 'Team work, sorted.';
    assert.equal((await owner.post(`/api/admin/portal/products/${taskpilot._id}/submit`).send({ data: form })).status, 200);
    const res = await admin.post(`/api/admin/reviews/${taskpilot._id}/approve`).send({ mode: 'draft' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.editUrl, `/admin/builder/Product/${taskpilot._id}`);
    const live = await M.Section.findOne({ ownerType: 'Product', owner: taskpilot._id, type: 'featuresGrid' }).lean();
    assert.deepEqual(live.data.items.map((i) => i.title), ['Boards', 'Reminders']); // page unchanged until published
    const draft = await M.BuilderDraft.findOne({ ownerType: 'Product', owner: taskpilot._id }).lean();
    assert.deepEqual(draft.sections.find((s) => s.type === 'featuresGrid').data.items.map((i) => i.title), ['Calendar']);
    assert.equal(draft.sections.length, 6);
    const p = (await admin.get(`/api/admin/products/${taskpilot._id}`)).body;
    assert.equal(p.tagline, 'Team work, sorted.'); // product details apply straight away
    assert.equal(p.status, 'draft');
    // The editor's publish puts the drafted sections live.
    const pub = await admin.post(`/api/admin/builder/Product/${taskpilot._id}/publish`).send({ sections: draft.sections });
    assert.equal(pub.status, 200, JSON.stringify(pub.body));
    assert.deepEqual((await M.Section.findOne({ ownerType: 'Product', owner: taskpilot._id, type: 'featuresGrid' }).lean()).data.items.map((i) => i.title), ['Calendar']);
  });

  test('only people who can change products can approve', async () => {
    const sales = await login('sales@test.local', 'sales-password-1');
    assert.equal((await sales.get('/api/admin/reviews')).status, 200);
    assert.equal((await sales.post(`/api/admin/reviews/${taskpilot._id}/approve`).send({ mode: 'live' })).status, 403);
    assert.equal((await sales.post(`/api/admin/reviews/${taskpilot._id}/request-changes`).send({ note: 'x' })).status, 403);
    // The Product owner access level cannot be widened.
    assert.equal((await admin.put(`/api/admin/roles/${ownerRole._id}`).send({ permissions: ['products:write'] })).status, 400);
  });
});

// ---------------- projects: invite a developer, "Connect with Claude" keys, remote MCP at /api/mcp ----------------
describe('projects and the Claude connection', () => {
  const DEV = 'dev@nexora.test';
  let category, project, nexora, otherProduct, dev, devId, key;
  const listItem = async (id = project._id) => (await admin.get('/api/admin/projects')).body.items.find((p) => p._id === id);
  /** One JSON-RPC message to the remote MCP endpoint, the way Claude Code sends it. */
  const mcp = (bearer, method, params = {}, id = 1) => {
    const req = request(app).post('/api/mcp').set('Accept', 'application/json, text/event-stream').set('Content-Type', 'application/json');
    if (bearer) req.set('Authorization', `Bearer ${bearer}`);
    return req.send({ jsonrpc: '2.0', id, method, params });
  };
  const call = async (bearer, name, args = {}) => {
    const res = await mcp(bearer, 'tools/call', { name, arguments: args });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const text = res.body.result.content[0].text;
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* plain text */
    }
    return { isError: !!res.body.result.isError, text, json };
  };
  const nexoraForm = (extra = {}) => ({
    name: 'Nexora',
    tagline: 'A marketing website that turns visitors into customers.',
    description: 'Nexora helps small teams launch a fast, good-looking marketing website.',
    maturity: 'beta',
    features: [{ icon: '⚡', title: 'Fast pages', description: 'Pages load quickly on every device.' }],
    faq: [{ question: 'Who is it for?', answer: 'Small teams that need a marketing website.' }],
    ...extra,
  });

  before(async () => {
    category = (await admin.post('/api/admin/categories').send({ name: 'Marketing' })).body;
    otherProduct = (await admin.post('/api/admin/products').send({ name: 'Untouchable', tagline: 'Stays as it is', status: 'published' })).body;
  });

  test('create a project: a new hidden product, the developer is invited as a Product owner, the email has no key', async () => {
    assert.equal((await admin.post('/api/admin/projects').send({ developerName: 'Dev', developerEmail: DEV })).status, 400); // name needed for a new product
    const taken = await admin.post('/api/admin/projects').send({ name: 'Nexora', developerName: 'Root', developerEmail: 'root@test.local' });
    assert.equal(taken.status, 409); // a Super Admin's email can't become a developer
    assert.equal(taken.body.errors[0].path, 'developerEmail');
    assert.equal(await M.Product.exists({ name: 'Nexora' }), null); // nothing was created

    const before = mailer.outbox.length;
    const res = await admin.post('/api/admin/projects').send({ name: 'Nexora', category: category._id, developerName: 'Dana Dev', developerEmail: DEV });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    project = res.body.project;
    assert.equal(project.status, 'invited');
    assert.equal(project.statusLabel, 'Invited');
    assert.equal(project.product.category, 'Marketing');
    assert.deepEqual(project.steps, ['Invited', 'Signed in', 'Connected to Claude', 'Draft saved', 'Waiting for review', 'Changes requested', 'Approved']);
    nexora = await M.Product.findById(project.product._id).lean();
    assert.equal(nexora.status, 'draft');
    assert.equal(String(nexora.category), category._id);
    const user = await M.User.findOne({ email: DEV }).populate('role').lean();
    devId = String(user._id);
    assert.equal(user.role.key, 'product_owner');
    assert.equal(user.invitePending, true);
    assert.deepEqual(user.products.map(String), [String(nexora._id)]);
    assert.match(res.body.link, /\/account\/set-password\?token=/); // SMTP is off in tests: the admin gets the link
    const mail = mailer.outbox.slice(before).find((m) => m.to.includes(DEV));
    assert.match(mail.subject, /invited to add Nexora/);
    assert.match(mail.text, /Connect with Claude/);
    assert.doesNotMatch(mail.text + mail.html, /maac0_/); // never a key in an email
    assert.ok(await M.AuditLog.exists({ action: 'create', resource: 'projects' }));

    // The same product can't get a second developer while it has one.
    const again = await admin.post('/api/admin/projects').send({ product: String(nexora._id), developerName: 'Other', developerEmail: 'other-dev@nexora.test' });
    assert.equal(again.status, 409);
    // People without access to team members can't see or create projects.
    const sales = await login('sales@test.local', 'sales-password-1');
    assert.equal((await sales.get('/api/admin/projects')).status, 403);
    assert.equal((await sales.post('/api/admin/projects').send({ name: 'X', developerName: 'X', developerEmail: 'x@x.test' })).status, 403);
  });

  test('resend invitation, set password → "Signed in"', async () => {
    const resent = await admin.post(`/api/admin/projects/${project._id}/resend-invite`);
    assert.equal(resent.status, 200, JSON.stringify(resent.body));
    assert.match(lastMailTo(DEV).text, /Connect with Claude/);
    const set = await csrf(request(app).post('/api/auth/set-password')).send({ token: tokenFrom(resent.body.link), password: 'dana-password-1' });
    assert.equal(set.status, 200, JSON.stringify(set.body));
    dev = await login(DEV, 'dana-password-1');
    assert.equal((await listItem()).statusLabel, 'Signed in');
    assert.equal((await admin.post(`/api/admin/projects/${project._id}/resend-invite`)).status, 400); // already signed in
  });

  test('Claude key: shown once, stored as a hash, a new key replaces the old one, turn off works', async () => {
    const id = nexora._id;
    const none = await dev.get(`/api/admin/portal/products/${id}/claude`);
    assert.equal(none.status, 200);
    assert.equal(none.body.on, false);
    assert.equal(none.body.mcpUrl, `${new URL(none.body.mcpUrl).origin}/api/mcp`);

    const first = await dev.post(`/api/admin/portal/products/${id}/claude`);
    assert.equal(first.status, 201, JSON.stringify(first.body));
    assert.match(first.body.secret, /^maac0_[\w-]{40,}$/);
    assert.equal(first.body.command, `claude mcp add --transport http maac0 ${first.body.mcpUrl} --header "Authorization: Bearer ${first.body.secret}"`);
    const stored = await M.ClaudeKey.findOne({ user: devId, product: id }).lean();
    assert.equal(stored.keyHash, sha256(first.body.secret));
    assert.equal(stored.prefix, first.body.secret.slice(0, 12));
    assert.ok(!JSON.stringify(stored).includes(first.body.secret));
    // Never shown again.
    const after = await dev.get(`/api/admin/portal/products/${id}/claude`);
    assert.equal(after.body.on, true);
    assert.equal(after.body.key.prefix, stored.prefix);
    assert.ok(!JSON.stringify(after.body).includes(first.body.secret));
    assert.ok(await M.AuditLog.exists({ action: 'create_claude_key', resourceId: String(id) }));

    // A new key: the old one stops working.
    const second = await dev.post(`/api/admin/portal/products/${id}/claude`);
    assert.notEqual(second.body.secret, first.body.secret);
    assert.equal((await mcp(first.body.secret, 'tools/list')).status, 401);
    assert.equal((await mcp(second.body.secret, 'tools/list')).status, 200);
    assert.equal(await M.ClaudeKey.countDocuments({ user: devId, product: id, revokedAt: null }), 1);

    // Turn off.
    const off = await dev.del(`/api/admin/portal/products/${id}/claude`);
    assert.equal(off.body.on, false);
    assert.equal((await mcp(second.body.secret, 'tools/list')).status, 401);
    // Only for their own products.
    assert.equal((await dev.post(`/api/admin/portal/products/${otherProduct._id}/claude`)).status, 403);
    assert.equal((await admin.post(`/api/admin/portal/products/${id}/claude`)).status, 403); // admins don't make keys for others

    key = (await dev.post(`/api/admin/portal/products/${id}/claude`)).body.secret;
  });

  test('wrong, missing or revoked keys get 401; cookies never work', async () => {
    assert.equal((await mcp(null, 'tools/list')).status, 401);
    assert.equal((await mcp('maac0_not-a-real-key-not-a-real-key-123', 'tools/list')).status, 401);
    const wrong = await mcp('Basic abc', 'tools/list');
    assert.equal(wrong.status, 401);
    assert.match(wrong.body.error.message, /Connect with Claude/);
    assert.match(wrong.headers['www-authenticate'], /Bearer/);
    // A signed-in admin's session cookie is not enough.
    const viaCookie = await admin.agent.post('/api/mcp').set('Accept', 'application/json, text/event-stream').send({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    assert.equal(viaCookie.status, 401);
  });

  test('MCP over HTTP: initialize, list tools, project info with the guidance; first use marks "Connected to Claude"', async () => {
    const init = await mcp(key, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    assert.equal(init.status, 200, JSON.stringify(init.body));
    assert.equal(init.body.result.serverInfo.name, 'maac0');
    assert.match(init.body.result.instructions, /Nexora/);
    assert.equal(init.headers['mcp-session-id'], undefined); // stateless

    const list = await mcp(key, 'tools/list');
    assert.equal(list.status, 200);
    const names = list.body.result.tools.map((t) => t.name).sort();
    assert.deepEqual(names, ['maac0_project_info', 'maac0_save_draft', 'maac0_send_for_review', 'maac0_upload_picture']);
    const save = list.body.result.tools.find((t) => t.name === 'maac0_save_draft');
    assert.ok(save.inputSchema.properties.form.properties.features, 'the form shape is described to Claude');

    const info = await call(key, 'maac0_project_info');
    assert.equal(info.isError, false);
    assert.equal(info.json.product.name, 'Nexora');
    assert.equal(info.json.reviewStatus, 'Not started');
    assert.equal(info.json.currentForm.name, 'Nexora');
    const guidance = info.json.guidance.join('\n');
    assert.match(guidance, /NEVER send placeholder numbers, testimonials or prices/);
    assert.match(guidance, /NEVER send secrets or environment values/);
    assert.match(guidance, /README, package\.json/);
    assert.match(guidance, /get their OK before saving/);

    const item = await listItem();
    assert.equal(item.statusLabel, 'Connected to Claude');
    assert.ok(item.claude.on);
    assert.ok(item.claude.lastUsedAt);
    assert.ok(item.lastUsedAt);
    assert.ok((await M.ClaudeKey.findOne({ keyHash: sha256(key) }).lean()).lastUsedAt);
  });

  let pictureUrl;
  test('upload a picture: images only, up to 5 MB, stored as the developer', async () => {
    const sharp = (await import('sharp')).default;
    const png = await sharp({ create: { width: 320, height: 200, channels: 3, background: '#3355ff' } }).png().toBuffer();
    const up = await call(key, 'maac0_upload_picture', { filename: 'hero.png', base64: png.toString('base64'), alt: 'Home page' });
    assert.equal(up.isError, false, up.text);
    pictureUrl = up.json.url;
    const media = await M.Media.findOne({ url: pictureUrl }).lean();
    assert.equal(String(media.uploadedBy), devId);
    assert.equal(media.folder, 'product-teams');
    assert.equal((await call(key, 'maac0_upload_picture', { filename: 'notes.txt', base64: Buffer.from('hello').toString('base64') })).isError, true);
    const fake = await call(key, 'maac0_upload_picture', { filename: 'fake.png', base64: Buffer.from('not a picture at all').toString('base64') });
    assert.equal(fake.isError, true);
    assert.match(fake.text, /not a valid image/);
    const big = await call(key, 'maac0_upload_picture', { filename: 'big.png', base64: Buffer.alloc(5 * 1024 * 1024 + 10).toString('base64') });
    assert.equal(big.isError, true);
    assert.match(big.text, /larger than 5 MB/);
  });

  test('save draft and send for review work like the portal; only the key\'s product is touched', async () => {
    const untouchedBefore = await M.Product.findById(otherProduct._id).select('+submission').lean();
    const bad = await call(key, 'maac0_save_draft', { form: nexoraForm({ websiteUrl: 'javascript:alert(1)' }) });
    assert.equal(bad.isError, true);
    // Extra arguments can't point the tool at another product.
    const saved = await call(key, 'maac0_save_draft', { form: nexoraForm({ coverImage: pictureUrl }), productId: otherProduct._id });
    assert.equal(saved.isError, false, saved.text);
    assert.match(saved.json.message, /Draft saved/);
    assert.equal(saved.json.reviewStatus, 'Draft saved');
    const portal = (await dev.get(`/api/admin/portal/products/${nexora._id}`)).body;
    assert.equal(portal.submission.label, 'Draft saved');
    assert.equal(portal.form.coverImage, pictureUrl);
    assert.equal((await admin.get(`/api/admin/products/${nexora._id}`)).body.tagline ?? '', ''); // the live product is not touched
    assert.equal((await listItem()).statusLabel, 'Draft saved');
    assert.ok(await M.AuditLog.exists({ action: 'save_draft', resourceId: String(nexora._id), summary: /via Claude/, userEmail: DEV }));

    const missing = await call(key, 'maac0_send_for_review', { form: nexoraForm({ tagline: '' }) });
    assert.equal(missing.isError, true);
    assert.match(missing.text, /tagline/);
    const before = mailer.outbox.length;
    const sent = await call(key, 'maac0_send_for_review'); // no form: sends the saved draft
    assert.equal(sent.isError, false, sent.text);
    assert.equal(sent.json.reviewStatus, 'Waiting for review');
    assert.ok(mailer.outbox.slice(before).some((m) => /Nexora: new details are waiting for your review/.test(m.subject)));
    assert.equal((await listItem()).statusLabel, 'Waiting for review');
    const locked = await call(key, 'maac0_save_draft', { form: nexoraForm() });
    assert.equal(locked.isError, true);
    assert.match(locked.text, /waiting for review/);
    assert.equal((await call(key, 'maac0_project_info')).json.canSaveDraft, false);

    const untouchedAfter = await M.Product.findById(otherProduct._id).select('+submission').lean();
    assert.deepEqual(untouchedAfter.submission, untouchedBefore.submission);
    assert.equal(untouchedAfter.tagline, 'Stays as it is');

    // Review flow continues as usual.
    assert.equal((await admin.post(`/api/admin/reviews/${nexora._id}/request-changes`).send({ note: 'Please add a screenshot.' })).status, 200);
    assert.equal((await listItem()).statusLabel, 'Changes requested');
    assert.equal((await call(key, 'maac0_project_info')).json.changesRequested, 'Please add a screenshot.');
    assert.equal((await call(key, 'maac0_send_for_review', { form: nexoraForm({ screenshots: [{ image: pictureUrl, caption: 'Home page' }] }) })).isError, false);
    assert.equal((await admin.post(`/api/admin/reviews/${nexora._id}/approve`).send({ mode: 'live' })).status, 200);
    assert.equal((await listItem()).statusLabel, 'Approved');
    assert.equal((await admin.get(`/api/admin/products/${nexora._id}`)).body.tagline, nexoraForm().tagline);
  });

  test('a key only works while the person still looks after the product', async () => {
    // A second product for the same developer (existing account: the product is added and they get an email).
    const before = mailer.outbox.length;
    const second = await admin.post('/api/admin/projects').send({ name: 'Nexora Mobile', developerName: 'Dana Dev', developerEmail: DEV });
    assert.equal(second.status, 201, JSON.stringify(second.body));
    assert.equal(second.body.project.statusLabel, 'Signed in');
    assert.ok(mailer.outbox.slice(before).some((m) => m.to.includes(DEV) && /added to Nexora Mobile/.test(m.subject) && !/maac0_/.test(m.text)));
    const mobileId = second.body.project.product._id;
    const mobileKey = (await dev.post(`/api/admin/portal/products/${mobileId}/claude`)).body.secret;
    // Each key sees only its own product.
    assert.equal((await call(mobileKey, 'maac0_project_info')).json.product.name, 'Nexora Mobile');
    assert.equal((await call(key, 'maac0_project_info')).json.product.name, 'Nexora');

    // Admin turns off Claude for Nexora: only that product's key stops.
    const off = await admin.post(`/api/admin/projects/${project._id}/turn-off-claude`);
    assert.equal(off.status, 200);
    assert.equal(off.body.turnedOff, 1);
    assert.equal(off.body.project.claude.on, false);
    assert.equal((await mcp(key, 'tools/list')).status, 401);
    assert.equal((await mcp(mobileKey, 'tools/list')).status, 200);

    // Unlinking the product on the Team page is enough to stop a key.
    await M.User.updateOne({ _id: devId }, { $pull: { products: new mongoose.Types.ObjectId(mobileId) } });
    assert.equal((await mcp(mobileKey, 'tools/list')).status, 401);
    await M.User.updateOne({ _id: devId }, { $addToSet: { products: new mongoose.Types.ObjectId(mobileId) } });
    assert.equal((await mcp(mobileKey, 'tools/list')).status, 200);

    // Remove developer: the product is unlinked and their keys stop working.
    const removed = await admin.post(`/api/admin/projects/${second.body.project._id}/remove-developer`);
    assert.equal(removed.status, 200);
    assert.equal(removed.body.project.statusLabel, 'No developer');
    assert.equal((await mcp(mobileKey, 'tools/list')).status, 401);
    const u = await M.User.findById(devId).lean();
    assert.deepEqual(u.products.map(String), [String(nexora._id)]); // still on their other project
    assert.ok(await M.AuditLog.exists({ action: 'remove_developer' }));

    // A switched-off account can't use a key either.
    const k3 = (await dev.post(`/api/admin/portal/products/${nexora._id}/claude`)).body.secret;
    assert.equal((await mcp(k3, 'tools/list')).status, 200);
    await M.User.updateOne({ _id: devId }, { $set: { active: false } });
    assert.equal((await mcp(k3, 'tools/list')).status, 401);
    await M.User.updateOne({ _id: devId }, { $set: { active: true } });
  });
});

// ---------------- rich product pages: more form parts, stable merging, update labels, "what changed" and undo ----------------
const PF = await import('../src/lib/productForm.js');
const { sectionDataSchemas } = await import('../src/validators/schemas.js');

describe('rich product pages from the form', () => {
  const richForm = (extra = {}) =>
    PF.compactForm(
      PF.productFormSchema.parse({
        name: 'Nexora',
        tagline: 'Marketing websites that turn visitors into customers.',
        features: [{ title: 'Fast pages' }],
        faq: [{ question: 'Who is it for?', answer: 'Small teams.' }],
        problem: { heading: 'Why websites stall', problem: 'Websites take weeks to change.', solution: 'Edit any page yourself in minutes.' },
        audiences: [{ icon: '🏢', title: 'Agencies', description: 'Launch client sites fast.' }],
        benefits: [{ title: 'Less waiting', description: 'Changes go live the same day.' }],
        differentiators: [{ title: 'Built for speed' }, { title: 'No lock-in' }, { title: 'Plain-language admin' }],
        comparison: { heading: 'Nexora and the old way', columns: ['', 'The old way', 'Nexora'], rows: [['Edit pages yourself', 'No', 'Yes'], ['', '', '']] },
        deepDives: [
          { heading: 'Visual editor', body: 'Change any section.', bullets: ['Drag to reorder', ' '] },
          { heading: 'Themes', body: 'One look for every page.', image: '/uploads/theme.png' },
          { heading: 'SEO', body: 'Search friendly by default.' },
        ],
        stats: [{ value: '18', label: 'Section types', source: 'The code' }],
        integrations: [{ name: 'MongoDB', description: 'Stores the content.' }, { name: 'Vercel' }],
        specs: [{ label: 'Sign-in', value: 'Email and password' }],
        video: { url: 'https://www.youtube.com/watch?v=abc', caption: 'A short tour' },
        steps: [{ title: 'Sign in' }],
        screenshots: [{ image: '/uploads/a.png', caption: 'Home' }],
        banner: { heading: 'Ready?' },
        ...extra,
      }),
    );

  test('new parts map onto existing section types, in page order, with stable markers', () => {
    const data = richForm();
    assert.deepEqual(PF.submitIssues(data), []);
    assert.equal(data.comparison.rows.length, 1); // the empty row is dropped
    assert.deepEqual(data.deepDives[0].bullets, ['Drag to reorder']);
    const handCards = { type: 'cards', name: 'Our team', enabled: true, data: { heading: 'Meet the team', items: [{ title: 'Asha' }] } };
    const handText = { type: 'textImage', name: '', enabled: true, data: { heading: 'Our story', body: 'Hand written.' } };
    const { sections, changes } = PF.mergeSections([{ type: 'hero', data: { heading: 'Nexora' } }, handText, handCards], PF.sectionPatchesFromForm(data));
    const anchor = (s) => s.data.style?.anchor || '';
    // The admin's own sections keep their place; the form's sections are added in page order around them.
    assert.deepEqual(sections.map((s) => `${s.type}${anchor(s) ? `#${anchor(s)}` : ''}`), [
      'hero', 'textImage', 'cards', 'textImage#the-problem', 'cards#who-its-for', 'featuresGrid', 'textImage#deep-dive-1', 'textImage#deep-dive-2', 'textImage#deep-dive-3',
      'benefits', 'cards#what-makes-it-different', 'table#comparison', 'workflow', 'stats', 'gallery', 'cards#works-with', 'specs', 'video', 'faq', 'cta',
    ]);
    assert.deepEqual(sections[1], handText);
    assert.deepEqual(sections[2], handCards);
    assert.ok(changes.every((c) => c.action === 'added'));
    const by = (a) => sections.find((s) => anchor(s) === a).data;
    assert.deepEqual([1, 2, 3].map((n) => by(`deep-dive-${n}`).imagePosition), ['right', 'left', 'right']); // pictures alternate sides
    assert.equal(by('what-makes-it-different').heading, 'Why Nexora');
    assert.equal(by('who-its-for').heading, 'Who it’s for');
    assert.deepEqual(by('comparison').columns, ['', 'The old way', 'Nexora']);
    assert.equal(by('the-problem').intro, 'Websites take weeks to change.');
    assert.equal(by('works-with').items[0].title, 'MongoDB'); // names without logos → cards
    assert.equal(sections.find((s) => s.type === 'video').data.videoUrl, 'https://www.youtube.com/watch?v=abc');
    // Every section is valid for its type.
    for (const s of sections) assert.ok(sectionDataSchemas[s.type].safeParse(s.data).success, s.type);
    // With a logo for every tool, "Works with" becomes a logo strip in the same place.
    const logos = PF.mergeSections(sections, PF.sectionPatchesFromForm(richForm({ integrations: [{ name: 'MongoDB', logo: '/uploads/m.svg' }] })));
    assert.equal(logos.sections.filter((s) => anchor(s) === 'works-with').length, 1);
    assert.equal(logos.sections.find((s) => anchor(s) === 'works-with').type, 'logos');
    assert.equal(logos.sections.findIndex((s) => anchor(s) === 'works-with'), 15);
  });

  test('a second approval updates the form’s own sections only: no duplicate deep dives, the admin’s heading and look are kept', () => {
    const first = PF.mergeSections([{ type: 'hero', data: {} }], PF.sectionPatchesFromForm(richForm())).sections;
    // The admin changes the look of the first deep dive and the heading of "Why Nexora", and adds a section of the same type.
    const edited = first.map((s) => {
      if (s.data.style?.anchor === 'deep-dive-1') return { ...s, data: { ...s.data, imagePosition: 'left', style: { ...s.data.style, tone: 'muted' } } };
      if (s.data.style?.anchor === 'what-makes-it-different') return { ...s, data: { ...s.data, heading: 'Why teams pick Nexora' } };
      return s;
    });
    edited.push({ type: 'textImage', name: '', enabled: true, data: { heading: 'Hand-made', style: { anchor: 'story' } } });
    const twoDives = richForm({ deepDives: [{ heading: 'Visual editor 2.0', body: 'Now with undo.' }, { heading: 'Themes', body: 'One look for every page.' }] });
    const { sections, changes } = PF.mergeSections(edited, PF.sectionPatchesFromForm(twoDives));
    const dives = sections.filter((s) => /^deep-dive-/.test(s.data.style?.anchor || ''));
    assert.deepEqual(dives.map((s) => s.data.heading), ['Visual editor 2.0', 'Themes']);
    assert.equal(dives[0].data.imagePosition, 'left'); // the admin's choice stays
    assert.equal(dives[0].data.style.tone, 'muted');
    assert.deepEqual(changes.filter((c) => c.action === 'removed').map((c) => c.part), ['deepDives']); // deep-dive-3 (made by the form) goes
    assert.equal(sections.find((s) => s.data.style?.anchor === 'what-makes-it-different').data.heading, 'Why teams pick Nexora');
    assert.ok(sections.some((s) => s.data.heading === 'Hand-made'));
    assert.equal(sections.length, edited.length - 1);
    // Sending the same again changes nothing and adds nothing.
    const again = PF.mergeSections(sections, PF.sectionPatchesFromForm(twoDives));
    assert.equal(again.changes.length, 0);
    assert.equal(again.sections.length, sections.length);
  });

  test('pre-fill reads the new parts back from the page', () => {
    const data = richForm({ pricing: [{ name: 'Starter', price: '₹999', period: 'month', features: ['1 site'] }], testimonials: [{ quote: 'Great.', author: 'Ravi', role: 'Owner' }] });
    const { sections } = PF.mergeSections([], PF.sectionPatchesFromForm(data));
    const records = PF.teamRecordsFromForm(data);
    const back = PF.formFromProduct({ name: 'Nexora', tagline: data.tagline }, sections, { plans: records.plans, testimonials: records.testimonials });
    for (const k of ['problem', 'audiences', 'benefits', 'differentiators', 'comparison', 'deepDives', 'stats', 'specs', 'video', 'pricing', 'testimonials']) {
      assert.deepEqual(back[k], data[k], k);
    }
    assert.deepEqual(back.integrations.map((x) => x.name), ['MongoDB', 'Vercel']);
    assert.deepEqual(PF.emptyParts(back).map((k) => PF.PART_LABELS[k]), ['Full description']);
    assert.ok(PF.emptyParts({ name: 'x' }).includes('comparison'));
  });

  test('incomplete optional parts are pointed out before sending for review', () => {
    const data = richForm({ comparison: { columns: ['', 'The old way', 'Nexora'], rows: [['', 'No', 'Yes']] }, stats: [{ value: '10' }], pricing: [{ name: 'Pro' }], testimonials: [{ quote: 'Nice' }] });
    const paths = PF.submitIssues(data).map((i) => i.path.join('.'));
    assert.deepEqual(paths.sort(), ['comparison.rows.0', 'pricing.0.price', 'stats.0.label', 'testimonials.0.author']);
  });
});

describe('updates after approval: labels, "what changed" note and undo', () => {
  let product, owner, ownerKey;
  const DEV2 = 'dev@lumen.test';
  const mcpCall = async (name, args = {}) => {
    const res = await request(app)
      .post('/api/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .set('Authorization', `Bearer ${ownerKey}`)
      .send({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const text = res.body.result.content[0].text;
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* plain text */
    }
    return { isError: !!res.body.result.isError, text, json };
  };
  const form = (extra = {}) => ({
    name: 'Lumen',
    tagline: 'Bright dashboards for small shops.',
    description: 'Lumen shows the numbers that matter.',
    features: [{ title: 'Daily summary', description: 'One email a day.' }],
    faq: [{ question: 'Is it hard to set up?', answer: 'No, it takes five minutes.' }],
    problem: { problem: 'Shop owners guess.', solution: 'Lumen shows the facts.' },
    differentiators: [{ title: 'Made for shops' }, { title: 'No setup' }, { title: 'Clear words' }],
    comparison: { columns: ['', 'Spreadsheets', 'Lumen'], rows: [['Updates by itself', 'No', 'Yes']] },
    deepDives: [{ heading: 'Daily summary', body: 'Read it with your coffee.' }, { heading: 'Alerts', body: 'Know when stock runs low.' }],
    pricing: [{ name: 'Starter', price: '₹499', period: 'month', features: ['1 shop'] }],
    testimonials: [{ quote: 'I finally know my numbers.', author: 'Meera', role: 'Shop owner' }],
    ...extra,
  });
  const projectItem = async () => (await admin.get('/api/admin/projects')).body.items.find((p) => p.product._id === String(product._id));
  const anchors = async () => (await M.Section.find({ ownerType: 'Product', owner: product._id }).sort({ order: 1 }).lean()).map((s) => `${s.type}${s.data?.style?.anchor ? `#${s.data.style.anchor}` : ''}`);

  before(async () => {
    const created = await admin.post('/api/admin/projects').send({ name: 'Lumen', developerName: 'Lu Dev', developerEmail: DEV2 });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    product = created.body.project.product;
    const token = tokenFrom(created.body.link);
    assert.equal((await csrf(request(app).post('/api/auth/set-password')).send({ token, password: 'lumen-password-1' })).status, 200);
    owner = await login(DEV2, 'lumen-password-1');
    ownerKey = (await owner.post(`/api/admin/portal/products/${product._id}/claude`)).body.secret;
    // The website team's own price plan: the form never touches it.
    await M.PricingPlan.create({ product: product._id, name: 'Enterprise', price: 'Contact us', status: 'published' });
  });

  test('first time: plain labels; Claude is told to write a long page and which parts are empty', async () => {
    const info = (await mcpCall('maac0_project_info')).json;
    assert.equal(info.isUpdate, false);
    assert.ok(info.guidance.some((g) => /COMPLETE, long, persuasive/.test(g)));
    assert.ok(info.guidance.some((g) => /never name a competitor/i.test(g)));
    assert.ok(info.emptyParts.includes('Comparison table'));
    const saved = await mcpCall('maac0_save_draft', { form: form() });
    assert.equal(saved.isError, false, saved.text);
    assert.equal(saved.json.saved.deepDives, 2);
    assert.ok(saved.json.emptyParts.includes('Numbers'));
    assert.equal((await projectItem()).statusLabel, 'Draft saved');
    const sent = await mcpCall('maac0_send_for_review', { changeNote: 'First version of the page.' });
    assert.equal(sent.isError, false, sent.text);
    assert.equal(sent.json.reviewStatus, 'Waiting for review');
    const res = await admin.post(`/api/admin/reviews/${product._id}/approve`).send({ mode: 'live' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(await anchors(), [
      'textImage#the-problem', 'featuresGrid', 'textImage#deep-dive-1', 'textImage#deep-dive-2', 'cards#what-makes-it-different', 'table#comparison', 'pricing', 'testimonials', 'faq',
    ]);
    const plans = await M.PricingPlan.find({ product: product._id }).sort({ order: 1 }).lean();
    assert.deepEqual(plans.map((p) => [p.name, p.status, !!p.fromProductTeam]), [['Enterprise', 'published', false], ['Starter', 'published', true]]);
    const quotes = await M.Testimonial.find({ product: product._id }).lean();
    assert.deepEqual(quotes.map((q) => [q.author, q.approved]), [['Meera', true]]);
    // The review form now starts from the approved page, including the plans and quotes the team sent.
    const portal = (await owner.get(`/api/admin/portal/products/${product._id}`)).body;
    assert.equal(portal.submission.label, 'Approved');
    assert.deepEqual(portal.form.pricing.map((p) => p.name), ['Starter']);
    assert.deepEqual(portal.form.deepDives.map((d) => d.heading), ['Daily summary', 'Alerts']);
  });

  let handId;
  test('an update: "Update in progress", "Update waiting for review", the what-changed note in the review and email', async () => {
    // The website team adds their own section and changes the look of one of the form's sections.
    handId = (await admin.post('/api/admin/sections').send({ ownerType: 'Product', owner: product._id, type: 'cards', data: { heading: 'Our partners', items: [{ title: 'Partner A' }] } })).body._id;
    assert.ok(handId);
    await M.Section.updateOne({ ownerType: 'Product', owner: product._id, 'data.style.anchor': 'deep-dive-1' }, { $set: { 'data.style.tone': 'muted' } });

    const info = (await mcpCall('maac0_project_info')).json;
    assert.equal(info.isUpdate, true);
    assert.ok(info.guidance.some((g) => /UPDATE/.test(g) && /currentForm/.test(g)));
    assert.ok(info.guidance.some((g) => /changeNote/.test(g)));
    const next = { ...info.currentForm, tagline: 'Bright, simple dashboards for small shops.', deepDives: [...info.currentForm.deepDives, { heading: 'Weekly report', body: 'A summary every Monday.' }] };
    assert.equal((await mcpCall('maac0_save_draft', { form: next })).json.reviewStatus, 'Update in progress');
    assert.equal((await projectItem()).statusLabel, 'Update in progress');
    assert.equal((await owner.get(`/api/admin/portal/products/${product._id}`)).body.submission.label, 'Update in progress');

    const tooLong = await mcpCall('maac0_send_for_review', { changeNote: 'x'.repeat(1001) });
    assert.equal(tooLong.isError, true);
    const before = mailer.outbox.length;
    // The portal sends the note too.
    const sent = await owner.post(`/api/admin/portal/products/${product._id}/submit`).send({ data: next, changeNote: 'New tagline and a Weekly report deep dive.' });
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    assert.equal(sent.body.submission.label, 'Update waiting for review');
    assert.equal((await projectItem()).statusLabel, 'Update waiting for review');
    const mail = mailer.outbox.slice(before).find((m) => /Lumen: an update is waiting for your review/.test(m.subject));
    assert.ok(mail, 'update email subject');
    assert.match(mail.text, /New tagline and a Weekly report deep dive\./);
    const list = (await admin.get('/api/admin/reviews')).body.items.find((x) => x._id === String(product._id));
    assert.equal(list.label, 'Update waiting for review');
    const review = (await admin.get(`/api/admin/reviews/${product._id}`)).body;
    assert.equal(review.submission.changeNote, 'New tagline and a Weekly report deep dive.');
    assert.equal(review.submission.isUpdate, true);
    assert.equal(review.undo.available, true);
    assert.equal(review.current.deepDives.length, 2);
    assert.equal(review.submitted.deepDives.length, 3);
    assert.ok(await M.AuditLog.exists({ action: 'submit_for_review', summary: /\(update\).*New tagline/ }));
  });

  test('approving the update again: no duplicate sections, hand-made sections and the admin’s look are kept', async () => {
    const res = await admin.post(`/api/admin/reviews/${product._id}/approve`).send({ mode: 'live' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(await anchors(), [
      'textImage#the-problem', 'featuresGrid', 'textImage#deep-dive-1', 'textImage#deep-dive-2', 'textImage#deep-dive-3', 'cards#what-makes-it-different', 'table#comparison', 'pricing', 'testimonials', 'faq', 'cards',
    ]);
    const dive1 = await M.Section.findOne({ ownerType: 'Product', owner: product._id, 'data.style.anchor': 'deep-dive-1' }).lean();
    assert.equal(dive1.data.style.tone, 'muted');
    assert.ok(await M.Section.exists({ ownerType: 'Product', owner: product._id, 'data.heading': 'Our partners' }));
    assert.equal(await M.PricingPlan.countDocuments({ product: product._id }), 2); // no duplicate plans
    assert.equal(await M.Testimonial.countDocuments({ product: product._id }), 1);
    assert.equal((await admin.get(`/api/admin/products/${product._id}`)).body.tagline, 'Bright, simple dashboards for small shops.');
  });

  test('undo: needs products:write, goes back to the version before the last approval (fields, sections, plans), once', async () => {
    const sales = await login('sales@test.local', 'sales-password-1');
    assert.equal((await sales.post(`/api/admin/reviews/${product._id}/undo-approval`)).status, 403);
    const res = await admin.post(`/api/admin/reviews/${product._id}/undo-approval`);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal((await admin.get(`/api/admin/products/${product._id}`)).body.tagline, 'Bright dashboards for small shops.');
    // Back to the page as it was before this approval (with the admin's own section that existed then).
    assert.deepEqual(await anchors(), [
      'textImage#the-problem', 'featuresGrid', 'textImage#deep-dive-1', 'textImage#deep-dive-2', 'cards#what-makes-it-different', 'table#comparison', 'pricing', 'testimonials', 'faq', 'cards',
    ]);
    assert.equal(await M.PricingPlan.countDocuments({ product: product._id }), 2);
    assert.ok(await M.AuditLog.exists({ action: 'undo_approval', resourceId: String(product._id) }));
    assert.equal((await admin.get(`/api/admin/reviews/${product._id}`)).body.undo.available, false);
    assert.equal((await admin.post(`/api/admin/reviews/${product._id}/undo-approval`)).status, 409);
    // The undo itself can be reversed from "Versions" in the page editor.
    const versions = (await admin.get(`/api/admin/builder/Product/${product._id}/versions`)).body.items.map((v) => v.note);
    assert.ok(versions.includes('Before going back to the version before the last approval'));
  });

  test('undo after "check the page first": the page editor draft goes back too', async () => {
    const form1 = (await owner.get(`/api/admin/portal/products/${product._id}`)).body.form;
    assert.equal((await owner.post(`/api/admin/portal/products/${product._id}/submit`).send({ data: { ...form1, faq: [{ question: 'New?', answer: 'Yes.' }] } })).status, 200);
    assert.equal((await admin.post(`/api/admin/reviews/${product._id}/approve`).send({ mode: 'draft' })).status, 200);
    assert.ok(await M.BuilderDraft.exists({ ownerType: 'Product', owner: product._id }));
    assert.equal((await admin.post(`/api/admin/reviews/${product._id}/undo-approval`)).status, 200);
    assert.equal(await M.BuilderDraft.exists({ ownerType: 'Product', owner: product._id }), null);
  });
});
