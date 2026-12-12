// Product owner portal: the ONE form a product team fills in, and how an approved form becomes product fields and
// page sections. The form uses the product manifest shape (docs/PRODUCT-MANIFEST.md), plus optional parts for a
// long, rich product page:
//   name, tagline, description, websiteUrl, demoUrl, logo, coverImage, screenshots[{image,caption}],
//   features[{icon,title,description}], steps[{title,description}], faq[{question,answer}],
//   banner{heading,body}, cta{primary{label,url},secondary{label,url}}, tags[], maturity,
//   problem{heading,problem,solution,image,imageAlt}, audiences[{icon,title,description}], benefits[{title,description}],
//   differentiators[{icon,title,description}], comparison{heading,intro,columns[],rows[[]]},
//   deepDives[{heading,body,bullets[],image,imageAlt}], stats[{value,label,source}], integrations[{name,description,logo,url}],
//   specs[{label,value}], pricing[{name,price,period,description,features[],highlighted}],
//   testimonials[{quote,author,role,company}], video{url,caption}
//
// Mapping on approval (no new section types: only the existing ones and their data shapes):
//   fields → the product (never its visibility/status, slug or category).
//   Each part of the page the form looks after is a "slot" (SLOTS below). Slots whose section type is only used by the
//   form (featuresGrid, workflow, faq, gallery, cta, benefits, stats, specs, video, pricing, testimonials) update the FIRST
//   section of that type. Slots whose type is also used for other things (cards, table, textImage, logos) are found by a
//   fixed section link name (style.anchor), e.g. "who-its-for" or "deep-dive-2", so the admin's own sections of the same
//   type are never touched. A slot's section keeps its heading, intro and look; when there is none, one is added in a
//   sensible place. An empty part leaves the page as it is. Sections the admin added by hand are never removed.
//   pricing / testimonials also become PricingPlan / Testimonial records marked fromProductTeam (see teamRecordsFromForm).
import { z } from 'zod';
import { url as urlSchema, sectionDataSchemas, productSchema } from '../validators/schemas.js';
import { MATURITY } from '../models/catalog.js';

/* ---------------- the form ---------------- */
const s = (max) => z.string().trim().max(max).optional().default('');
const t = (max) => z.string().max(max).optional().default('');
const u = urlSchema.optional().default('');
const link = z.object({ label: s(80), url: u }).prefault({});
const list = (shape, max) => z.array(z.object(shape)).max(max).optional().default([]);
const strings = (max, count) => z.array(z.string().trim().max(max)).max(count).optional().default([]);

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
  // ---- optional parts for a richer page ----
  problem: z.object({ heading: s(200), problem: t(1000), solution: t(5000), image: u, imageAlt: s(300) }).prefault({}),
  audiences: list({ icon: s(16), title: s(160), description: t(1000) }, 12),
  benefits: list({ title: s(160), description: t(1000) }, 12),
  differentiators: list({ icon: s(16), title: s(160), description: t(1000) }, 6),
  comparison: z.object({ heading: s(200), intro: t(1000), columns: strings(120, 6), rows: z.array(strings(500, 6)).max(30).optional().default([]) }).prefault({}),
  deepDives: list({ heading: s(200), body: t(3000), bullets: strings(200, 5), image: u, imageAlt: s(300) }, 6),
  stats: list({ value: s(30), label: s(120), source: s(200) }, 8),
  integrations: list({ name: s(120), description: t(500), logo: u, url: u }, 40),
  specs: list({ label: s(120), value: t(1000) }, 60),
  pricing: list({ name: s(80), price: s(40), period: s(40), description: t(1000), features: strings(200, 20), highlighted: z.boolean().optional().default(false) }, 6),
  testimonials: list({ quote: t(2000), author: s(120), role: s(120), company: s(120) }, 12),
  video: z.object({ url: u, caption: s(300) }).prefault({}),
});
export const FORM_LISTS = {
  screenshots: 'image', features: 'title', steps: 'title', faq: 'question',
  audiences: 'title', benefits: 'title', differentiators: 'title', deepDives: 'heading', stats: 'value',
  integrations: 'name', specs: 'label', pricing: 'name', testimonials: 'quote',
};

const blank = (v) => typeof v !== 'string' || v.trim() === '';
const cleanStrings = (arr) => (arr || []).map((x) => x.trim()).filter(Boolean);
/** Drop list rows where nothing was typed (an "Add" click that was never filled in). */
export function compactForm(data) {
  const out = { ...data };
  for (const k of Object.keys(FORM_LISTS)) out[k] = (data[k] || []).filter((row) => Object.values(row || {}).some((v) => !blank(v)));
  out.tags = [...new Set((data.tags || []).map((x) => x.trim()).filter(Boolean))];
  out.deepDives = out.deepDives.map((x) => ({ ...x, bullets: cleanStrings(x.bullets) }));
  out.pricing = out.pricing.map((x) => ({ ...x, features: cleanStrings(x.features) }));
  const c = data.comparison || {};
  const rows = (c.rows || []).filter((r) => r.some((v) => !blank(v)));
  const columns = (c.columns || []).some((v) => !blank(v)) || rows.length ? c.columns || [] : [];
  out.comparison = { ...c, columns, rows };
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
  // Optional parts: when something is filled in, it must be complete.
  const p = data.problem;
  if ((!blank(p.heading) || !blank(p.image)) && blank(p.problem) && blank(p.solution)) need(['problem', 'problem'], 'Please describe the problem, or empty this part.');
  data.audiences.forEach((x, i) => blank(x.title) && need(['audiences', i, 'title'], 'Please write who this is for, or remove this row.'));
  data.benefits.forEach((x, i) => blank(x.title) && need(['benefits', i, 'title'], 'Please give this result a short title.'));
  data.differentiators.forEach((x, i) => blank(x.title) && need(['differentiators', i, 'title'], 'Please give this point a short title.'));
  const c = data.comparison;
  if (c.rows.length) {
    if (c.columns.filter((v) => !blank(v)).length < 2) need(['comparison', 'columns'], 'Please add at least two column headings, for example “The old way” and the name of your product.');
    c.rows.forEach((r, i) => blank(r[0]) && need(['comparison', 'rows', i], 'Please write what this row compares in the first column.'));
  } else if (!blank(c.heading) || !blank(c.intro) || c.columns.length) need(['comparison', 'rows'], 'Please add at least one row, or empty this part.');
  data.deepDives.forEach((x, i) => {
    if (blank(x.heading)) need(['deepDives', i, 'heading'], 'Please give this part a heading.');
    if (blank(x.body)) need(['deepDives', i, 'body'], 'Please write a short paragraph.');
  });
  data.stats.forEach((x, i) => {
    if (blank(x.value)) need(['stats', i, 'value'], 'Please write the number.');
    if (blank(x.label)) need(['stats', i, 'label'], 'Please say what the number means.');
  });
  data.integrations.forEach((x, i) => blank(x.name) && need(['integrations', i, 'name'], 'Please write the name of the tool.'));
  data.specs.forEach((x, i) => {
    if (blank(x.label)) need(['specs', i, 'label'], 'Please write what this detail is about.');
    if (blank(x.value)) need(['specs', i, 'value'], 'Please write the detail.');
  });
  data.pricing.forEach((x, i) => {
    if (blank(x.name)) need(['pricing', i, 'name'], 'Please write the name of this plan.');
    if (blank(x.price)) need(['pricing', i, 'price'], 'Please write the price, for example “₹999” or “Free”.');
  });
  data.testimonials.forEach((x, i) => {
    if (blank(x.quote)) need(['testimonials', i, 'quote'], 'Please write what the customer said.');
    if (blank(x.author)) need(['testimonials', i, 'author'], 'Please write who said it.');
  });
  if (blank(data.video.url) && !blank(data.video.caption)) need(['video', 'url'], 'Please add the link to the video.');
  return issues;
}

/** Plain names of the optional parts, used to tell people which parts are still empty. */
export const PART_LABELS = {
  description: 'Full description',
  screenshots: 'Screenshots',
  problem: 'The problem and how we solve it',
  audiences: 'Who it’s for',
  features: 'What it can do (features)',
  deepDives: 'Feature deep dives',
  benefits: 'Results for the customer',
  differentiators: 'What makes it different',
  comparison: 'Comparison table',
  steps: 'How it works (steps)',
  stats: 'Numbers',
  integrations: 'Works with (integrations)',
  specs: 'Technical details & security',
  pricing: 'Pricing',
  testimonials: 'Customer quotes',
  video: 'Video',
  faq: 'Questions people ask',
  banner: 'Closing banner',
};
/** Keys of the parts of the form that are still empty. */
export function emptyParts(data) {
  const f = compactForm(productFormSchema.parse(data ?? {}));
  const empty = {
    description: blank(f.description),
    problem: blank(f.problem.problem) && blank(f.problem.solution),
    comparison: !f.comparison.rows.length,
    video: blank(f.video.url),
    banner: blank(f.banner.heading),
  };
  return Object.keys(PART_LABELS).filter((k) => (k in empty ? empty[k] : !f[k].length));
}

/* ---------------- the page parts the form looks after ---------------- */
/**
 * In page order (a persuasive order for a long product page). `marker` = the section link name (style.anchor) that
 * marks the form's own section when its type is also used for other things; `many` = numbered markers (deep-dive-1…).
 */
export const SLOTS = [
  { key: 'hero', types: ['hero'] },
  { key: 'problem', types: ['textImage'], marker: 'the-problem' },
  { key: 'audiences', types: ['cards'], marker: 'who-its-for' },
  { key: 'features', types: ['featuresGrid'] },
  { key: 'deepDives', types: ['textImage'], marker: 'deep-dive', many: true },
  { key: 'benefits', types: ['benefits'] },
  { key: 'differentiators', types: ['cards'], marker: 'what-makes-it-different' },
  { key: 'comparison', types: ['table'], marker: 'comparison' },
  { key: 'steps', types: ['workflow'] },
  { key: 'stats', types: ['stats'] },
  { key: 'screenshots', types: ['gallery'] },
  { key: 'integrations', types: ['cards', 'logos'], marker: 'works-with' },
  { key: 'specs', types: ['specs'] },
  { key: 'pricing', types: ['pricing'] },
  { key: 'testimonials', types: ['testimonials'] },
  { key: 'video', types: ['video'] },
  { key: 'faq', types: ['faq'] },
  { key: 'cta', types: ['cta'] },
];
/** Old name, kept for anything that still reads it: the section types in page order. */
export const SECTION_ORDER = SLOTS.map((x) => x.types[0]);

const anchorOf = (sec) => sec?.data?.style?.anchor || '';
const markerN = (slot, i) => `${slot.marker}-${i + 1}`;
/** Does this section belong to this slot? (`n` = which one of a numbered slot) */
function inSlot(slot, sec, n) {
  if (!slot.types.includes(sec.type)) return false;
  if (!slot.marker) return true;
  if (slot.many) return n === undefined ? new RegExp(`^${slot.marker}-\\d+$`).test(anchorOf(sec)) : anchorOf(sec) === markerN(slot, n);
  return anchorOf(sec) === slot.marker;
}
/** Position of a section in SLOTS, or -1 for sections the form does not look after. */
const rankOf = (sec) => SLOTS.findIndex((slot) => inSlot(slot, sec));
const slotByKey = Object.fromEntries(SLOTS.map((x) => [x.key, x]));
const findIn = (sections, key, n) => (sections || []).find((sec) => inSlot(slotByKey[key], sec, n));

/* ---------------- product + sections → form (pre-fill, and "current" on the review screen) ---------------- */
const str = (v) => (typeof v === 'string' ? v : '');
const linkOf = (l) => ({ label: str(l?.label), url: str(l?.url) });
const strs = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []);

/**
 * The form as the product and its page are now. `records` = the product team's own pricing plans and testimonials
 * ({ plans, testimonials }, those marked fromProductTeam).
 */
export function formFromProduct(product = {}, sections = [], records = {}) {
  const d = (key, n) => findIn(sections, key, n)?.data || {};
  const features = d('features').items || [];
  const steps = d('steps').steps || [];
  const faq = d('faq').items || [];
  const gallery = d('screenshots').items || [];
  const cta = d('cta');
  const problem = d('problem');
  const table = d('comparison');
  const works = findIn(sections, 'integrations');
  const deep = [];
  for (let i = 0; i < 6; i++) {
    const sec = findIn(sections, 'deepDives', i);
    if (sec) deep.push(sec.data || {});
  }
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
    problem: { heading: str(problem.heading), problem: str(problem.intro), solution: str(problem.body), image: str(problem.image), imageAlt: str(problem.imageAlt) },
    audiences: (d('audiences').items || []).map((x) => ({ icon: str(x.icon), title: str(x.title), description: str(x.description) })),
    benefits: (d('benefits').items || []).map((x) => ({ title: str(x.title), description: str(x.description) })),
    differentiators: (d('differentiators').items || []).map((x) => ({ icon: str(x.icon), title: str(x.title), description: str(x.description) })),
    comparison: {
      heading: str(table.heading),
      intro: str(table.intro),
      columns: strs(table.columns).slice(0, 6),
      rows: (Array.isArray(table.rows) ? table.rows : []).slice(0, 30).map((r) => strs(r).slice(0, 6)),
    },
    deepDives: deep.map((x) => ({ heading: str(x.heading), body: str(x.body), bullets: strs(x.bullets).slice(0, 5), image: str(x.image), imageAlt: str(x.imageAlt) })),
    stats: (d('stats').items || []).map((x) => ({ value: str(x.value), label: str(x.label), source: str(x.source) })),
    integrations: !works
      ? []
      : works.type === 'logos'
        ? (works.data?.items || []).map((x) => ({ name: str(x.alt), description: '', logo: str(x.image), url: str(x.url) }))
        : (works.data?.items || []).map((x) => ({ name: str(x.title), description: str(x.description), logo: str(x.image), url: str(x.link?.url) })),
    specs: (d('specs').items || []).map((x) => ({ label: str(x.label), value: str(x.value) })),
    pricing: (records.plans || []).map((x) => ({ name: str(x.name), price: str(x.price), period: str(x.period), description: str(x.description), features: strs(x.features), highlighted: !!x.highlighted })),
    testimonials: (records.testimonials || []).map((x) => ({ quote: str(x.quote), author: str(x.author), role: str(x.role), company: str(x.company) })),
    video: { url: str(d('video').videoUrl), caption: str(d('video').caption) },
  };
}

/* ---------------- form → product fields and section changes ---------------- */
export const PRODUCT_FORM_FIELDS = ['name', 'tagline', 'description', 'websiteUrl', 'demoUrl', 'logo', 'coverImage', 'tags', 'maturity', 'cta'];
const productFieldsSchema = productSchema.pick(Object.fromEntries(PRODUCT_FORM_FIELDS.map((k) => [k, true]))).partial();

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

const iconOf = (x) => (x.icon ? { icon: x.icon } : {});
const cardsOf = (list) => list.map((x) => ({ ...iconOf(x), title: x.title, description: x.description }));
const withAnchor = (anchor, extra = {}) => ({ ...extra, style: { anchor } });

/**
 * New data for each slot, from the form. Slots left out are not touched.
 * → { [slotKey]: { type, data, add } } and deepDives: [{ type, data, add }]. `data` replaces those fields of the
 * existing section; `add` holds the starting heading/look used only when the section is new.
 */
export function sectionPatchesFromForm(data) {
  const p = {};
  const name = blank(data.name) ? 'it' : data.name;
  if (data.features.length) p.features = { type: 'featuresGrid', data: { items: data.features.map((x) => ({ ...iconOf(x), title: x.title, description: x.description })) }, add: { heading: 'What you can do' } };
  if (data.screenshots.length) p.screenshots = { type: 'gallery', data: { items: data.screenshots.map((x) => ({ image: x.image, caption: x.caption, alt: x.caption })) }, add: { heading: 'See it in action' } };
  if (data.steps.length) p.steps = { type: 'workflow', data: { steps: data.steps.map((x) => ({ title: x.title, description: x.description })) }, add: { heading: 'How it works' } };
  if (data.faq.length) p.faq = { type: 'faq', data: { items: data.faq.map((x) => ({ question: x.question, answer: x.answer })) }, add: { heading: 'Questions & answers' } };
  if (!blank(data.banner.heading)) p.cta = { type: 'cta', data: { heading: data.banner.heading, body: data.banner.body, primaryCta: data.cta.primary, secondaryCta: data.cta.secondary }, add: {} };

  const pr = data.problem;
  if (!blank(pr.problem) || !blank(pr.solution)) {
    p.problem = {
      type: 'textImage',
      data: { ...(!blank(pr.heading) && { heading: pr.heading }), intro: pr.problem, body: pr.solution, image: pr.image, imageAlt: pr.imageAlt },
      add: withAnchor('the-problem', { eyebrow: 'The problem', heading: 'The problem we solve', imagePosition: 'right' }),
    };
  }
  if (data.audiences.length) p.audiences = { type: 'cards', data: { items: cardsOf(data.audiences) }, add: withAnchor('who-its-for', { heading: 'Who it’s for', columns: 3 }) };
  if (data.benefits.length) p.benefits = { type: 'benefits', data: { items: data.benefits.map((x) => ({ title: x.title, description: x.description })) }, add: { heading: 'What you get' } };
  if (data.differentiators.length) p.differentiators = { type: 'cards', data: { items: cardsOf(data.differentiators) }, add: withAnchor('what-makes-it-different', { heading: `Why ${name}`, columns: 3 }) };
  const c = data.comparison;
  if (c.rows.length) {
    p.comparison = {
      type: 'table',
      data: { ...(!blank(c.heading) && { heading: c.heading }), ...(!blank(c.intro) && { intro: c.intro }), columns: c.columns, rows: c.rows },
      add: withAnchor('comparison', { heading: `How ${name} compares` }),
    };
  }
  if (data.deepDives.length) {
    p.deepDives = data.deepDives.map((x, i) => ({
      type: 'textImage',
      data: { heading: x.heading, body: x.body, bullets: x.bullets, image: x.image, imageAlt: x.imageAlt },
      // Pictures alternate sides, so a long page does not look like a list.
      add: withAnchor(`deep-dive-${i + 1}`, { imagePosition: i % 2 ? 'left' : 'right' }),
    }));
  }
  if (data.stats.length) p.stats = { type: 'stats', data: { items: data.stats.map((x) => ({ value: x.value, label: x.label, ...(x.source && { source: x.source }) })) }, add: { heading: 'In numbers' } };
  if (data.integrations.length) {
    const allLogos = data.integrations.every((x) => !blank(x.logo));
    p.integrations = allLogos
      ? { type: 'logos', data: { items: data.integrations.map((x) => ({ image: x.logo, alt: x.name, url: x.url })) }, add: withAnchor('works-with', { heading: 'Works with' }) }
      : {
          type: 'cards',
          data: { items: data.integrations.map((x) => ({ ...(x.logo && { image: x.logo, imageAlt: x.name }), title: x.name, description: x.description, ...(x.url && { link: { label: '', url: x.url } }) })) },
          add: withAnchor('works-with', { heading: 'Works with', columns: 4 }),
        };
  }
  if (data.specs.length) p.specs = { type: 'specs', data: { items: data.specs.map((x) => ({ label: x.label, value: x.value })) }, add: { heading: 'Technical details & security' } };
  // Plans and quotes are records (see teamRecordsFromForm); the page only needs their section.
  if (data.pricing.length) p.pricing = { type: 'pricing', data: {}, add: {} };
  if (data.testimonials.length) p.testimonials = { type: 'testimonials', data: {}, add: {} };
  if (!blank(data.video.url)) p.video = { type: 'video', data: { videoUrl: data.video.url, caption: data.video.caption }, add: { heading: 'Watch it in action' } };
  return p;
}

/** Pricing plans and customer quotes to store for the product (null = leave the existing ones as they are). */
export function teamRecordsFromForm(data) {
  return {
    plans: data.pricing.length
      ? data.pricing.map((x, i) => ({ name: x.name, price: x.price, period: x.period, description: x.description, features: x.features, highlighted: !!x.highlighted, status: 'published', order: 100 + i, fromProductTeam: true }))
      : null,
    testimonials: data.testimonials.length
      ? data.testimonials.map((x, i) => ({ quote: x.quote, author: x.author, role: x.role, company: x.company, approved: true, order: 100 + i, fromProductTeam: true }))
      : null,
  };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Apply section patches to a page's section list ([{ type, name, enabled, data }], in order).
 * → { sections, changes: [{ type, action: 'updated'|'added'|'removed', part }] }. Every changed section is validated.
 * Sections the form does not look after are never changed, moved or removed. Of the form's own sections, only
 * numbered deep dives beyond the number sent are removed (they were made by an earlier form).
 */
export function mergeSections(current, patches) {
  const sections = current.map((x) => ({ type: x.type, name: x.name || '', enabled: x.enabled !== false, data: { ...(x.data || {}) } }));
  const changes = [];
  const put = (slot, rank, patch, n) => {
    const i = sections.findIndex((x) => inSlot(slot, x, n));
    if (i !== -1) {
      const old = sections[i].data;
      const next = { ...old, ...patch.data };
      // Gallery: keep extra settings (e.g. "phone screen") of pictures that stay.
      if (patch.type === 'gallery' && Array.isArray(old.items)) {
        const byImage = new Map(old.items.map((x) => [x.image, x]));
        next.items = patch.data.items.map((x) => ({ ...(byImage.get(x.image) || {}), ...x }));
      }
      const data = sectionDataSchemas[patch.type].parse(next);
      if (patch.type === sections[i].type && same(data, sectionDataSchemas[patch.type].parse(old))) return;
      sections[i] = { ...sections[i], type: patch.type, data };
      changes.push({ type: patch.type, action: 'updated', part: slot.key });
    } else {
      let at = sections.findIndex((x) => rankOf(x) > rank);
      if (at === -1) at = sections.length;
      sections.splice(at, 0, { type: patch.type, name: '', enabled: true, data: sectionDataSchemas[patch.type].parse({ ...patch.add, ...patch.data }) });
      changes.push({ type: patch.type, action: 'added', part: slot.key });
    }
  };
  SLOTS.forEach((slot, rank) => {
    const patch = patches[slot.key];
    if (!patch) return;
    if (!slot.many) return put(slot, rank, patch);
    patch.forEach((x, n) => put(slot, rank, x, n));
    // Deep dives the form made earlier, beyond the ones sent now, go away (never the admin's own sections).
    for (let i = sections.length - 1; i >= 0; i--) {
      const m = new RegExp(`^${slot.marker}-(\\d+)$`).exec(anchorOf(sections[i]));
      if (m && slot.types.includes(sections[i].type) && Number(m[1]) > patch.length) {
        changes.push({ type: sections[i].type, action: 'removed', part: slot.key });
        sections.splice(i, 1);
      }
    }
  });
  return { sections, changes };
}
