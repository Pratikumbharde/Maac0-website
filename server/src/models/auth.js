import mongoose from 'mongoose';
import { Schema, ObjectId } from './common.js';

const roleSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: String,
    permissions: [{ type: String }],
    system: { type: Boolean, default: false },
  },
  { timestamps: true },
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Empty while an invitation is pending: the person chooses their own password from the invite email.
    passwordHash: { type: String, select: false },
    role: { type: ObjectId, ref: 'Role', required: true },
    active: { type: Boolean, default: true },
    // Product owners ("Product owner" access level) only see and send changes for these products.
    products: [{ type: ObjectId, ref: 'Product' }],
    // Invited but has not chosen a password yet: cannot sign in until they do.
    invitePending: { type: Boolean, default: false },
    invitedAt: Date,
    invitedBy: { type: ObjectId, ref: 'User' },
    lastLoginAt: Date,
    failedLogins: { type: Number, default: 0, select: false },
    lockedUntil: { type: Date, select: false },
  },
  { timestamps: true },
);

const sessionSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    expiresAt: { type: Date, required: true },
    ip: String,
    userAgent: String,
  },
  { timestamps: true },
);
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

/**
 * One-time links sent by email: "set your password" invitations (7 days) and "forgot password" links (1 hour).
 * Only a SHA-256 hash of the token is stored. A token is deleted when used, so it works once.
 */
const authTokenSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    purpose: { type: String, enum: ['invite', 'reset'], required: true },
    expiresAt: { type: Date, required: true },
    createdBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const auditLogSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User' },
    userEmail: String,
    action: { type: String, required: true, index: true },
    resource: { type: String, index: true },
    resourceId: String,
    summary: String,
    ip: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
auditLogSchema.index({ createdAt: -1 });

export const Role = mongoose.model('Role', roleSchema);
export const User = mongoose.model('User', userSchema);
export const Session = mongoose.model('Session', sessionSchema);
export const AuthToken = mongoose.model('AuthToken', authTokenSchema);
export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
