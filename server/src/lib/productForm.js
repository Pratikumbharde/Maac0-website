// Product owner portal: the ONE form a product team fills in, and how an approved form becomes product fields and
// page sections. The form uses the product manifest shape (docs/PRODUCT-MANIFEST.md):
//   name, tagline, description, websiteUrl, demoUrl, logo, coverImage, screenshots[{image,caption}],
//   features[{icon,title,description}], steps[{title,description}], faq[{question,answer}],
//   banner{heading,body}, cta{primary{label,url},secondary{label,url}}, tags[], maturity
//
// Mapping on approval:
//   fields   → the product (never its visibility/status, slug or category)
//   features → first `featuresGrid` section, steps → `workflow`, faq → `faq`, screenshots → `gallery`,
//   banner + cta → `cta` section. The first section of each type is updated (its heading, intro and look are kept);
//   when there is none, one is added in a sensible place. An empty list leaves the page as it is.
import { z } from 'zod';
import { url as urlSchema, sectionDataSchemas, productSchema } from '../validators/schemas.js';
import { MATURITY } from '../models/catalog.js';

/* ---------------- the form ---------------- */
const s = (max) => z.string().trim().max(max).optional().default('');
const t = (max) => z.string().max(max).optional().default('');
const u = urlSchema.optional().default('');
const link = z.object({ label: s(80), url: u }).prefault({});
const list = (shape, max) => z.array(z.object(shape)).max(max).optional().default([]);

/** Shape and limits of the form. Everything may be empty in a draft; see submitIssues() for "Send for review". */
export const productFormSchema = z.object({
  name: s(120),
  tagline: s(300),
  description: t(20000),
  websiteUrl: u,
  demoUrl: u,
  logo: u,
  coverImage: u,
  screenshots: list({ image: u, caption: s(300) }, 30),
  features: list({ icon: s(16), title: s(160), description: t(1000) }, 40),
  steps: list({ title: s(160), description: t(1000) }, 20),
  faq: list({ question: s(300), answer: t(5000) }, 50),
  banner: z.object({ heading: s(200), body: t(1000) }).prefault({}),
  cta: z.object({ primary: link, secondary: link }).prefault({}),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).optional().default([]),
  maturity: z.union([z.enum(MATURITY), z.literal('')]).optional().default(''),
});
export const FORM_LISTS = { screenshots: 'image', features: 'title', steps: 'title', faq: 'question' };

const blank = (v) => typeof v !== 'string' || v.trim() === '';
/** Drop list rows where nothing was typed (an "Add" click that was never filled in). */
export function compactForm(data) {
  const out = { ...data };
  for (const k of Object.keys(FORM_LISTS)) out[k] = (data[k] || []).filter((row) => Object.values(row || {}).some((v) => !blank(v)));
  out.tags = [...new Set((data.tags || []).map((x) => x.trim()).filter(Boolean))];
  return out;
}

/** What must be filled in before the form can be sent for review. Paths match the form fields. */
export function submitIssues(data) {
  const issues = [];
  const need = (path, msg = 'Please fill this in.') => issues.push({ code: 'custom', path, message: msg });
  if (blank(data.name)) need(['name'], 'Please write the name of the product.');
  if (blank(data.tagline)) need(['tagline'], 'Please write one sentence that says what the product does.');
  data.screenshots.forEach((x, i) => blank(x.image) && need(['screenshots', i, 'image'], 'Please choose a picture, or remove this row.'));
  data.features.forEach((x, i) => blank(x.title) && need(['features', i, 'title'], 'Please give this feature a short title.'));
  data.steps.forEach((x, i) => blank(x.title) && need(['steps', i, 'title'], 'Please give this step a short title.'));
  data.faq.forEach((x, i) => {
    if (blank(x.question)) need(['faq', i, 'question'], 'Please write the question.');
    if (blank(x.answer)) need(['faq', i, 'answer'], 'Please write the answer.');
  });
  for (const k of ['primary', 'secondary']) {
    const b = data.cta[k];
    if (!blank(b.label) && blank(b.url)) need(['cta', k, 'url'], 'Please add where this button leads.');
    if (blank(b.label) && !blank(b.url)) need(['cta', k, 'label'], 'Please add the text shown on this button.');
  }
  if (blank(data.banner.heading) && !blank(data.banner.body)) need(['banner', 'heading'], 'Please add a heading for the closing banner.');
  return issues;
}

/* ---------------- product + sections → form (pre-fill, and "current" on the review screen) ---------------- */
const firstOf = (sections, type) => (sections || []).find((x) => x.type === type);
const str = (v) => (typeof v === 'string' ? v : '');
const linkOf = (l) => ({ label: str(l?.label), url: str(l?.url) });

export function formFromProduct(product = {}, sections = []) {
  const features = firstOf(sections, 'featuresGrid')?.data?.items || [];
  const steps = firstOf(sections, 'workflow')?.data?.steps || [];
  const faq = firstOf(sections, 'faq')?.data?.items || [];
  const gallery = firstOf(sections, 'gallery')?.data?.items || [];
  const cta = firstOf(sections, 'cta')?.data || {};
  return {
    name: str(product.name),
    tagline: str(product.tagline),
    description: str(product.description),
    websiteUrl: str(product.websiteUrl),
    demoUrl: str(product.demoUrl),
    logo: str(product.logo),
    coverImage: str(product.coverImage),
    screenshots: gallery.map((x) => ({ image: str(x.image), caption: str(x.caption) || str(x.alt) })),
    features: features.map((x) => ({ icon: str(x.icon), title: str(x.title), description: str(x.description) })),
    steps: steps.map((x) => ({ title: str(x.title), description: str(x.description) })),
    faq: faq.map((x) => ({ question: str(x.question), answer: str(x.answer) })),
    banner: { heading: str(cta.heading), body: str(cta.body) },
    cta: { primary: linkOf(product.cta?.primary), secondary: linkOf(product.cta?.secondary) },
    tags: Array.isArray(product.tags) ? product.tags.filter((x) => typeof x === 'string') : [],
    maturity: MATURITY.includes(product.maturity) ? product.maturity : '',
  };
}

/* ---------------- form → product fields and section changes ---------------- */
const productFieldsSchema = productSchema.pick({ name: true, tagline: true, description: true, websiteUrl: true, demoUrl: true, logo: true, coverImage: true, tags: true, maturity: true, cta: true }).partial();

/** Product fields to set. Never visibility (status), slug, category or anything else. */
export function productFieldsFromForm(data) {
  const f = {
    tagline: data.tagline,
    description: data.description,
    websiteUrl: data.websiteUrl,
    demoUrl: data.demoUrl,
    logo: data.logo,
    coverImage: data.coverImage,
    tags: data.tags,
    cta: { primary: data.cta.primary, secondary: data.cta.secondary },
  };
  if (!blank(data.name)) f.name = data.name;
  if (data.maturity) f.maturity = data.maturity;
  return productFieldsSchema.parse(f);
}

/** New data for each section type, from the form. Types left out are not touched. */
export function sectionPatchesFromForm(data) {
  const p = {};
  if (data.features.length) p.featuresGrid = { items: data.features.map((x) => ({ ...(x.icon && { icon: x.icon }), title: x.title, description: x.description })) };
  if (data.screenshots.length) p.gallery = { items: data.screenshots.map((x) => ({ image: x.image, caption: x.caption, alt: x.caption })) };
  if (data.steps.length) p.workflow = { steps: data.steps.map((x) => ({ title: x.title, description: x.description })) };
  if (data.faq.length) p.faq = { items: data.faq.map((x) => ({ question: x.question, answer: x.answer })) };
  if (!blank(data.banner.heading)) p.cta = { heading: data.banner.heading, body: data.banner.body, primaryCta: data.cta.primary, secondaryCta: data.cta.secondary };
  return p;
}

/** Where new sections go: in this order relative to each other; anything else on the page keeps its place. */
export const SECTION_ORDER = ['hero', 'featuresGrid', 'gallery', 'workflow', 'faq', 'cta'];
const NEW_SECTION = {
  featuresGrid: { heading: 'What you can do' },
  gallery: { heading: 'See it in action' },
  workflow: { heading: 'How it works' },
  faq: { heading: 'Questions & answers' },
  cta: {},
};

/**
 * Apply section patches to a page's section list ([{ type, name, enabled, data }], in order).
 * → { sections, changes: [{ type, action: 'updated'|'added' }] }. Every changed section is validated.
 */
export function mergeSections(current, patches) {
  const sections = current.map((x) => ({ type: x.type, name: x.name || '', enabled: x.enabled !== false, data: { ...(x.data || {}) } }));
  const changes = [];
  for (const type of SECTION_ORDER) {
    const patch = patches[type];
    if (!patch) continue;
    const i = sections.findIndex((x) => x.type === type);
    if (i !== -1) {
      const old = sections[i].data;
      const next = { ...old, ...patch };
      // Gallery: keep extra settings (e.g. "phone screen") of pictures that stay.
      if (type === 'gallery' && Array.isArray(old.items)) {
        const byImage = new Map(old.items.map((x) => [x.image, x]));
        next.items = patch.items.map((x) => ({ ...(byImage.get(x.image) || {}), ...x }));
      }
      sections[i] = { ...sections[i], data: sectionDataSchemas[type].parse(next) };
      changes.push({ type, action: 'updated' });
    } else {
      const rank = SECTION_ORDER.indexOf(type);
      let at = sections.findIndex((x) => SECTION_ORDER.indexOf(x.type) > rank);
      if (at === -1) at = sections.length;
      sections.splice(at, 0, { type, name: '', enabled: true, data: sectionDataSchemas[type].parse({ ...NEW_SECTION[type], ...patch }) });
      changes.push({ type, action: 'added' });
    }
  }
  return { sections, changes };
}
