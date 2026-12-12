/** Every admin resource gets a :read and :write permission. Super admins hold '*'. */
export const RESOURCES = {
  dashboard: 'Dashboard',
  products: 'Products',
  categories: 'Categories',
  sections: 'Page sections',
  demos: 'Demos',
  media: 'Pictures & files',
  solutions: 'Solutions',
  integrations: 'Integrations',
  pricing: 'Pricing',
  testimonials: 'Testimonials',
  caseStudies: 'Case studies',
  blog: 'Resources & blog',
  pages: 'Pages',
  leads: 'Enquiries',
  seo: 'Google & sharing',
  navigation: 'Menus',
  settings: 'Settings',
  users: 'Team members & access levels',
  audit: 'Activity history',
};

export const ALL_PERMISSIONS = Object.keys(RESOURCES).flatMap((r) => [`${r}:read`, `${r}:write`]);

const CONTENT = ['products', 'categories', 'sections', 'demos', 'media', 'solutions', 'integrations', 'pricing', 'testimonials', 'caseStudies', 'blog', 'pages', 'seo', 'navigation'];
const rw = (rs) => rs.flatMap((r) => [`${r}:read`, `${r}:write`]);

export const DEFAULT_ROLES = [
  { key: 'super_admin', name: 'Super Admin', description: 'Full access including users, roles and permissions.', permissions: ['*'], system: true },
  {
    key: 'admin',
    name: 'Admin',
    description: 'Manages all content, leads and settings. Cannot manage users or roles.',
    permissions: [...rw([...CONTENT, 'leads', 'settings']), 'dashboard:read', 'users:read', 'audit:read'],
    system: true,
  },
  {
    key: 'content_manager',
    name: 'Content Manager',
    description: 'Creates and edits products, pages, media and other public content.',
    permissions: [...rw(CONTENT), 'dashboard:read', 'settings:read'],
    system: true,
  },
  {
    key: 'sales_manager',
    name: 'Sales Manager',
    description: 'Works with leads and enquiries. Read-only access to the product catalog.',
    permissions: ['dashboard:read', ...rw(['leads']), 'products:read', 'categories:read', 'demos:read', 'pricing:read'],
    system: true,
  },
];

/**
 * Product owners (people from a product's project team) only use the product portal (/admin/my-products):
 * they fill one form for the products linked to their account and upload pictures for it. The server blocks every
 * other admin API for them (see routes/admin/portal.js → productOwnerScope), whatever permissions say.
 */
export const PRODUCT_OWNER = 'product_owner';
DEFAULT_ROLES.push({
  key: PRODUCT_OWNER,
  name: 'Product owner',
  description: 'Someone from a product team. Can only fill in the details of their own product(s) and send them for review.',
  permissions: ['media:read', 'media:write'],
  system: true,
});
export const isProductOwner = (user) => user?.role?.key === PRODUCT_OWNER;

export const hasPermission = (perms = [], needed) =>
  perms.includes('*') || perms.includes(needed) || (needed.endsWith(':read') && perms.includes(needed.replace(':read', ':write')));
