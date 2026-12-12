import mongoose from 'mongoose';
import { Schema, ObjectId } from './common.js';

/**
 * Projects: a product, and the developer (a Product owner) who fills in its details, usually with their own Claude.
 * One project per product. The plain status shown to the admin is worked out from the developer, the Claude
 * connection and the product's form (see lib/projects.js → projectStatus).
 */
const projectSchema = new Schema(
  {
    product: { type: ObjectId, ref: 'Product', required: true, unique: true },
    // Empty after "Remove developer".
    developer: { type: ObjectId, ref: 'User', index: true },
    createdBy: { type: ObjectId, ref: 'User' },
    // When the current developer was assigned (the product's form only counts for the status after this).
    startedAt: { type: Date, default: Date.now },
    // First and latest use of the remote MCP connection (/api/mcp) by the developer's Claude.
    connectedAt: Date,
    lastUsedAt: Date,
  },
  { timestamps: true },
);

/**
 * "Connect with Claude" keys: maac0_<random>. Only the SHA-256 hash and a short prefix (to recognise it) are stored.
 * A key works for ONE person and ONE product, until it is turned off (revokedAt), a new key is made for the same
 * product, or the person is removed / loses the product (checked on every use).
 */
const claudeKeySchema = new Schema(
  {
    keyHash: { type: String, required: true, unique: true },
    prefix: { type: String, required: true },
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    product: { type: ObjectId, ref: 'Product', required: true, index: true },
    createdBy: { type: ObjectId, ref: 'User' },
    lastUsedAt: Date,
    revokedAt: Date,
  },
  { timestamps: true },
);

export const Project = mongoose.model('Project', projectSchema);
export const ClaudeKey = mongoose.model('ClaudeKey', claudeKeySchema);
