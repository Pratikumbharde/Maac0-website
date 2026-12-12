// The MAAC0 tools: definitions (name, description, zod input) and their handlers.
// Handlers get a context { client, state } so they can be tested without the MCP transport.
import { z } from 'zod';
import { Maac0Error, plural } from './client.js';
import { readProjectFolder } from './folder.js';
import { asLocalPath, readLocalImage } from './images.js';

// ---------- shared wording ----------
const SAFETY =
  'Safety: this tool never deletes anything and never makes a product live (visible to visitors). Making a product live is always done by a person in the MAAC0 admin.';
const STATUS_TEXT = { draft: 'hidden (draft)', published: 'LIVE on the website', archived: 'archived (hidden)' };
const statusText = (s) => STATUS_TEXT[s] || s || 'unknown';
const MATURITY = ['live', 'beta', 'coming_soon', 'internal'];
const MATURITY_TEXT = { live: 'Live', beta: 'Beta', coming_soon: 'Coming soon', internal: 'Internal' };
const clip = (s, n) => (s && String(s).length > n ? `${String(s).slice(0, n - 1).trimEnd()}…` : s || '');
const secWere = (n, lead = 'The') => (n === 1 ? `${lead} page section was` : `${lead} ${n} page sections were`);
const isId = (v) => typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v);

function ok(text, data) {
  const json = data === undefined ? '' : `\n\nDetails (JSON):\n\`\`\`json\n${JSON.stringify(data, null, 2)}\n\`\`\``;
  return { content: [{ type: 'text', text: text + json }] };
}
function fail(err) {
  const text = err instanceof Maac0Error ? err.message : `Something went wrong: ${err?.message || err}`;
  return { content: [{ type: 'text', text }], isError: true };
}

// ---------- input pieces ----------
const httpUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => /^https?:\/\/[^\s/]+/i.test(v), 'Please give a full web address starting with https://');
const link = z.object({ label: z.string().max(80).optional(), url: z.string().max(2000).optional() });
const ctaShape = z.object({ primary: link.optional(), secondary: link.optional() });
const seoShape = z.object({ title: z.string().max(120).optional(), description: z.string().max(320).optional() }).passthrough();
const imageRef = z
  .string()
  .max(2000)
  .describe('A web address (https://...), a website path (/uploads/...), or the full path of a picture inside a project folder read with maac0_read_project_folder (it is uploaded to the media library first).');

const productFields = {
  name: z.string().trim().min(1).max(120).optional().describe('Product name, e.g. "TaskPilot".'),
  slug: z.string().trim().max(100).optional().describe('Web address part: small letters, numbers and dashes, e.g. "taskpilot".'),
  tagline: z.string().max(300).optional().describe('One short sentence under the name (max 300 characters).'),
  description: z.string().max(20000).optional().describe('A paragraph or two about the product.'),
  websiteUrl: z.string().max(2000).optional().describe('Address of the product\'s own website (https://...).'),
  demoUrl: z.string().max(2000).optional().describe('Address of a demo, if any (https://...).'),
  maturity: z.enum(MATURITY).optional().describe('Product stage label shown on the card: live, beta, coming_soon or internal. This is only a label; it does NOT publish the product.'),
  tags: z.array(z.string().max(40)).max(30).optional(),
  category: z.string().max(120).optional().describe('Category name, slug or id (see maac0_list_categories).'),
  cta: ctaShape.optional().describe('Buttons: { primary: {label, url}, secondary: {label, url} }.'),
  seo: seoShape.optional().describe('Search engine text: { title (max 120), description (max 320) }.'),
};
const FORBIDDEN_KEYS = ['status', 'published', 'publishedAt', 'visible', 'hidden'];
const refuseStatus = () =>
  new Maac0Error(
    'I can\'t change whether a product is live or hidden — that is always done by a person in the MAAC0 admin. ' +
      'Open the product in the admin (Admin → Products), review it, and set its status there. No changes were made.',
  );
const sectionInput = z.object({
  type: z.string().min(1).max(60).describe('Section type, e.g. featuresGrid, workflow, faq, cta, textImage, gallery, hero.'),
  name: z.string().max(120).optional(),
  enabled: z.boolean().optional(),
  data: z.record(z.string(), z.any()).optional().default({}),
});

// ---------- helpers ----------
async function listAll(client, path, query = {}) {
  const data = await client.get(path, { limit: 500, ...query });
  return data?.items || [];
}

/** Find a product by id, slug or exact name. */
export async function resolveProduct(client, idOrSlug) {
  const key = String(idOrSlug || '').trim();
  if (!key) throw new Maac0Error('Please say which product (its name, slug or id).');
  if (isId(key)) {
    try {
      return await client.get(`/admin/products/${key}`);
    } catch (err) {
      if (err.status === 404) throw new Maac0Error(`No product with id ${key} was found on MAAC0.`);
      throw err;
    }
  }
  const items = await listAll(client, '/admin/products', { q: key, limit: 100 });
  const lower = key.toLowerCase();
  const hit = items.find((p) => p.slug === lower) || items.find((p) => String(p.name).toLowerCase() === lower);
  if (hit) return hit;
  const near = items.slice(0, 5).map((p) => `"${p.name}" (slug: ${p.slug})`);
  throw new Maac0Error(`No product called "${key}" was found on MAAC0.${near.length ? ` Did you mean ${near.join(', ')}?` : ' Use maac0_list_products to see them all.'}`);
}

/** Turn a category name / slug / id into its id. */
export async function resolveCategory(client, value) {
  if (value === null || value === '') return null;
  const key = String(value).trim();
  const cats = await listAll(client, '/admin/categories', { limit: 200 });
  const lower = key.toLowerCase();
  const hit = cats.find((c) => String(c._id) === key || c.slug === lower || String(c.name).toLowerCase() === lower);
  if (hit) return hit._id;
  throw new Maac0Error(`There is no category "${key}" on MAAC0. Existing categories: ${cats.map((c) => c.name).join(', ') || 'none yet'}. A person can add new categories in Admin → Categories.`);
}

/**
 * Upload every local picture referenced in images / product / sections and swap in the website URLs.
 * Returns { images, product, sections, uploaded: [{ from, url }] }.
 */
export async function uploadLocalPictures(client, state, { images = {}, product = {}, sections = [] }, folder = 'products') {
  const roots = state.allowedRoots;
  const found = new Map(); // local path -> url
  const visit = (v) => {
    if (typeof v === 'string') {
      const p = asLocalPath(v, roots);
      if (p) found.set(p, null);
    } else if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === 'object') Object.values(v).forEach(visit);
  };
  visit(images);
  visit([product.logo, product.coverImage, product.seo?.ogImage]);
  visit(sections.map((s) => s.data));
  if (!found.size) return { images, product, sections, uploaded: [] };

  const files = [];
  for (const p of found.keys()) files.push({ key: p, ...(await readLocalImage(p, roots)) });
  for (let i = 0; i < files.length; i += 20) {
    const batch = files.slice(i, i + 20);
    const items = await client.uploadImages(batch, { folder });
    if (items.length !== batch.length) throw new Maac0Error('The MAAC0 website did not accept all pictures. Please try again.');
    batch.forEach((f, j) => found.set(f.key, items[j].url));
  }
  const swap = (v) => {
    if (typeof v === 'string') {
      const p = asLocalPath(v, roots);
      return p && found.get(p) ? found.get(p) : v;
    }
    if (Array.isArray(v)) return v.map(swap);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)]));
    return v;
  };
  return {
    images: swap(images),
    product: swap(product),
    sections: swap(sections),
    uploaded: [...found].map(([from, url]) => ({ from, url })),
  };
}

const SECTION_LABEL = { featuresGrid: 'Features', workflow: 'How it works', faq: 'FAQ', cta: 'Call-to-action banner', hero: 'Header', textImage: 'Text and picture', gallery: 'Gallery', benefits: 'Benefits', stats: 'Numbers', specs: 'Specifications', richText: 'Text' };
function describeSection(s) {
  const d = s.data || {};
  const n = (d.items || d.steps || []).length;
  const label = s.name || SECTION_LABEL[s.type] || s.type;
  return `${label} [${s.type}]${d.heading ? ` “${clip(d.heading, 60)}”` : ''}${n ? ` — ${plural(n, s.type === 'faq' ? 'question' : s.type === 'workflow' ? 'step' : 'item')}` : ''}${s.enabled === false ? ' (hidden section)' : ''}`;
}

function describeDraft(found, where) {
  const p = found.product || {};
  const im = found.images || {};
  const lines = [
    `Found on ${where}${found.source === 'manifest' ? ' (from its maac0.json product file)' : found.source === 'page' ? ' (from the web page itself)' : ''}:`,
    `- Name: ${p.name || '(not found)'}`,
    `- Tagline: ${p.tagline || '(none)'}`,
    `- Description: ${clip(p.description, 400) || '(none)'}`,
    `- Website: ${p.websiteUrl || '(none)'}${p.demoUrl ? ` · Demo: ${p.demoUrl}` : ''}`,
    `- Stage: ${MATURITY_TEXT[p.maturity] || '(not set)'} · Category: ${typeof p.category === 'object' && p.category ? p.category.name || p.category.slug : p.category || '(not set)'}`,
    `- Tags: ${(p.tags || []).join(', ') || '(none)'}`,
    `- Logo: ${im.logo || '(none)'}`,
    `- Cover picture: ${im.coverImage || '(none)'}`,
    `- Page sections: ${(found.sections || []).length ? found.sections.map(describeSection).join('; ') : '(none)'}`,
  ];
  if (found.warnings?.length) lines.push('', 'Things to check:', ...found.warnings.map((w) => `- ${w}`));
  lines.push(
    '',
    'Nothing has been saved to MAAC0 yet. Show this to the user, improve the wording if useful, ask about anything missing, then call maac0_import_product with the product, images and sections. A new product is always created hidden.',
  );
  return lines.join('\n');
}

function productSummary(p, client) {
  const cat = p.category && typeof p.category === 'object' ? p.category.name : p.category;
  return [
    `${p.name} — ${statusText(p.status)}`,
    `- Slug: ${p.slug} · id: ${p._id}`,
    `- Stage: ${MATURITY_TEXT[p.maturity] || p.maturity || '(not set)'} · Category: ${cat || '(none)'}`,
    `- Tagline: ${p.tagline || '(none)'}`,
    `- Website: ${p.websiteUrl || '(none)'}${p.demoUrl ? ` · Demo: ${p.demoUrl}` : ''}`,
    `- Admin: ${client.adminLink(`/products/${p._id}`)}`,
    p.status === 'published' ? `- Public page: ${client.baseUrl}/products/${p.slug}` : '',
  ].filter(Boolean).join('\n');
}

// ---------- tools ----------
export const tools = [
  {
    name: 'maac0_list_products',
    title: 'List MAAC0 products',
    description:
      'List the products on the MAAC0 website (both live and hidden ones), with name, slug, id, status (live / hidden draft / archived), stage and category. Optionally filter by status or search by name. Read-only.',
    inputSchema: {
      status: z.enum(['draft', 'published', 'archived']).optional().describe('Only products with this status: draft = hidden, published = live, archived.'),
      search: z.string().max(100).optional().describe('Words to search for in the name, tagline, slug or tags.'),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
    async handler({ status, search }, { client }) {
      const data = await client.get('/admin/products', { status, q: search, limit: 200, sort: 'name' });
      const items = data?.items || [];
      if (!items.length) return ok(`No products found${status ? ` with status "${statusText(status)}"` : ''}${search ? ` matching "${search}"` : ''}.`);
      const lines = items.map((p) => `- ${p.name} (slug: ${p.slug}) — ${statusText(p.status)}${p.maturity ? `, ${MATURITY_TEXT[p.maturity] || p.maturity}` : ''}${p.category?.name ? `, ${p.category.name}` : ''}`);
      return ok(
        `${plural(data.total ?? items.length, 'product')} on MAAC0${status ? ` (${statusText(status)})` : ''}:\n${lines.join('\n')}`,
        items.map((p) => ({ id: p._id, name: p.name, slug: p.slug, status: p.status, maturity: p.maturity, category: p.category?.name || null, updatedAt: p.updatedAt })),
      );
    },
  },
  {
    name: 'maac0_get_product',
    title: 'Get one MAAC0 product',
    description:
      'Show everything about one product on the MAAC0 website: its fields (name, tagline, description, links, pictures, stage, category, SEO), whether it is live or hidden, its page sections, and whether there is an unpublished draft of the page waiting for review. Find it by slug, name or id. Read-only.',
    inputSchema: { idOrSlug: z.string().min(1).max(200).describe('The product\'s slug (e.g. "taskpilot"), exact name, or id.') },
    annotations: { readOnlyHint: true, openWorldHint: true },
    async handler({ idOrSlug }, { client }) {
      const found = await resolveProduct(client, idOrSlug);
      const product = isId(String(idOrSlug).trim()) ? found : await client.get(`/admin/products/${found._id}`);
      let sections = [];
      let draft = null;
      let note = '';
      try {
        const b = await client.get(`/admin/builder/Product/${product._id}`);
        sections = b?.sections || [];
        draft = b?.draft || null;
      } catch {
        try {
          sections = (await client.get('/admin/sections', { ownerType: 'Product', owner: product._id }))?.items || [];
        } catch {
          note = '\n(The page sections could not be loaded with this account.)';
        }
      }
      const lines = [productSummary(product, client), `- Description: ${clip(product.description, 400) || '(none)'}`, `- Logo: ${product.logo || '(none)'} · Cover: ${product.coverImage || '(none)'}`];
      lines.push(`- Page sections (${sections.length}): ${sections.length ? sections.map(describeSection).join('; ') : 'none'}`);
      if (draft?.sections) {
        lines.push(`- There is an unpublished draft of the page with ${plural(draft.sections.length, 'section')} (saved ${draft.updatedAt || 'recently'}) waiting for a person to review and publish in the admin.`);
      }
      return ok(lines.join('\n') + note, { product, sections, draft: draft ? { sections: draft.sections, updatedAt: draft.updatedAt } : null });
    },
  },
  {
    name: 'maac0_list_categories',
    title: 'List MAAC0 categories',
    description: 'List the product categories on the MAAC0 website (name, slug, id). Use it to pick a category for a product. Read-only.',
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: true },
    async handler(_args, { client }) {
      const items = await listAll(client, '/admin/categories', { limit: 200, sort: 'order' });
      if (!items.length) return ok('There are no categories on MAAC0 yet. A person can add them in Admin → Categories.');
      return ok(`${plural(items.length, 'category')}:\n${items.map((c) => `- ${c.name} (slug: ${c.slug})`).join('\n')}`, items.map((c) => ({ id: c._id, name: c.name, slug: c.slug })));
    },
  },
  {
    name: 'maac0_read_website',
    title: 'Read a product website',
    description:
      'Read a product\'s own website (e.g. https://taskpilot-demo.vercel.app) through the MAAC0 importer and return a draft product: name, tagline, description, links, logo, cover picture and page sections, plus anything that needs checking. It prefers the site\'s /maac0.json product file when there is one. Saves nothing. Follow up with maac0_import_product to add or update the product.',
    inputSchema: { url: httpUrl.describe('The product website address, starting with https://') },
    annotations: { readOnlyHint: true, openWorldHint: true },
    async handler({ url }, { client }) {
      const found = await client.post('/admin/import/read', { url });
      return ok(describeDraft(found, found.finalUrl || url), found);
    },
  },
  {
    name: 'maac0_read_project_folder',
    title: 'Read a local project folder',
    description:
      'Read a project folder on this computer (e.g. D:\\projects\\taskpilot) and return a draft product in the same shape as maac0_read_website: it looks at maac0.json, package.json, the README, index.html (also public/ or dist/) and picture files that look like a logo or a screenshot. Also returns the raw text it found so you can improve the wording, and a list of other pictures. Read-only and offline: it does not contact MAAC0, stays inside that folder, skips node_modules and .git, and never opens .env or other secret files. Pictures are returned as local paths; maac0_import_product uploads them.',
    inputSchema: { path: z.string().min(1).max(1000).describe('Full path of the project folder.') },
    annotations: { readOnlyHint: true, openWorldHint: false },
    async handler({ path }, { state }) {
      const found = await readProjectFolder(path);
      if (!state.allowedRoots.includes(found.folder)) state.allowedRoots.push(found.folder);
      return ok(describeDraft(found, `the folder ${found.folder}`), found);
    },
  },
  {
    name: 'maac0_import_product',
    title: 'Add or update a product on MAAC0',
    description:
      'Save a product to the MAAC0 website from a draft made by maac0_read_website or maac0_read_project_folder (you may improve the wording first). ' +
      'Without productId it CREATES a new product, which is always HIDDEN (draft) until a person reviews it and makes it live in the admin. ' +
      'With productId (id or slug of an existing product, see maac0_list_products) it UPDATES that product: only the fields listed in include.fields (or all given fields), and new page sections are saved as a draft in the page builder for a person to review. ' +
      'A website address is optional: a project read from its code folder can be imported without one (it is then marked as coming from a project folder). Picture web links are copied by MAAC0; picture files from a folder read with maac0_read_project_folder are uploaded to the media library first. Before creating, it checks that no product with the same slug or name exists. ' +
      SAFETY,
    inputSchema: {
      url: z.string().max(2000).optional().describe('The product website the draft was read from (https://...), if it has one. Optional: leave it out for a project read from its code folder.'),
      source: z.enum(['manifest', 'page', 'folder']).optional().describe('The "source" value from the draft.'),
      product: z.looseObject(productFields).describe('Product fields from the draft.'),
      images: z.object({ logo: imageRef.optional(), coverImage: imageRef.optional() }).optional(),
      sections: z.array(sectionInput).max(40).optional().describe('Page sections from the draft: [{ type, name, data }].'),
      productId: z.string().max(200).optional().describe('Id, slug or exact name of the existing product to update. Leave out to create a new (hidden) product.'),
      include: z
        .object({
          fields: z.array(z.string().max(40)).max(40).optional().describe('Only update these product fields (any of name, slug, tagline, description, websiteUrl, demoUrl, maturity, tags, category, cta, seo), e.g. ["tagline","description"].'),
          images: z.boolean().optional().describe('Also update the logo and cover picture (default: yes).'),
          sections: z.boolean().optional().describe('Also save the page sections (default: yes).'),
        })
        .optional()
        .describe('When updating: what to change.'),
      createAnyway: z.boolean().optional().describe('Create a new product even if one with the same slug or name already exists.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    async handler(args, { client, state }) {
      const product = { ...(args.product || {}) };
      for (const k of FORBIDDEN_KEYS) if (k in product) throw refuseStatus();
      delete product.featured;
      // Pictures may come in images {} or (from older drafts) as product.logo / product.coverImage.
      const images = { ...(args.images || {}) };
      for (const k of ['logo', 'coverImage']) {
        if (product[k] && !images[k]) images[k] = product[k];
        delete product[k];
      }
      // Where the product came from: its website if it has one; otherwise it is recorded as read from a project folder.
      const url = [args.url, product.websiteUrl].find((u) => typeof u === 'string' && /^https?:\/\/[^\s/]+/i.test(u.trim()));
      let productId;
      let existingName = '';
      if (args.productId) {
        const found = await resolveProduct(client, args.productId);
        productId = found._id;
        existingName = found.name;
      } else {
        if (!product.name) throw new Maac0Error('A new product needs a name. Add product.name and try again. Nothing was saved.');
        if (!args.createAnyway) {
          let existing = null;
          for (const key of [product.slug, product.name].filter(Boolean)) {
            try {
              existing = await resolveProduct(client, key);
              break;
            } catch (err) {
              if (!(err instanceof Maac0Error) || err.status) throw err;
            }
          }
          if (existing) {
            return ok(
              `Nothing was saved: a product like this already exists on MAAC0 — "${existing.name}" (slug: ${existing.slug}, ${statusText(existing.status)}).\n` +
                `To update it, call maac0_import_product again with productId "${existing.slug}". To make a separate new product anyway, call it again with createAnyway: true (the website then gives it a different web address).`,
              { existing: { id: existing._id, name: existing.name, slug: existing.slug, status: existing.status } },
            );
          }
        }
      }

      // Pictures: web links (https://) are copied by the website itself. Pictures on this computer are uploaded to
      // the media library first and set on the product right after the import (the import API only takes web links).
      const wantImages = args.include?.images !== false;
      const wantSections = args.include?.sections !== false;
      const linkImages = {};
      const laterImages = {};
      if (wantImages) {
        for (const k of ['logo', 'coverImage']) {
          const v = typeof images[k] === 'string' ? images[k].trim() : '';
          if (!v) continue;
          if (/^https?:\/\//i.test(v)) linkImages[k] = v;
          else laterImages[k] = v; // a local file, or a picture already on the website (/uploads/...)
        }
      }
      const pics = await uploadLocalPictures(client, state, { images: laterImages, sections: wantSections ? args.sections || [] : [] });
      for (const k of Object.keys(pics.images)) {
        if (!asLocalPath(pics.images[k], state.allowedRoots) && !/^\/(?!\/)/.test(pics.images[k]) && !/^https?:\/\//i.test(pics.images[k])) {
          throw new Maac0Error(`The ${k === 'logo' ? 'logo' : 'cover picture'} "${pics.images[k]}" is not a web address or a picture file. Nothing was saved.`);
        }
      }
      const sections = (wantSections ? pics.sections : []).map((x) => ({ type: x.type, ...(x.name && { name: x.name }), data: x.data || {} }));

      const body = { ...(url && { url: url.trim() }), product, images: linkImages, sections };
      if (['manifest', 'page', 'folder'].includes(args.source)) body.source = args.source;
      else if (!url) body.source = 'folder';
      if (productId) body.productId = productId;
      if (args.include) body.include = args.include;
      const res = await client.post('/admin/import/apply', body);
      const id = res.productId;
      const link = client.adminLink(`/products/${id}`);
      const notes = [...(res.warnings || [])];

      if (Object.keys(pics.images).length) {
        try {
          await client.put(`/admin/products/${id}`, pics.images);
        } catch (err) {
          notes.push(`The uploaded pictures could not be set on the product (${err.message}). They are in the media library; choose them in the admin.`);
        }
      }

      const name = product.name || existingName;
      const lines = [];
      if (res.created) {
        lines.push(
          `Created the product "${name}" on MAAC0 (slug: ${res.slug}). It is HIDDEN — visitors cannot see it yet.`,
          `Next step for a person: review it and make it live in the admin: ${link}`,
        );
        if (sections.length) lines.push(`${secWere(sections.length, 'Its')} ${res.sectionsAs === 'draft' ? 'saved as a draft in the page editor' : 'added to its page'} (hidden together with the product).`);
      } else {
        lines.push(`Updated "${name}" on MAAC0 (slug: ${res.slug}). Its live/hidden status was not changed.`);
        if (args.include?.fields?.length) lines.push(`Fields updated: ${args.include.fields.join(', ')}.`);
        if (sections.length) {
          lines.push(
            res.sectionsAs === 'draft'
              ? `${secWere(sections.length)} saved as a DRAFT in the page editor — they are not on the website until a person reviews and publishes them: ${client.adminLink(`/builder/Product/${id}`)}`
              : `${secWere(sections.length)} saved to the page.`,
          );
        }
        lines.push(`Review it in the admin: ${link}`);
      }
      if (pics.uploaded.length) lines.push(`Uploaded ${plural(pics.uploaded.length, 'picture')} from this computer to the media library: ${pics.uploaded.map((u) => u.from.split(/[\\/]/).pop()).join(', ')}.`);
      if (notes.length) lines.push('', 'Notes from MAAC0:', ...notes.map((w) => `- ${w}`));
      return ok(lines.join('\n'), { ...res, warnings: notes, adminUrl: link, uploaded: pics.uploaded });
    },
  },
  {
    name: 'maac0_update_product_fields',
    title: 'Edit a few fields of a MAAC0 product',
    description:
      'Make a small edit to an existing product on MAAC0, e.g. fix the tagline, change the website link, set the category or swap the logo. Allowed fields: name, slug, tagline, description, websiteUrl, demoUrl, maturity, tags, category (name, slug or id), cta, seo, logo, coverImage (a web address or a picture inside a folder read with maac0_read_project_folder). ' +
      'It can NOT change whether the product is live or hidden (status) and refuses if asked. Note: if the product is already live, these edits show on the website straight away. ' +
      SAFETY,
    inputSchema: {
      idOrSlug: z.string().min(1).max(200).describe('The product\'s slug, exact name or id.'),
      fields: z.looseObject({ ...productFields, logo: imageRef.optional(), coverImage: imageRef.optional() }).describe('Only the fields to change.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    async handler({ idOrSlug, fields }, { client, state }) {
      const f = { ...(fields || {}) };
      for (const k of FORBIDDEN_KEYS) if (k in f) throw refuseStatus();
      const allowed = new Set([...Object.keys(productFields), 'logo', 'coverImage']);
      const unknown = Object.keys(f).filter((k) => !allowed.has(k));
      if (unknown.length) throw new Maac0Error(`This tool can't change ${unknown.join(', ')}. It can change: ${[...allowed].join(', ')}. No changes were made.`);
      if (!Object.keys(f).length) throw new Maac0Error('Please say which fields to change. No changes were made.');
      const product = await resolveProduct(client, idOrSlug);
      if (f.category !== undefined) f.category = await resolveCategory(client, f.category);
      const pics = await uploadLocalPictures(client, state, { product: f });
      const saved = await client.put(`/admin/products/${product._id}`, pics.product);
      const lines = [
        `Updated "${saved.name || product.name}" on MAAC0: ${Object.keys(f).join(', ')}.`,
        saved.status === 'published' || product.status === 'published'
          ? 'This product is live, so the change is already visible on the website.'
          : `The product is still ${statusText(saved.status || product.status)}; nothing was made live.`,
        `Admin: ${client.adminLink(`/products/${product._id}`)}`,
      ];
      if (pics.uploaded.length) lines.push(`Uploaded ${plural(pics.uploaded.length, 'picture')} to the media library.`);
      const changed = Object.fromEntries(Object.keys(f).map((k) => [k, saved[k]]));
      return ok(lines.join('\n'), { id: product._id, slug: saved.slug || product.slug, status: saved.status || product.status, changed });
    },
  },
];

/** Run a tool by name with already-validated args; always returns an MCP tool result (never throws). */
export async function runTool(name, args, ctx) {
  const tool = tools.find((t) => t.name === name);
  if (!tool) return fail(new Maac0Error(`Unknown tool ${name}`));
  try {
    return await tool.handler(args || {}, ctx);
  } catch (err) {
    return fail(err);
  }
}

export function createState() {
  return { allowedRoots: [] };
}
