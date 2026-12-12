import mongoose from 'mongoose';

export const { Schema } = mongoose;
export const ObjectId = Schema.Types.ObjectId;

export const seoSchema = new Schema(
  {
    title: { type: String, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 320 },
    ogImage: String,
    canonical: String,
    noindex: { type: Boolean, default: false },
  },
  { _id: false },
);

export const linkSchema = new Schema({ label: String, url: String }, { _id: false });

export const PUBLICATION = ['draft', 'published', 'archived'];

/** Shared fields for publishable, slugged documents. */
export const publishable = {
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  status: { type: String, enum: PUBLICATION, default: 'draft', index: true },
  publishedAt: Date,
  seo: { type: seoSchema, default: () => ({}) },
  order: { type: Number, default: 0 },
};

/** Stamp publishedAt the first time a document is published. */
export function stampPublished(schema) {
  schema.pre('save', function () {
    if (this.status === 'published' && !this.publishedAt) this.publishedAt = new Date();
  });
  schema.pre(['findOneAndUpdate', 'updateOne'], function () {
    const u = this.getUpdate() || {};
    const set = u.$set || u;
    if (set.status === 'published' && !set.publishedAt) {
      this.setUpdate({ ...u, $min: { ...(u.$min || {}), publishedAt: new Date() } });
    }
  });
}
