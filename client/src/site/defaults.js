/**
 * Client copy of server/src/lib/siteDefaults.js (keep in sync). Used so the public site renders
 * correctly before /public/bootstrap loads and whenever a stored setting is missing a key.
 */

/** Wording of the 404 page. (Every other page header is now a hero section of a builder page.) */
export const NOT_FOUND = { overline: '404', title: 'We couldn’t find that page.', intro: 'The link may be broken or the page may have moved.' };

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
