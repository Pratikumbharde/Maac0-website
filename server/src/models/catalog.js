import mongoose from 'mongoose';
import { Schema, ObjectId, publishable, stampPublished, linkSchema, seoSchema } from './common.js';

export const MATURITY = ['live', 'beta', 'coming_soon', 'internal'];

const categorySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    description: String,
    icon: String,
    image: String, // cover / banner image used on category cards and the category page
    order: { type: Number, default: 0 },
    seo: { type: seoSchema, default: () => ({}) },
  },
  { timestamps: true },
);

const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    ...publishable,
    tagline: { type: String, trim: true }, // short description / one-sentence value proposition
    description: String, // full description
    logo: String,
    coverImage: String,
    category: { type: ObjectId, ref: 'Category', index: true },
    tags: [{ type: String, trim: true }],
    industries: [{ type: ObjectId, ref: 'Solution', index: true }],
    integrations: [{ type: ObjectId, ref: 'Integration' }],
    relatedProducts: [{ type: ObjectId, ref: 'Product' }],
    maturity: { type: String, enum: MATURITY, default: 'coming_soon', index: true },
    featured: { type: Boolean, default: false, index: true },
    websiteUrl: String,
    demoUrl: String,
    cta: {
      primary: { type: linkSchema, default: () => ({}) },
      secondary: { type: linkSchema, default: () => ({}) },
    },
    // Product page look: ONLY the values that differ from the website theme (Settings → theme), e.g.
    // { light: { lime: '#…' }, dark: {…}, fontFamily, headingFont, fontSize, headingWeight, radius, buttonRadius, shadow }.
    // Unset = the page follows the website theme, including later changes to it. Written by PUT /admin/products/:id/theme.
    theme: { type: Schema.Types.Mixed, default: undefined },
    // Where the product was imported from ("Import from a website" / "Update from website"). Written only by
    // /api/admin/import/apply; the product form never sends it, so normal saves keep it.
    source: {
      type: new Schema({ url: String, importedAt: Date, method: { type: String, enum: ['manifest', 'page', 'folder'] } }, { _id: false }),
      default: undefined,
    },
    // Product owner portal: the product team's form (manifest shape, see server/src/lib/productForm.js) and its
    // review state. Never sent with the product (select: false); read through /api/admin/portal and /api/admin/reviews.
    submission: {
      type: new Schema(
        {
          data: { type: Schema.Types.Mixed, default: {} },
          status: { type: String, enum: ['draft', 'submitted', 'changes_requested', 'approved'], default: 'draft' },
          note: String,
          // "What changed" note the product team (or their Claude) wrote when sending it for review.
          changeNote: String,
          updatedAt: Date,
          // Last time a form for this product was approved: later drafts are "updates".
          approvedAt: Date,
          submittedAt: Date,
          reviewedAt: Date,
          by: { type: ObjectId, ref: 'User' },
          reviewedBy: { type: ObjectId, ref: 'User' },
        },
        { _id: false, minimize: false },
      ),
      default: undefined,
      select: false,
    },
  },
  { timestamps: true },
);
productSchema.index({ name: 'text', tagline: 'text', description: 'text', tags: 'text' });
productSchema.index({ status: 1, maturity: 1, featured: -1, order: 1 });
stampPublished(productSchema);

export const SECTION_TYPES = [
  // content
  'hero', 'richText', 'textImage', 'featuresGrid', 'gallery', 'video', 'interactiveDemo',
  'stats', 'benefits', 'workflow', 'specs', 'integrations', 'pricing', 'testimonials', 'faq', 'cta',
  // website builder: images & layout
  'image', 'banner', 'cards', 'table', 'quote', 'logos', 'leadForm', 'spacer',
  // website builder: automatic content from the catalog
  'productGrid', 'productMarquee', 'categoryGrid', 'solutionGrid', 'demoGrid', 'integrationGrid',
  'caseStudyGrid', 'resourceGrid', 'testimonialGrid', 'ecosystem', 'showcase',
  // website builder: full interactive modules (directory with filters, contact form…)
  'module',
];
export const SECTION_OWNERS = ['Product', 'Page', 'Solution', 'Category'];
export const MODULES = ['productDirectory', 'demoCenter', 'solutionList', 'integrationDirectory', 'pricingTable', 'resourceLibrary', 'caseStudyList', 'contactForm'];

const sectionSchema = new Schema(
  {
    ownerType: { type: String, enum: ['Product', 'Page', 'Solution', 'Category'], required: true },
    owner: { type: ObjectId, required: true, refPath: 'ownerType' },
    type: { type: String, enum: SECTION_TYPES, required: true },
    name: String, // internal label shown in the builder
    enabled: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
    data: { type: Schema.Types.Mixed, default: {} },
    schemaVersion: { type: Number, default: 1 },
  },
  { timestamps: true, minimize: false },
);
sectionSchema.index({ ownerType: 1, owner: 1, order: 1 });

const demoStepSchema = new Schema(
  {
    title: String,
    description: String,
    image: String,
    mobileImage: String,
    hotspot: { x: Number, y: Number }, // percentage coordinates on the image
  },
  { _id: false },
);

const demoSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    ...publishable,
    product: { type: ObjectId, ref: 'Product', index: true },
    type: { type: String, enum: ['video', 'walkthrough', 'sandbox'], default: 'walkthrough' },
    summary: String,
    videoUrl: String,
    poster: String,
    transcript: String,
    sandboxUrl: String,
    steps: [demoStepSchema],
    duration: String,
    featured: { type: Boolean, default: false },
  },
  { timestamps: true },
);
stampPublished(demoSchema);

const integrationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    ...publishable,
    logo: String,
    summary: String,
    description: String,
    category: { type: String, trim: true, index: true },
    kind: { type: String, enum: ['native', 'partner', 'api', 'planned'], default: 'planned' },
    availability: { type: String, enum: ['available', 'beta', 'planned'], default: 'planned' },
    dataFlow: String, // direction and scope of data exchange
    products: [{ type: ObjectId, ref: 'Product' }],
    docsUrl: String,
  },
  { timestamps: true },
);
integrationSchema.index({ name: 'text', summary: 'text', category: 'text' });
stampPublished(integrationSchema);

const pricingPlanSchema = new Schema(
  {
    product: { type: ObjectId, ref: 'Product', index: true },
    name: { type: String, required: true },
    price: String, // free text: "₹999", "Contact sales", "Free"
    period: String,
    description: String,
    features: [String],
    highlighted: { type: Boolean, default: false },
    cta: { type: linkSchema, default: () => ({}) },
    status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft' },
    order: { type: Number, default: 0 },
    // Made from the product team's form (product portal) when it was approved. The next approval replaces only these.
    fromProductTeam: { type: Boolean, default: undefined },
  },
  { timestamps: true },
);

export const Category = mongoose.model('Category', categorySchema);
export const Product = mongoose.model('Product', productSchema);
export const Section = mongoose.model('Section', sectionSchema);
export const Demo = mongoose.model('Demo', demoSchema);
export const Integration = mongoose.model('Integration', integrationSchema);
export const PricingPlan = mongoose.model('PricingPlan', pricingPlanSchema);
