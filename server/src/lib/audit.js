import { AuditLog } from '../models/index.js';

/** Record a sensitive admin action. Never throws — auditing must not break the request. */
export async function audit(req, action, resource, resourceId, summary) {
  try {
    await AuditLog.create({
      user: req.user?._id,
      userEmail: req.user?.email,
      action,
      resource,
      resourceId: resourceId ? String(resourceId) : undefined,
      summary: summary ? String(summary).slice(0, 500) : undefined,
      ip: req.ip,
    });
  } catch (e) {
    console.error('audit log failed', e.message);
  }
}
