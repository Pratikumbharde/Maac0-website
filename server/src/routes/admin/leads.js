import { Router } from 'express';
import mongoose from 'mongoose';
import { Lead, LEAD_STATUSES, LEAD_TYPES } from '../../models/index.js';
import { requirePermission } from '../../middleware/auth.js';
import { HttpError, escapeRegex, toCsv } from '../../lib/util.js';
import { parseListQuery, parseSort } from '../../lib/crud.js';
import { audit } from '../../lib/audit.js';
import { leadUpdateSchema, leadNoteSchema } from '../../validators/schemas.js';

const r = Router();
const populate = [
  { path: 'product', select: 'name slug' },
  { path: 'assignedTo', select: 'name email' },
];

function buildFilter(q) {
  const f = {};
  if (LEAD_STATUSES.includes(q.status)) f.status = q.status;
  if (LEAD_TYPES.includes(q.enquiryType)) f.enquiryType = q.enquiryType;
  if (mongoose.isValidObjectId(q.product)) f.product = q.product;
  if (mongoose.isValidObjectId(q.assignedTo)) f.assignedTo = q.assignedTo;
  if (q.from || q.to) {
    f.createdAt = {};
    if (q.from && !isNaN(Date.parse(q.from))) f.createdAt.$gte = new Date(q.from);
    if (q.to && !isNaN(Date.parse(q.to))) f.createdAt.$lte = new Date(new Date(q.to).getTime() + 86399999);
  }
  if (q.q) {
    const rx = new RegExp(escapeRegex(String(q.q).slice(0, 100)), 'i');
    f.$or = [{ name: rx }, { email: rx }, { company: rx }, { phone: rx }, { message: rx }];
  }
  return f;
}

r.get('/', requirePermission('leads:read'), async (req, res) => {
  const { page, limit, skip } = parseListQuery(req.query);
  const filter = buildFilter(req.query);
  const sort = parseSort(req.query.sort, ['createdAt', 'name', 'status', 'company'], { createdAt: -1 });
  const [items, total] = await Promise.all([
    Lead.find(filter).sort(sort).skip(skip).limit(limit).populate(populate).lean(),
    Lead.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) || 1, limit });
});

r.get('/export.csv', requirePermission('leads:read'), async (req, res) => {
  const items = await Lead.find(buildFilter(req.query)).sort({ createdAt: -1 }).limit(50000).populate(populate).lean();
  const csv = toCsv(items, [
    { label: 'Submitted', value: (l) => l.createdAt?.toISOString() },
    { label: 'Name', value: (l) => l.name },
    { label: 'Email', value: (l) => l.email },
    { label: 'Phone', value: (l) => l.phone },
    { label: 'Company', value: (l) => l.company },
    { label: 'Designation', value: (l) => l.designation },
    { label: 'Product', value: (l) => l.product?.name },
    { label: 'Enquiry type', value: (l) => l.enquiryType },
    { label: 'Status', value: (l) => l.status },
    { label: 'Assigned to', value: (l) => l.assignedTo?.name },
    { label: 'Message', value: (l) => l.message },
    { label: 'Source page', value: (l) => l.sourcePage },
    { label: 'UTM source', value: (l) => l.utm?.source },
    { label: 'UTM medium', value: (l) => l.utm?.medium },
    { label: 'UTM campaign', value: (l) => l.utm?.campaign },
    { label: 'Notes', value: (l) => (l.notes || []).map((n) => `${n.authorName || ''}: ${n.body}`).join(' | ') },
  ]);
  await audit(req, 'export', 'leads', null, `${items.length} leads exported to CSV`);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send('﻿' + csv);
});

r.get('/:id', requirePermission('leads:read'), async (req, res) => {
  const lead = await Lead.findById(req.params.id).populate(populate).lean();
  if (!lead) throw new HttpError(404, 'Not found');
  res.json(lead);
});

r.put('/:id', requirePermission('leads:write'), async (req, res) => {
  const data = leadUpdateSchema.parse(req.body);
  const lead = await Lead.findByIdAndUpdate(req.params.id, data, { new: true }).populate(populate);
  if (!lead) throw new HttpError(404, 'Not found');
  await audit(req, 'update', 'leads', lead._id, Object.entries(data).map(([k, v]) => `${k}=${v}`).join(', '));
  res.json(lead);
});

r.post('/:id/notes', requirePermission('leads:write'), async (req, res) => {
  const { body } = leadNoteSchema.parse(req.body);
  const lead = await Lead.findByIdAndUpdate(
    req.params.id,
    { $push: { notes: { body, author: req.user._id, authorName: req.user.name, createdAt: new Date() } } },
    { new: true },
  ).populate(populate);
  if (!lead) throw new HttpError(404, 'Not found');
  res.status(201).json(lead);
});

r.delete('/:id', requirePermission('leads:write'), async (req, res) => {
  const lead = await Lead.findByIdAndDelete(req.params.id);
  if (!lead) throw new HttpError(404, 'Not found');
  await audit(req, 'delete', 'leads', lead._id, lead.email);
  res.json({ ok: true });
});

export default r;
