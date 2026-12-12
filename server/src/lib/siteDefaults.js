/**
 * Defaults for every editable piece of site copy and design. Settings stored in the database are
 * merged over these, so the admin panel always shows pre-filled values and the site never renders
 * blanks. Add a key here and it automatically appears in Admin → Settings.
 */

/** Home page sections, in display order. `key` identifies the component; everything else is editable. */
export const HOME_SECTIONS = [
  { key: 'hero', label: 'Hero', enabled: true },
  { key: 'marquee', label: 'Product marquee', enabled: true, overline: 'Your connected ecosystem' },
  { key: 'featured', label: 'Featured products', enabled: true, overline: 'Featured products', title: 'Find the right software for every business need.', subtitle: '', ctaLabel: 'View all products →', ctaUrl: '/products' },
  { key: 'categories', label: 'Product categories', enabled: true, overline: 'Product categories', title: 'Browse by business need.', subtitle: '' },
  { key: 'ecosystem', label: 'Ecosystem band (dark)', enabled: true, overline: 'Ecosystem overview', ctaLabel: 'Explore all products', ctaUrl: '/products' },
  { key: 'showcase', label: 'Flagship product showcase', enabled: true, overline: 'Flagship product', title: 'See the product in action.', subtitle: '' },
  { key: 'solutions', label: 'Industry solutions', enabled: true, overline: 'Industry solutions', title: 'Built around the way your industry works.', subtitle: '', ctaLabel: 'All solutions →', ctaUrl: '/solutions' },
  { key: 'demos', label: 'Product demos', enabled: true, overline: 'Product demos', title: 'See how it works before you talk to us.', subtitle: '', ctaLabel: 'Demo center →', ctaUrl: '/demos' },
  { key: 'integrations', label: 'Integrations', enabled: true, overline: 'Integrations', title: 'Connect the tools you already use.', subtitle: '', ctaLabel: 'Integration directory →', ctaUrl: '/integrations' },
  { key: 'testimonials', label: 'Testimonials (approved only)', enabled: true, overline: 'Customer voices', title: 'Trusted by teams who use it every day.', subtitle: '' },
  { key: 'caseStudies', label: 'Case studies (verified only)', enabled: true, overline: 'Case studies', title: 'Verified customer stories.', subtitle: '', ctaLabel: 'All case studies →', ctaUrl: '/case-studies' },
  { key: 'advantages', label: 'Company advantages', enabled: true, overline: 'Why {siteName}', title: 'Built to be trusted, easy to adopt.', subtitle: '' },
  { key: 'resources', label: 'Latest resources', enabled: true, overline: 'Resources', title: 'Learn, explore and grow.', subtitle: '', ctaLabel: 'All resources →', ctaUrl: '/resources' },
  { key: 'finalCta', label: 'Final call to action', enabled: true },
];

/** Header (overline, title, intro) of each listing page. */
export const PAGE_HEADERS = {
  products: { label: 'Products directory (/products)', overline: 'All products', title: 'Discover the ecosystem.', intro: 'Browse every product by category, industry and status.' },
  demos: { label: 'Demo center (/demos)', overline: 'Product demos', title: 'See the products in action.', intro: 'Watch videos and explore guided walkthroughs that use sample data only.' },
  solutions: { label: 'Solutions (/solutions)', overline: 'Industry solutions', title: 'Software for the way your industry works.', intro: 'Explore products and workflows for your industry.' },
  integrations: { label: 'Integrations (/integrations)', overline: 'Integrations', title: 'Connect the tools you already use.', intro: 'Native, partner and API connections — each shows its availability.' },
  pricing: { label: 'Pricing (/pricing)', overline: 'Pricing', title: 'Choose the right plan for your business.', intro: '' },
  resources: { label: 'Resources (/resources)', overline: 'Resources', title: 'Learn, explore and grow.', intro: 'Guides, tutorials, announcements and documentation.' },
  caseStudies: { label: 'Case studies (/case-studies)', overline: 'Case studies', title: 'Verified customer stories.', intro: 'Only stories verified with the customer are published.' },
  contact: { label: 'Contact (/contact)', overline: 'Contact us', title: 'How can we help?', intro: 'Talk to sales, request a demo or get support. We reply to every enquiry.' },
  notFound: { label: 'Page not found (404)', overline: '404', title: 'We couldn’t find that page.', intro: 'The link may be broken or the page may have moved.' },
};

/** Interface wording used across the public site (buttons, badges, form labels, messages). */
export const LABELS = {
  exploreProduct: 'Explore product',
  watchDemo: 'Watch demo',
  requestDemo: 'Request a demo',
  talkToSales: 'Talk to sales',
  learnMore: 'Learn more',
  viewAll: 'View all',
  search: 'Search',
  searchPlaceholder: 'Search products, solutions, integrations…',
  noResults: 'No results found.',
  loading: 'Loading…',
  relatedProducts: 'Related products',
  maturityLive: 'Live',
  maturityBeta: 'Beta',
  maturityComingSoon: 'Coming soon',
  formName: 'Full name',
  formEmail: 'Work email',
  formPhone: 'Phone',
  formCompany: 'Company',
  formDesignation: 'Job title',
  formProduct: 'Product of interest',
  formEnquiryType: 'Enquiry type',
  formMessage: 'Message',
  formConsent: 'I agree to be contacted about this enquiry and accept the privacy policy.',
  formSubmit: 'Send enquiry',
  formSuccessTitle: 'Thank you — we’ve received your enquiry.',
  formSuccessBody: 'Our team will get back to you shortly.',
  footerCopyright: '© {year} {company}. All rights reserved.',
};

/** Brand theme. Colours are CSS hex values; applied as CSS variables at runtime. */
export const THEME = {
  ink: '#202522',
  muted: '#647069',
  lime: '#d7f969',
  limeStrong: '#b5e532',
  onLime: '#17251c',
  mint: '#b7dcc8',
  mintSoft: '#d8e9df',
  moss: '#426851',
  forest: '#0f5c45',
  teal: '#004a4b',
  deep: '#101d18',
  fontFamily: "'Segoe UI', 'Inter', system-ui, -apple-system, Arial, sans-serif",
  radius: 18,
  defaultMode: 'light', // light | dark | system
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Stored sections keep their order/values; defaults fill missing keys and missing sections are appended. */
export function mergeSections(stored) {
  if (!Array.isArray(stored) || !stored.length) return HOME_SECTIONS.map((s) => ({ ...s }));
  const byKey = Object.fromEntries(HOME_SECTIONS.map((s) => [s.key, s]));
  const seen = new Set();
  const out = [];
  for (const s of stored) {
    if (!s?.key || !byKey[s.key] || seen.has(s.key)) continue;
    seen.add(s.key);
    out.push({ ...byKey[s.key], ...s, label: byKey[s.key].label });
  }
  for (const s of HOME_SECTIONS) if (!seen.has(s.key)) out.push({ ...s });
  return out;
}

function mergeKeyed(defaults, stored) {
  const out = {};
  for (const [k, v] of Object.entries(defaults)) out[k] = isObj(v) ? { ...v, ...(isObj(stored?.[k]) ? stored[k] : {}) } : (stored?.[k] ?? v);
  return out;
}

/** Apply all defaults to a settings document (plain object). */
export function withDefaults(s = {}) {
  const home = isObj(s.home) ? s.home : {};
  return {
    ...s,
    home: { ...home, sections: mergeSections(home.sections) },
    pageHeaders: mergeKeyed(PAGE_HEADERS, s.pageHeaders),
    labels: mergeKeyed(LABELS, s.labels),
    theme: mergeKeyed(THEME, s.theme),
  };
}
