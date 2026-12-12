import mongoose from 'mongoose';
import { Schema, ObjectId, publishable, stampPublished, linkSchema } from './common.js';
import { escapeRegex } from '../lib/util.js';

const titled = new Schema({ title: String, description: String }, { _id: false });
const shot = new Schema({ image: String, alt: String, caption: String }, { _id: false });

const solutionSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    ...publishable,
    icon: String,
    summary: String,
    intro: String,
    challenges: [titled],
    useCases: [titled],
    features: [titled],
    products: [{ type: ObjectId, ref: 'Product' }],
    screenshots: [shot],
  },
  { timestamps: true },
);
stampPublished(solutionSchema);

const testimonialSchema = new Schema(
  {
    quote: { type: String, required: true },
    author: { type: String, required: true },
    role: String,
    company: String,
    avatar: String,
    product: { type: ObjectId, ref: 'Product', index: true },
    // Only approved (verified, with the customer's permission) quotes are ever public.
    approved: { type: Boolean, default: false, index: true },
    order: { type: Number, default: 0 },
    // Sent in the product team's form (product portal) and approved by a reviewer. The next approval replaces only these.
    fromProductTeam: { type: Boolean, default: undefined },
  },
  { timestamps: true },
);

const caseStudySchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    ...publishable,
    customer: String,
    industry: { type: ObjectId, ref: 'Solution' },
    products: [{ type: ObjectId, ref: 'Product' }],
    summary: String,
    challenge: String,
    solution: String,
    results: String,
    coverImage: String,
    verified: { type: Boolean, default: false },
  },
  { timestamps: true },
);
stampPublished(caseStudySchema);

const pageSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    ...publishable,
    // Full web address, e.g. "/", "/about", "/about/team". Unique across pages.
    path: { type: String, unique: true, sparse: true, index: true },
    parent: { type: String, default: '' }, // path of the parent page ('' = top level)
    // Built-in pages (home, product directory…) can be edited but not deleted, and their address is fixed.
    system: { type: String, default: null },
    navLabel: String,
    summary: String,
    image: String, // card / social image
    body: String, // legacy Markdown body (migrated into a rich-text section)
  },
  { timestamps: true },
);

// Address rules: derived from parent + slug when not given; built-in pages keep their address;
// moving a page moves the pages beneath it.
pageSchema.pre('validate', function () {
  if (!this.path) this.path = this.system === 'home' ? '/' : `${this.parent || ''}/${this.slug}`.replace(/\/{2,}/g, '/');
  if (this.path !== '/') {
    const i = this.path.lastIndexOf('/');
    this.parent = i > 0 ? this.path.slice(0, i) : '';
  } else this.parent = '';
  if (!this.isNew && this.system && this.isModified('path')) this.invalidate('path', 'The address of a built-in page cannot be changed');
});
pageSchema.pre('save', async function () {
  if (this.isNew || !this.isModified('path')) return;
  const prev = await this.constructor.findById(this._id).select('path').lean();
  this.$locals.oldPath = prev?.path || null;
});
pageSchema.post('save', async function () {
  const from = this.$locals.oldPath;
  if (!from || from === this.path || from === '/') return;
  const kids = await this.constructor.find({ path: { $regex: `^${escapeRegex(from)}/` } });
  for (const k of kids) {
    k.path = this.path + k.path.slice(from.length);
    await k.save();
  }
});
stampPublished(pageSchema);

export const RESOURCE_TYPES = ['blog', 'guide', 'tutorial', 'announcement', 'documentation'];
const blogPostSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    ...publishable,
    type: { type: String, enum: RESOURCE_TYPES, default: 'blog', index: true },
    excerpt: String,
    body: String,
    coverImage: String,
    author: String,
    tags: [String],
    products: [{ type: ObjectId, ref: 'Product' }],
    externalUrl: String, // e.g. a documentation link hosted elsewhere
  },
  { timestamps: true },
);
blogPostSchema.index({ title: 'text', excerpt: 'text', body: 'text' });
stampPublished(blogPostSchema);

const navChild = new Schema({ label: String, url: String, description: String }, { _id: false });
const navItem = new Schema(
  { label: String, url: String, mega: { type: String, enum: ['none', 'products', 'solutions'], default: 'none' }, children: [navChild] },
  { _id: false },
);
const footerGroup = new Schema({ title: String, links: [linkSchema] }, { _id: false });
const navigationSchema = new Schema(
  {
    key: { type: String, enum: ['main'], default: 'main', unique: true },
    header: [navItem],
    headerCta: { type: linkSchema, default: () => ({}) },
    headerContact: { show: { type: Boolean, default: true }, label: String, url: String },
    footer: [footerGroup],
  },
  { timestamps: true },
);

const settingsSchema = new Schema(
  {
    key: { type: String, default: 'site', unique: true },
    siteName: { type: String, default: 'MAAC0' },
    tagline: String,
    companyName: String,
    logo: String,
    favicon: String,
    contact: {
      email: String,
      salesEmail: String,
      supportEmail: String,
      phone: String,
      address: String,
    },
    social: [linkSchema],
    announcement: { enabled: Boolean, text: String, url: String },
    home: { type: Schema.Types.Mixed, default: {} },
    pageHeaders: { type: Schema.Types.Mixed, default: {} },
    labels: { type: Schema.Types.Mixed, default: {} },
    theme: { type: Schema.Types.Mixed, default: {} },
    seo: {
      defaultTitle: String,
      titleTemplate: String,
      defaultDescription: String,
      ogImage: String,
    },
    leadNotifyEmails: [String],
    privacyNotice: String,
  },
  { timestamps: true, minimize: false },
);

const mediaSchema = new Schema(
  {
    kind: { type: String, enum: ['image', 'video'], default: 'image' },
    url: { type: String, required: true },
    variants: [{ width: Number, url: String, _id: false }],
    filename: String,
    originalName: String,
    mimeType: String,
    size: Number,
    width: Number,
    height: Number,
    alt: { type: String, default: '' },
    folder: { type: String, default: 'general', index: true },
    uploadedBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

/** Unpublished working copy of a page/product/solution/category being edited in the visual editor. */
const builderDraftSchema = new Schema(
  {
    ownerType: { type: String, required: true },
    owner: { type: ObjectId, required: true },
    sections: { type: Schema.Types.Mixed, default: [] },
    fields: { type: Schema.Types.Mixed, default: {} },
    by: String,
  },
  { timestamps: true, minimize: false },
);
builderDraftSchema.index({ ownerType: 1, owner: 1 }, { unique: true });

/** Snapshot taken every time content is published from the visual editor. */
const contentVersionSchema = new Schema(
  {
    ownerType: { type: String, required: true },
    owner: { type: ObjectId, required: true },
    snapshot: { type: Schema.Types.Mixed, required: true },
    note: String,
    by: String,
  },
  { timestamps: true, minimize: false },
);
contentVersionSchema.index({ ownerType: 1, owner: 1, createdAt: -1 });

export const BuilderDraft = mongoose.model('BuilderDraft', builderDraftSchema);
export const ContentVersion = mongoose.model('ContentVersion', contentVersionSchema);
export const Solution = mongoose.model('Solution', solutionSchema);
export const Testimonial = mongoose.model('Testimonial', testimonialSchema);
export const CaseStudy = mongoose.model('CaseStudy', caseStudySchema);
export const Page = mongoose.model('Page', pageSchema);
export const BlogPost = mongoose.model('BlogPost', blogPostSchema);
export const Navigation = mongoose.model('Navigation', navigationSchema);
export const SiteSettings = mongoose.model('SiteSettings', settingsSchema);
export const Media = mongoose.model('Media', mediaSchema);
