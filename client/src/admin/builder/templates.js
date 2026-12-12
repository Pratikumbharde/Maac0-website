import { SECTION_TYPES, starterData } from '../sectionFields';

const sec = (type, data = {}) => ({ type, name: SECTION_TYPES[type]?.label || type, enabled: true, data: { ...starterData(type), ...data } });
const header = (title) => sec('hero', { variant: 'simple', heading: title, subheading: '', primaryCta: { label: '', url: '' } });

/** Starter page templates for the "New page" wizard. `thumbs` lists the wireframes for the preview. */
export const PAGE_TEMPLATES = [
  { key: 'blank', label: 'Blank', description: 'Just a page header — build the rest yourself.', thumbs: ['heroSimple'], build: (t) => [header(t)] },
  {
    key: 'standard',
    label: 'Standard',
    description: 'Header, a block of text and a call to action.',
    thumbs: ['hero', 'richText', 'cta'],
    build: (t) => [sec('hero', { heading: t }), sec('richText'), sec('cta')],
  },
  {
    key: 'imageRich',
    label: 'Image-rich',
    description: 'Image banner, text beside a picture, a gallery and a call to action.',
    thumbs: ['banner', 'textImage', 'gallery', 'cta'],
    build: (t) => [sec('banner', { heading: t }), sec('textImage'), sec('gallery'), sec('cta')],
  },
  { key: 'cards', label: 'Cards', description: 'Header, a row of cards and a call to action.', thumbs: ['hero', 'cards', 'cta'], build: (t) => [sec('hero', { heading: t }), sec('cards'), sec('cta')] },
  { key: 'faq', label: 'FAQ', description: 'Header, questions & answers and a call to action.', thumbs: ['heroSimple', 'faq', 'cta'], build: (t) => [header(t), sec('faq'), sec('cta')] },
  { key: 'contact', label: 'Contact', description: 'Page header with an enquiry form.', thumbs: ['heroSimple', 'leadForm'], build: (t) => [header(t), sec('leadForm')] },
];
