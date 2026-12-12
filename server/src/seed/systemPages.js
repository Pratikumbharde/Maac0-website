import { Page, Section, SiteSettings } from '../models/index.js';
import { withDefaults } from '../lib/siteDefaults.js';
import { uniqueSlug } from '../lib/util.js';

/**
 * Built-in pages of the website builder. Each one is a normal page made of sections; listing pages
 * contain a "module" section that renders the interactive directory (filters, search, forms).
 */
export const SYSTEM_PAGES = [
  { key: 'home', path: '/', title: 'Home' },
  { key: 'products', path: '/products', title: 'Products', module: 'productDirectory' },
  { key: 'demos', path: '/demos', title: 'Demos', module: 'demoCenter' },
  { key: 'solutions', path: '/solutions', title: 'Solutions', module: 'solutionList' },
  { key: 'integrations', path: '/integrations', title: 'Integrations', module: 'integrationDirectory' },
  { key: 'pricing', path: '/pricing', title: 'Pricing', module: 'pricingTable' },
  { key: 'resources', path: '/resources', title: 'Resources', module: 'resourceLibrary' },
  { key: 'caseStudies', path: '/case-studies', title: 'Case studies', module: 'caseStudyList' },
  { key: 'contact', path: '/contact', title: 'Contact', module: 'contactForm' },
];

const link = (l) => (l?.label && l?.url ? { label: l.label, url: l.url } : undefined);
const head = (s) => ({ eyebrow: s.overline || '', heading: s.title || '', intro: s.subtitle || '' });

/** Home page sections, built from the current homepage settings so earlier edits carry over. */
function homeSections(settings) {
  const home = settings.home || {};
  const map = {
    hero: () => ({ type: 'hero', data: { variant: 'home', eyebrow: home.heroEyebrow, heading: home.heroTitle || 'Discover our software ecosystem.', highlight: home.heroHighlight, subheading: home.heroSubtitle, image: home.heroImage, imageAlt: home.heroImageAlt, primaryCta: link(home.primaryCta) || { label: 'Explore all products', url: '/products' }, secondaryCta: link(home.secondaryCta) || { label: 'Watch demos', url: '/demos' } } }),
    marquee: (s) => ({ type: 'productMarquee', data: { eyebrow: s.overline } }),
    featured: (s) => ({ type: 'productGrid', data: { ...head(s), source: 'featured', limit: 6, cta: link({ label: s.ctaLabel, url: s.ctaUrl }) } }),
    categories: (s) => ({ type: 'categoryGrid', data: head(s) }),
    ecosystem: (s) => ({ type: 'ecosystem', data: { eyebrow: s.overline, heading: home.ecosystemTitle || 'Connected products, one platform.', body: home.ecosystemBody, cta: link({ label: s.ctaLabel, url: s.ctaUrl }) } }),
    showcase: (s) => ({ type: 'showcase', data: head(s) }),
    solutions: (s) => ({ type: 'solutionGrid', data: { ...head(s), limit: 6, cta: link({ label: s.ctaLabel, url: s.ctaUrl }) } }),
    demos: (s) => ({ type: 'demoGrid', data: { ...head(s), limit: 3, cta: link({ label: s.ctaLabel, url: s.ctaUrl }) } }),
    integrations: (s) => ({ type: 'integrationGrid', data: { ...head(s), limit: 8, cta: link({ label: s.ctaLabel, url: s.ctaUrl }) } }),
    testimonials: (s) => ({ type: 'testimonialGrid', data: { ...head(s), limit: 3 } }),
    caseStudies: (s) => ({ type: 'caseStudyGrid', data: { ...head(s), limit: 3, cta: link({ label: s.ctaLabel, url: s.ctaUrl }) } }),
    advantages: (s) => ({ type: 'benefits', data: { ...head(s), items: (home.advantages || []).map((a) => ({ title: a.title || '', description: a.description || '' })).filter((a) => a.title) } }),
    resources: (s) => ({ type: 'resourceGrid', data: { ...head(s), limit: 3, cta: link({ label: s.ctaLabel, url: s.ctaUrl }) } }),
    finalCta: () => ({ type: 'cta', data: { heading: home.finalCtaTitle || 'Find the right product for your business.', body: home.finalCtaBody, primaryCta: link(home.primaryCta) || { label: 'Explore all products', url: '/products' }, secondaryCta: { label: settings.labels?.talkToSales || 'Talk to sales', url: '/contact?type=sales' } } }),
  };
  return (home.sections || []).filter((s) => map[s.key]).map((s) => ({ ...map[s.key](s), enabled: s.enabled !== false }));
}

const strip = (o) => JSON.parse(JSON.stringify(o)); // drop undefined values

/**
 * Idempotent: creates any missing built-in page, gives legacy pages an address, and moves a legacy
 * Markdown body into a text section. Never overwrites content that already exists.
 */
export async function ensureSystemPages() {
  let settings = null;
  // Fast path (one query): on a normal start every built-in page already exists.
  const have = new Set(await Page.distinct('system', { system: { $in: SYSTEM_PAGES.map((d) => d.key) } }));
  for (const def of SYSTEM_PAGES) {
    if (have.has(def.key)) continue;
    const taken = await Page.findOne({ path: def.path });
    if (taken) {
      // A page already uses this address: adopt it as the built-in page instead of creating a duplicate.
      taken.system = def.key;
      await taken.save();
      continue;
    }
    settings ??= withDefaults((await SiteSettings.findOne({ key: 'site' }).lean()) || {});
    const header = settings.pageHeaders?.[def.key] || {};
    const sections =
      def.key === 'home'
        ? homeSections(settings)
        : [
            { type: 'hero', data: { variant: 'simple', eyebrow: header.overline || def.title, heading: header.title || def.title, subheading: header.intro || '' } },
            { type: 'module', data: { module: def.module } },
          ];
    const page = await Page.create({
      title: def.title,
      path: def.path,
      system: def.key,
      status: 'published',
      slug: await uniqueSlug(Page, def.key === 'home' ? 'home' : def.path.slice(1)),
      seo: def.key === 'home' ? { title: settings.seo?.defaultTitle || '', description: settings.seo?.defaultDescription || '' } : {},
    });
    await Section.insertMany(sections.map((s, i) => strip({ ownerType: 'Page', owner: page._id, type: s.type, enabled: s.enabled !== false, order: i, data: s.data })));
  }

  // Legacy pages created before addresses existed.
  for (const p of await Page.find({ $or: [{ path: { $exists: false } }, { path: null }, { path: '' }] })) {
    p.path = `/${p.slug}`;
    await p.save();
  }
  for (const p of await Page.find({ body: { $nin: [null, ''] } })) {
    if (!(await Section.exists({ ownerType: 'Page', owner: p._id }))) {
      await Section.create({ ownerType: 'Page', owner: p._id, type: 'richText', order: 0, data: { body: p.body } });
    } else {
      const first = await Section.findOne({ ownerType: 'Page', owner: p._id }).sort({ order: 1 });
      await Section.updateMany({ ownerType: 'Page', owner: p._id }, { $inc: { order: 1 } });
      await Section.create({ ownerType: 'Page', owner: p._id, type: 'richText', order: (first?.order ?? 0), data: { body: p.body } });
    }
    p.body = '';
    await p.save();
  }
}
