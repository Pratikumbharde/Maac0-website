// Runs every tool through a real MCP client (in-memory transport) against the fake API. Never calls production.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/index.js';
import { startFakeApi, EMAIL, PASSWORD } from './fake-api.mjs';

const TASKPILOT = 'D:\\New folder (2)\\taskpilot-demo';
const hasTaskpilot = await fs.stat(TASKPILOT).then(() => true, () => false);

let api;
const outputs = [];

async function connect(env) {
  const server = createServer({ env });
  const client = new Client({ name: 'test', version: '1.0.0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const call = async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args });
    const text = r.content.map((c) => c.text).join('\n');
    outputs.push(text);
    return { text, isError: !!r.isError };
  };
  return { client, call };
}
const goodEnv = () => ({ MAAC0_URL: api.base, MAAC0_EMAIL: EMAIL, MAAC0_PASSWORD: PASSWORD });

before(async () => {
  api = await startFakeApi();
});
after(async () => {
  await api.close();
  // The password and session cookie must never appear in anything returned to the assistant.
  const all = outputs.join('\n');
  assert.ok(!all.includes(PASSWORD), 'password leaked into a tool result');
  assert.ok(!/tok-\d+-abcdef/.test(all), 'session cookie leaked into a tool result');
});

test('lists products after signing in lazily, with CSRF headers accepted', async () => {
  const { call } = await connect(goodEnv());
  assert.equal(api.state.logins, 0, 'no sign-in before the first call');
  const r = await call('maac0_list_products');
  assert.equal(r.isError, false, r.text);
  assert.match(r.text, /2 products on MAAC0/);
  assert.match(r.text, /TaskPilot \(slug: taskpilot\) — LIVE on the website/);
  assert.match(r.text, /LedgerLite .* hidden \(draft\)/);
  assert.equal(api.state.logins, 1);
  const r2 = await call('maac0_list_products', { status: 'draft' });
  assert.match(r2.text, /LedgerLite/);
  assert.doesNotMatch(r2.text.split('Details')[0], /TaskPilot/);
  assert.equal(api.state.logins, 1, 'session cookie reused');
});

test('signs in again once when the session expired (401)', async () => {
  const { call } = await connect(goodEnv());
  await call('maac0_list_categories');
  const before = api.state.logins;
  api.state.token = 'expired-on-server';
  const r = await call('maac0_list_categories');
  assert.equal(r.isError, false, r.text);
  assert.match(r.text, /Productivity \(slug: productivity\)/);
  assert.equal(api.state.logins, before + 1);
});

test('friendly error for wrong or missing credentials', async () => {
  const { call } = await connect({ ...goodEnv(), MAAC0_PASSWORD: 'wrong' });
  const r = await call('maac0_list_products');
  assert.equal(r.isError, true);
  assert.equal(r.text, "Can't sign in to MAAC0 — check MAAC0_EMAIL / MAAC0_PASSWORD.");
  const { call: call2 } = await connect({ MAAC0_URL: api.base });
  const r2 = await call2('maac0_list_products');
  assert.equal(r2.isError, true);
  assert.match(r2.text, /MAAC0_EMAIL and MAAC0_PASSWORD are not set/);
});

test('get product shows sections and a pending builder draft', async () => {
  const { call } = await connect(goodEnv());
  const r = await call('maac0_get_product', { idOrSlug: 'taskpilot' });
  assert.equal(r.isError, false, r.text);
  assert.match(r.text, /TaskPilot — LIVE on the website/);
  assert.match(r.text, /Page sections \(1\): Features \[featuresGrid\]/);
  assert.match(r.text, /unpublished draft of the page with 1 section/);
  assert.match(r.text, new RegExp(`${api.base}/admin/products/a00000000000000000000001`));
  const miss = await call('maac0_get_product', { idOrSlug: 'nope' });
  assert.equal(miss.isError, true);
  assert.match(miss.text, /No product called "nope"/);
});

test('read website returns the draft and warnings, saves nothing', async () => {
  const { call } = await connect(goodEnv());
  const n = api.state.applied.length;
  const r = await call('maac0_read_website', { url: 'https://taskpilot-demo.vercel.app' });
  assert.equal(r.isError, false, r.text);
  assert.match(r.text, /from its maac0.json product file/);
  assert.match(r.text, /Name: TaskPilot/);
  assert.match(r.text, /Things to check:\n- No category in the manifest matched exactly\./);
  assert.match(r.text, /Nothing has been saved/);
  assert.equal(api.state.applied.length, n);
  const bad = await call('maac0_read_website', { url: 'not a url' });
  assert.equal(bad.isError, true);
});

test('import from a local folder uploads the pictures and creates a HIDDEN product', { skip: !hasTaskpilot && 'taskpilot-demo folder not present' }, async () => {
  const { call } = await connect(goodEnv());
  const read = await call('maac0_read_project_folder', { path: TASKPILOT });
  assert.equal(read.isError, false, read.text);
  const draft = JSON.parse(read.text.split('```json\n')[1].split('\n```')[0]);
  // First attempt collides with the existing "taskpilot" slug: nothing saved, the AI is told how to proceed.
  const appliedBefore = api.state.applied.length;
  const dup = await call('maac0_import_product', { product: draft.product, images: draft.images, sections: draft.sections });
  assert.match(dup.text, /Nothing was saved: a product like this already exists/);
  assert.equal(api.state.applied.length, appliedBefore);
  assert.equal(api.state.uploads.length, 0);

  const product = { ...draft.product, name: 'TaskPilot Folder', slug: 'taskpilot-folder', websiteUrl: 'https://taskpilot-demo.vercel.app' };
  const r = await call('maac0_import_product', { source: draft.source, product, images: draft.images, sections: draft.sections });
  assert.equal(r.isError, false, r.text);
  assert.equal(api.state.uploads.length, 2);
  assert.ok(api.state.uploads.every((u) => u.folder === 'products'));
  assert.deepEqual(api.state.uploads.map((u) => u.filename.replace(/-512/, '')).sort(), ['taskpilot-cover.webp', 'taskpilot-logo.png']);
  const body = api.state.applied.at(-1);
  assert.equal(body.productId, undefined);
  assert.equal(body.url, 'https://taskpilot-demo.vercel.app');
  assert.deepEqual(body.images, {}, 'local pictures are not sent to import/apply (it only takes web links)');
  assert.equal(body.sections.length, draft.sections.length);
  assert.ok(!('folder' === body.source));
  const id = api.state.products.at(-1)._id;
  const put = api.state.requests.filter((x) => x.method === 'PUT').at(-1);
  assert.equal(put.path, `/api/admin/products/${id}`);
  assert.match(put.body.logo, /^\/uploads\//);
  assert.match(put.body.coverImage, /^\/uploads\//);
  assert.match(r.text, /It is HIDDEN — visitors cannot see it yet/);
  assert.match(r.text, new RegExp(`${api.base}/admin/products/${id}`));
  assert.match(r.text, /Uploaded 2 pictures/);
});

test('import works without a website (project folder) and passes picture web links through', async () => {
  const { call } = await connect(goodEnv());
  const n = api.state.applied.length;
  const no = await call('maac0_import_product', { product: { name: 'Nowhere' } });
  assert.equal(no.isError, false, no.text);
  assert.equal(api.state.applied.length, n + 1);
  assert.equal(api.state.applied.at(-1).url, undefined);
  assert.equal(api.state.applied.at(-1).source, 'folder');
  const r = await call('maac0_import_product', {
    url: 'https://zap.example.com',
    source: 'page',
    product: { name: 'Zap', tagline: 'Zaps things' },
    images: { logo: 'https://zap.example.com/logo.png' },
  });
  assert.equal(r.isError, false, r.text);
  const body = api.state.applied.at(-1);
  assert.deepEqual(body.images, { logo: 'https://zap.example.com/logo.png' });
  assert.equal(body.source, 'page');
  assert.match(r.text, /Notes from MAAC0:\n- Category/);
});

test('import update by slug sends productId and reports draft sections', async () => {
  const { call } = await connect(goodEnv());
  const r = await call('maac0_import_product', {
    url: 'https://taskpilot-demo.vercel.app',
    productId: 'taskpilot',
    product: { tagline: 'New tagline' },
    sections: [{ type: 'faq', data: { items: [{ question: 'Q?', answer: 'A.' }] } }],
    include: { fields: ['tagline'], images: false, sections: true },
  });
  assert.equal(r.isError, false, r.text);
  const body = api.state.applied.at(-1);
  assert.equal(body.productId, 'a00000000000000000000001');
  assert.deepEqual(body.include, { fields: ['tagline'], images: false, sections: true });
  assert.equal(body.url, 'https://taskpilot-demo.vercel.app');
  assert.match(r.text, /live\/hidden status was not changed/);
  assert.match(r.text, /page section was saved as a DRAFT in the page editor .*\/admin\/builder\/Product\/a00000000000000000000001/);
});

test('field errors from the website are relayed in plain language', async () => {
  const { call } = await connect(goodEnv());
  const tooLong = await call('maac0_import_product', { url: 'https://l.example.com', productId: 'ledgerlite', product: { tagline: 'x'.repeat(301) } });
  assert.equal(tooLong.isError, true, 'the tool\'s own input check catches it first');
  const r = await call('maac0_import_product', { url: 'https://l.example.com', productId: 'ledgerlite', product: { tagline: 'SIMULATE-TOO-LONG' } });
  assert.equal(r.isError, true);
  assert.equal(r.text, 'The MAAC0 website said: Please check the highlighted fields. — product.tagline: Please keep this under 300 characters.');
  const u = await call('maac0_update_product_fields', { idOrSlug: 'ledgerlite', fields: { tagline: 'SIMULATE-TOO-LONG' } });
  assert.equal(u.text, 'The MAAC0 website said: Please check the highlighted fields. — tagline: Please keep this under 300 characters.');
});

test('import and update refuse to change status; nothing is sent', async () => {
  const { call } = await connect(goodEnv());
  const n = api.state.requests.length;
  const a = await call('maac0_import_product', { product: { name: 'X', status: 'published' } });
  assert.equal(a.isError, true);
  assert.match(a.text, /can't change whether a product is live or hidden/);
  const b = await call('maac0_update_product_fields', { idOrSlug: 'ledgerlite', fields: { status: 'published' } });
  assert.equal(b.isError, true);
  assert.match(b.text, /No changes were made/);
  assert.equal(api.state.requests.length, n, 'no request reached the website');
  const c = await call('maac0_update_product_fields', { idOrSlug: 'ledgerlite', fields: { featured: true } });
  assert.equal(c.isError, true);
  assert.match(c.text, /can't change featured/);
});

test('update fields resolves the category and shows server field errors', async () => {
  const { call } = await connect(goodEnv());
  const r = await call('maac0_update_product_fields', { idOrSlug: 'LedgerLite', fields: { category: 'finance', websiteUrl: 'https://ledger.example.com' } });
  assert.equal(r.isError, false, r.text);
  const put = api.state.requests.filter((x) => x.method === 'PUT').at(-1);
  assert.deepEqual(put.body, { category: 'c00000000000000000000002', websiteUrl: 'https://ledger.example.com' });
  assert.match(r.text, /still hidden \(draft\); nothing was made live/);
  const byId = await call('maac0_update_product_fields', { idOrSlug: 'a00000000000000000000002', fields: { demoUrl: 'https://ledger.example.com/demo' } });
  assert.equal(byId.isError, false, byId.text);
  const badCat = await call('maac0_update_product_fields', { idOrSlug: 'ledgerlite', fields: { category: 'Gardening' } });
  assert.equal(badCat.isError, true);
  assert.match(badCat.text, /no category "Gardening".*Productivity, Finance/);
});

test('server validation errors read "The MAAC0 website said: …"', async () => {
  const { describeApiError } = await import('../src/client.js');
  assert.equal(
    describeApiError(400, { message: 'Please check the highlighted fields.', errors: [{ path: 'tagline', message: 'Please keep this under 300 characters.' }] }),
    'The MAAC0 website said: Please check the highlighted fields. — tagline: Please keep this under 300 characters.',
  );
});

test('local pictures outside a read folder are refused', async () => {
  const { call } = await connect(goodEnv());
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'maac0-pic-'));
  const pic = path.join(tmp, 'logo.png');
  await fs.writeFile(pic, Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'));
  const r = await call('maac0_update_product_fields', { idOrSlug: 'ledgerlite', fields: { logo: pic } });
  assert.equal(r.isError, true);
  assert.match(r.text, /first read its project folder with maac0_read_project_folder/);
  // After reading that folder it is allowed; a fake PNG (text renamed) is still refused.
  await call('maac0_read_project_folder', { path: tmp });
  const fake = path.join(tmp, 'fake.png');
  await fs.writeFile(fake, 'not really a png');
  const r2 = await call('maac0_update_product_fields', { idOrSlug: 'ledgerlite', fields: { logo: fake } });
  assert.equal(r2.isError, true);
  assert.match(r2.text, /does not look like a real PNG/);
  const r3 = await call('maac0_update_product_fields', { idOrSlug: 'ledgerlite', fields: { logo: pic } });
  assert.equal(r3.isError, false, r3.text);
  assert.match(api.state.requests.filter((x) => x.method === 'PUT').at(-1).body.logo, /^\/uploads\//);
  await fs.rm(tmp, { recursive: true, force: true });
});

test('missing permission and missing import feature are explained', async () => {
  const { call } = await connect(goodEnv());
  api.state.permissions = ['products:read'];
  api.state.token = null; // force a new sign-in with the reduced permissions
  const r = await call('maac0_update_product_fields', { idOrSlug: 'ledgerlite', fields: { tagline: 'Hi' } });
  assert.equal(r.isError, true);
  assert.match(r.text, /not allowed to do this \(it needs the "products:write" permission\)/);
  api.state.permissions = ['*'];
  api.state.importMissing = true;
  const r2 = await call('maac0_read_website', { url: 'https://example.com' });
  assert.equal(r2.isError, true);
  assert.match(r2.text, /does not have the import feature yet/);
  api.state.importMissing = false;
});
