import { useState } from 'react';
import { api } from '@/lib/api';
import { MaturityBadge } from '@/components/ui';
import { MATURITY_OPTIONS, STATUS_OPTIONS } from './lib';
import { cols } from './ResourceManager';
import SectionBuilder from './SectionBuilder';
import DemoSteps from './DemoSteps';
import { StatusBadge } from './ui';
import { useToast } from './providers';
import { useAuthAware } from './guards';

/* ---------- shared field fragments ---------- */
const status = { name: 'status', label: 'Publication status', type: 'select', options: STATUS_OPTIONS };
const order = { name: 'order', label: 'Display order', type: 'number', hint: 'Lower numbers appear first.' };
const slug = { name: 'slug', label: 'URL slug', type: 'text', hint: 'Leave blank to generate from the name. Lowercase letters, numbers and hyphens.' };
const seoTab = (path) => ({
  key: 'seo',
  label: 'SEO',
  fields: [{ name: 'seo', type: 'seo', fallback: (f) => ({ title: f.name || f.title, description: f.tagline || f.summary || f.excerpt || f.description, path: path(f) }) }],
});
const statusFilter = { name: 'status', label: 'Status', options: STATUS_OPTIONS };
const sortByUpdated = [
  { value: '-updatedAt', label: 'Recently updated' },
  { value: 'order', label: 'Display order' },
  { value: 'name', label: 'Name A–Z' },
  { value: '-createdAt', label: 'Newest' },
];
const sortByUpdatedTitle = sortByUpdated.map((o) => (o.value === 'name' ? { value: 'title', label: 'Title A–Z' } : o));
const titleDesc = [
  { name: 'title', label: 'Title', type: 'text' },
  { name: 'description', label: 'Description', type: 'textarea', rows: 2 },
];

/* ---------- quick publish toggle for list rows ---------- */
function QuickPublish({ item, endpoint, reload }) {
  const toast = useToast();
  const onAuthErr = useAuthAware();
  const [busy, setBusy] = useState(false);
  const published = item.status === 'published';
  return (
    <button
      className="btn btn-ghost btn-sm"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await api.put(`${endpoint}/${item._id}`, { status: published ? 'draft' : 'published' });
          toast.success(published ? 'Moved to draft' : 'Published');
          reload();
        } catch (e) {
          onAuthErr(e);
          toast.error(e);
        } finally {
          setBusy(false);
        }
      }}
    >
      {published ? 'Unpublish' : 'Publish'}
    </button>
  );
}
const quickPublish = (endpoint) => (item, { reload, canWrite }) => canWrite && <QuickPublish item={item} endpoint={endpoint} reload={reload} />;

/* ================= Products ================= */
export const productsConfig = {
  key: 'products',
  perm: 'products',
  endpoint: '/admin/products',
  title: 'Products',
  singular: 'Product',
  description: 'Every product in the ecosystem. Publishing requires no code changes.',
  help: 'Tip: key features and detailed features are built with the Features grid and Text & image blocks in the product’s Sections tab — there is no separate features module.',
  emptyText: 'Add your first product to start building the catalog.',
  duplicate: 'server',
  defaultSort: '-updatedAt',
  sortOptions: sortByUpdated,
  filters: [
    statusFilter,
    { name: 'maturity', label: 'Maturity', options: MATURITY_OPTIONS },
    { name: 'featured', label: 'Featured', options: [{ value: 'true', label: 'Featured only' }, { value: 'false', label: 'Not featured' }] },
    { name: 'category', label: 'Category', source: 'categories' },
  ],
  columns: [
    cols.titleWithImage('name', 'logo'),
    cols.ref('category', 'Category', 'categories'),
    { key: 'maturity', label: 'Maturity', render: (it) => <MaturityBadge maturity={it.maturity} /> },
    cols.status,
    cols.bool('featured', 'Featured', '★ Featured'),
    cols.updated,
  ],
  rowActions: quickPublish('/admin/products'),
  publicPath: (p) => (p.slug ? `/products/${p.slug}${p.status === 'published' ? '' : '?preview=1'}` : null),
  defaults: () => ({ status: 'draft', maturity: 'coming_soon', featured: false, tags: [], industries: [], integrations: [], relatedProducts: [], cta: { primary: { label: 'Request a demo', url: '/contact?type=demo' }, secondary: { label: '', url: '' } }, seo: {} }),
  tabs: [
    {
      key: 'details',
      label: 'Details',
      fields: [
        { name: 'name', label: 'Product name', type: 'text', max: 120 },
        slug,
        { name: 'tagline', label: 'Short description (one-sentence value proposition)', type: 'textarea', rows: 2, max: 300, full: true },
        { name: 'description', label: 'Full description', type: 'markdown' },
        { name: 'logo', label: 'Logo', type: 'image' },
        { name: 'coverImage', label: 'Cover image (genuine screenshot)', type: 'image' },
        { type: 'heading', label: 'Classification' },
        { name: 'category', label: 'Category', type: 'ref', source: 'categories' },
        { name: 'maturity', label: 'Product maturity', type: 'select', options: MATURITY_OPTIONS, hint: 'Only mark Live when the product is genuinely available to customers.' },
        { name: 'tags', label: 'Tags', type: 'tags' },
        { name: 'industries', label: 'Industries (solutions)', type: 'refs', source: 'solutions', itemName: 'industry' },
        { name: 'integrations', label: 'Integrations', type: 'refs', source: 'integrations', itemName: 'integration' },
        { name: 'relatedProducts', label: 'Related products', type: 'refs', source: 'products', itemName: 'product' },
        { type: 'heading', label: 'Links & calls to action' },
        { name: 'websiteUrl', label: 'Application / website URL', type: 'url' },
        { name: 'demoUrl', label: 'Demo URL', type: 'url', hint: 'e.g. /demo/your-demo-slug or an external sandbox.' },
        { name: 'cta.primary', label: 'Primary CTA', type: 'link' },
        { name: 'cta.secondary', label: 'Secondary CTA', type: 'link' },
        { type: 'heading', label: 'Publishing' },
        status,
        order,
        { name: 'featured', label: 'Featured product', type: 'toggle', hint: 'Shown on the homepage and at the top of the directory.' },
      ],
    },
    {
      key: 'sections',
      label: 'Sections',
      requiresSaved: true,
      render: ({ item }) => <SectionBuilder ownerType="Product" owner={item?._id} previewUrl={item?.slug ? `/products/${item.slug}?preview=1` : undefined} />,
    },
    seoTab((f) => `/products/${f.slug || ''}`),
  ],
};

/* ================= Categories ================= */
export const categoriesConfig = {
  key: 'categories',
  perm: 'categories',
  endpoint: '/admin/categories',
  title: 'Categories',
  singular: 'Category',
  description: 'Product taxonomy used for navigation, filters and category landing pages.',
  emptyText: 'Create categories such as “Sales & CRM” or “Telecom management”.',
  defaultSort: 'order',
  sortOptions: [{ value: 'order', label: 'Display order' }, { value: 'name', label: 'Name A–Z' }, { value: '-updatedAt', label: 'Recently updated' }],
  columns: [
    { key: 'name', label: 'Name', render: (it) => <span className="flex items-center gap-2"><span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-mint-soft text-on-mint">{it.icon || '◇'}</span>{it.name}</span> },
    { key: 'slug', label: 'Slug', render: (it) => <span className="text-muted">/categories/{it.slug}</span> },
    { key: 'order', label: 'Order' },
    cols.updated,
  ],
  publicPath: (c) => (c.slug ? `/categories/${c.slug}` : null),
  defaults: () => ({ icon: '◇', seo: {} }),
  tabs: [
    {
      key: 'details',
      label: 'Details',
      fields: [
        { name: 'name', label: 'Name', type: 'text' },
        slug,
        { name: 'icon', label: 'Icon (symbol or emoji)', type: 'text', max: 16 },
        order,
        { name: 'description', label: 'Description', type: 'textarea', rows: 3 },
      ],
    },
    seoTab((f) => `/categories/${f.slug || ''}`),
  ],
};

/* ================= Demos ================= */
const DEMO_TYPES = [
  { value: 'walkthrough', label: 'Guided walkthrough' },
  { value: 'video', label: 'Video demonstration' },
  { value: 'sandbox', label: 'Sandbox (isolated demo environment)' },
];
export const demosConfig = {
  key: 'demos',
  perm: 'demos',
  endpoint: '/admin/demos',
  title: 'Demos',
  singular: 'Demo',
  titleField: 'title',
  description: 'Video demonstrations, guided walkthroughs and isolated sandbox demos.',
  emptyText: 'Create a guided walkthrough or link a demo video.',
  defaultSort: '-updatedAt',
  sortOptions: sortByUpdatedTitle,
  filters: [statusFilter, { name: 'type', label: 'Type', options: DEMO_TYPES }, { name: 'product', label: 'Product', source: 'products' }],
  columns: [cols.title('title', 'Title'), cols.ref('product', 'Product', 'products'), { key: 'type', label: 'Type', render: (it) => DEMO_TYPES.find((t) => t.value === it.type)?.label || it.type }, cols.status, cols.updated],
  rowActions: quickPublish('/admin/demos'),
  publicPath: (d) => (d.slug ? `/demo/${d.slug}` : null),
  defaults: () => ({ status: 'draft', type: 'walkthrough', steps: [], featured: false, seo: {} }),
  tabs: [
    {
      key: 'details',
      label: 'Details',
      fields: [
        { name: 'title', label: 'Title', type: 'text' },
        slug,
        { name: 'product', label: 'Product', type: 'ref', source: 'products' },
        { name: 'type', label: 'Demo type', type: 'select', options: DEMO_TYPES },
        { name: 'summary', label: 'Summary', type: 'textarea', rows: 2 },
        { name: 'duration', label: 'Duration', type: 'text', placeholder: 'e.g. 4 min' },
        { name: 'featured', label: 'Featured demo', type: 'toggle' },
        { type: 'heading', label: 'Video', hint: 'Shown for video demos, and as an optional intro for walkthroughs.' },
        { name: 'videoUrl', label: 'Video URL', type: 'url', hint: 'YouTube, Vimeo, Loom or a direct .mp4 URL.' },
        { name: 'poster', label: 'Poster image', type: 'image' },
        { name: 'transcript', label: 'Transcript', type: 'textarea', rows: 4 },
        { type: 'heading', label: 'Sandbox', hint: 'Only link isolated demo environments with synthetic data — never a production system.', },
        { name: 'sandboxUrl', label: 'Sandbox URL (https)', type: 'url', showIf: (f) => f.type === 'sandbox', full: true },
        { type: 'heading', label: 'Publishing' },
        status,
        order,
      ],
    },
    {
      key: 'steps',
      label: 'Walkthrough steps',
      fields: [{ name: 'steps', label: 'Steps', type: 'custom', render: (p) => <DemoSteps {...p} /> }],
    },
    seoTab((f) => `/demo/${f.slug || ''}`),
  ],
};

/* ================= Solutions ================= */
export const solutionsConfig = {
  key: 'solutions',
  perm: 'solutions',
  endpoint: '/admin/solutions',
  title: 'Solutions',
  singular: 'Solution',
  description: 'Industry landing pages. Only create pages where there is a credible product fit.',
  emptyText: 'Add industries such as Healthcare, Manufacturing or Retail.',
  defaultSort: 'order',
  sortOptions: sortByUpdated,
  filters: [statusFilter],
  columns: [{ key: 'name', label: 'Industry', render: (it) => <span className="flex items-center gap-2"><span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-mint-soft text-on-mint">{it.icon || '◇'}</span><span>{it.name}<span className="block text-xs font-normal text-muted">/{it.slug}</span></span></span> }, { key: 'products', label: 'Products', render: (it) => it.products?.length || 0 }, cols.status, cols.updated],
  rowActions: quickPublish('/admin/solutions'),
  publicPath: (s) => (s.slug ? `/solutions/${s.slug}` : null),
  defaults: () => ({ status: 'draft', icon: '◇', challenges: [], useCases: [], features: [], products: [], screenshots: [], seo: {} }),
  tabs: [
    {
      key: 'details',
      label: 'Details',
      fields: [
        { name: 'name', label: 'Industry name', type: 'text' },
        slug,
        { name: 'icon', label: 'Icon (symbol or emoji)', type: 'text', max: 16 },
        status,
        { name: 'summary', label: 'Summary (cards & meta)', type: 'textarea', rows: 2, full: true },
        { name: 'intro', label: 'Industry context', type: 'markdown' },
        { name: 'products', label: 'Relevant products', type: 'refs', source: 'products', itemName: 'product' },
        { name: 'challenges', label: 'Industry challenges', type: 'list', itemName: 'challenge', itemLabel: (it) => it.title, defaultItem: { title: '', description: '' }, itemFields: titleDesc },
        { name: 'useCases', label: 'Use cases / workflows', type: 'list', itemName: 'use case', itemLabel: (it) => it.title, defaultItem: { title: '', description: '' }, itemFields: titleDesc },
        { name: 'features', label: 'Relevant features', type: 'list', itemName: 'feature', itemLabel: (it) => it.title, defaultItem: { title: '', description: '' }, itemFields: titleDesc },
        {
          name: 'screenshots',
          label: 'Screenshots',
          type: 'list',
          itemName: 'screenshot',
          itemLabel: (it) => it.caption || it.alt,
          defaultItem: { image: '', alt: '', caption: '' },
          itemFields: [
            { name: 'image', label: 'Image', type: 'image' },
            { name: 'alt', label: 'Alt text', type: 'text' },
            { name: 'caption', label: 'Caption', type: 'text' },
          ],
        },
        order,
      ],
    },
    {
      key: 'sections',
      label: 'Extra sections',
      requiresSaved: true,
      render: ({ item }) => <SectionBuilder ownerType="Solution" owner={item?._id} previewUrl={item?.slug ? `/solutions/${item.slug}` : undefined} />,
    },
    seoTab((f) => `/solutions/${f.slug || ''}`),
  ],
};

/* ================= Integrations ================= */
const KINDS = [
  { value: 'native', label: 'Native' },
  { value: 'partner', label: 'Partner' },
  { value: 'api', label: 'API-based' },
  { value: 'planned', label: 'Planned' },
];
const AVAIL = [
  { value: 'available', label: 'Available' },
  { value: 'beta', label: 'Beta' },
  { value: 'planned', label: 'Planned' },
];
export const integrationsConfig = {
  key: 'integrations',
  perm: 'integrations',
  endpoint: '/admin/integrations',
  title: 'Integrations',
  singular: 'Integration',
  description: 'Only list integrations that are implemented, tested or officially supported — mark everything else as Planned.',
  emptyText: 'Add the connections your products support.',
  defaultSort: 'order',
  sortOptions: sortByUpdated,
  filters: [statusFilter, { name: 'kind', label: 'Type', options: KINDS }, { name: 'availability', label: 'Availability', options: AVAIL }],
  columns: [cols.titleWithImage('name', 'logo'), { key: 'category', label: 'Category' }, { key: 'kind', label: 'Type', render: (it) => KINDS.find((k) => k.value === it.kind)?.label }, { key: 'availability', label: 'Availability', render: (it) => <StatusBadge status={it.availability} /> }, cols.status],
  rowActions: quickPublish('/admin/integrations'),
  publicPath: (i) => (i.slug ? `/integrations/${i.slug}` : null),
  defaults: () => ({ status: 'draft', kind: 'planned', availability: 'planned', products: [], seo: {} }),
  tabs: [
    {
      key: 'details',
      label: 'Details',
      fields: [
        { name: 'name', label: 'Name', type: 'text' },
        slug,
        { name: 'logo', label: 'Logo', type: 'image' },
        { name: 'category', label: 'Category', type: 'text', placeholder: 'e.g. Communication, Payments' },
        { name: 'kind', label: 'Integration type', type: 'select', options: KINDS },
        { name: 'availability', label: 'Availability', type: 'select', options: AVAIL },
        { name: 'summary', label: 'Summary', type: 'textarea', rows: 2, full: true },
        { name: 'dataFlow', label: 'Direction & scope of data exchange', type: 'text', full: true, placeholder: 'e.g. Two-way sync of contacts and call logs' },
        { name: 'description', label: 'Description', type: 'markdown' },
        { name: 'products', label: 'Supported products', type: 'refs', source: 'products', itemName: 'product' },
        { name: 'docsUrl', label: 'Setup / documentation URL', type: 'url' },
        status,
        order,
      ],
    },
    seoTab((f) => `/integrations/${f.slug || ''}`),
  ],
};

/* ================= Pricing ================= */
export const pricingConfig = {
  key: 'pricing',
  perm: 'pricing',
  endpoint: '/admin/pricing',
  title: 'Pricing plans',
  singular: 'Plan',
  description: 'Plans shown on product pages and the pricing overview. Leave price as “Contact sales” when pricing is enquiry-based.',
  emptyText: 'Add plans for products with public pricing.',
  defaultSort: 'order',
  sortOptions: [{ value: 'order', label: 'Display order' }, { value: 'name', label: 'Name A–Z' }, { value: '-updatedAt', label: 'Recently updated' }],
  filters: [{ name: 'product', label: 'Product', source: 'products' }, statusFilter],
  columns: [{ key: 'name', label: 'Plan', render: (it) => <span>{it.name}{it.highlighted && <span className="ml-2 text-xs text-moss">★ highlighted</span>}</span> }, cols.ref('product', 'Product', 'products'), { key: 'price', label: 'Price', render: (it) => `${it.price || '—'}${it.period ? ` / ${it.period}` : ''}` }, cols.status, { key: 'order', label: 'Order' }],
  rowActions: quickPublish('/admin/pricing'),
  defaults: () => ({ status: 'draft', features: [], highlighted: false, cta: { label: 'Contact sales', url: '/contact?type=sales' } }),
  fields: [
    { name: 'name', label: 'Plan name', type: 'text' },
    { name: 'product', label: 'Product', type: 'ref', source: 'products' },
    { name: 'price', label: 'Price', type: 'text', placeholder: '₹999 or Contact sales' },
    { name: 'period', label: 'Billing period', type: 'text', placeholder: 'per user / month' },
    { name: 'description', label: 'Description', type: 'textarea', rows: 2 },
    { name: 'features', label: 'Included features', type: 'stringList', itemName: 'feature' },
    { name: 'cta', label: 'Button', type: 'link' },
    { name: 'highlighted', label: 'Highlight this plan', type: 'toggle' },
    status,
    order,
  ],
};

/* ================= Testimonials ================= */
export const testimonialsConfig = {
  key: 'testimonials',
  perm: 'testimonials',
  endpoint: '/admin/testimonials',
  title: 'Testimonials',
  singular: 'Testimonial',
  titleField: 'author',
  description: 'Customer quotes. Only approved testimonials are ever shown publicly.',
  help: 'Only approve verified quotes that the customer has given written permission to publish. Never invent testimonials.',
  emptyText: 'No testimonials yet. Add real customer quotes once you have permission.',
  defaultSort: 'order',
  sortOptions: [{ value: 'order', label: 'Display order' }, { value: '-updatedAt', label: 'Recently updated' }, { value: 'author', label: 'Author A–Z' }],
  filters: [{ name: 'approved', label: 'Approval', options: [{ value: 'true', label: 'Approved' }, { value: 'false', label: 'Pending' }] }, { name: 'product', label: 'Product', source: 'products' }],
  columns: [
    { key: 'author', label: 'Author', render: (it) => <span>{it.author}<span className="block text-xs font-normal text-muted">{[it.role, it.company].filter(Boolean).join(', ')}</span></span> },
    { key: 'quote', label: 'Quote', render: (it) => <span className="line-clamp-2 max-w-md text-muted">“{it.quote}”</span> },
    cols.ref('product', 'Product', 'products'),
    { key: 'approved', label: 'Approval', render: (it) => <StatusBadge status={it.approved ? 'approved' : 'pending'} /> },
  ],
  defaults: () => ({ approved: false }),
  fields: [
    { name: 'quote', label: 'Quote', type: 'textarea', rows: 4 },
    { name: 'author', label: 'Author name', type: 'text' },
    { name: 'role', label: 'Role / designation', type: 'text' },
    { name: 'company', label: 'Company', type: 'text' },
    { name: 'product', label: 'Product', type: 'ref', source: 'products' },
    { name: 'avatar', label: 'Photo (with permission)', type: 'image' },
    order,
    { name: 'approved', label: 'Approved for publication', type: 'toggle', hint: 'Only publish verified quotes with customer permission.' },
  ],
};

/* ================= Case studies ================= */
export const caseStudiesConfig = {
  key: 'case-studies',
  perm: 'caseStudies',
  endpoint: '/admin/case-studies',
  title: 'Case studies',
  singular: 'Case study',
  titleField: 'title',
  description: 'Verified customer stories. Only verified and published stories appear on the site.',
  emptyText: 'Publish customer stories once they are verified.',
  defaultSort: '-updatedAt',
  sortOptions: sortByUpdatedTitle,
  filters: [statusFilter, { name: 'verified', label: 'Verified', options: [{ value: 'true', label: 'Verified' }, { value: 'false', label: 'Not verified' }] }],
  columns: [cols.title('title', 'Title'), { key: 'customer', label: 'Customer' }, cols.bool('verified', 'Verified', '✓ Verified', 'Not verified'), cols.status, cols.updated],
  rowActions: quickPublish('/admin/case-studies'),
  publicPath: (c) => (c.slug ? `/case-studies/${c.slug}` : null),
  defaults: () => ({ status: 'draft', verified: false, products: [], seo: {} }),
  tabs: [
    {
      key: 'details',
      label: 'Details',
      fields: [
        { name: 'title', label: 'Title', type: 'text' },
        slug,
        { name: 'customer', label: 'Customer name', type: 'text' },
        { name: 'industry', label: 'Industry', type: 'ref', source: 'solutions' },
        { name: 'products', label: 'Products used', type: 'refs', source: 'products', itemName: 'product' },
        { name: 'coverImage', label: 'Cover image', type: 'image' },
        { name: 'summary', label: 'Summary', type: 'textarea', rows: 2 },
        { name: 'challenge', label: 'Challenge', type: 'markdown', rows: 5 },
        { name: 'solution', label: 'Solution', type: 'markdown', rows: 5 },
        { name: 'results', label: 'Results (verified outcomes only)', type: 'markdown', rows: 5 },
        { name: 'verified', label: 'Verified with the customer', type: 'toggle', hint: 'Unverified stories are never shown publicly.' },
        status,
        order,
      ],
    },
    seoTab((f) => `/case-studies/${f.slug || ''}`),
  ],
};

/* ================= Resources / blog ================= */
const RES_TYPES = [
  { value: 'blog', label: 'Blog post' },
  { value: 'guide', label: 'Guide' },
  { value: 'tutorial', label: 'Tutorial' },
  { value: 'announcement', label: 'Product announcement' },
  { value: 'documentation', label: 'Documentation link' },
];
export const blogConfig = {
  key: 'blog',
  perm: 'blog',
  endpoint: '/admin/blog',
  title: 'Resources',
  singular: 'Resource',
  titleField: 'title',
  description: 'Blog posts, guides, tutorials, announcements and documentation links.',
  emptyText: 'Write your first article or add a documentation link.',
  defaultSort: '-updatedAt',
  sortOptions: sortByUpdatedTitle,
  filters: [statusFilter, { name: 'type', label: 'Type', options: RES_TYPES }],
  columns: [cols.title('title', 'Title'), { key: 'type', label: 'Type', render: (it) => RES_TYPES.find((t) => t.value === it.type)?.label }, { key: 'author', label: 'Author' }, cols.status, cols.updated],
  rowActions: quickPublish('/admin/blog'),
  publicPath: (b) => (b.slug ? `/resources/${b.slug}` : null),
  defaults: () => ({ status: 'draft', type: 'blog', tags: [], products: [], seo: {} }),
  tabs: [
    {
      key: 'details',
      label: 'Content',
      fields: [
        { name: 'title', label: 'Title', type: 'text' },
        slug,
        { name: 'type', label: 'Type', type: 'select', options: RES_TYPES },
        { name: 'author', label: 'Author', type: 'text' },
        { name: 'excerpt', label: 'Excerpt', type: 'textarea', rows: 2, full: true },
        { name: 'body', label: 'Body', type: 'markdown', rows: 16, showIf: (f) => f.type !== 'documentation' || !f.externalUrl },
        { name: 'externalUrl', label: 'External link (for documentation hosted elsewhere)', type: 'url', full: true },
        { name: 'coverImage', label: 'Cover image', type: 'image' },
        { name: 'tags', label: 'Tags', type: 'tags' },
        { name: 'products', label: 'Related products', type: 'refs', source: 'products', itemName: 'product' },
        status,
        order,
      ],
    },
    seoTab((f) => `/resources/${f.slug || ''}`),
  ],
};

/* ================= Pages ================= */
export const pagesConfig = {
  key: 'pages',
  perm: 'pages',
  endpoint: '/admin/pages',
  title: 'Pages',
  singular: 'Page',
  titleField: 'title',
  description: 'CMS pages such as About, Privacy policy and Terms. Body text and/or sections.',
  emptyText: 'Create pages like About, Privacy policy or Terms of use.',
  defaultSort: '-updatedAt',
  sortOptions: sortByUpdatedTitle,
  filters: [statusFilter],
  columns: [{ key: 'title', label: 'Title', render: (it) => <span>{it.title}<span className="block text-xs font-normal text-muted">/{it.slug}</span></span> }, cols.status, cols.updated],
  rowActions: quickPublish('/admin/pages'),
  publicPath: (p) => (p.slug ? `/${p.slug}${p.status === 'published' ? '' : '?preview=1'}` : null),
  defaults: () => ({ status: 'draft', seo: {} }),
  tabs: [
    {
      key: 'details',
      label: 'Content',
      fields: [
        { name: 'title', label: 'Title', type: 'text' },
        slug,
        { name: 'summary', label: 'Summary', type: 'textarea', rows: 2, full: true },
        { name: 'body', label: 'Body', type: 'markdown', rows: 16, hint: 'Optional. You can also build the page from sections.' },
        status,
        order,
      ],
    },
    {
      key: 'sections',
      label: 'Sections',
      requiresSaved: true,
      render: ({ item }) => <SectionBuilder ownerType="Page" owner={item?._id} previewUrl={item?.slug ? `/${item.slug}?preview=1` : undefined} />,
    },
    seoTab((f) => `/${f.slug || ''}`),
  ],
};
