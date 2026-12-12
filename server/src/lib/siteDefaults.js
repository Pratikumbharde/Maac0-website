/**
 * Defaults for every editable piece of site copy and design. Settings stored in the database are
 * merged over these, so the admin panel always shows pre-filled values and the site never renders
 * blanks. Add a key here and it automatically appears in Admin → Settings.
 */

/** Home page sections, in display order. `key` identifies the component; everything else is editable. */
export const HOME_SECTIONS = [
  { key: 'hero', label: 'Big banner at the top', enabled: true },
  { key: 'marquee', label: 'Product marquee', enabled: true, overline: 'Your connected ecosystem' },
  { key: 'featured', label: 'Featured products', enabled: true, overline: 'Featured products', title: 'Find the right software for every business need.', subtitle: '', ctaLabel: 'View all products →', ctaUrl: '/products' },
  { key: 'categories', label: 'Product categories', enabled: true, overline: 'Product categories', title: 'Browse by business need.', subtitle: '' },
  { key: 'ecosystem', label: 'Dark band about all products', enabled: true, overline: 'Ecosystem overview', ctaLabel: 'Explore all products', ctaUrl: '/products' },
  { key: 'showcase', label: 'Flagship product showcase', enabled: true, overline: 'Flagship product', title: 'See the product in action.', subtitle: '' },
  { key: 'solutions', label: 'Industry solutions', enabled: true, overline: 'Industry solutions', title: 'Built around the way your industry works.', subtitle: '', ctaLabel: 'All solutions →', ctaUrl: '/solutions' },
  { key: 'demos', label: 'Product demos', enabled: true, overline: 'Product demos', title: 'See how it works before you talk to us.', subtitle: '', ctaLabel: 'Demo center →', ctaUrl: '/demos' },
  { key: 'integrations', label: 'Integrations', enabled: true, overline: 'Integrations', title: 'Connect the tools you already use.', subtitle: '', ctaLabel: 'Integration directory →', ctaUrl: '/integrations' },
  { key: 'testimonials', label: 'Testimonials (approved only)', enabled: true, overline: 'Customer voices', title: 'Trusted by teams who use it every day.', subtitle: '' },
  { key: 'caseStudies', label: 'Case studies (verified only)', enabled: true, overline: 'Case studies', title: 'Verified customer stories.', subtitle: '', ctaLabel: 'All case studies →', ctaUrl: '/case-studies' },
  { key: 'advantages', label: 'Company advantages', enabled: true, overline: 'Why {siteName}', title: 'Built to be trusted, easy to adopt.', subtitle: '' },
  { key: 'resources', label: 'Latest resources', enabled: true, overline: 'Resources', title: 'Learn, explore and grow.', subtitle: '', ctaLabel: 'All resources →', ctaUrl: '/resources' },
  { key: 'finalCta', label: 'Closing invitation to get in touch', enabled: true },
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
  headerProductsTitle: 'Product ecosystem',
  headerProductsEmpty: 'Products will appear here once published.',
  headerSolutionsTitle: 'Industry solutions',
  headerSolutionsEmpty: 'Industry solutions will appear here once published.',
  headerAllSolutions: 'All solutions',
};

/**
 * Theme builder tokens. Colour groups are edited separately for light and dark mode; each key maps to a CSS
 * variable used across the public site (see client/src/site/theme.js). `THEME_FIELDS` describes them for the
 * admin theme builder (group, label, help).
 */
const LIGHT = {
  // text
  ink: '#202522', muted: '#647069', overline: '#607168', link: '#426851', heading: '#202522',
  // surfaces
  pageBg1: '#dce7e4', pageBg2: '#f1f2ee', pageBg3: '#e5eae3', glow1: '#c5d6e9', glow2: '#f5eccd',
  surface: '#ffffff', panel: '#ffffff', cardBorder: '#ffffff', line: '#e5e8e4', sage: '#edf2e9',
  // brand
  lime: '#d7f969', limeStrong: '#b5e532', onLime: '#17251c', mint: '#b7dcc8', mintSoft: '#d8e9df', onMint: '#204d3b', moss: '#426851',
  // buttons & forms
  btnDarkBg: '#202522', btnDarkText: '#ffffff', btnSecondaryBg: '#ffffff', btnSecondaryText: '#202522', inputBg: '#ffffff', inputBorder: '#e5e8e4', focus: '#78952a',
  // header, bands & footer
  headerBg: '#ffffff', headerText: '#202522', announceBg: '#d7f969', announceText: '#17251c',
  deep: '#101d18', deepText: '#ffffff', footerBg: '#0f5c45', footerText: '#ffffff', teal: '#004a4b', forest: '#0f5c45',
  // status
  success: '#1f7a4d', warning: '#8a6d1d', danger: '#b42318', badgeLiveBg: '#d7f969', badgeBetaBg: '#b7dcc8', badgeSoonBg: '#edf2e9',
};
const DARK = {
  ...LIGHT,
  ink: '#eef4ed', muted: '#b5c1b8', overline: '#b7dcc8', link: '#b7dcc8', heading: '#eef4ed',
  pageBg1: '#16231c', pageBg2: '#121c17', pageBg3: '#121c17', glow1: '#16231c', glow2: '#16231c',
  surface: '#29332d', panel: '#29332d', cardBorder: '#435147', line: '#435147', sage: '#33423a', moss: '#b7dcc8',
  btnDarkBg: '#d7f969', btnDarkText: '#17251c', btnSecondaryBg: '#29332d', btnSecondaryText: '#eef4ed', inputBg: '#29332d', inputBorder: '#435147',
  headerBg: '#1b2620', headerText: '#eef4ed', badgeSoonBg: '#33423a',
};
export const THEME = {
  light: LIGHT,
  dark: DARK,
  fontFamily: "'Segoe UI', 'Inter', system-ui, -apple-system, Arial, sans-serif",
  headingFont: '', // empty = same as body
  fontSize: 15, // base body size, px
  headingWeight: 600,
  radius: 18, // cards, px
  buttonRadius: 999, // px (999 = pill)
  shadow: 'soft', // none | soft | strong
  defaultMode: 'light', // light | dark | system
};
const G = (group, label, help = '') => ({ group, label, help });
export const THEME_FIELDS = {
  ink: G('Text', 'Normal text', 'The colour of most text on the website.'),
  heading: G('Text', 'Headings', 'The colour of page and section headings.'),
  muted: G('Text', 'Lighter text', 'Used for less important text, like short descriptions.'),
  overline: G('Text', 'Small labels above headings', 'The small capital-letter words shown above many headings.'),
  link: G('Text', 'Links', 'The colour of clickable text links.'),
  pageBg1: G('Page background', 'Background colour 1 (top)', 'The page background fades from colour 1 to colour 3.'),
  pageBg2: G('Page background', 'Background colour 2 (middle)'),
  pageBg3: G('Page background', 'Background colour 3 (bottom)'),
  glow1: G('Page background', 'Soft glow on the left', 'A soft patch of colour behind the top of the page.'),
  glow2: G('Page background', 'Soft glow on the right'),
  surface: G('Cards & panels', 'Pop-up menus and boxes', 'Background of drop-down menus and pop-up boxes.'),
  panel: G('Cards & panels', 'Card background', 'Background of the boxes (cards) that hold products, articles and more.'),
  cardBorder: G('Cards & panels', 'Card edge'),
  line: G('Cards & panels', 'Lines and edges', 'Thin lines that separate parts of the page.'),
  sage: G('Cards & panels', 'Light fill when pointed at', 'The light colour that appears when the mouse is over a menu item.'),
  lime: G('Brand', 'Highlight colour (main buttons)', 'Your strongest brand colour. Used for main buttons and highlights.'),
  limeStrong: G('Brand', 'Highlight colour when pointed at', 'A slightly stronger version, shown when the mouse is over a main button.'),
  onLime: G('Brand', 'Text on the highlight colour', 'Must be easy to read on the highlight colour.'),
  mint: G('Brand', 'Second brand colour'),
  mintSoft: G('Brand', 'Second brand colour (light)'),
  onMint: G('Brand', 'Text on the second brand colour'),
  moss: G('Brand', 'Coloured text', 'Used for the coloured line in big headings and some small text.'),
  btnDarkBg: G('Buttons & forms', 'Dark button colour'),
  btnDarkText: G('Buttons & forms', 'Dark button text'),
  btnSecondaryBg: G('Buttons & forms', 'Outline button colour', 'Buttons with a thin edge, used for less important actions.'),
  btnSecondaryText: G('Buttons & forms', 'Outline button text'),
  inputBg: G('Buttons & forms', 'Form box background', 'The boxes where visitors type, for example in the enquiry form.'),
  inputBorder: G('Buttons & forms', 'Form box edge'),
  focus: G('Buttons & forms', 'Keyboard focus ring', 'The outline shown around a button or box when someone uses the keyboard.'),
  headerBg: G('Header & footer', 'Top menu background'),
  headerText: G('Header & footer', 'Top menu text'),
  announceBg: G('Header & footer', 'Message bar background', 'The thin message bar above the top menu.'),
  announceText: G('Header & footer', 'Message bar text'),
  footerBg: G('Header & footer', 'Footer background', 'The area at the bottom of every page.'),
  footerText: G('Header & footer', 'Footer text'),
  teal: G('Header & footer', 'Footer bottom strip', 'The thin strip at the very bottom with the copyright line.'),
  deep: G('Header & footer', 'Dark sections background', 'Background of the dark bands used on some pages.'),
  deepText: G('Header & footer', 'Dark sections text'),
  forest: G('Header & footer', 'Deep green (small details)'),
  success: G('Status', 'Success messages', 'For example “Thank you, we received your enquiry”.'),
  warning: G('Status', 'Warnings'),
  danger: G('Status', 'Errors', 'For example when a form box is filled in wrongly.'),
  badgeLiveBg: G('Status', '“Live” tag'),
  badgeBetaBg: G('Status', '“Beta” tag', 'Beta means the product works but is still being tested.'),
  badgeSoonBg: G('Status', '“Coming soon” tag'),
};
export const COLOR_KEYS = Object.keys(LIGHT);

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

/** Theme: per-mode colour sets; older flat themes ({ lime: '#…' }) are treated as light-mode values. */
export function mergeTheme(stored = {}) {
  const s = isObj(stored) ? stored : {};
  const flat = Object.fromEntries(COLOR_KEYS.filter((k) => typeof s[k] === 'string').map((k) => [k, s[k]]));
  const out = { ...THEME };
  for (const k of Object.keys(THEME)) if (k !== 'light' && k !== 'dark' && s[k] !== undefined && s[k] !== '') out[k] = s[k];
  out.light = { ...LIGHT, ...flat, ...(isObj(s.light) ? s.light : {}) };
  // Brand colours set before dark mode was editable also apply in dark mode.
  const shared = ['lime', 'limeStrong', 'onLime', 'mint', 'mintSoft', 'onMint', 'forest', 'teal', 'deep'];
  out.dark = { ...DARK, ...Object.fromEntries(shared.filter((k) => flat[k]).map((k) => [k, flat[k]])), ...(isObj(s.dark) ? s.dark : {}) };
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
    theme: mergeTheme(s.theme),
  };
}
