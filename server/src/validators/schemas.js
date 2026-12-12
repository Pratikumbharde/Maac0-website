import { z } from 'zod';
import mongoose from 'mongoose';
import { MATURITY, SECTION_TYPES, SECTION_OWNERS, MODULES } from '../models/catalog.js';
import { RESOURCE_TYPES } from '../models/content.js';
import { LEAD_TYPES, LEAD_STATUSES } from '../models/ops.js';
import { COLOR_KEYS } from '../lib/siteDefaults.js';

// Plain-language wording for Zod's built-in messages (admin users are not technical).
// Messages written on a specific rule below still win over these.
z.config({
  customError: (iss) => {
    const n = iss.maximum ?? iss.minimum;
    switch (iss.code) {
      case 'invalid_type':
        return iss.input === undefined || iss.input === null || iss.input === '' ? 'Please fill this in.' : 'This value is not valid. Please check it.';
      case 'too_small':
        if (iss.origin === 'string') return Number(n) <= 1 ? 'Please fill this in.' : `Please write at least ${n} characters.`;
        if (iss.origin === 'array') return Number(n) <= 1 ? 'Please add at least one.' : `Please add at least ${n}.`;
        return `Please use ${n} or more.`;
      case 'too_big':
        if (iss.origin === 'string') return `Please keep this under ${n} characters.`;
        if (iss.origin === 'array') return `You can add up to ${n}.`;
        return `Please use ${n} or less.`;
      case 'invalid_value':
        return 'Please choose one of the options.';
      case 'invalid_format':
        if (iss.format === 'email') return 'Please enter a valid email address, like name@company.com.';
        if (iss.format === 'url') return 'Please enter a full link starting with https://';
        return 'This is not in the right format. Please check it.';
      case 'unrecognized_keys':
        return 'This contains a setting that is not allowed.';
      default:
        return undefined; // fall back to Zod's own message
    }
  },
});

// ---------- primitives ----------
const str = (max = 500) => z.string().trim().max(max);
const text = (max = 20000) => z.string().max(max);
/** Relative paths or http(s) URLs only — never javascript:, data: etc. */
export const url = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => v === '' || /^(https?:\/\/|\/(?!\/)|#|mailto:|tel:)/i.test(v), 'Enter a full link starting with https://, or a page on this website starting with /');
const id = z.string().refine((v) => mongoose.isValidObjectId(v), 'Please choose an item from the list');
const optId = z.union([id, z.literal(''), z.null()]).transform((v) => (v ? v : null));
const ids = z.array(id).max(200);
const slug = z.string().trim().toLowerCase().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use only small letters, numbers and dashes (no spaces)');
const status = z.enum(['draft', 'published', 'archived']);
const link = z.object({ label: str(80).optional().default(''), url: url.optional().default('') });
const seo = z
  .object({
    title: str(120).optional(),
    description: str(320).optional(),
    ogImage: url.optional(),
    canonical: url.optional(),
    noindex: z.boolean().optional(),
  })
  .partial();
const titled = z.object({ title: str(160), description: text(2000).optional().default('') });
const shot = z.object({ image: url, alt: str(300).optional().default(''), caption: str(300).optional().default('') });

// ---------- content models ----------
export const categorySchema = z.object({
  name: str(120).min(1),
  slug: slug.optional(),
  description: text(2000).optional(),
  icon: str(16).optional(),
  image: url.optional(),
  order: z.number().int().optional(),
  seo: seo.optional(),
});

export const productSchema = z.object({
  name: str(120).min(1),
  slug: slug.optional(),
  status: status.optional(),
  tagline: str(300).optional(),
  description: text().optional(),
  logo: url.optional(),
  coverImage: url.optional(),
  category: optId.optional(),
  tags: z.array(str(40)).max(30).optional(),
  industries: ids.optional(),
  integrations: ids.optional(),
  relatedProducts: ids.optional(),
  maturity: z.enum(MATURITY).optional(),
  featured: z.boolean().optional(),
  websiteUrl: url.optional(),
  demoUrl: url.optional(),
  cta: z.object({ primary: link.optional(), secondary: link.optional() }).optional(),
  order: z.number().int().optional(),
  seo: seo.optional(),
});

const demoStep = z.object({
  title: str(160),
  description: text(2000).optional().default(''),
  image: url.optional().default(''),
  mobileImage: url.optional().default(''),
  hotspot: z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).optional(),
});
export const demoSchema = z.object({
  title: str(160).min(1),
  slug: slug.optional(),
  status: status.optional(),
  product: optId.optional(),
  type: z.enum(['video', 'walkthrough', 'sandbox']).optional(),
  summary: text(1000).optional(),
  videoUrl: url.optional(),
  poster: url.optional(),
  transcript: text().optional(),
  sandboxUrl: url.refine((v) => v === '' || /^https:\/\//.test(v) || /^http:\/\/localhost/.test(v), 'The demo website link must start with https://').optional(),
  steps: z.array(demoStep).max(50).optional(),
  duration: str(30).optional(),
  featured: z.boolean().optional(),
  order: z.number().int().optional(),
  seo: seo.optional(),
});

export const solutionSchema = z.object({
  name: str(120).min(1),
  slug: slug.optional(),
  status: status.optional(),
  icon: str(16).optional(),
  summary: text(1000).optional(),
  intro: text(5000).optional(),
  challenges: z.array(titled).max(20).optional(),
  useCases: z.array(titled).max(20).optional(),
  features: z.array(titled).max(30).optional(),
  products: ids.optional(),
  screenshots: z.array(shot).max(30).optional(),
  order: z.number().int().optional(),
  seo: seo.optional(),
});

export const integrationSchema = z.object({
  name: str(120).min(1),
  slug: slug.optional(),
  status: status.optional(),
  logo: url.optional(),
  summary: text(1000).optional(),
  description: text().optional(),
  category: str(80).optional(),
  kind: z.enum(['native', 'partner', 'api', 'planned']).optional(),
  availability: z.enum(['available', 'beta', 'planned']).optional(),
  dataFlow: str(300).optional(),
  products: ids.optional(),
  docsUrl: url.optional(),
  order: z.number().int().optional(),
  seo: seo.optional(),
});

export const pricingPlanSchema = z.object({
  product: optId.optional(),
  name: str(80).min(1),
  price: str(40).optional(),
  period: str(40).optional(),
  description: text(1000).optional(),
  features: z.array(str(200)).max(40).optional(),
  highlighted: z.boolean().optional(),
  cta: link.optional(),
  status: status.optional(),
  order: z.number().int().optional(),
});

export const testimonialSchema = z.object({
  quote: text(2000).min(1),
  author: str(120).min(1),
  role: str(120).optional(),
  company: str(120).optional(),
  avatar: url.optional(),
  product: optId.optional(),
  approved: z.boolean().optional(),
  order: z.number().int().optional(),
});

export const caseStudySchema = z.object({
  title: str(200).min(1),
  slug: slug.optional(),
  status: status.optional(),
  customer: str(160).optional(),
  industry: optId.optional(),
  products: ids.optional(),
  summary: text(2000).optional(),
  challenge: text().optional(),
  solution: text().optional(),
  results: text().optional(),
  coverImage: url.optional(),
  verified: z.boolean().optional(),
  order: z.number().int().optional(),
  seo: seo.optional(),
});

/** Web address: "/", or "/segment[/segment…]" with lowercase letters, numbers and hyphens. */
export const pagePath = z
  .string()
  .trim()
  .toLowerCase()
  .max(200)
  .transform((p) => '/' + p.replace(/^\/+|\/+$/g, ''))
  .refine((p) => p === '/' || /^(\/[a-z0-9]+(?:-[a-z0-9]+)*)+$/.test(p), 'Use only small letters, numbers and dashes, with / between parts')
  .refine((p) => !/^\/(admin|api|uploads|assets|images|__preview)(\/|$)/.test(p), 'This address is used by the system. Please choose another one.');
export const pageSchema = z.object({
  title: str(200).min(1),
  slug: slug.optional(),
  path: pagePath.optional(),
  parent: z.union([pagePath, z.literal('')]).optional(),
  navLabel: str(80).optional(),
  status: status.optional(),
  summary: text(1000).optional(),
  image: url.optional(),
  body: text(100000).optional(),
  order: z.number().int().optional(),
  seo: seo.optional(),
});

export const blogPostSchema = z.object({
  title: str(200).min(1),
  slug: slug.optional(),
  status: status.optional(),
  type: z.enum(RESOURCE_TYPES).optional(),
  excerpt: text(1000).optional(),
  body: text(200000).optional(),
  coverImage: url.optional(),
  author: str(120).optional(),
  tags: z.array(str(40)).max(30).optional(),
  products: ids.optional(),
  externalUrl: url.optional(),
  order: z.number().int().optional(),
  seo: seo.optional(),
});

const navLabel = str(80).min(1, 'Enter the text to show');
const navUrl = url.refine((v) => v !== '', 'Enter a link');
const navChild = z.object({ label: navLabel, url: navUrl, description: str(200).optional().default('') });
export const navigationSchema = z.object({
  header: z
    .array(
      z.object({
        label: navLabel,
        url: url.optional().default(''),
        mega: z.enum(['none', 'products', 'solutions']).optional().default('none'),
        children: z.array(navChild).max(30).optional().default([]),
      }),
    )
    .max(12),
  headerCta: link.optional(),
  /** The plain “Contact” button beside the highlighted button. Missing = shown, “Contact”, /contact. */
  headerContact: z.object({ show: z.boolean().optional().default(true), label: str(80).optional().default(''), url: url.optional().default('') }).optional(),
  footer: z.array(z.object({ title: str(80), links: z.array(z.object({ label: navLabel, url: navUrl })).max(30) })).max(8),
});

const hex = z.string().trim().regex(/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/, 'Use a colour code like #d7f969 (add two more characters, e.g. #d7f96980, to make it see-through)');
const fontStack = z.string().trim().max(200).regex(/^[\w\s'",.\-]*$/, 'Letters, spaces, quotes and commas only');
/** Theme colours: only known keys, each a hex value. */
const colorSet = z.partialRecord(z.enum(COLOR_KEYS), hex);
/**
 * A product's own look: only the values that differ from the website theme, same rules as the site theme.
 * No defaultMode (light/dark default stays site-wide). `null` or `{}` = use the website theme.
 */
export const productThemeSchema = z
  .object({
    light: colorSet,
    dark: colorSet,
    fontFamily: fontStack,
    headingFont: z.union([fontStack, z.literal('')]),
    fontSize: z.coerce.number().min(12).max(20),
    headingWeight: z.coerce.number().int().min(300).max(900),
    radius: z.coerce.number().min(0).max(40),
    buttonRadius: z.coerce.number().min(0).max(999),
    shadow: z.enum(['none', 'soft', 'strong']),
  })
  .partial()
  .nullable();

export const settingsSchema = z
  .object({
    siteName: str(80),
    tagline: str(200),
    companyName: str(160),
    logo: url,
    favicon: url,
    contact: z
      .object({ email: str(160), salesEmail: str(160), supportEmail: str(160), phone: str(60), address: str(400) })
      .partial(),
    social: z.array(z.object({ label: str(60), url })).max(12),
    announcement: z.object({ enabled: z.boolean(), text: str(200), url }).partial(),
    home: z
      .object({
        sections: z
          .array(
            z.object({
              key: str(40),
              enabled: z.boolean().default(true),
              overline: str(120).optional(),
              title: str(200).optional(),
              subtitle: str(600).optional(),
              ctaLabel: str(80).optional(),
              ctaUrl: url.optional(),
            }).passthrough(),
          )
          .max(40)
          .optional(),
      })
      .catchall(z.any()),
    pageHeaders: z.record(z.string().max(40), z.object({ overline: str(120), title: str(200), intro: str(600) }).partial().passthrough()),
    labels: z.record(z.string().max(60), z.string().trim().max(300)),
    theme: z
      .object({
        light: colorSet,
        dark: colorSet,
        fontFamily: fontStack,
        headingFont: z.union([fontStack, z.literal('')]),
        fontSize: z.coerce.number().min(12).max(20),
        headingWeight: z.coerce.number().int().min(300).max(900),
        radius: z.coerce.number().min(0).max(40),
        buttonRadius: z.coerce.number().min(0).max(999),
        shadow: z.enum(['none', 'soft', 'strong']),
        defaultMode: z.enum(['light', 'dark', 'system']),
      })
      .partial(),
    seo: z.object({ defaultTitle: str(120), titleTemplate: str(120), defaultDescription: str(320), ogImage: url }).partial(),
    leadNotifyEmails: z.array(z.string().trim().email()).max(10),
    privacyNotice: text(2000),
  })
  .partial();

export const mediaUpdateSchema = z.object({ alt: str(300).optional(), folder: str(60).optional() });
export const mediaVideoSchema = z.object({
  url: url.refine((v) => /^https?:\/\//.test(v), 'The video link must be a full web address, starting with https://'),
  alt: str(300).optional(),
  folder: str(60).optional(),
});

// ---------- users & roles ----------
const password = z.string().min(10, 'Use at least 10 characters').max(200);
export const userCreateSchema = z.object({
  name: str(120).min(1),
  email: z.string().trim().toLowerCase().email(),
  password,
  role: id,
  active: z.boolean().optional(),
  products: z.array(id).max(50).optional(), // product owners only: the products they look after
});
export const userUpdateSchema = userCreateSchema.partial().extend({ password: password.optional().or(z.literal('')) });
/** "Invite someone": the person chooses their own password from the email. */
export const userInviteSchema = userCreateSchema.omit({ password: true, active: true });
export const roleSchema = z.object({
  key: z.string().trim().toLowerCase().regex(/^[a-z0-9_]+$/).max(40),
  name: str(80).min(1),
  description: str(300).optional(),
  permissions: z.array(z.string().max(60)).max(200),
});
export const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: password });

// ---------- leads ----------
export const leadPublicSchema = z.object({
  name: str(120).min(2, 'Please enter your name'),
  email: z.string().trim().toLowerCase().email('Please enter a valid work email').max(200),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^[+()\d\s-]*$/, 'Please enter a valid phone number')
    .optional()
    .default(''),
  company: str(160).optional().default(''),
  designation: str(120).optional().default(''),
  product: optId.optional(),
  enquiryType: z.enum(LEAD_TYPES).optional().default('general'),
  message: text(5000).optional().default(''),
  consent: z.literal(true, { message: 'Please accept the privacy notice' }),
  sourcePage: str(300).optional(),
  utm: z.object({ source: str(100), medium: str(100), campaign: str(100) }).partial().optional(),
  website: z.string().max(0, 'Spam detected').optional(), // honeypot — must stay empty
});
export const leadUpdateSchema = z.object({
  status: z.enum(LEAD_STATUSES).optional(),
  assignedTo: optId.optional(),
});
export const leadNoteSchema = z.object({ body: text(5000).min(1) });

// ---------- sections ----------
const cta = link.optional();
const items = (shape, max = 40) => z.array(z.object(shape)).max(max).optional().default([]);
/** Appearance options every section supports. */
const style = z
  .object({
    tone: z.enum(['default', 'muted', 'mint', 'dark', 'accent']).optional(),
    align: z.enum(['left', 'center']).optional(),
    spacing: z.enum(['compact', 'normal', 'spacious']).optional(),
    anchor: z.string().trim().max(60).regex(/^[a-z0-9-]*$/, 'Lowercase letters, numbers and hyphens').optional(),
    buttonSize: z.enum(['small', 'medium', 'large']).optional(),
    imageSize: z.coerce.number({ message: 'Picture size must be a number' }).int('Picture size must be a whole number').min(25, 'Picture size must be 25–100 %').max(100, 'Picture size must be 25–100 %').optional(),
    imageCorners: z.enum(['square', 'rounded', 'round']).optional(),
    textSize: z.enum(['small', 'normal', 'large']).optional(),
    contentWidth: z.enum(['narrow', 'normal', 'wide', 'full']).optional(),
  })
  .partial()
  .optional();
const head = { eyebrow: str(120).optional(), heading: str(200).optional(), intro: text(1000).optional() };
const gridOf = (extra = {}) => z.object({ ...head, limit: z.coerce.number().int().min(1).max(48).optional(), cta, ...extra });
const builderSchemas = {
  image: z.object({ heading: str(200).optional(), image: url.optional(), alt: str(300).optional(), caption: str(300).optional(), width: z.enum(['contained', 'wide', 'full']).optional(), link: url.optional() }),
  banner: z.object({ eyebrow: str(120).optional(), heading: str(200).optional(), body: text(1000).optional(), image: url.optional(), imageAlt: str(300).optional(), overlay: z.enum(['dark', 'light', 'none']).optional(), height: z.enum(['medium', 'tall', 'full']).optional(), primaryCta: cta, secondaryCta: cta }),
  cards: z.object({ ...head, columns: z.coerce.number().int().min(1).max(4).optional(), items: items({ image: url.optional(), imageAlt: str(300).optional(), icon: str(16).optional(), title: str(160), description: text(1000).optional(), link: cta }, 40) }),
  table: z.object({ ...head, columns: z.array(str(120)).max(10).optional().default([]), rows: z.array(z.array(str(500)).max(10)).max(100).optional().default([]) }),
  quote: z.object({ quote: text(1500).optional(), author: str(120).optional(), role: str(160).optional(), image: url.optional() }),
  logos: z.object({ ...head, items: items({ image: url, alt: str(160).optional(), url: url.optional() }, 40) }),
  leadForm: z.object({ ...head, enquiryType: str(40).optional(), product: optId.optional() }),
  spacer: z.object({ size: z.enum(['small', 'medium', 'large']).optional(), divider: z.boolean().optional() }),
  productGrid: gridOf({ source: z.enum(['featured', 'all', 'category', 'manual']).optional(), category: optId.optional(), products: z.array(id).max(48).optional().default([]) }),
  productMarquee: z.object({ eyebrow: str(120).optional() }),
  categoryGrid: gridOf(),
  solutionGrid: gridOf(),
  demoGrid: gridOf(),
  integrationGrid: gridOf(),
  caseStudyGrid: gridOf(),
  resourceGrid: gridOf(),
  testimonialGrid: gridOf(),
  ecosystem: z.object({ eyebrow: str(120).optional(), heading: str(200).optional(), body: text(1000).optional(), cta }),
  showcase: z.object({ ...head, product: optId.optional() }),
  module: z.object({ module: z.enum(MODULES) }),
};
export const sectionDataSchemas = {
  hero: z.object({ variant: z.enum(['standard', 'home', 'simple']).optional(), eyebrow: str(120).optional(), heading: str(200).optional(), highlight: str(200).optional(), subheading: text(1000).optional(), image: url.optional(), imageAlt: str(300).optional(), primaryCta: cta, secondaryCta: cta }),
  richText: z.object({ heading: str(200).optional(), body: text(50000).optional() }),
  textImage: z.object({ eyebrow: str(120).optional(), heading: str(200).optional(), body: text(5000).optional(), image: url.optional(), imageAlt: str(300).optional(), imagePosition: z.enum(['left', 'right']).optional(), bullets: z.array(str(200)).max(20).optional(), cta }),
  featuresGrid: z.object({ heading: str(200).optional(), intro: text(1000).optional(), items: items({ icon: str(16).optional(), title: str(160), description: text(1000).optional() }) }),
  gallery: z.object({ heading: str(200).optional(), intro: text(1000).optional(), items: items({ image: url, alt: str(300).optional(), caption: str(300).optional(), device: z.enum(['desktop', 'mobile']).optional() }, 60) }),
  video: z.object({ heading: str(200).optional(), intro: text(1000).optional(), videoUrl: url.optional(), poster: url.optional(), caption: str(300).optional(), transcript: text(20000).optional() }),
  interactiveDemo: z.object({ heading: str(200).optional(), intro: text(1000).optional(), demo: optId.optional() }),
  stats: z.object({ heading: str(200).optional(), items: items({ value: str(30), label: str(120), source: str(200).optional() }, 8) }),
  benefits: z.object({ heading: str(200).optional(), intro: text(1000).optional(), items: items({ title: str(160), description: text(1000).optional() }) }),
  workflow: z.object({ heading: str(200).optional(), intro: text(1000).optional(), steps: items({ title: str(160), description: text(1000).optional() }, 20) }),
  specs: z.object({ heading: str(200).optional(), intro: text(1000).optional(), items: items({ label: str(120), value: text(1000) }, 60) }),
  integrations: z.object({ heading: str(200).optional(), intro: text(1000).optional() }),
  pricing: z.object({ heading: str(200).optional(), intro: text(1000).optional() }),
  testimonials: z.object({ heading: str(200).optional() }),
  faq: z.object({ heading: str(200).optional(), items: items({ question: str(300), answer: text(5000) }, 50) }),
  cta: z.object({ heading: str(200).optional(), body: text(1000).optional(), primaryCta: cta, secondaryCta: cta }),
  ...builderSchemas,
};
// Every section also accepts an optional eyebrow/intro and appearance options.
for (const k of Object.keys(sectionDataSchemas)) {
  const s = sectionDataSchemas[k];
  sectionDataSchemas[k] = s.extend({ style, ...(s.shape.eyebrow ? {} : { eyebrow: str(120).optional() }), ...(s.shape.intro ? {} : { intro: text(1000).optional() }) });
}

export const sectionSchema = z
  .object({
    ownerType: z.enum(SECTION_OWNERS),
    owner: id,
    type: z.enum(SECTION_TYPES),
    name: str(120).optional(),
    enabled: z.boolean().optional(),
    order: z.number().int().optional(),
    data: z.record(z.string(), z.any()).optional().default({}),
  })
  .transform((v, ctx) => {
    const r = sectionDataSchemas[v.type].safeParse(v.data);
    if (!r.success) {
      r.error.issues.forEach((i) => ctx.addIssue({ ...i, path: ['data', ...i.path] }));
      return z.NEVER;
    }
    return { ...v, data: r.data };
  });

export const sectionUpdateSchema = z.object({
  name: str(120).optional(),
  enabled: z.boolean().optional(),
  data: z.record(z.string(), z.any()).optional(),
});

export const reorderSchema = z.object({ ids: z.array(id).max(200) });
