import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '@/lib/api';
import { MATURITY_OPTIONS } from '../lib';
import { useAuth, useConfirm, useToast } from '../providers';
import { TableGrid } from '../sectionFields';

export const PRODUCT_OWNER = 'product_owner';
export const isProductOwner = (user) => user?.role?.key === PRODUCT_OWNER;
export const PORTAL_HOME = '/admin/my-products';

/**
 * Status of a product team's form → badge colours (StatusBadge keys) and plain words. The server sends its own words
 * (`submission.label`), e.g. "Update waiting for review" for a product that was approved before: use badgeFor().
 */
export const SUBMISSION_BADGE = {
  not_started: { status: 'archived', label: 'Not started' },
  draft: { status: 'draft', label: 'Draft saved' },
  submitted: { status: 'contacted', label: 'Waiting for review' },
  changes_requested: { status: 'lost', label: 'Changes requested' },
  approved: { status: 'published', label: 'Approved' },
};
export const badgeFor = (submission) => {
  const b = SUBMISSION_BADGE[submission?.status] || SUBMISSION_BADGE.not_started;
  return { status: b.status, label: submission?.label || b.label };
};

const emptyLink = () => ({ label: '', url: '' });
export const emptyForm = () => ({
  name: '', tagline: '', description: '', websiteUrl: '', demoUrl: '', logo: '', coverImage: '',
  screenshots: [], features: [], steps: [], faq: [],
  banner: { heading: '', body: '' }, cta: { primary: emptyLink(), secondary: emptyLink() }, tags: [], maturity: '',
  problem: { heading: '', problem: '', solution: '', image: '', imageAlt: '' },
  audiences: [], benefits: [], differentiators: [], comparison: { heading: '', intro: '', columns: [], rows: [] },
  deepDives: [], stats: [], integrations: [], specs: [], pricing: [], testimonials: [], video: { url: '', caption: '' },
});

/**
 * The product team's form, in big sections. Same shape as the product manifest (docs/PRODUCT-MANIFEST.md).
 * Each section: title, help (one or two plain sentences), example, fields (admin FormFields definitions).
 */
export const FORM_SECTIONS = [
  {
    key: 'basics',
    title: '1. The basics',
    help: 'The name of your product and what it does, in plain words. Write for a customer who has never heard of it.',
    example: 'Name: TaskPilot · Short description: “Plan, assign and track your team’s work in one place.”',
    fields: [
      { name: 'name', label: 'Product name', type: 'text', max: 120 },
      { name: 'maturity', label: 'Can customers use it yet?', type: 'select', empty: '— Choose —', options: MATURITY_OPTIONS, hint: 'Only choose “Live” when customers can really use it today.' },
      { name: 'tagline', label: 'Short description (one sentence)', type: 'textarea', rows: 2, max: 300, full: true, hint: 'Shown on product cards and at the top of your page. About 10 to 20 words.' },
      { name: 'description', label: 'Full description', type: 'markdown', rows: 7, hint: 'A few short paragraphs: who it is for, the problem it solves, and why it is better. Start a line with - for a bullet list.' },
      { name: 'tags', label: 'Keywords', type: 'tags', placeholder: 'For example: tasks, projects, teams', hint: 'Words people might search for. Press Enter after each one.' },
    ],
  },
  {
    key: 'pictures',
    title: '2. Pictures',
    help: 'A logo and real screenshots of your product. Use “Choose from library” → “Upload a new one” to add pictures from your computer.',
    example: 'Logo: a square picture of your logo. Main picture: the main screen of your product. Screenshots: 3 to 6 pictures, each with a short caption such as “The board view”.',
    fields: [
      { name: 'logo', label: 'Logo', type: 'image', hint: 'A square picture works best, at least 256 × 256 pixels.' },
      { name: 'coverImage', label: 'Main picture', type: 'image', hint: 'A real screenshot of your product. Wide pictures work best (for example 1600 × 1000).' },
      {
        name: 'screenshots', label: 'More screenshots', type: 'list', itemName: 'screenshot', maxItems: 30,
        hint: 'Shown as a picture gallery on your page. Drag ⠿ to change the order.',
        itemLabel: (x) => x.caption || (x.image ? 'Screenshot' : ''),
        defaultItem: { image: '', caption: '' },
        itemFields: [
          { name: 'image', label: 'Picture', type: 'image' },
          { name: 'caption', label: 'Caption', type: 'text', max: 300, full: true, placeholder: 'For example: The board view' },
        ],
      },
    ],
  },
  {
    key: 'problem',
    title: '3. The problem and how you solve it',
    optional: true,
    help: 'What is hard for your customers today, and how your product makes it easier. Write it from the customer’s side.',
    example: 'Problem: “Small teams lose track of work in chats and spreadsheets.” · How we solve it: “TaskPilot puts every task, owner and due date on one board that everyone can see.”',
    fields: [
      { name: 'problem.heading', label: 'Heading (optional)', type: 'text', max: 200, full: true, placeholder: 'For example: Work gets lost in chats' },
      { name: 'problem.problem', label: 'The problem', type: 'textarea', rows: 3, max: 1000, full: true, hint: 'One short paragraph.' },
      { name: 'problem.solution', label: 'How your product solves it', type: 'markdown', rows: 4, hint: 'One or two short paragraphs. Start a line with - for a bullet list.' },
      { name: 'problem.image', label: 'Picture (optional)', type: 'image', hint: 'A real screenshot that shows the solution.' },
      { name: 'problem.imageAlt', label: 'What the picture shows', type: 'text', max: 300, full: true, showIf: (v) => !!v.problem?.image },
    ],
  },
  {
    key: 'audiences',
    title: '4. Who it’s for',
    optional: true,
    help: 'The kinds of customers or teams that get the most out of your product, one card each. 3 to 6 is a good number.',
    example: 'Icon: 🏢 · Title: “Agencies” · Text: “Plan client work and share progress without extra meetings.”',
    fields: [
      {
        name: 'audiences', label: 'Who it’s for', type: 'list', itemName: 'group', maxItems: 12,
        itemLabel: (x) => x.title,
        defaultItem: { icon: '', title: '', description: '' },
        itemFields: [
          { name: 'title', label: 'Who', type: 'text', max: 160, placeholder: 'For example: Agencies' },
          { name: 'icon', label: 'Icon (optional)', type: 'text', max: 16, placeholder: 'One emoji, e.g. 🏢' },
          { name: 'description', label: 'How it helps them', type: 'textarea', rows: 2, max: 1000, full: true },
        ],
      },
    ],
  },
  {
    key: 'features',
    title: '5. What it can do',
    help: 'The main features, one card each. Start with the most useful one. 6 to 9 features is a good number.',
    example: 'Icon: ✓ · Title: “Boards” · Text: “Drag tasks between columns to see progress at a glance.”',
    fields: [
      {
        name: 'features', label: 'Features', type: 'list', itemName: 'feature', maxItems: 40,
        itemLabel: (x) => x.title,
        defaultItem: { icon: '', title: '', description: '' },
        itemFields: [
          { name: 'title', label: 'Title', type: 'text', max: 160, placeholder: 'For example: Boards' },
          { name: 'icon', label: 'Icon (optional)', type: 'text', max: 16, placeholder: 'One symbol or emoji, e.g. ✓', hint: 'Leave empty if you are not sure.' },
          { name: 'description', label: 'What it does', type: 'textarea', rows: 2, max: 1000, full: true },
        ],
      },
    ],
  },
  {
    key: 'deepDives',
    title: '6. A closer look at the main features',
    optional: true,
    help: 'A few of your best features, each with a heading, a short paragraph, up to 5 short points and a picture. They are shown one after another, with the pictures on alternating sides. 3 to 5 is a good number.',
    example: 'Heading: “Boards that show progress at a glance” · Text: “Drag tasks between columns…” · Points: “Custom columns”, “Colour labels”.',
    fields: [
      {
        name: 'deepDives', label: 'Closer looks', type: 'list', itemName: 'closer look', maxItems: 6,
        itemLabel: (x) => x.heading,
        defaultItem: () => ({ heading: '', body: '', bullets: [], image: '', imageAlt: '' }),
        itemFields: [
          { name: 'heading', label: 'Heading', type: 'text', max: 200, full: true },
          { name: 'body', label: 'Text', type: 'markdown', rows: 3, hint: 'One short paragraph.' },
          { name: 'bullets', label: 'Short points (up to 5)', type: 'stringList', itemName: 'point' },
          { name: 'image', label: 'Picture (optional)', type: 'image' },
          { name: 'imageAlt', label: 'What the picture shows', type: 'text', max: 300, full: true, showIf: (v) => !!v.image },
        ],
      },
    ],
  },
  {
    key: 'benefits',
    title: '7. Results for your customers',
    optional: true,
    help: 'What customers get out of it: outcomes, not features. For example “less time on admin”, not “automatic reminders”.',
    example: 'Title: “Fewer missed deadlines” · Text: “Everyone sees what is due this week.”',
    fields: [
      {
        name: 'benefits', label: 'Results', type: 'list', itemName: 'result', maxItems: 12,
        itemLabel: (x) => x.title,
        defaultItem: { title: '', description: '' },
        itemFields: [
          { name: 'title', label: 'Result', type: 'text', max: 160, full: true },
          { name: 'description', label: 'More detail (optional)', type: 'textarea', rows: 2, max: 1000, full: true },
        ],
      },
    ],
  },
  {
    key: 'differentiators',
    title: '8. What makes it different',
    optional: true,
    help: '3 to 6 reasons to choose your product. Shown under the heading “Why <your product>”. Only write what is true today.',
    example: 'Title: “Ready in five minutes” · Text: “No setup project: invite your team and start.”',
    fields: [
      {
        name: 'differentiators', label: 'Reasons', type: 'list', itemName: 'reason', maxItems: 6,
        itemLabel: (x) => x.title,
        defaultItem: { icon: '', title: '', description: '' },
        itemFields: [
          { name: 'title', label: 'Reason', type: 'text', max: 160 },
          { name: 'icon', label: 'Icon (optional)', type: 'text', max: 16, placeholder: 'One emoji, e.g. ⚡' },
          { name: 'description', label: 'More detail', type: 'textarea', rows: 2, max: 1000, full: true },
        ],
      },
    ],
  },
  {
    key: 'comparison',
    title: '9. Comparison table',
    optional: true,
    help: 'Compare your product with the old way of doing things (spreadsheets, email, paper) or with a general alternative. Put what you compare in the first column, and Yes, No or a few words in the others. Never name another company with a claim you cannot prove.',
    example: 'Columns: (empty) · “Spreadsheets” · “TaskPilot”. Row: “Reminders before due dates” · “No” · “Yes”.',
    fields: [
      { name: 'comparison.heading', label: 'Heading (optional)', type: 'text', max: 200, full: true, placeholder: 'For example: TaskPilot and the old way' },
      { name: 'comparison.intro', label: 'Short introduction (optional)', type: 'textarea', rows: 2, max: 1000, full: true },
      { name: 'comparison', label: 'Table', type: 'custom', full: true, hint: 'Up to 6 columns. Leave the first column heading empty.', render: (p) => <TableGrid value={p.value} onChange={p.onChange} disabled={p.disabled} /> },
    ],
  },
  {
    key: 'steps',
    title: '10. How it works',
    help: 'The steps a new customer takes, in order. Keep each step short.',
    example: '1. “Create a board” · 2. “Invite your team” · 3. “Track progress”.',
    fields: [
      {
        name: 'steps', label: 'Steps', type: 'list', itemName: 'step', maxItems: 20,
        itemLabel: (x, i) => (x.title ? `${i + 1}. ${x.title}` : ''),
        defaultItem: { title: '', description: '' },
        itemFields: [
          { name: 'title', label: 'Step', type: 'text', max: 160, full: true, placeholder: 'For example: Create a board' },
          { name: 'description', label: 'More detail (optional)', type: 'textarea', rows: 2, max: 1000, full: true },
        ],
      },
    ],
  },
  {
    key: 'stats',
    title: '11. Numbers',
    optional: true,
    help: 'Only real numbers that anyone could check, with where they come from. Leave this empty if you are not sure.',
    example: 'Number: “1,200” · What it means: “Teams using TaskPilot” · Source: “Our sign-ups, June 2026”.',
    fields: [
      {
        name: 'stats', label: 'Numbers', type: 'list', itemName: 'number', maxItems: 8,
        itemLabel: (x) => [x.value, x.label].filter(Boolean).join(' '),
        defaultItem: { value: '', label: '', source: '' },
        itemFields: [
          { name: 'value', label: 'Number', type: 'text', max: 30 },
          { name: 'label', label: 'What it means', type: 'text', max: 120 },
          { name: 'source', label: 'Where the number comes from', type: 'text', max: 200, full: true },
        ],
      },
    ],
  },
  {
    key: 'integrations',
    title: '12. Works with',
    optional: true,
    help: 'Tools and services your product connects to. If every tool has a logo, they are shown as a row of logos; otherwise as small cards with names.',
    example: 'Name: “Google Calendar” · Text: “Due dates show up in your calendar.” · Logo: the Google Calendar logo.',
    fields: [
      {
        name: 'integrations', label: 'Tools and services', type: 'list', itemName: 'tool', maxItems: 40,
        itemLabel: (x) => x.name,
        defaultItem: { name: '', description: '', logo: '', url: '' },
        itemFields: [
          { name: 'name', label: 'Name', type: 'text', max: 120 },
          { name: 'url', label: 'Link (optional)', type: 'url', placeholder: 'https://…' },
          { name: 'description', label: 'What it does with your product (optional)', type: 'textarea', rows: 2, max: 500, full: true },
          { name: 'logo', label: 'Logo (optional)', type: 'image' },
        ],
      },
    ],
  },
  {
    key: 'specs',
    title: '13. Technical details & security',
    optional: true,
    help: 'Facts that technical buyers and IT teams look for: where data is kept, how people sign in, which browsers or devices work, how data is protected.',
    example: 'Detail: “Sign-in” · Value: “Email and password; sessions end after 7 days.”',
    fields: [
      {
        name: 'specs', label: 'Details', type: 'list', itemName: 'detail', maxItems: 60,
        itemLabel: (x) => x.label,
        defaultItem: { label: '', value: '' },
        itemFields: [
          { name: 'label', label: 'Detail', type: 'text', max: 120 },
          { name: 'value', label: 'Value', type: 'textarea', rows: 2, max: 1000, full: true },
        ],
      },
    ],
  },
  {
    key: 'pricing',
    title: '14. Pricing',
    optional: true,
    help: 'Only real prices that customers pay today. Leave this empty if prices are not decided: the page then asks people to contact sales. Plans our website team added stay as they are.',
    example: 'Plan: “Starter” · Price: “₹999” · Per: “month” · Includes: “Up to 10 people”, “Email support”.',
    fields: [
      {
        name: 'pricing', label: 'Plans', type: 'list', itemName: 'plan', maxItems: 6,
        itemLabel: (x) => [x.name, x.price].filter(Boolean).join(' · '),
        defaultItem: () => ({ name: '', price: '', period: '', description: '', features: [], highlighted: false }),
        itemFields: [
          { name: 'name', label: 'Plan name', type: 'text', max: 80 },
          { name: 'price', label: 'Price', type: 'text', max: 40, placeholder: 'For example: ₹999 or Free' },
          { name: 'period', label: 'Per (optional)', type: 'text', max: 40, placeholder: 'For example: month' },
          { name: 'highlighted', label: 'Show as the recommended plan', type: 'toggle' },
          { name: 'description', label: 'Short description (optional)', type: 'textarea', rows: 2, max: 1000, full: true },
          { name: 'features', label: 'What is included', type: 'stringList', itemName: 'line' },
        ],
      },
    ],
  },
  {
    key: 'testimonials',
    title: '15. Customer quotes',
    optional: true,
    help: 'Only real quotes from real customers who agreed that you can share them. Never write a quote yourself.',
    example: 'Quote: “We stopped missing deadlines in the first week.” · Name: “Meera Shah” · Role: “Operations lead” · Company: “Shah & Co”.',
    fields: [
      {
        name: 'testimonials', label: 'Quotes', type: 'list', itemName: 'quote', maxItems: 12,
        itemLabel: (x) => x.author,
        defaultItem: { quote: '', author: '', role: '', company: '' },
        itemFields: [
          { name: 'quote', label: 'What they said', type: 'textarea', rows: 3, max: 2000, full: true },
          { name: 'author', label: 'Name', type: 'text', max: 120 },
          { name: 'role', label: 'Role (optional)', type: 'text', max: 120 },
          { name: 'company', label: 'Company (optional)', type: 'text', max: 120 },
        ],
      },
    ],
  },
  {
    key: 'video',
    title: '16. Video',
    optional: true,
    help: 'A link to a real video of your product, for example on YouTube or Vimeo.',
    example: 'Link: https://www.youtube.com/watch?v=… · Caption: “A two-minute tour of TaskPilot”.',
    fields: [
      { name: 'video.url', label: 'Video link', type: 'url', placeholder: 'https://…' },
      { name: 'video.caption', label: 'Caption (optional)', type: 'text', max: 300 },
    ],
  },
  {
    key: 'faq',
    title: '17. Questions people ask',
    help: 'Questions customers often ask, with short and honest answers.',
    example: 'Question: “Is there a free plan?” · Answer: “Yes. Teams of up to 5 people can use TaskPilot for free.”',
    fields: [
      {
        name: 'faq', label: 'Questions & answers', type: 'list', itemName: 'question', maxItems: 50,
        itemLabel: (x) => x.question,
        defaultItem: { question: '', answer: '' },
        itemFields: [
          { name: 'question', label: 'Question', type: 'text', max: 300, full: true },
          { name: 'answer', label: 'Answer', type: 'textarea', rows: 3, max: 5000, full: true },
        ],
      },
    ],
  },
  {
    key: 'links',
    title: '18. Links and buttons',
    help: 'Where people can try or buy your product. Full links start with https://',
    example: 'Website: https://taskpilot.app · Main button: “Start free” → https://taskpilot.app/signup',
    fields: [
      { name: 'websiteUrl', label: 'Product website or app', type: 'url', placeholder: 'https://…' },
      { name: 'demoUrl', label: 'Demo or free trial (optional)', type: 'url', placeholder: 'https://…' },
      { name: 'cta.primary', label: 'Main button', type: 'link', hint: 'The button text and where it leads. Leave empty and our team will use “Request a demo”.' },
      { name: 'cta.secondary', label: 'Second button (optional)', type: 'link' },
    ],
  },
  {
    key: 'banner',
    title: '19. Closing banner',
    help: 'A short message at the bottom of your page that asks visitors to act. It uses the buttons from step 18.',
    example: 'Heading: “Ready to try TaskPilot?” · Text: “Set up your first board in two minutes.”',
    fields: [
      { name: 'banner.heading', label: 'Heading', type: 'text', max: 200, full: true },
      { name: 'banner.body', label: 'Text (optional)', type: 'textarea', rows: 2, max: 1000, full: true },
    ],
  },
];

/** Labels for the review screen, in form order. kind: text | long | image | list | link | tags | stage */
export const REVIEW_ROWS = [
  { key: 'name', label: 'Product name', kind: 'text', section: 'The basics' },
  { key: 'tagline', label: 'Short description', kind: 'text', section: 'The basics' },
  { key: 'description', label: 'Full description', kind: 'long', section: 'The basics' },
  { key: 'maturity', label: 'Can customers use it yet?', kind: 'stage', section: 'The basics' },
  { key: 'tags', label: 'Keywords', kind: 'tags', section: 'The basics' },
  { key: 'logo', label: 'Logo', kind: 'image', section: 'Pictures' },
  { key: 'coverImage', label: 'Main picture', kind: 'image', section: 'Pictures' },
  { key: 'screenshots', label: 'More screenshots → “Picture gallery” section', kind: 'list', section: 'Pictures', item: (x) => ({ image: x.image, title: x.caption }) },
  { key: 'problem', label: 'The problem and how you solve it → “Text and picture” section', kind: 'problem', section: 'Page sections' },
  { key: 'audiences', label: 'Who it’s for → “Cards” section', kind: 'list', section: 'Page sections', item: (x) => ({ title: `${x.icon ? `${x.icon} ` : ''}${x.title}`, text: x.description }) },
  { key: 'features', label: 'Features → “Feature cards” section', kind: 'list', section: 'Page sections', item: (x) => ({ title: `${x.icon ? `${x.icon} ` : ''}${x.title}`, text: x.description }) },
  { key: 'deepDives', label: 'Closer looks → “Text and picture” sections', kind: 'list', section: 'Page sections', item: (x) => ({ title: x.heading, text: [x.body, ...(x.bullets || []).map((b) => `✓ ${b}`)].filter(Boolean).join('\n'), thumb: x.image }) },
  { key: 'benefits', label: 'Results → “Benefits” section', kind: 'list', section: 'Page sections', item: (x) => ({ title: x.title, text: x.description }) },
  { key: 'differentiators', label: 'What makes it different → “Cards” section', kind: 'list', section: 'Page sections', item: (x) => ({ title: `${x.icon ? `${x.icon} ` : ''}${x.title}`, text: x.description }) },
  { key: 'comparison', label: 'Comparison → “Table” section', kind: 'table', section: 'Page sections' },
  { key: 'steps', label: 'Steps → “Steps” section', kind: 'list', section: 'Page sections', item: (x) => ({ title: x.title, text: x.description }), numbered: true },
  { key: 'stats', label: 'Numbers → “Numbers” section', kind: 'list', section: 'Page sections', item: (x) => ({ title: `${x.value} ${x.label}`, text: x.source ? `Source: ${x.source}` : '' }) },
  { key: 'integrations', label: 'Works with → “Cards” or “Logos” section', kind: 'list', section: 'Page sections', item: (x) => ({ title: x.name, text: [x.description, x.url].filter(Boolean).join('\n'), thumb: x.logo }) },
  { key: 'specs', label: 'Technical details & security → “Details list” section', kind: 'list', section: 'Page sections', item: (x) => ({ title: x.label, text: x.value }) },
  { key: 'pricing', label: 'Pricing → price plans', kind: 'list', section: 'Page sections', item: (x) => ({ title: `${x.name}: ${x.price}${x.period ? ` / ${x.period}` : ''}${x.highlighted ? ' (recommended)' : ''}`, text: [x.description, ...(x.features || []).map((f) => `✓ ${f}`)].filter(Boolean).join('\n') }) },
  { key: 'testimonials', label: 'Customer quotes → customer quotes', kind: 'list', section: 'Page sections', item: (x) => ({ title: `“${x.quote}”`, text: [x.author, x.role, x.company].filter(Boolean).join(', ') }) },
  { key: 'video', label: 'Video → “Video” section', kind: 'video', section: 'Page sections' },
  { key: 'faq', label: 'Questions → “Questions & answers” section', kind: 'list', section: 'Page sections', item: (x) => ({ title: x.question, text: x.answer }) },
  { key: 'banner', label: 'Closing banner → “Call to action banner” section', kind: 'banner', section: 'Page sections' },
  { key: 'websiteUrl', label: 'Product website or app', kind: 'text', section: 'Links and buttons' },
  { key: 'demoUrl', label: 'Demo or free trial', kind: 'text', section: 'Links and buttons' },
  { key: 'cta.primary', label: 'Main button', kind: 'link', section: 'Links and buttons' },
  { key: 'cta.secondary', label: 'Second button', kind: 'link', section: 'Links and buttons' },
];

/** Number of products waiting for review (for people who can see products). Refreshes when a review is decided. */
export function useReviewCount() {
  const { can, user } = useAuth();
  const allowed = !!user && can('products:read') && !isProductOwner(user);
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!allowed) return undefined;
    let alive = true;
    const load = () =>
      api
        .get('/admin/reviews')
        .then((d) => alive && setCount(d.count || 0))
        .catch(() => {});
    load();
    window.addEventListener('reviews-changed', load);
    return () => {
      alive = false;
      window.removeEventListener('reviews-changed', load);
    };
  }, [allowed]);
  return allowed ? count : 0;
}
export const reviewsChanged = () => window.dispatchEvent(new Event('reviews-changed'));

/** "Waiting for review" notice on the product form (Products → edit). */
export function ProductReviewBadge({ item, isNew }) {
  const { can } = useAuth();
  const [waiting, setWaiting] = useState(false);
  const id = item?._id;
  useEffect(() => {
    if (isNew || !id || !can('products:read')) return undefined;
    let alive = true;
    api
      .get('/admin/reviews')
      .then((d) => alive && setWaiting((d.items || []).some((x) => x._id === id)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [id, isNew, can]);
  if (!waiting) return null;
  return (
    <Link to={`/admin/reviews/${id}`} className="btn btn-sm bg-[#dbe9f7] text-[#1f3b57]" title="The product team sent new details for this product">
      ● Waiting for review →
    </Link>
  );
}

/** When did the last approval happen? Used by "Go back to the version before the last approval". */
const when = (d) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');

/**
 * "Go back to the version before the last approval": undoes the product details, page sections, price plans and
 * customer quotes that the last approved product team form changed. Shown when there is an approval to undo.
 * `info` = the review's `undo` ({ available, approvedAt }); without it, it is loaded for `productId`.
 */
export function UndoApprovalButton({ productId, productName, info, onDone, className = 'btn btn-secondary' }) {
  const { can } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const [loaded, setLoaded] = useState(null);
  const [busy, setBusy] = useState(false);
  const allowed = can('products:write');
  useEffect(() => {
    if (info || !productId || !allowed) return undefined;
    let alive = true;
    api
      .get(`/admin/reviews/${productId}`)
      .then((d) => alive && setLoaded(d.undo || null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [info, productId, allowed]);
  const undo = info || loaded;
  if (!allowed || !undo?.available) return null;
  const go = async () => {
    const ok = await confirm({
      title: 'Go back to the version before the last approval?',
      message: `${productName || 'The product'} goes back to how it was just before the product team’s changes were approved${undo.approvedAt ? ` (${when(undo.approvedAt)})` : ''}: its details, page sections, price plans and customer quotes. Changes made to the page after that approval are undone too. You can bring this version back later from “Versions” in Edit page.`,
      confirmLabel: 'Go back',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api.post(`/admin/reviews/${productId}/undo-approval`);
      toast.success('Done. The product is back to the version before the last approval.');
      setLoaded({ available: false });
      onDone?.();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className={className} onClick={go} disabled={busy} title="Undo the last approved product team changes">
      {busy ? 'Going back…' : 'Go back to the version before the last approval'}
    </button>
  );
}
