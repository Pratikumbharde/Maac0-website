import mongoose from 'mongoose';
import { Schema, ObjectId } from './common.js';

export const LEAD_TYPES = ['sales', 'demo', 'support', 'general', 'partnership'];
export const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'won', 'lost', 'closed'];

const leadSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: String,
    company: String,
    designation: String,
    product: { type: ObjectId, ref: 'Product' },
    enquiryType: { type: String, enum: LEAD_TYPES, default: 'general', index: true },
    message: String,
    consent: { type: Boolean, default: false },
    status: { type: String, enum: LEAD_STATUSES, default: 'new', index: true },
    assignedTo: { type: ObjectId, ref: 'User' },
    notes: [
      {
        body: String,
        author: { type: ObjectId, ref: 'User' },
        authorName: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],
    sourcePage: String,
    utm: { source: String, medium: String, campaign: String },
  },
  { timestamps: true },
);
leadSchema.index({ createdAt: -1 });
leadSchema.index({ name: 'text', email: 'text', company: 'text', message: 'text' });

// Privacy-friendly analytics: an aggregate counter per path per day, no visitor identifiers.
const pageViewSchema = new Schema({
  path: { type: String, required: true },
  date: { type: String, required: true }, // YYYY-MM-DD (UTC)
  count: { type: Number, default: 0 },
});
pageViewSchema.index({ date: 1, path: 1 }, { unique: true });

export const Lead = mongoose.model('Lead', leadSchema);
export const PageView = mongoose.model('PageView', pageViewSchema);
export const _ObjectId = ObjectId;
