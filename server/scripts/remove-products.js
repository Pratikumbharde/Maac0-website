// Permanently removes products and everything that only exists for them.
//
//   node scripts/remove-products.js --slugs=a,b,c [--dry-run]
//
// Deleted: the products, their sections, drafts and version history, their demos (and sections that embed
// those demos), their pricing plans and product-specific testimonials.
// Cleaned: references in other products, solutions, integrations, case studies, blog posts, page sections
// (product grids, showcases, enquiry forms) and navigation links to /products/<slug> or demo pages.
// Kept: leads (their product reference is cleared but the enquiry stays), categories, media files.
import mongoose from 'mongoose';
import connectDB from '../src/config/db.js';
import * as M from '../src/models/index.js';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
const dry = process.argv.includes('--dry-run');
const slugs = (arg('slugs') || '').split(',').map((s) => s.trim()).filter(Boolean);
if (!slugs.length) {
  console.error('Usage: node scripts/remove-products.js --slugs=a,b,c [--dry-run]');
  process.exit(1);
}

await connectDB();
const products = await M.Product.find({ slug: { $in: slugs } }).select('_id slug name').lean();
const ids = products.map((p) => p._id);
const idStr = new Set(ids.map(String));
const missing = slugs.filter((s) => !products.some((p) => p.slug === s));
const demos = await M.Demo.find({ product: { $in: ids } }).select('_id slug').lean();
const demoIds = demos.map((d) => d._id);
const demoStr = new Set(demoIds.map(String));
const deadLinks = new Set([...products.map((p) => `/products/${p.slug}`), ...demos.map((d) => `/demo/${d.slug}`)]);
const isDeadUrl = (u) => typeof u === 'string' && [...deadLinks].some((l) => u === l || u.startsWith(`${l}?`) || u.startsWith(`${l}#`));

console.log(`${dry ? '[dry run] ' : ''}Removing ${products.length} product(s): ${products.map((p) => p.name).join(', ')}`);
if (missing.length) console.log(`Not found (skipped): ${missing.join(', ')}`);
if (!products.length) process.exit(0);

const report = {};
const run = async (label, fn) => {
  const n = await fn();
  report[label] = n;
};

/** Remove product/demo references from section data; returns the new data or null when unchanged. */
function cleanSectionData(type, data = {}) {
  let changed = false;
  const d = structuredClone(data);
  if (type === 'productGrid' && Array.isArray(d.products)) {
    const keep = d.products.filter((x) => !idStr.has(String(x)));
    if (keep.length !== d.products.length) ((d.products = keep), (changed = true));
  }
  for (const k of ['product']) if (d[k] && idStr.has(String(d[k]))) ((d[k] = null), (changed = true));
  if (d.demo && demoStr.has(String(d.demo))) ((d.demo = null), (changed = true));
  // buttons and card links pointing at removed product/demo pages
  const fixLink = (l) => (l && isDeadUrl(l.url) ? ((changed = true), { label: l.label, url: '/products' }) : l);
  for (const k of ['primaryCta', 'secondaryCta', 'cta']) if (d[k]) d[k] = fixLink(d[k]);
  if (Array.isArray(d.items)) d.items = d.items.map((it) => (it?.link ? { ...it, link: fixLink(it.link) } : it));
  return changed ? d : null;
}

const exec = async () => {
  // Sections owned by the products, plus drafts/versions.
  await run('product sections', async () => (await M.Section.deleteMany({ ownerType: 'Product', owner: { $in: ids } })).deletedCount);
  await run('product drafts', async () => (await M.BuilderDraft.deleteMany({ ownerType: 'Product', owner: { $in: ids } })).deletedCount);
  await run('product versions', async () => (await M.ContentVersion.deleteMany({ ownerType: 'Product', owner: { $in: ids } })).deletedCount);
  // Things that belong to the products.
  await run('demos', async () => (await M.Demo.deleteMany({ _id: { $in: demoIds } })).deletedCount);
  await run('pricing plans', async () => (await M.PricingPlan.deleteMany({ product: { $in: ids } })).deletedCount);
  await run('testimonials', async () => (await M.Testimonial.deleteMany({ product: { $in: ids } })).deletedCount);
  // References elsewhere.
  await run('related-product links', async () => (await M.Product.updateMany({ relatedProducts: { $in: ids } }, { $pull: { relatedProducts: { $in: ids } } })).modifiedCount);
  for (const [label, Model] of [['solutions', M.Solution], ['integrations', M.Integration], ['case studies', M.CaseStudy], ['blog posts', M.BlogPost]]) {
    await run(`${label} cleaned`, async () => (await Model.updateMany({ products: { $in: ids } }, { $pull: { products: { $in: ids } } })).modifiedCount);
  }
  await run('leads unlinked (kept)', async () => (await M.Lead.updateMany({ product: { $in: ids } }, { $unset: { product: '' } })).modifiedCount);
  // Sections on other pages/products/solutions/categories that point at removed items.
  await run('other sections cleaned', async () => {
    let n = 0;
    for (const s of await M.Section.find({ ownerType: { $ne: 'Product' } }).lean()) {
      const data = cleanSectionData(s.type, s.data);
      if (data) ((n += 1), await M.Section.updateOne({ _id: s._id }, { $set: { data } }));
    }
    return n;
  });
  await run('drafts cleaned', async () => {
    let n = 0;
    for (const dr of await M.BuilderDraft.find().lean()) {
      let changed = false;
      const sections = (dr.sections || []).map((s) => {
        const data = cleanSectionData(s.type, s.data);
        if (data) changed = true;
        return data ? { ...s, data } : s;
      });
      if (changed) ((n += 1), await M.BuilderDraft.updateOne({ _id: dr._id }, { $set: { sections } }));
    }
    return n;
  });
  // Navigation links to removed product/demo pages.
  await run('navigation links removed', async () => {
    const nav = await M.Navigation.findOne({ key: 'main' });
    if (!nav) return 0;
    let n = 0;
    const strip = (links = []) => links.filter((l) => (isDeadUrl(l.url) ? ((n += 1), false) : true));
    for (const item of nav.header || []) item.children = strip(item.children);
    nav.header = strip(nav.header);
    for (const g of nav.footer || []) g.links = strip(g.links);
    if (nav.headerCta && isDeadUrl(nav.headerCta.url)) ((nav.headerCta.url = '/products'), (n += 1));
    if (n) await nav.save();
    return n;
  });
  // Homepage hero image setting that pointed at a removed product is left as-is (it is just an image URL).
  await run('products', async () => (await M.Product.deleteMany({ _id: { $in: ids } })).deletedCount);
  await M.AuditLog.create({ action: 'delete', resource: 'products', userEmail: 'script', summary: `Removed by script: ${products.map((p) => p.slug).join(', ')}` }).catch(() => {});
};

if (dry) {
  console.log('Would delete products:', products.map((p) => p.slug).join(', '), `· demos: ${demos.map((d) => d.slug).join(', ') || 'none'}`);
} else {
  await exec();
  console.table(report);
}
await mongoose.disconnect();
