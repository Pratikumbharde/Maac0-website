// A tiny fake of the MAAC0 API (only what the MCP tools use), following the contract in server/API.md and the
// import API contract (POST /api/admin/import/read and /apply). Never talks to the real website.
import http from 'node:http';

export const EMAIL = 'editor@example.com';
export const PASSWORD = 'pw-Sup3r-S3cret!';
const CAT = { _id: 'c00000000000000000000001', name: 'Productivity', slug: 'productivity' };

export async function startFakeApi() {
  const state = {
    token: null,
    tokenN: 0,
    logins: 0,
    requests: [], // { method, path, body }
    uploads: [], // { filename, type, size, folder }
    applied: [],
    permissions: ['*'],
    importMissing: false,
    products: [
      { _id: 'a00000000000000000000001', name: 'TaskPilot', slug: 'taskpilot', status: 'published', maturity: 'beta', tagline: 'Plan the work', category: CAT, websiteUrl: 'https://taskpilot-demo.vercel.app' },
      { _id: 'a00000000000000000000002', name: 'LedgerLite', slug: 'ledgerlite', status: 'draft', maturity: 'coming_soon', tagline: 'Books made easy', category: null },
    ],
    categories: [CAT, { _id: 'c00000000000000000000002', name: 'Finance', slug: 'finance' }],
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const send = (status, data, headers = {}) => {
      res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
      res.end(JSON.stringify(data));
    };
    const json = () => (raw.length && /json/.test(req.headers['content-type'] || '') ? JSON.parse(raw.toString()) : {});
    const p = url.pathname;
    state.requests.push({ method: req.method, path: p, query: Object.fromEntries(url.searchParams), body: /json/.test(req.headers['content-type'] || '') && raw.length ? JSON.parse(raw.toString()) : undefined });

    // CSRF guard (server/src/middleware/auth.js)
    if (req.method !== 'GET') {
      if (req.headers['x-requested-with'] !== 'fetch') return send(403, { message: 'Missing CSRF header' });
      if (req.headers.origin && req.headers.origin !== base) return send(403, { message: 'Origin not allowed' });
    }

    if (p === '/api/auth/login' && req.method === 'POST') {
      state.logins++;
      const { email, password } = json();
      if (email !== EMAIL || password !== PASSWORD) return send(401, { message: 'Invalid email or password' });
      state.token = `tok-${++state.tokenN}-abcdef`;
      return send(200, { user: { _id: 'u1', name: 'Editor', email }, permissions: state.permissions }, { 'Set-Cookie': `sid=${state.token}; Path=/; HttpOnly; SameSite=Lax` });
    }
    if (!p.startsWith('/api/admin/')) return send(404, { message: `Not found: ${p}` });
    const cookie = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith('sid='));
    if (!state.token || cookie !== `sid=${state.token}`) return send(401, { message: 'Authentication required' });
    const need = (perm) => {
      if (state.permissions.includes('*') || state.permissions.includes(perm)) return false;
      send(403, { message: `Missing permission: ${perm}` });
      return true;
    };

    const admin = p.slice('/api/admin'.length);
    let m;
    if (admin === '/products' && req.method === 'GET') {
      if (need('products:read')) return;
      let items = state.products;
      const q = url.searchParams.get('q');
      const status = url.searchParams.get('status');
      if (status) items = items.filter((x) => x.status === status);
      if (q) items = items.filter((x) => [x.name, x.slug, x.tagline].some((v) => String(v).toLowerCase().includes(q.toLowerCase())));
      return send(200, { items, total: items.length, page: 1, pages: 1, limit: 200 });
    }
    if ((m = admin.match(/^\/products\/([a-f0-9]{24})$/))) {
      const prod = state.products.find((x) => x._id === m[1]);
      if (!prod) return send(404, { message: 'Not found' });
      if (req.method === 'GET') return send(200, prod);
      if (req.method === 'PUT') {
        if (need('products:write')) return;
        const body = json();
        if (body.tagline && (body.tagline.length > 300 || body.tagline === 'SIMULATE-TOO-LONG')) {
          return send(400, { message: 'Please check the highlighted fields.', errors: [{ path: 'tagline', message: 'Please keep this under 300 characters.' }] });
        }
        Object.assign(prod, body);
        return send(200, prod);
      }
    }
    if (admin === '/categories' && req.method === 'GET') return send(200, { items: state.categories, total: state.categories.length, page: 1, pages: 1, limit: 200 });
    if ((m = admin.match(/^\/builder\/Product\/([a-f0-9]{24})$/))) {
      return send(200, {
        ownerType: 'Product',
        owner: { _id: m[1] },
        sections: [{ type: 'featuresGrid', name: 'Features', enabled: true, data: { heading: 'Features', items: [{ title: 'Boards' }] } }],
        draft: m[1] === 'a00000000000000000000001' ? { sections: [{ type: 'faq', data: {} }], updatedAt: '2026-12-01T10:00:00Z' } : null,
        versions: 0,
      });
    }
    if (admin === '/media/upload' && req.method === 'POST') {
      if (need('media:write')) return;
      const form = await new Response(raw, { headers: { 'content-type': req.headers['content-type'] } }).formData();
      const files = form.getAll('files');
      if (!files.length) return send(400, { message: 'No files uploaded' });
      const items = files.map((f, i) => {
        state.uploads.push({ filename: f.name, type: f.type, size: f.size, folder: form.get('folder') });
        return { _id: `m${state.uploads.length}`, url: `/uploads/2026/12/${state.uploads.length}-${i}-${f.name.replace(/\.[^.]+$/, '')}.webp`, variants: [] };
      });
      return send(201, { items });
    }
    if (admin.startsWith('/import/') && state.importMissing) return send(404, { message: `Not found: ${p}` });
    if (admin === '/import/read' && req.method === 'POST') {
      const { url: target } = json();
      return send(200, {
        source: 'manifest',
        url: target,
        finalUrl: `${target.replace(/\/$/, '')}/`,
        product: { name: 'TaskPilot', slug: 'taskpilot', tagline: 'Plan the work. Ship it together.', description: 'Boards, lists and reports.', websiteUrl: target, demoUrl: '', maturity: 'beta', tags: ['tasks'], category: 'Productivity', cta: { primary: { label: 'Request a demo', url: '/contact' } }, seo: { title: 'TaskPilot', description: 'Plan the work.' } },
        images: { logo: `${target}/brand/taskpilot-logo-512.png`, coverImage: `${target}/images/taskpilot-cover.webp` },
        sections: [{ type: 'featuresGrid', name: 'Features', data: { heading: 'Features', items: [{ title: 'Boards', description: 'Drag tasks' }] } }],
        warnings: ['No category in the manifest matched exactly.'],
      });
    }
    if (admin === '/import/apply' && req.method === 'POST') {
      if (need('products:write')) return;
      const body = json();
      state.applied.push(body);
      // Contract checks mirrored from server/src/routes/admin/import.js (applySchema)
      const http = (v) => typeof v === 'string' && /^https?:\/\//i.test(v);
      const issues = [];
      if (body.url !== undefined && body.url !== '' && !http(body.url)) issues.push({ path: 'url', message: 'Enter a full link starting with https://' });
      for (const k of ['logo', 'coverImage']) if (body.images?.[k] && !http(body.images[k])) issues.push({ path: `images.${k}`, message: 'Enter a full link starting with https://' });
      if (body.source && !['manifest', 'page', 'folder'].includes(body.source)) issues.push({ path: 'source', message: 'Please choose one of the options.' });
      if ((body.sections || []).length > 40) issues.push({ path: 'sections', message: 'You can add up to 40.' });
      if (body.productId && !/^[a-f0-9]{24}$/.test(body.productId)) issues.push({ path: 'productId', message: 'Unknown product' });
      if (issues.length) return send(400, { message: 'Please check the highlighted fields.', errors: issues });
      if (body.product?.tagline?.length > 300 || body.product?.tagline === 'SIMULATE-TOO-LONG') {
        return send(400, { message: 'Please check the highlighted fields.', errors: [{ path: 'product.tagline', message: 'Please keep this under 300 characters.' }] });
      }
      if (body.productId) {
        const prod = state.products.find((x) => x._id === body.productId);
        if (!prod) return send(404, { message: 'Product not found' });
        return send(200, { productId: prod._id, slug: prod.slug, created: false, sectionsAs: 'draft', warnings: [] });
      }
      const id = `b0000000000000000000000${state.applied.length}`;
      const slug = body.product.slug || body.product.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      state.products.push({ _id: id, name: body.product.name, slug, status: 'draft' });
      return send(201, { productId: id, slug, created: true, sectionsAs: 'published', warnings: ['Category "Productivity" was matched by name.'] });
    }
    return send(404, { message: `Not found: ${p}` });
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, state, close: () => new Promise((r) => server.close(r)) };
}
