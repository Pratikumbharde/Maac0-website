/** Field configs per section type — mirrors server `sectionDataSchemas` (+ `builderSchemas`). */
import { IconButton } from './ui';

const heading = { name: 'heading', label: 'Title', type: 'text', max: 200 };
const intro = { name: 'intro', label: 'Text under the title', type: 'textarea', rows: 2, max: 1000 };
const eyebrow = { name: 'eyebrow', label: 'Small label above the title', type: 'text', max: 120 };
const body = (rows = 3, max = 1000) => ({ name: 'body', label: 'Text', type: 'textarea', rows, max });
const titleDesc = [
  { name: 'title', label: 'Title', type: 'text' },
  { name: 'description', label: 'Text', type: 'textarea', rows: 2 },
];
const button = (name = 'cta', label = 'Button') => ({ name, label, type: 'link', hint: 'Leave the button text empty to hide the button.' });
const limit = (def = 6) => ({ name: 'limit', label: 'How many to show', type: 'number', hint: `A number from 1 to 48. If empty, ${def} are shown.` });

export const MODULE_OPTIONS = [
  { value: 'productDirectory', label: 'Product finder with search and filters' },
  { value: 'demoCenter', label: 'All demos, with filters' },
  { value: 'solutionList', label: 'List of industries' },
  { value: 'integrationDirectory', label: 'All integrations, with filters' },
  { value: 'pricingTable', label: 'Price plans for each product' },
  { value: 'resourceLibrary', label: 'All articles, with filters' },
  { value: 'caseStudyList', label: 'List of customer stories' },
  { value: 'contactForm', label: 'Contact form with a choice of topics' },
];

const LEAD_TYPES = [
  { value: 'general', label: 'General question' },
  { value: 'sales', label: 'Sales question' },
  { value: 'demo', label: 'Demo request' },
  { value: 'support', label: 'Help / support' },
  { value: 'partnership', label: 'Partnership' },
];

/* ---------- Appearance (data.style) shared by every section ---------- */

/** Row of choice buttons; the first one ("Default") clears the option. */
function Choice({ id, value, onChange, disabled, options, empty = 'Default' }) {
  const all = [{ value: undefined, label: empty }, ...options];
  return (
    <div aria-labelledby={id} role="group" className="flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-1">
      {all.map((o) => {
        const on = (value || undefined) === o.value;
        return (
          <button
            key={o.label}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={`min-h-[32px] flex-1 rounded-lg px-2.5 py-1 text-[13px] font-medium whitespace-nowrap transition ${on ? 'bg-[#202522] text-white dark:bg-lime dark:text-on-lime' : 'hover:bg-sage'} disabled:opacity-50`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
const choice = (name, label, options, hint, extra = {}) => ({
  name,
  label,
  hint,
  type: 'custom',
  full: true,
  ...extra,
  render: ({ value, onChange, disabled, id }) => <Choice id={id} value={value} onChange={onChange} disabled={disabled} options={options} />,
});

/** Picture size slider, 25–100 % in steps of 5. Unset = the normal size. */
function SizeSlider({ id, value, onChange, disabled }) {
  const n = Number(value);
  const set = Number.isFinite(n) && value !== '' && value != null;
  return (
    <div className="flex items-center gap-3">
      <input
        aria-labelledby={id}
        type="range"
        min={25}
        max={100}
        step={5}
        value={set ? n : 100}
        disabled={disabled}
        aria-valuetext={set ? `${n} percent` : 'Normal size'}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-2 min-w-0 flex-1 cursor-pointer accent-[#426851]"
      />
      <span className="w-[74px] shrink-0 text-right text-[13px] font-semibold tabular-nums">{set ? `${n} %` : 'Normal'}</span>
      <button type="button" className="btn btn-ghost btn-sm shrink-0" disabled={disabled || !set} onClick={() => onChange(undefined)}>
        Reset
      </button>
    </div>
  );
}

/** Section types whose main picture (or video) can be resized; `true` = all of them except the hero's "simple" layout. */
const MEDIA_TYPES = new Set(['hero', 'textImage', 'image', 'video', 'interactiveDemo', 'showcase']);
/** Types where "Picture corners" also makes sense (pictures in a grid). */
const CORNER_TYPES = new Set([...MEDIA_TYPES, 'gallery']);
/** Types that never show buttons. */
const NO_BUTTONS = new Set(['spacer', 'table', 'quote', 'logos', 'stats', 'specs', 'faq', 'benefits', 'workflow', 'featuresGrid', 'richText', 'gallery', 'video', 'image', 'testimonials', 'productMarquee']);
const notSimpleHero = (v) => v?.variant !== 'simple';

export const APPEARANCE_FIELDS = [
  { type: 'heading', label: 'Appearance', hint: 'How this section looks. “Default” keeps the normal look.' },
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
    label: 'Space above and below',
    type: 'select',
    empty: 'Default',
    options: [
      { value: 'compact', label: 'Less' },
      { value: 'normal', label: 'Normal' },
      { value: 'spacious', label: 'More' },
    ],
  },
  choice('style.contentWidth', 'Section width', [{ value: 'narrow', label: 'Narrow' }, { value: 'normal', label: 'Medium' }, { value: 'wide', label: 'Page width' }, { value: 'full', label: 'Edge to edge' }], 'Narrow is easy to read. Page width is how sections normally look. Edge to edge fills the whole screen.'),
  choice('style.textSize', 'Text size', [{ value: 'small', label: 'Small' }, { value: 'normal', label: 'Normal' }, { value: 'large', label: 'Large' }], 'Makes the headings and text in this section smaller or bigger.'),
  { ...choice('style.buttonSize', 'Button size', [{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }], 'Size of the buttons in this section.'), only: (t) => !NO_BUTTONS.has(t) },
  {
    name: 'style.imageSize',
    label: 'Picture size',
    type: 'custom',
    full: true,
    hint: 'How wide the main picture is in its space. Tip: in the preview, select the section and drag the round handle on the picture’s corner. On small phones pictures always use the full width.',
    render: ({ value, onChange, disabled, id }) => <SizeSlider id={id} value={value} onChange={onChange} disabled={disabled} />,
    only: (t) => MEDIA_TYPES.has(t),
    showIf: notSimpleHero,
  },
  { ...choice('style.imageCorners', 'Picture corners', [{ value: 'square', label: 'Square' }, { value: 'rounded', label: 'Rounded' }, { value: 'round', label: 'Very round' }], 'Shape of the picture corners.'), only: (t) => CORNER_TYPES.has(t), showIf: notSimpleHero },
  { name: 'style.anchor', label: 'Link name for this section', type: 'text', placeholder: 'e.g. pricing', hint: 'Lets a link or menu item jump straight to this section, e.g. a link to “#pricing”. Use lowercase letters, numbers and hyphens only.' },
];

/** The Appearance fields that apply to a section type (fields with `only` are filtered; `only` itself is dropped). */
export const appearanceFor = (type) =>
  APPEARANCE_FIELDS.filter((f) => !f.only || f.only(type)).map(({ only, ...f }) => f); // eslint-disable-line no-unused-vars

/* ---------- Table grid editor (columns + rows) ---------- */
export function TableGrid({ value, onChange, disabled }) {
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
                    <input className="input font-semibold" aria-label={`Column ${j + 1} title`} placeholder={`Column ${j + 1}`} value={c} disabled={disabled} onChange={(e) => set({ columns: pad(columns).map((x, k) => (k === j ? e.target.value : x)) })} />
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
  fields: [heading, limit(def), button('cta', 'Button under the list')],
  defaults: { heading: label, limit: def },
  ...extra,
});

const BASE_TYPES = {
  hero: {
    label: 'Top banner',
    icon: '◎',
    description: 'The big opening of a page: title, short text, picture and buttons.',
    fields: [
      {
        name: 'variant',
        label: 'Style',
        type: 'select',
        options: [
          { value: 'standard', label: 'Standard — text with a picture' },
          { value: 'home', label: 'Home page — large title, picture inside a screen frame' },
          { value: 'simple', label: 'Simple — title and text only, no picture' },
        ],
      },
      eyebrow,
      heading,
      { name: 'highlight', label: 'Highlighted second title line', type: 'text', max: 200, showIf: (v) => v.variant === 'home' },
      { name: 'subheading', label: 'Text under the title', type: 'textarea', rows: 3 },
      // The top banner uses "subheading" for this text; this hidden entry stops a second "Text under the title" box from being added.
      { name: 'intro', type: 'text', showIf: () => false },
      { name: 'image', label: 'Picture', type: 'image', hint: 'Use a real screenshot of the product.', showIf: (v) => v.variant !== 'simple' },
      { name: 'imageAlt', label: 'Picture description (for blind visitors and Google)', type: 'text', full: true, showIf: (v) => v.variant !== 'simple' },
      { name: 'primaryCta', label: 'Main button', type: 'link', hint: 'Button text and where it leads. Leave empty to hide it.' },
      { name: 'secondaryCta', label: 'Second button', type: 'link', hint: 'Optional.' },
    ],
    defaults: { variant: 'standard', heading: 'Your title here', subheading: 'One or two sentences that explain the value.', primaryCta: { label: 'Request a demo', url: '/contact?type=demo' } },
  },
  richText: {
    label: 'Text',
    icon: '¶',
    description: 'Paragraphs with titles, bold text, lists and links.',
    fields: [heading, { name: 'body', label: 'Text', type: 'markdown', rows: 10, hint: 'Write **like this** for bold and *like this* for italic. Start a line with - for a bullet list or 1. for a numbered list. Use Preview to check.' }],
    defaults: { heading: 'Overview', body: 'Write your text here. **Bold**, *italic*, [links](/contact) and lists are supported.' },
  },
  textImage: {
    label: 'Text with picture',
    icon: '▧',
    description: 'Text and a short list next to a picture.',
    fields: [
      eyebrow,
      heading,
      { name: 'body', label: 'Text', type: 'textarea', rows: 4 },
      { name: 'bullets', label: 'Bullet points', type: 'stringList', itemName: 'point', hint: 'Drag ⠿ or use the arrows to change the order.' },
      { name: 'image', label: 'Picture', type: 'image' },
      { name: 'imageAlt', label: 'Picture description (for blind visitors and Google)', type: 'text' },
      { name: 'imagePosition', label: 'Picture on the', type: 'select', options: [{ value: 'right', label: 'Right' }, { value: 'left', label: 'Left' }] },
      { name: 'cta', label: 'Button', type: 'link' },
    ],
    defaults: { heading: 'A title for this point', body: 'Explain the idea in a few sentences.', imagePosition: 'right', bullets: ['First benefit', 'Second benefit'] },
  },
  image: {
    label: 'Picture',
    icon: '▨',
    description: 'One picture, with a caption if you like.',
    fields: [
      heading,
      { name: 'image', label: 'Picture', type: 'image' },
      { name: 'alt', label: 'Picture description (for blind visitors and Google)', type: 'text', full: true },
      { name: 'caption', label: 'Caption under the picture', type: 'text', full: true },
      { name: 'width', label: 'Width', type: 'select', options: [{ value: 'contained', label: 'Normal' }, { value: 'wide', label: 'Wide' }, { value: 'full', label: 'Edge to edge' }] },
      { name: 'link', label: 'Link when clicked (optional)', type: 'url' },
    ],
    defaults: { image: '', alt: '', caption: '', width: 'contained' },
  },
  banner: {
    label: 'Picture banner',
    icon: '▬',
    description: 'A wide background picture with text and buttons on top.',
    fields: [
      eyebrow,
      heading,
      body(3),
      { name: 'image', label: 'Background picture', type: 'image' },
      { name: 'imageAlt', label: 'Picture description (for blind visitors and Google)', type: 'text', full: true },
      { name: 'overlay', label: 'Shade over the picture', hint: 'Makes the text easier to read.', type: 'select', options: [{ value: 'dark', label: 'Dark shade (white text)' }, { value: 'light', label: 'Light shade (dark text)' }, { value: 'none', label: 'No shade' }] },
      { name: 'height', label: 'Height', type: 'select', options: [{ value: 'medium', label: 'Medium' }, { value: 'tall', label: 'Tall' }, { value: 'full', label: 'Whole screen' }] },
      { name: 'primaryCta', label: 'Main button', type: 'link' },
      { name: 'secondaryCta', label: 'Second button', type: 'link', hint: 'Optional.' },
    ],
    defaults: { heading: 'A bold statement', body: 'A short supporting line.', overlay: 'dark', height: 'medium', primaryCta: { label: 'Get started', url: '/contact' } },
  },
  gallery: {
    label: 'Picture gallery',
    icon: '▣',
    description: 'Several pictures that open larger when clicked.',
    fields: [
      heading,
      intro,
      {
        name: 'items',
        label: 'Pictures',
        type: 'list',
        itemName: 'picture',
        hint: 'Drag ⠿ or use the arrows to change the order.',
        maxItems: 60,
        itemLabel: (it) => it.caption || it.alt,
        defaultItem: { image: '', alt: '', caption: '', device: 'desktop' },
        itemFields: [
          { name: 'image', label: 'Picture', type: 'image' },
          { name: 'alt', label: 'Picture description (for blind visitors and Google)', type: 'text' },
          { name: 'caption', label: 'Caption under the picture', type: 'text' },
          { name: 'device', label: 'Screenshot from a', type: 'select', options: [{ value: 'desktop', label: 'Computer' }, { value: 'mobile', label: 'Phone' }] },
        ],
      },
    ],
    defaults: { heading: 'Screenshots', items: [] },
  },
  cards: {
    label: 'Cards',
    icon: '▤',
    description: 'Boxes with a picture or icon, a title, text and a link.',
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
          { name: 'icon', label: 'Icon (a symbol or emoji, optional)', type: 'text', max: 16 },
          { name: 'description', label: 'Text', type: 'textarea', rows: 2 },
          { name: 'image', label: 'Picture (optional)', type: 'image' },
          { name: 'imageAlt', label: 'Picture description (for blind visitors and Google)', type: 'text', full: true },
          { name: 'link', label: 'Button', hint: 'Leave the button text empty to hide it.', type: 'link' },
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
    label: 'Logo row',
    icon: '◌',
    description: 'A row of logos, for example partners or awards.',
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
          { name: 'image', label: 'Logo', type: 'image' },
          { name: 'alt', label: 'Company name', hint: 'Read out to blind visitors and used by Google.', type: 'text' },
          { name: 'url', label: 'Link when clicked (optional)', type: 'url' },
        ],
      },
    ],
    defaults: { heading: 'Trusted by', items: [] },
  },
  video: {
    label: 'Video',
    icon: '▶',
    description: 'A YouTube, Vimeo or Loom video, or your own video file.',
    fields: [
      heading,
      intro,
      { name: 'videoUrl', label: 'Video link', type: 'url', hint: 'Paste a YouTube, Vimeo or Loom link, or a link to an .mp4 file.' },
      { name: 'poster', label: 'Picture shown before the video plays', type: 'image' },
      { name: 'caption', label: 'Caption under the video', type: 'text', full: true },
      { name: 'transcript', label: 'Written version of the video (recommended)', hint: 'Helps people who cannot play sound, and helps Google.', type: 'textarea', rows: 5 },
    ],
    defaults: { heading: 'See it in action' },
  },
  featuresGrid: {
    label: 'Feature cards',
    icon: '▦',
    description: 'What the product can do, as cards with icons.',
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
        itemFields: [{ name: 'icon', label: 'Icon (a symbol or emoji)', type: 'text', max: 16 }, ...titleDesc],
      },
    ],
    defaults: { heading: 'Key features', items: [1, 2, 3].map((n) => ({ icon: '◇', title: `Feature ${n}`, description: 'What it does and why it matters.' })) },
  },
  benefits: {
    label: 'Benefits',
    icon: '✓',
    description: 'What customers gain, as a numbered list.',
    fields: [heading, intro, { name: 'items', label: 'Benefits', type: 'list', itemName: 'benefit', itemLabel: (it) => it.title, defaultItem: { title: '', description: '' }, itemFields: titleDesc }],
    defaults: { heading: 'Benefits', items: [1, 2, 3].map((n) => ({ title: `Benefit ${n}`, description: 'Describe the outcome.' })) },
  },
  workflow: {
    label: 'Steps',
    icon: '→',
    description: 'Explain how it works in numbered steps.',
    fields: [heading, intro, { name: 'steps', label: 'Steps', type: 'list', itemName: 'step', maxItems: 20, itemLabel: (it, i) => `${i + 1}. ${it.title || ''}`, defaultItem: { title: '', description: '' }, itemFields: titleDesc }],
    defaults: { heading: 'How it works', steps: [1, 2, 3].map((n) => ({ title: `Step ${n}`, description: 'What happens in this step.' })) },
  },
  stats: {
    label: 'Numbers',
    icon: '#',
    description: 'Big numbers with a short label. Only use real numbers.',
    fields: [
      heading,
      {
        name: 'items',
        label: 'Numbers',
        type: 'list',
        itemName: 'number',
        maxItems: 8,
        hint: 'Only show real numbers, and say where each one comes from.',
        itemLabel: (it) => [it.value, it.label].filter(Boolean).join(' · '),
        defaultItem: { value: '', label: '', source: '' },
        itemFields: [
          { name: 'value', label: 'Number', type: 'text', placeholder: 'e.g. 12' },
          { name: 'label', label: 'What it means', type: 'text', placeholder: 'e.g. Years in business' },
          { name: 'source', label: 'Where the number comes from', type: 'text', full: true },
        ],
      },
    ],
    defaults: { items: [] },
  },
  table: {
    label: 'Table',
    icon: '⊞',
    description: 'Information in rows and columns.',
    fields: [heading, { type: 'custom', label: 'Table', full: true, render: (p) => <TableGrid {...p} /> }],
    defaults: { heading: 'Comparison', columns: ['Column 1', 'Column 2'], rows: [['', ''], ['', '']] },
  },
  specs: {
    label: 'Details list',
    icon: '≡',
    description: 'Technical or security details as name and value pairs.',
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
          { name: 'label', label: 'Name', type: 'text', placeholder: 'e.g. Data storage' },
          { name: 'value', label: 'Details', type: 'textarea', rows: 2 },
        ],
      },
    ],
    defaults: { heading: 'Technical specifications', items: [] },
  },
  quote: {
    label: 'Quote',
    icon: '❞',
    description: 'One highlighted quote with the name of the person.',
    fields: [
      { name: 'quote', label: 'Quote', type: 'textarea', rows: 3, max: 1500 },
      { name: 'author', label: 'Name of the person', type: 'text' },
      { name: 'role', label: 'Job title and company', type: 'text' },
      { name: 'image', label: 'Photo (with permission)', type: 'image' },
    ],
    defaults: { quote: 'A short, genuine quotation.', author: 'Name', role: 'Role, Company' },
  },
  faq: {
    label: 'Questions & answers',
    icon: '?',
    description: 'Questions that open to show the answer when clicked.',
    fields: [
      heading,
      {
        name: 'items',
        label: 'Questions',
        type: 'list',
        itemName: 'question',
        hint: 'Google can show these questions in search results too.',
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
    label: 'Call to action banner',
    icon: '↗',
    description: 'A closing banner that asks visitors to act, e.g. book a demo.',
    fields: [heading, body(2), { name: 'primaryCta', label: 'Main button', type: 'link' }, { name: 'secondaryCta', label: 'Second button', type: 'link', hint: 'Optional.' }],
    defaults: { heading: 'Ready to see it in action?', primaryCta: { label: 'Request a demo', url: '/contact?type=demo' }, secondaryCta: { label: 'Contact sales', url: '/contact?type=sales' } },
  },
  leadForm: {
    label: 'Contact form',
    icon: '✉',
    description: 'A form visitors fill in. Messages arrive under Leads.',
    fields: [
      heading,
      { name: 'enquiryType', label: 'Topic chosen at the start', type: 'select', options: LEAD_TYPES },
      { name: 'product', label: 'About which product (optional)', type: 'ref', source: 'products', empty: '— Any product —' },
    ],
    defaults: { heading: 'Get in touch', intro: 'Tell us what you need and we will reply within one business day.', enquiryType: 'general' },
  },
  spacer: {
    label: 'Space or line',
    icon: '┄',
    description: 'Extra space or a thin line between sections.',
    fields: [
      { name: 'size', label: 'How much space', type: 'select', options: [{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }] },
      { name: 'divider', label: 'Show a dividing line', type: 'toggle' },
    ],
    defaults: { size: 'medium', divider: false },
  },
  productGrid: {
    label: 'Product list',
    icon: '▦',
    description: 'Home page products, all products, one category or products you pick.',
    fields: [
      heading,
      {
        name: 'source',
        label: 'Which products',
        type: 'select',
        options: [
          { value: 'featured', label: 'Products marked “Show on the home page”' },
          { value: 'all', label: 'All live products' },
          { value: 'category', label: 'Products in one category' },
          { value: 'manual', label: 'Products I choose' },
        ],
      },
      { name: 'category', label: 'Category', type: 'ref', source: 'categories', empty: '— Select a category —', showIf: (v) => v.source === 'category' },
      { name: 'products', label: 'Products', type: 'refs', source: 'products', itemName: 'product', showIf: (v) => v.source === 'manual' },
      { ...limit(6), showIf: (v) => v.source !== 'manual' },
      button('cta', 'Button under the list'),
    ],
    defaults: { heading: 'Featured products', source: 'featured', limit: 6, products: [], cta: { label: 'View all products', url: '/products' } },
  },
  productMarquee: {
    label: 'Moving logo strip',
    icon: '⇆',
    description: 'The logos of your products, scrolling across the page.',
    note: 'Shows the logos of all live products automatically.',
    fields: [],
    defaults: { eyebrow: 'One ecosystem of products' },
  },
  categoryGrid: gridType('Category list', '◇', 'All product categories and how many products each has.', 8),
  solutionGrid: gridType('Industry list', '◎', 'Your live industry pages.', 6),
  demoGrid: gridType('Demo list', '▶', 'Your newest live demos.', 3),
  integrationGrid: gridType('Integration list', '⇄', 'The tools your products connect to.', 8),
  caseStudyGrid: gridType('Customer stories', '▤', 'Customer stories that were checked with the customer.', 3, { note: 'Only live stories that were checked with the customer are shown.' }),
  resourceGrid: gridType('Latest articles', '✎', 'Your newest articles and guides.', 3),
  testimonialGrid: gridType('Customer quotes', '❝', 'Approved customer quotes only.', 3, { note: 'Only approved quotes are shown. If there are none, this section is hidden.' }),
  ecosystem: {
    label: 'Overview band',
    icon: '◉',
    description: 'A dark band showing your categories and how many products you have.',
    fields: [heading, body(3), button('cta')],
    defaults: { heading: 'One connected ecosystem', body: 'Every product shares the same data, design and support.', cta: { label: 'Explore products', url: '/products' } },
  },
  showcase: {
    label: 'Product spotlight',
    icon: '★',
    description: 'One product you choose, with its screenshot.',
    fields: [heading, { name: 'product', label: 'Product', type: 'ref', source: 'products', empty: '— Select a product —', full: true }],
    defaults: { heading: 'Spotlight' },
  },
  interactiveDemo: {
    label: 'Demo tour',
    icon: '⌘',
    description: 'A step-by-step demo tour from your Demos.',
    fields: [heading, intro, { name: 'demo', label: 'Demo', type: 'ref', source: 'demos', empty: '— Select a demo —', full: true }],
    defaults: { heading: 'Try the interactive demo' },
  },
  integrations: {
    label: "This product's integrations",
    icon: '⇄',
    description: 'Product pages only: the tools this product connects to.',
    note: 'Fills itself from the integrations chosen on the product’s Details tab.',
    productOnly: true,
    fields: [heading, intro],
    defaults: { heading: 'Integrations' },
  },
  pricing: {
    label: "This product's prices",
    icon: '₹',
    description: 'Product pages only: its price plans.',
    note: 'Fills itself from Pricing plans. If this product has no live plans, a “Contact sales” message is shown instead.',
    productOnly: true,
    fields: [heading, intro],
    defaults: { heading: 'Pricing' },
  },
  testimonials: {
    label: "This product's customer quotes",
    icon: '❝',
    description: 'Product pages only: its approved quotes.',
    note: 'Only approved quotes for this product are shown. If there are none, this section is hidden.',
    productOnly: true,
    fields: [heading],
    defaults: { heading: 'What customers say' },
  },
  module: {
    label: 'Ready-made list or form',
    icon: '⚙',
    description: 'Product finder, demo list, price table, contact form and more.',
    note: 'This shows the full list or form without a page title. Add a “Top banner” section with the Simple style above it to give the page a title.',
    fields: [{ name: 'module', label: 'What to show', type: 'select', options: MODULE_OPTIONS, full: true }],
    defaults: { module: 'productDirectory' },
  },
};

/** Add eyebrow / intro where a type lacks them, and the Appearance group. */
function withCommon(type, cfg) {
  if (type === 'spacer') return { ...cfg, fields: [...cfg.fields, ...appearanceFor(type)] };
  const names = cfg.fields.map((f) => f.name);
  const fields = [...cfg.fields];
  if (!names.includes('eyebrow')) fields.unshift(eyebrow);
  if (!names.includes('intro')) {
    const at = fields.findIndex((f) => f.name === 'heading');
    fields.splice(at >= 0 ? at + 1 : 1, 0, intro);
  }
  return { ...cfg, fields: [...fields, ...appearanceFor(type)] };
}

export const SECTION_TYPES = Object.fromEntries(Object.entries(BASE_TYPES).map(([k, v]) => [k, withCommon(k, v)]));

/** Starter data for a new section of `type`. */
export const starterData = (type) => structuredClone(SECTION_TYPES[type]?.defaults || {});

/** Keys whose value is an enum on the server: an empty string must be removed rather than sent. */
const ENUM_KEYS = new Set(['tone', 'align', 'spacing', 'buttonSize', 'imageCorners', 'textSize', 'contentWidth', 'imageSize', 'variant', 'imagePosition', 'width', 'overlay', 'height', 'size', 'source', 'device', 'module', 'enquiryType']);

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
