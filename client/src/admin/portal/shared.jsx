import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '@/lib/api';
import { MATURITY_OPTIONS } from '../lib';
import { useAuth } from '../providers';

export const PRODUCT_OWNER = 'product_owner';
export const isProductOwner = (user) => user?.role?.key === PRODUCT_OWNER;
export const PORTAL_HOME = '/admin/my-products';

/** Status of a product team's form → badge colours (StatusBadge keys) and plain words. */
export const SUBMISSION_BADGE = {
  not_started: { status: 'archived', label: 'Not started' },
  draft: { status: 'draft', label: 'Draft saved' },
  submitted: { status: 'contacted', label: 'Waiting for review' },
  changes_requested: { status: 'lost', label: 'Changes requested' },
  approved: { status: 'published', label: 'Approved' },
};

const emptyLink = () => ({ label: '', url: '' });
export const emptyForm = () => ({
  name: '', tagline: '', description: '', websiteUrl: '', demoUrl: '', logo: '', coverImage: '',
  screenshots: [], features: [], steps: [], faq: [],
  banner: { heading: '', body: '' }, cta: { primary: emptyLink(), secondary: emptyLink() }, tags: [], maturity: '',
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
    key: 'features',
    title: '3. What it can do',
    help: 'The main features, one card each. Start with the most useful one. 3 to 6 features is a good number.',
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
    key: 'steps',
    title: '4. How it works',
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
    key: 'faq',
    title: '5. Questions people ask',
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
    title: '6. Links and buttons',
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
    title: '7. Closing banner',
    help: 'A short message at the bottom of your page that asks visitors to act. It uses the buttons from step 6.',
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
  { key: 'features', label: 'Features → “Feature cards” section', kind: 'list', section: 'Page sections', item: (x) => ({ title: `${x.icon ? `${x.icon} ` : ''}${x.title}`, text: x.description }) },
  { key: 'steps', label: 'Steps → “Steps” section', kind: 'list', section: 'Page sections', item: (x) => ({ title: x.title, text: x.description }), numbered: true },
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
