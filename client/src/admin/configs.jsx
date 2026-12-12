import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '@/lib/api';
import { MaturityBadge } from '@/components/ui';
import { cols } from './ResourceManager';
import SectionBuilder from './SectionBuilder';
import DemoSteps from './DemoSteps';
import { StatusBadge } from './ui';
import { useToast } from './providers';
import { useAuthAware } from './guards';
import { ImportFromWebsiteButton, ImportNotice, UpdateFromWebsiteButton } from './ImportProduct';
import { ProductReviewBadge, UndoApprovalButton } from './portal/shared';

/* ---------- shared field fragments ---------- */
// Plain-language option names (the stored values stay the same).
const STATUS_OPTIONS = [
  { value: 'draft', label: 'Hidden (draft)' },
  { value: 'published', label: 'Live on the website' },
  { value: 'archived', label: 'Archived (kept, not shown)' },
];
const MATURITY_OPTIONS = [
  { value: 'live', label: 'Available now' },
  { value: 'beta', label: 'Early version (beta)' },
  { value: 'coming_soon', label: 'Coming soon' },
  { value: 'internal', label: 'Internal only (not listed)' },
];
const status = { name: 'status', label: 'Visible on the website?', type: 'select', options: STATUS_OPTIONS, hint: 'Your team can still see hidden items. Visitors cannot.' };
const order = { name: 'order', label: 'Position in lists (lower shows first)', type: 'number', hint: 'For example, 1 shows before 2.' };
const slug = { name: 'slug', label: 'Web address', type: 'text', hint: 'The last part of the page link, e.g. taskpilot. Leave empty to create it from the name. Use small letters, numbers and dashes.' };
const seoTab = (path) => ({
  key: 'seo',
  label: 'Google & sharing',
  fields: [{ name: 'seo', type: 'seo', fallback: (f) => ({ title: f.name || f.title, description: f.tagline || f.summary || f.excerpt || f.description, path: path(f) }) }],
});
const statusFilter = { name: 'status', label: 'Visibility', options: STATUS_OPTIONS };
const sortByUpdated = [
  { value: '-updatedAt', label: 'Recently updated' },
  { value: 'order', label: 'List position' },
  { value: 'name', label: 'Name A–Z' },
  { value: '-createdAt', label: 'Newest' },
];
const sortByUpdatedTitle = sortByUpdated.map((o) => (o.value === 'name' ? { value: 'title', label: 'Title A–Z' } : o));
const titleDesc = [
  { name: 'title', label: 'Title', type: 'text' },
  { name: 'description', label: 'Text', type: 'textarea', rows: 2 },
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
          toast.success(published ? 'Hidden from the website' : 'Now live on the website');
          reload();
        } catch (e) {
          onAuthErr(e);
          toast.error(e);
        } finally {
          setBusy(false);
        }
      }}
    >
      {published ? 'Hide' : 'Make live'}
    </button>
  );
}
const quickPublish = (endpoint) => (item, { reload, canWrite }) => canWrite && <QuickPublish item={item} endpoint={endpoint} reload={reload} />;

/* ---------- product look (Theme builder for one product) ---------- */
function ProductThemeLink({ item, isNew }) {
  if (isNew || !item?._id) return null;
  const own = item.theme && typeof item.theme === 'object' && Object.keys(item.theme).length > 0;
  return (
    <span className="inline-flex items-center gap-2">
      <Link to={`/admin/theme?product=${item._id}`} className="btn btn-secondary" title="Colours, fonts and shapes of this product’s page">
        Change this product’s look
      </Link>
      <span className={own ? 'rounded-full bg-[#e8f5c8] px-2 py-0.5 text-xs font-semibold text-[#2f4a12]' : 'text-xs text-muted'}>{own ? 'Has its own look' : 'Uses the website’s look'}</span>
    </span>
  );
}

/* ---------- visual editor entry points ---------- */
const visualLink = (ownerType) => (item, ctx = {}) => (
  <>
    <Link to={`/admin/builder/${ownerType}/${item._id}`} className="btn btn-primary btn-sm" aria-label={`Edit the page of ${item.name || item.title}`}>
      Edit page
    </Link>
    {ctx.extra}
  </>
);
const withVisual = (ownerType, rest) => (item, ctx) => visualLink(ownerType)(item, { extra: rest?.(item, ctx) });
const visualHeader = (ownerType) => ({ item, isNew }) =>
  !isNew &&
  item?._id && (
    <Link to={`/admin/builder/${ownerType}/${item._id}`} className="btn btn-dark">
      Edit the page
    </Link>
  );

/* ================= Products ================= */
export const productsConfig = {
  key: 'products',
  perm: 'products',
  endpoint: '/admin/products',
  title: 'Products',
  singular: 'Product',
  description: 'All your products. Add, change or hide them here.',
  help: 'Tip: use “Edit page” to design each product page. Add sections such as feature cards, pictures and questions, move them around and see the result straight away.',
  emptyText: 'No products yet. Add your first product to get started.',
  duplicate: 'server',
  defaultSort: '-updatedAt',
  sortOptions: sortByUpdated,
  filters: [
    statusFilter,
    { name: 'maturity', label: 'Product stage', options: MATURITY_OPTIONS },
    { name: 'featured', label: 'Home page', options: [{ value: 'true', label: 'Shown on the home page' }, { value: 'false', label: 'Not on the home page' }] },
    { name: 'category', label: 'Category', source: 'categories' },
  ],
  columns: [
    cols.titleWithImage('name', 'logo'),
    cols.ref('category', 'Category', 'categories'),
    { key: 'maturity', label: 'Stage', render: (it) => <MaturityBadge maturity={it.maturity} /> },
    cols.status,
    cols.bool('featured', 'Home page', '★ On home page'),
    cols.updated,
  ],
  rowActions: withVisual('Product', quickPublish('/admin/products')),
  headerActions: (ctx) => <>{visualHeader('Product')(ctx)}<ProductThemeLink item={ctx.item} isNew={ctx.isNew} /><UpdateFromWebsiteButton {...ctx} /><ProductReviewBadge item={ctx.item} isNew={ctx.isNew} />{!ctx.isNew && ctx.item?._id && <UndoApprovalButton productId={ctx.item._id} productName={ctx.item.name} onDone={ctx.reload} />}</>,
  listActions: (ctx) => <ImportFromWebsiteButton {...ctx} />,
  editorNotice: (ctx) => <ImportNotice {...ctx} />,
  publicPath: (p) => (p.slug ? `/products/${p.slug}${p.status === 'published' ? '' : '?preview=1'}` : null),
  defaults: () => ({ status: 'draft', maturity: 'coming_soon', featured: false, tags: [], industries: [], integrations: [], relatedProducts: [], cta: { primary: { label: 'Request a demo', url: '/contact?type=demo' }, secondary: { label: '', url: '' } }, seo: {} }),
  tabs: [
    {
      key: 'details',
      label: 'Details',
      fields: [
        { name: 'name', label: 'Product name', type: 'text', max: 120 },
        slug,
        { name: 'tagline', label: 'Short description', hint: 'One sentence that says what the product does. Shown on product cards.', type: 'textarea', rows: 2, max: 300, full: true },
        { name: 'description', label: 'Full description', type: 'markdown', hint: 'Write **like this** for bold. Start a line with - for a bullet list. Use Preview to check.' },
        { name: 'logo', label: 'Logo', type: 'image' },
        { name: 'coverImage', label: 'Main picture', hint: 'Use a real screenshot of the product.', type: 'image' },
        { type: 'heading', label: 'Grouping' },
        { name: 'category', label: 'Category', type: 'ref', source: 'categories' },
        { name: 'maturity', label: 'Product stage', type: 'select', options: MATURITY_OPTIONS, hint: 'Only choose “Available now” when customers can really use it.' },
        { name: 'tags', label: 'Keywords', type: 'tags' },
        { name: 'industries', label: 'Industries', type: 'refs', source: 'solutions', itemName: 'industry' },
        { name: 'integrations', label: 'Works with (integrations)', type: 'refs', source: 'integrations', itemName: 'integration' },
        { name: 'relatedProducts', label: 'Related products', type: 'refs', source: 'products', itemName: 'product' },
        { type: 'heading', label: 'Links & buttons' },
        { name: 'websiteUrl', label: 'Link to the product (app or website)', type: 'url' },
        { name: 'demoUrl', label: 'Link to the demo', type: 'url', hint: 'For example /demo/taskpilot-tour, or a link to a trial website.' },
        { name: 'cta.primary', label: 'Main button', hint: 'Button text and where it leads.', type: 'link' },
        { name: 'cta.secondary', label: 'Second button', hint: 'Optional. Leave empty to show only one button.', type: 'link' },
        { type: 'heading', label: 'Visibility' },
        status,
        order,
        { name: 'featured', label: 'Show on the home page', type: 'toggle', hint: 'Also shown at the top of the product list.' },
      ],
    },
    {
      key: 'sections',
      label: 'Page sections',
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
  description: 'Groups of products. Used in the menu, in filters and on category pages.',
  emptyText: 'No categories yet. Create groups such as “Sales & CRM” or “Telecom management”.',
  defaultSort: 'order',
  sortOptions: [{ value: 'order', label: 'List position' }, { value: 'name', label: 'Name A–Z' }, { value: '-updatedAt', label: 'Recently updated' }],
  columns: [
    { key: 'name', label: 'Name', render: (it) => <span className="flex items-center gap-2"><span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-mint-soft text-on-mint">{it.icon || '◇'}</span>{it.name}</span> },
    { key: 'slug', label: 'Web address', render: (it) => <span className="text-muted">/categories/{it.slug}</span> },
    { key: 'order', label: 'Position' },
    cols.updated,
  ],
  publicPath: (c) => (c.slug ? `/categories/${c.slug}` : null),
  rowActions: withVisual('Category'),
  headerActions: visualHeader('Category'),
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
        { name: 'image', label: 'Picture', hint: 'Shown at the top of the category page and on category cards.', type: 'image' },
      ],
    },
    seoTab((f) => `/categories/${f.slug || ''}`),
  ],
};

/* ================= Demos ================= */
const DEMO_TYPES = [
  { value: 'walkthrough', label: 'Guided walkthrough' },
  { value: 'video', label: 'Video' },
  { value: 'sandbox', label: 'Try-it-yourself demo website' },
];
export const demosConfig = {
  key: 'demos',
  perm: 'demos',
  endpoint: '/admin/demos',
  title: 'Demos',
  singular: 'Demo',
  titleField: 'title',
  description: 'Product demos: videos, step-by-step tours and try-it-yourself demo websites.',
  emptyText: 'No demos yet. Create a step-by-step tour or add a demo video.',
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
        { name: 'summary', label: 'Short description', type: 'textarea', rows: 2 },
        { name: 'duration', label: 'How long it takes', type: 'text', placeholder: 'e.g. 4 min' },
        { name: 'featured', label: 'Highlight this demo', type: 'toggle' },
        { type: 'heading', label: 'Video', hint: 'Shown for video demos. Step-by-step tours can also start with a video.' },
        { name: 'videoUrl', label: 'Video link', type: 'url', hint: 'Paste a YouTube, Vimeo or Loom link, or a link to an .mp4 file.' },
        { name: 'poster', label: 'Picture shown before the video plays', type: 'image' },
        { name: 'transcript', label: 'Written version of the video (optional)', hint: 'Helps people who cannot play sound, and helps Google.', type: 'textarea', rows: 4 },
        { type: 'heading', label: 'Try-it-yourself demo', hint: 'Only link a separate demo website with made-up data. Never link your real system.' },
        { name: 'sandboxUrl', label: 'Demo website link (starts with https://)', type: 'url', showIf: (f) => f.type === 'sandbox', full: true },
        { type: 'heading', label: 'Visibility' },
        status,
        order,
      ],
    },
    {
      key: 'steps',
      label: 'Tour steps',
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
  description: 'One page per industry. Only add an industry when your products really fit it.',
  emptyText: 'No industries yet. Add industries such as Healthcare, Manufacturing or Retail.',
  defaultSort: 'order',
  sortOptions: sortByUpdated,
  filters: [statusFilter],
  columns: [{ key: 'name', label: 'Industry', render: (it) => <span className="flex items-center gap-2"><span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-mint-soft text-on-mint">{it.icon || '◇'}</span><span>{it.name}<span className="block text-xs font-normal text-muted">/{it.slug}</span></span></span> }, { key: 'products', label: 'Products', render: (it) => it.products?.length || 0 }, cols.status, cols.updated],
  rowActions: withVisual('Solution', quickPublish('/admin/solutions')),
  headerActions: visualHeader('Solution'),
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
        { name: 'summary', label: 'Short description', hint: 'Shown on cards and in Google.', type: 'textarea', rows: 2, full: true },
        { name: 'intro', label: 'About this industry', type: 'markdown' },
        { name: 'products', label: 'Products that fit this industry', type: 'refs', source: 'products', itemName: 'product' },
        { name: 'challenges', label: 'Common problems in this industry', type: 'list', itemName: 'problem', itemLabel: (it) => it.title, defaultItem: { title: '', description: '' }, itemFields: titleDesc },
        { name: 'useCases', label: 'How customers use it', type: 'list', itemName: 'example', itemLabel: (it) => it.title, defaultItem: { title: '', description: '' }, itemFields: titleDesc },
        { name: 'features', label: 'Helpful features', type: 'list', itemName: 'feature', itemLabel: (it) => it.title, defaultItem: { title: '', description: '' }, itemFields: titleDesc },
        {
          name: 'screenshots',
          label: 'Screenshots',
          type: 'list',
          itemName: 'screenshot',
          itemLabel: (it) => it.caption || it.alt,
          defaultItem: { image: '', alt: '', caption: '' },
          itemFields: [
            { name: 'image', label: 'Picture', type: 'image' },
            { name: 'alt', label: 'Picture description (for blind visitors and Google)', type: 'text' },
            { name: 'caption', label: 'Caption under the picture', type: 'text' },
          ],
        },
        order,
      ],
    },
    {
      key: 'sections',
      label: 'Extra page sections',
      requiresSaved: true,
      render: ({ item }) => <SectionBuilder ownerType="Solution" owner={item?._id} previewUrl={item?.slug ? `/solutions/${item.slug}` : undefined} />,
    },
    seoTab((f) => `/solutions/${f.slug || ''}`),
  ],
};

/* ================= Integrations ================= */
const KINDS = [
  { value: 'native', label: 'Built in' },
  { value: 'partner', label: 'Through a partner' },
  { value: 'api', label: 'Custom connection' },
  { value: 'planned', label: 'Planned' },
];
const AVAIL = [
  { value: 'available', label: 'Available' },
  { value: 'beta', label: 'Early version (beta)' },
  { value: 'planned', label: 'Planned' },
];
export const integrationsConfig = {
  key: 'integrations',
  perm: 'integrations',
  endpoint: '/admin/integrations',
  title: 'Integrations',
  singular: 'Integration',
  description: 'Other tools your products connect to. Only list connections that really work today. Mark the rest as Planned.',
  emptyText: 'No integrations yet. Add the tools your products connect to.',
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
        { name: 'kind', label: 'How it connects', type: 'select', options: KINDS },
        { name: 'availability', label: 'Availability', type: 'select', options: AVAIL },
        { name: 'summary', label: 'Short description', type: 'textarea', rows: 2, full: true },
        { name: 'dataFlow', label: 'What information is shared', type: 'text', full: true, placeholder: 'e.g. Two-way sync of contacts and call logs' },
        { name: 'description', label: 'Full description', type: 'markdown', hint: 'Write **like this** for bold. Start a line with - for a bullet list.' },
        { name: 'products', label: 'Products that use it', type: 'refs', source: 'products', itemName: 'product' },
        { name: 'docsUrl', label: 'Link to the setup guide', type: 'url' },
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
  description: 'Price plans shown on product pages and the pricing page. Write “Contact sales” as the price if you only give prices on request.',
  emptyText: 'No plans yet. Add plans for products with public prices.',
  defaultSort: 'order',
  sortOptions: [{ value: 'order', label: 'List position' }, { value: 'name', label: 'Name A–Z' }, { value: '-updatedAt', label: 'Recently updated' }],
  filters: [{ name: 'product', label: 'Product', source: 'products' }, statusFilter],
  columns: [{ key: 'name', label: 'Plan', render: (it) => <span>{it.name}{it.highlighted && <span className="ml-2 text-xs text-moss">★ highlighted</span>}</span> }, cols.ref('product', 'Product', 'products'), { key: 'price', label: 'Price', render: (it) => `${it.price || '—'}${it.period ? ` / ${it.period}` : ''}` }, cols.status, { key: 'order', label: 'Position' }],
  rowActions: quickPublish('/admin/pricing'),
  defaults: () => ({ status: 'draft', features: [], highlighted: false, cta: { label: 'Contact sales', url: '/contact?type=sales' } }),
  fields: [
    { name: 'name', label: 'Plan name', type: 'text' },
    { name: 'product', label: 'Product', type: 'ref', source: 'products' },
    { name: 'price', label: 'Price', type: 'text', placeholder: '₹999 or Contact sales' },
    { name: 'period', label: 'Paid per', type: 'text', placeholder: 'per user / month' },
    { name: 'description', label: 'Short description', type: 'textarea', rows: 2 },
    { name: 'features', label: 'What is included', hint: 'One point per line. Drag ⠿ or use the arrows to change the order.', type: 'stringList', itemName: 'point' },
    { name: 'cta', label: 'Button', hint: 'Button text and where it leads.', type: 'link' },
    { name: 'highlighted', label: 'Highlight this plan', hint: 'Makes this plan stand out, e.g. as the most popular.', type: 'toggle' },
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
  description: 'Customer quotes. Only approved quotes are shown on the website.',
  help: 'Only approve real quotes that the customer agreed in writing to publish. Never make up quotes.',
  emptyText: 'No quotes yet. Add real customer quotes once you have permission.',
  defaultSort: 'order',
  sortOptions: [{ value: 'order', label: 'List position' }, { value: '-updatedAt', label: 'Recently updated' }, { value: 'author', label: 'Name A–Z' }],
  filters: [{ name: 'approved', label: 'Approval', options: [{ value: 'true', label: 'Approved' }, { value: 'false', label: 'Waiting for approval' }] }, { name: 'product', label: 'Product', source: 'products' }],
  columns: [
    { key: 'author', label: 'Person', render: (it) => <span>{it.author}<span className="block text-xs font-normal text-muted">{[it.role, it.company].filter(Boolean).join(', ')}</span></span> },
    { key: 'quote', label: 'Quote', render: (it) => <span className="line-clamp-2 max-w-md text-muted">“{it.quote}”</span> },
    cols.ref('product', 'Product', 'products'),
    { key: 'approved', label: 'Approval', render: (it) => <StatusBadge status={it.approved ? 'approved' : 'pending'} /> },
  ],
  defaults: () => ({ approved: false }),
  fields: [
    { name: 'quote', label: 'Quote', type: 'textarea', rows: 4 },
    { name: 'author', label: 'Name of the person', type: 'text' },
    { name: 'role', label: 'Job title', type: 'text' },
    { name: 'company', label: 'Company', type: 'text' },
    { name: 'product', label: 'Product', type: 'ref', source: 'products' },
    { name: 'avatar', label: 'Photo (with permission)', type: 'image' },
    order,
    { name: 'approved', label: 'Approved to show on the website', type: 'toggle', hint: 'Only switch on when the quote is real and the customer agreed.' },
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
  description: 'Customer success stories. Only checked stories that are live appear on the website.',
  emptyText: 'No stories yet. Add a customer story once the customer has checked it.',
  defaultSort: '-updatedAt',
  sortOptions: sortByUpdatedTitle,
  filters: [statusFilter, { name: 'verified', label: 'Checked', options: [{ value: 'true', label: 'Checked by the customer' }, { value: 'false', label: 'Not checked yet' }] }],
  columns: [cols.title('title', 'Title'), { key: 'customer', label: 'Customer' }, cols.bool('verified', 'Checked', '✓ Checked', 'Not checked'), cols.status, cols.updated],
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
        { name: 'coverImage', label: 'Main picture', type: 'image' },
        { name: 'summary', label: 'Short description', type: 'textarea', rows: 2 },
        { name: 'challenge', label: 'The problem they had', type: 'markdown', rows: 5 },
        { name: 'solution', label: 'How we helped', type: 'markdown', rows: 5 },
        { name: 'results', label: 'The results', hint: 'Only real, confirmed results. Write **like this** for bold, start a line with - for a list.', type: 'markdown', rows: 5 },
        { name: 'verified', label: 'Checked with the customer', type: 'toggle', hint: 'Stories that are not checked are never shown on the website.' },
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
  { value: 'announcement', label: 'Product news' },
  { value: 'documentation', label: 'Link to a help guide' },
];
export const blogConfig = {
  key: 'blog',
  perm: 'blog',
  endpoint: '/admin/blog',
  title: 'Resources',
  singular: 'Resource',
  titleField: 'title',
  description: 'Blog posts, guides, tutorials, product news and links to help guides.',
  emptyText: 'No articles yet. Write your first article or add a link to a help guide.',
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
        { name: 'excerpt', label: 'Short description', hint: 'Shown on article cards.', type: 'textarea', rows: 2, full: true },
        { name: 'body', label: 'Article text', type: 'markdown', rows: 16, showIf: (f) => f.type !== 'documentation' || !f.externalUrl },
        { name: 'externalUrl', label: 'Link to a guide on another website', hint: 'Only for help guides that live somewhere else.', type: 'url', full: true },
        { name: 'coverImage', label: 'Main picture', type: 'image' },
        { name: 'tags', label: 'Keywords', type: 'tags' },
        { name: 'products', label: 'Related products', type: 'refs', source: 'products', itemName: 'product' },
        status,
        order,
      ],
    },
    seoTab((f) => `/resources/${f.slug || ''}`),
  ],
};
