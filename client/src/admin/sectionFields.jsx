/** Field configs per section type — mirrors server `sectionDataSchemas` (+ `builderSchemas`). */
import { IconButton } from './ui';

const heading = { name: 'heading', label: 'Heading', type: 'text', max: 200 };
const intro = { name: 'intro', label: 'Intro (paragraph under the heading)', type: 'textarea', rows: 2, max: 1000 };
const eyebrow = { name: 'eyebrow', label: 'Eyebrow (small label above heading)', type: 'text', max: 120 };
const body = (rows = 3, max = 1000) => ({ name: 'body', label: 'Text', type: 'textarea', rows, max });
const titleDesc = [
  { name: 'title', label: 'Title', type: 'text' },
  { name: 'description', label: 'Description', type: 'textarea', rows: 2 },
];
const button = (name = 'cta', label = 'Button') => ({ name, label, type: 'link', hint: 'Leave the label empty to hide the button.' });
const limit = (def = 6) => ({ name: 'limit', label: 'How many to show', type: 'number', hint: `1–48. Default ${def}.` });

export const MODULE_OPTIONS = [
  { value: 'productDirectory', label: 'Product directory with search and filters' },
  { value: 'demoCenter', label: 'Demo center with filters' },
  { value: 'solutionList', label: 'Industry solutions list' },
  { value: 'integrationDirectory', label: 'Integration directory with filters' },
  { value: 'pricingTable', label: 'Pricing plans by product' },
  { value: 'resourceLibrary', label: 'Resource library with filters' },
  { value: 'caseStudyList', label: 'Case study list' },
  { value: 'contactForm', label: 'Contact form with enquiry types' },
];

const LEAD_TYPES = [
  { value: 'general', label: 'General enquiry' },
  { value: 'sales', label: 'Sales' },
  { value: 'demo', label: 'Demo request' },
  { value: 'support', label: 'Support' },
  { value: 'partnership', label: 'Partnership' },
];

/* ---------- Appearance (data.style) shared by every section ---------- */
export const APPEARANCE_FIELDS = [
  { type: 'heading', label: 'Appearance' },
  {
    name: 'style.tone',
    label: 'Background',
    type: 'select',
    empty: 'Default',
    options: [
      { value: 'muted', label: 'Soft grey' },
      { value: 'mint', label: 'Mint' },
      { value: 'dark', label: 'Dark' },
      { value: 'accent', label: 'Accent (lime)' },
    ],
  },
  { name: 'style.align', label: 'Text alignment', type: 'select', empty: 'Default', options: [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centered' }] },
  {
    name: 'style.spacing',
    label: 'Spacing',
    type: 'select',
    empty: 'Default',
    options: [
      { value: 'compact', label: 'Compact' },
      { value: 'normal', label: 'Normal' },
      { value: 'spacious', label: 'Spacious' },
    ],
  },
  { name: 'style.anchor', label: 'Anchor name', type: 'text', placeholder: 'e.g. pricing', hint: 'Lets links jump here with #anchor-name. Lowercase letters, numbers and hyphens.' },
];

/* ---------- Table grid editor (columns + rows) ---------- */
function TableGrid({ value, onChange, disabled }) {
  const v = value || {};
  const columns = Array.isArray(v.columns) ? v.columns : [];
  const rows = Array.isArray(v.rows) ? v.rows : [];
  const width = Math.max(columns.length, ...rows.map((r) => r.length), 1);
  const set = (patch) => onChange({ ...v, ...patch });
  const pad = (r) => [...r, ...Array(Math.max(0, width - r.length)).fill('')];
  const addCol = () => width < 10 && set({ columns: [...pad(columns), ''], rows: rows.map((r) => [...pad(r), '']) });
  const delCol = (c) => set({ columns: pad(columns).filter((_, j) => j !== c), rows: rows.map((r) => pad(r).filter((_, j) => j !== c)) });
  const addRow = () => rows.length < 100 && set({ rows: [...rows, Array(width).fill('')], columns: pad(columns) });
  const delRow = (i) => set({ rows: rows.filter((_, j) => j !== i) });
  const moveRow = (i, d) => {
    const next = [...rows];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set({ rows: next });
  };
  return (
    <div className="grid gap-2">
      <div className="overflow-x-auto rounded-[10px] border border-line bg-surface p-2">
        <table className="w-full border-separate border-spacing-1 text-sm">
          <thead>
            <tr>
              {pad(columns).map((c, j) => (
                <th key={j} className="min-w-[120px] align-bottom">
                  <div className="flex items-center gap-1">
                    <input className="input font-semibold" aria-label={`Column ${j + 1} heading`} placeholder={`Column ${j + 1}`} value={c} disabled={disabled} onChange={(e) => set({ columns: pad(columns).map((x, k) => (k === j ? e.target.value : x)) })} />
                    <IconButton label={`Remove column ${j + 1}`} disabled={disabled || width <= 1} onClick={() => delCol(j)}>
                      ×
                    </IconButton>
                  </div>
                </th>
              ))}
              <th className="w-[96px]" aria-label="Row actions" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {pad(r).map((cell, j) => (
                  <td key={j}>
                    <input className="input" aria-label={`Row ${i + 1}, column ${j + 1}`} value={cell} disabled={disabled} onChange={(e) => set({ rows: rows.map((rr, k) => (k === i ? pad(rr).map((x, m) => (m === j ? e.target.value : x)) : rr)) })} />
                  </td>
                ))}
                <td className="whitespace-nowrap">
                  <IconButton label={`Move row ${i + 1} up`} disabled={disabled || i === 0} onClick={() => moveRow(i, -1)}>
                    ↑
                  </IconButton>
                  <IconButton label={`Move row ${i + 1} down`} disabled={disabled || i === rows.length - 1} onClick={() => moveRow(i, 1)}>
                    ↓
                  </IconButton>
                  <IconButton label={`Remove row ${i + 1}`} disabled={disabled} onClick={() => delRow(i)}>
                    ×
                  </IconButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-secondary btn-sm" disabled={disabled || rows.length >= 100} onClick={addRow}>
          + Add row
        </button>
        <button type="button" className="btn btn-secondary btn-sm" disabled={disabled || width >= 10} onClick={addCol}>
          + Add column
        </button>
      </div>
    </div>
  );
}

const gridType = (label, icon, description, def, extra = {}) => ({
  label,
  icon,
  description,
  fields: [heading, limit(def), button('cta', 'Button below the grid')],
  defaults: { heading: label, limit: def },
  ...extra,
});

const BASE_TYPES = {
  hero: {
    label: 'Hero',
    icon: '◎',
    description: 'Large page opening with headline, text, image and buttons.',
    fields: [
      {
        name: 'variant',
        label: 'Layout',
        type: 'select',
        options: [
          { value: 'standard', label: 'Standard — text with an image' },
          { value: 'home', label: 'Home — large headline, image in a device frame' },
          { value: 'simple', label: 'Simple — page header, no image' },
        ],
      },
      eyebrow,
      heading,
      { name: 'highlight', label: 'Highlighted headline line', type: 'text', max: 200, showIf: (v) => v.variant === 'home' },
      { name: 'subheading', label: 'Subheading', type: 'textarea', rows: 3 },
      { name: 'image', label: 'Image', type: 'image', hint: 'Use a genuine product screenshot.', showIf: (v) => v.variant !== 'simple' },
      { name: 'imageAlt', label: 'Image alt text', type: 'text', full: true, showIf: (v) => v.variant !== 'simple' },
      { name: 'primaryCta', label: 'Primary button', type: 'link' },
      { name: 'secondaryCta', label: 'Secondary button', type: 'link' },
    ],
    defaults: { variant: 'standard', heading: 'Your headline here', subheading: 'One or two sentences that explain the value.', primaryCta: { label: 'Request a demo', url: '/contact?type=demo' } },
  },
  richText: {
    label: 'Rich text',
    icon: '¶',
    description: 'Free-form formatted text (overview, long description).',
    fields: [heading, { name: 'body', label: 'Body', type: 'markdown', rows: 10 }],
    defaults: { heading: 'Overview', body: 'Write your text here. **Bold**, *italic*, [links](/contact) and lists are supported.' },
  },
  textImage: {
    label: 'Text and image',
    icon: '▧',
    description: 'Text with bullet points next to an image.',
    fields: [
      eyebrow,
      heading,
      { name: 'body', label: 'Body', type: 'textarea', rows: 4 },
      { name: 'bullets', label: 'Bullet points', type: 'stringList', itemName: 'bullet' },
      { name: 'image', label: 'Image', type: 'image' },
      { name: 'imageAlt', label: 'Image alt text', type: 'text' },
      { name: 'imagePosition', label: 'Image position', type: 'select', options: [{ value: 'right', label: 'Right' }, { value: 'left', label: 'Left' }] },
      { name: 'cta', label: 'Button', type: 'link' },
    ],
    defaults: { heading: 'A heading for this point', body: 'Explain the idea in a few sentences.', imagePosition: 'right', bullets: ['First benefit', 'Second benefit'] },
  },
  image: {
    label: 'Image',
    icon: '▨',
    description: 'A single picture with an optional caption.',
    fields: [
      heading,
      { name: 'image', label: 'Image', type: 'image' },
      { name: 'alt', label: 'Alt text (describe the picture)', type: 'text', full: true },
      { name: 'caption', label: 'Caption', type: 'text', full: true },
      { name: 'width', label: 'Width', type: 'select', options: [{ value: 'contained', label: 'Contained' }, { value: 'wide', label: 'Wide' }, { value: 'full', label: 'Full width' }] },
      { name: 'link', label: 'Link when clicked (optional)', type: 'url' },
    ],
    defaults: { image: '', alt: '', caption: '', width: 'contained' },
  },
  banner: {
    label: 'Image banner',
    icon: '▬',
    description: 'Full-width background image with text and buttons.',
    fields: [
      eyebrow,
      heading,
      body(3),
      { name: 'image', label: 'Background image', type: 'image' },
      { name: 'imageAlt', label: 'Image alt text', type: 'text', full: true },
      { name: 'overlay', label: 'Overlay', type: 'select', options: [{ value: 'dark', label: 'Dark (light text)' }, { value: 'light', label: 'Light (dark text)' }, { value: 'none', label: 'None' }] },
      { name: 'height', label: 'Height', type: 'select', options: [{ value: 'medium', label: 'Medium' }, { value: 'tall', label: 'Tall' }, { value: 'full', label: 'Full screen' }] },
      { name: 'primaryCta', label: 'Primary button', type: 'link' },
      { name: 'secondaryCta', label: 'Secondary button', type: 'link' },
    ],
    defaults: { heading: 'A bold statement', body: 'A short supporting line.', overlay: 'dark', height: 'medium', primaryCta: { label: 'Get started', url: '/contact' } },
  },
  gallery: {
    label: 'Screenshot gallery',
    icon: '▣',
    description: 'Genuine product screenshots with captions and full-size viewing.',
    fields: [
      heading,
      intro,
      {
        name: 'items',
        label: 'Pictures',
        type: 'list',
        itemName: 'picture',
        maxItems: 60,
        itemLabel: (it) => it.caption || it.alt,
        defaultItem: { image: '', alt: '', caption: '', device: 'desktop' },
        itemFields: [
          { name: 'image', label: 'Image', type: 'image' },
          { name: 'alt', label: 'Alt text (describe the screen)', type: 'text' },
          { name: 'caption', label: 'Caption', type: 'text' },
          { name: 'device', label: 'Device', type: 'select', options: [{ value: 'desktop', label: 'Desktop' }, { value: 'mobile', label: 'Mobile' }] },
        ],
      },
    ],
    defaults: { heading: 'Screenshots', items: [] },
  },
  cards: {
    label: 'Cards',
    icon: '▤',
    description: 'Cards with an image or icon, title, text and link.',
    fields: [
      heading,
      { name: 'columns', label: 'Cards per row', type: 'select', options: [1, 2, 3, 4].map((n) => ({ value: String(n), label: String(n) })) },
      {
        name: 'items',
        label: 'Cards',
        type: 'list',
        itemName: 'card',
        maxItems: 40,
        itemLabel: (it) => it.title,
        defaultItem: () => ({ title: 'Card title', description: '', icon: '', image: '', imageAlt: '', link: { label: '', url: '' } }),
        itemFields: [
          { name: 'title', label: 'Title', type: 'text' },
          { name: 'icon', label: 'Icon (symbol or emoji, optional)', type: 'text', max: 16 },
          { name: 'description', label: 'Text', type: 'textarea', rows: 2 },
          { name: 'image', label: 'Image (optional)', type: 'image' },
          { name: 'imageAlt', label: 'Image alt text', type: 'text', full: true },
          { name: 'link', label: 'Link', type: 'link' },
        ],
      },
    ],
    defaults: {
      heading: 'What we offer',
      columns: '3',
      items: [1, 2, 3].map((n) => ({ title: `Card ${n}`, description: 'A short description of this card.', icon: '◇', image: '', imageAlt: '', link: { label: '', url: '' } })),
    },
  },
  logos: {
    label: 'Logo strip',
    icon: '◌',
    description: 'A row of logos (partners, certifications).',
    fields: [
      heading,
      {
        name: 'items',
        label: 'Logos',
        type: 'list',
        itemName: 'logo',
        maxItems: 40,
        itemLabel: (it) => it.alt,
        defaultItem: { image: '', alt: '', url: '' },
        itemFields: [
          { name: 'image', label: 'Logo image', type: 'image' },
          { name: 'alt', label: 'Name (alt text)', type: 'text' },
          { name: 'url', label: 'Link (optional)', type: 'url' },
        ],
      },
    ],
    defaults: { heading: 'Trusted by', items: [] },
  },
  video: {
    label: 'Video',
    icon: '▶',
    description: 'Embedded demonstration video (YouTube, Vimeo, Loom or MP4).',
    fields: [
      heading,
      intro,
      { name: 'videoUrl', label: 'Video URL', type: 'url', hint: 'YouTube, Vimeo, Loom link or a direct .mp4 URL.' },
      { name: 'poster', label: 'Poster image', type: 'image' },
      { name: 'caption', label: 'Caption', type: 'text', full: true },
      { name: 'transcript', label: 'Transcript (recommended for accessibility)', type: 'textarea', rows: 5 },
    ],
    defaults: { heading: 'See it in action' },
  },
  featuresGrid: {
    label: 'Features grid',
    icon: '▦',
    description: 'Key capabilities shown as a grid of cards.',
    fields: [
      heading,
      intro,
      {
        name: 'items',
        label: 'Features',
        type: 'list',
        itemName: 'feature',
        itemLabel: (it) => it.title,
        defaultItem: { icon: '◇', title: '', description: '' },
        itemFields: [{ name: 'icon', label: 'Icon (symbol or emoji)', type: 'text', max: 16 }, ...titleDesc],
      },
    ],
    defaults: { heading: 'Key features', items: [1, 2, 3].map((n) => ({ icon: '◇', title: `Feature ${n}`, description: 'What it does and why it matters.' })) },
  },
  benefits: {
    label: 'Benefits',
    icon: '✓',
    description: 'Business outcomes and use cases.',
    fields: [heading, intro, { name: 'items', label: 'Benefits', type: 'list', itemName: 'benefit', itemLabel: (it) => it.title, defaultItem: { title: '', description: '' }, itemFields: titleDesc }],
    defaults: { heading: 'Benefits', items: [1, 2, 3].map((n) => ({ title: `Benefit ${n}`, description: 'Describe the outcome.' })) },
  },
  workflow: {
    label: 'Workflow / how it works',
    icon: '→',
    description: 'Numbered steps describing how the product works.',
    fields: [heading, intro, { name: 'steps', label: 'Steps', type: 'list', itemName: 'step', maxItems: 20, itemLabel: (it, i) => `${i + 1}. ${it.title || ''}`, defaultItem: { title: '', description: '' }, itemFields: titleDesc }],
    defaults: { heading: 'How it works', steps: [1, 2, 3].map((n) => ({ title: `Step ${n}`, description: 'What happens in this step.' })) },
  },
  stats: {
    label: 'Statistics',
    icon: '#',
    description: 'Key figures. Only publish verified numbers with a source.',
    fields: [
      heading,
      {
        name: 'items',
        label: 'Figures',
        type: 'list',
        itemName: 'figure',
        maxItems: 8,
        hint: 'Do not publish invented metrics. Add a source for each figure.',
        itemLabel: (it) => [it.value, it.label].filter(Boolean).join(' · '),
        defaultItem: { value: '', label: '', source: '' },
        itemFields: [
          { name: 'value', label: 'Value', type: 'text', placeholder: 'e.g. 12' },
          { name: 'label', label: 'Label', type: 'text' },
          { name: 'source', label: 'Source / note', type: 'text', full: true },
        ],
      },
    ],
    defaults: { items: [] },
  },
  table: {
    label: 'Table',
    icon: '⊞',
    description: 'Rows and columns of information.',
    fields: [heading, { type: 'custom', label: 'Table', full: true, render: (p) => <TableGrid {...p} /> }],
    defaults: { heading: 'Comparison', columns: ['Column 1', 'Column 2'], rows: [['', ''], ['', '']] },
  },
  specs: {
    label: 'Specifications / security',
    icon: '≡',
    description: 'Technical specifications or security information as label/value rows.',
    fields: [
      heading,
      intro,
      {
        name: 'items',
        label: 'Rows',
        type: 'list',
        itemName: 'row',
        maxItems: 60,
        itemLabel: (it) => it.label,
        defaultItem: { label: '', value: '' },
        itemFields: [
          { name: 'label', label: 'Label', type: 'text' },
          { name: 'value', label: 'Value', type: 'textarea', rows: 2 },
        ],
      },
    ],
    defaults: { heading: 'Technical specifications', items: [] },
  },
  quote: {
    label: 'Quote',
    icon: '❞',
    description: 'A highlighted quotation with its author.',
    fields: [
      { name: 'quote', label: 'Quote', type: 'textarea', rows: 3, max: 1500 },
      { name: 'author', label: 'Author', type: 'text' },
      { name: 'role', label: 'Role / company', type: 'text' },
      { name: 'image', label: 'Photo (with permission)', type: 'image' },
    ],
    defaults: { quote: 'A short, genuine quotation.', author: 'Name', role: 'Role, Company' },
  },
  faq: {
    label: 'FAQs',
    icon: '?',
    description: 'Questions and answers (also published as FAQ structured data).',
    fields: [
      heading,
      {
        name: 'items',
        label: 'Questions',
        type: 'list',
        itemName: 'question',
        maxItems: 50,
        itemLabel: (it) => it.question,
        defaultItem: { question: '', answer: '' },
        itemFields: [
          { name: 'question', label: 'Question', type: 'text', full: true },
          { name: 'answer', label: 'Answer', type: 'textarea', rows: 3 },
        ],
      },
    ],
    defaults: { heading: 'Frequently asked questions', items: [{ question: 'Your first question?', answer: 'The answer.' }, { question: 'Another question?', answer: 'Another answer.' }] },
  },
  cta: {
    label: 'Call to action',
    icon: '↗',
    description: 'Closing banner with buttons (e.g. request a demo).',
    fields: [heading, body(2), { name: 'primaryCta', label: 'Primary button', type: 'link' }, { name: 'secondaryCta', label: 'Secondary button', type: 'link' }],
    defaults: { heading: 'Ready to see it in action?', primaryCta: { label: 'Request a demo', url: '/contact?type=demo' }, secondaryCta: { label: 'Contact sales', url: '/contact?type=sales' } },
  },
  leadForm: {
    label: 'Enquiry form',
    icon: '✉',
    description: 'A contact form; enquiries go to Leads.',
    fields: [
      heading,
      { name: 'enquiryType', label: 'Enquiry type', type: 'select', options: LEAD_TYPES },
      { name: 'product', label: 'Product (optional)', type: 'ref', source: 'products', empty: '— Any product —' },
    ],
    defaults: { heading: 'Get in touch', intro: 'Tell us what you need and we will reply within one business day.', enquiryType: 'general' },
  },
  spacer: {
    label: 'Spacer / divider',
    icon: '┄',
    description: 'Extra space or a line between sections.',
    fields: [
      { name: 'size', label: 'Size', type: 'select', options: [{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }] },
      { name: 'divider', label: 'Show a dividing line', type: 'toggle' },
    ],
    defaults: { size: 'medium', divider: false },
  },
  productGrid: {
    label: 'Products',
    icon: '▦',
    description: 'Featured, all, by category or hand-picked products.',
    fields: [
      heading,
      {
        name: 'source',
        label: 'Which products',
        type: 'select',
        options: [
          { value: 'featured', label: 'Featured products' },
          { value: 'all', label: 'All published products' },
          { value: 'category', label: 'Products in a category' },
          { value: 'manual', label: 'Hand-picked products' },
        ],
      },
      { name: 'category', label: 'Category', type: 'ref', source: 'categories', empty: '— Select a category —', showIf: (v) => v.source === 'category' },
      { name: 'products', label: 'Products', type: 'refs', source: 'products', itemName: 'product', showIf: (v) => v.source === 'manual' },
      { ...limit(6), showIf: (v) => v.source !== 'manual' },
      button('cta', 'Button below the grid'),
    ],
    defaults: { heading: 'Featured products', source: 'featured', limit: 6, products: [], cta: { label: 'View all products', url: '/products' } },
  },
  productMarquee: {
    label: 'Product marquee',
    icon: '⇆',
    description: 'A scrolling strip of product logos.',
    note: 'Shows the logos of published products automatically.',
    fields: [],
    defaults: { eyebrow: 'One ecosystem of products' },
  },
  categoryGrid: gridType('Categories', '◇', 'All product categories with counts.', 8),
  solutionGrid: gridType('Industry solutions', '◎', 'Published industry solutions.', 6),
  demoGrid: gridType('Demos', '▶', 'Latest published demos.', 3),
  integrationGrid: gridType('Integrations', '⇄', 'Published integrations.', 8),
  caseStudyGrid: gridType('Case studies', '▤', 'Verified case studies only.', 3, { note: 'Only verified, published case studies are shown.' }),
  resourceGrid: gridType('Latest resources', '✎', 'Newest articles and guides.', 3),
  testimonialGrid: gridType('Testimonials', '❝', 'Approved testimonials only.', 3, { note: 'Only approved testimonials are shown. The section is hidden when there are none.' }),
  ecosystem: {
    label: 'Ecosystem band',
    icon: '◉',
    description: 'Dark band showing categories and product count.',
    fields: [heading, body(3), button('cta')],
    defaults: { heading: 'One connected ecosystem', body: 'Every product shares the same data, design and support.', cta: { label: 'Explore products', url: '/products' } },
  },
  showcase: {
    label: 'Product showcase',
    icon: '★',
    description: 'A flagship product with its screenshot.',
    fields: [heading, { name: 'product', label: 'Product', type: 'ref', source: 'products', empty: '— Select a product —', full: true }],
    defaults: { heading: 'Spotlight' },
  },
  interactiveDemo: {
    label: 'Interactive demo',
    icon: '⌘',
    description: 'Embeds a guided walkthrough or sandbox from the Demos module.',
    fields: [heading, intro, { name: 'demo', label: 'Demo', type: 'ref', source: 'demos', empty: '— Select a demo —', full: true }],
    defaults: { heading: 'Try the interactive demo' },
  },
  integrations: {
    label: "This product's integrations",
    icon: '⇄',
    description: "Automatically lists the product's linked integrations.",
    note: 'Content comes from the integrations selected on the product.',
    productOnly: true,
    fields: [heading, intro],
    defaults: { heading: 'Integrations' },
  },
  pricing: {
    label: "This product's pricing",
    icon: '₹',
    description: 'Automatically shows published pricing plans for this product.',
    note: 'Plans are managed in Pricing. If no plans are published, a “Contact sales” prompt is shown.',
    productOnly: true,
    fields: [heading, intro],
    defaults: { heading: 'Pricing' },
  },
  testimonials: {
    label: "This product's testimonials",
    icon: '❝',
    description: 'Shows approved testimonials linked to this product.',
    note: 'Only approved, verified testimonials are displayed. The section is hidden when there are none.',
    productOnly: true,
    fields: [heading],
    defaults: { heading: 'What customers say' },
  },
  module: {
    label: 'Directory / app module',
    icon: '⚙',
    description: 'Product finder, demo center, pricing table, contact form…',
    note: 'Renders the full interactive directory without its own page header — use a Hero (Simple layout) above it as the header.',
    fields: [{ name: 'module', label: 'Module', type: 'select', options: MODULE_OPTIONS, full: true }],
    defaults: { module: 'productDirectory' },
  },
};

/** Add eyebrow / intro where a type lacks them, and the Appearance group. */
function withCommon(type, cfg) {
  if (type === 'spacer') return { ...cfg, fields: [...cfg.fields, ...APPEARANCE_FIELDS] };
  const names = cfg.fields.map((f) => f.name);
  const fields = [...cfg.fields];
  if (!names.includes('eyebrow')) fields.unshift(eyebrow);
  if (!names.includes('intro')) {
    const at = fields.findIndex((f) => f.name === 'heading');
    fields.splice(at >= 0 ? at + 1 : 1, 0, intro);
  }
  return { ...cfg, fields: [...fields, ...APPEARANCE_FIELDS] };
}

export const SECTION_TYPES = Object.fromEntries(Object.entries(BASE_TYPES).map(([k, v]) => [k, withCommon(k, v)]));

/** Starter data for a new section of `type`. */
export const starterData = (type) => structuredClone(SECTION_TYPES[type]?.defaults || {});

/** Keys whose value is an enum on the server: an empty string must be removed rather than sent. */
const ENUM_KEYS = new Set(['tone', 'align', 'spacing', 'variant', 'imagePosition', 'width', 'overlay', 'height', 'size', 'source', 'device', 'module', 'enquiryType']);

/** Remove empty enum values (from "Default" selects) so validation passes. */
export function cleanData(v, key) {
  if (Array.isArray(v)) return v.map((x) => cleanData(x));
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, x] of Object.entries(v)) {
      if (x === undefined || (x === '' && ENUM_KEYS.has(k))) continue;
      out[k] = cleanData(x, k);
    }
    if (key === 'style' && !Object.keys(out).length) return undefined;
    return out;
  }
  return v;
}
