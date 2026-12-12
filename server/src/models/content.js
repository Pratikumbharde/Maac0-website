import mongoose from 'mongoose';
import { Schema, ObjectId, publishable, stampPublished, linkSchema } from './common.js';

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
    summary: String,
    body: String,
  },
  { timestamps: true },
);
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
    footer: [footerGroup],
  },
  { timestamps: true },
);

const settingsSchema = new Schema(
  {
    key: { type: String, default: 'site', unique: true },
    siteName: { type: String, default: 'MAA0' },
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

export const Solution = mongoose.model('Solution', solutionSchema);
export const Testimonial = mongoose.model('Testimonial', testimonialSchema);
export const CaseStudy = mongoose.model('CaseStudy', caseStudySchema);
export const Page = mongoose.model('Page', pageSchema);
export const BlogPost = mongoose.model('BlogPost', blogPostSchema);
export const Navigation = mongoose.model('Navigation', navigationSchema);
export const SiteSettings = mongoose.model('SiteSettings', settingsSchema);
export const Media = mongoose.model('Media', mediaSchema);
