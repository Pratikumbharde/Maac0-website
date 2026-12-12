import { Router } from 'express';
import mongoose from 'mongoose';
import { HttpError, escapeRegex, uniqueSlug } from './util.js';
import { requirePermission } from '../middleware/auth.js';
import { audit } from './audit.js';

export function parseListQuery(q, { maxLimit = 100, defaultLimit = 20 } = {}) {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(q.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

export function parseSort(sort, allowed, fallback) {
  if (!sort) return fallback;
  const desc = sort.startsWith('-');
  const field = desc ? sort.slice(1) : sort;
  return allowed.includes(field) ? { [field]: desc ? -1 : 1 } : fallback;
}

/**
 * Generic admin CRUD router.
 * GET / (paginated, ?q search, ?sort, filters), GET /:id, POST /, PUT /:id, DELETE /:id, POST /:id/duplicate
 */
export function crudRouter(Model, opts) {
  const {
    resource,
    schema,
    searchFields = ['name'],
    filterFields = [],
    sortFields = ['createdAt', 'updatedAt', 'order', 'name'],
    defaultSort = { order: 1, createdAt: -1 },
    populate = '',
    slugFrom = 'name',
    onDelete,
    label = (d) => d[slugFrom] || d.name || d.title,
  } = opts;
  const r = Router();
  const read = requirePermission(`${resource}:read`);
  const write = requirePermission(`${resource}:write`);
  const hasSlug = !!Model.schema.path('slug');

  r.get('/', read, async (req, res) => {
    const { page, limit, skip } = parseListQuery(req.query, { maxLimit: 500 });
    const filter = {};
    if (req.query.q) {
      const rx = new RegExp(escapeRegex(String(req.query.q).slice(0, 100)), 'i');
      filter.$or = searchFields.map((f) => ({ [f]: rx }));
    }
    for (const f of filterFields) {
      const v = req.query[f];
      if (v === undefined || v === '') continue;
      if (v === 'true' || v === 'false') filter[f] = v === 'true';
      else if (mongoose.isValidObjectId(v) && Model.schema.path(f)?.instance !== 'String') filter[f] = v;
      else filter[f] = String(v);
    }
    const sort = parseSort(req.query.sort, sortFields, defaultSort);
    const [items, total] = await Promise.all([
      Model.find(filter).sort(sort).skip(skip).limit(limit).populate(populate).lean(),
      Model.countDocuments(filter),
    ]);
    res.json({ items, total, page, pages: Math.ceil(total / limit) || 1, limit });
  });

  r.get('/:id', read, async (req, res) => {
    const doc = await Model.findById(req.params.id).populate(populate).lean();
    if (!doc) throw new HttpError(404, 'Not found');
    res.json(doc);
  });

  r.post('/', write, async (req, res) => {
    const data = schema.parse(req.body);
    if (hasSlug) data.slug = await uniqueSlug(Model, data.slug || data[slugFrom]);
    const doc = await Model.create(data);
    await audit(req, 'create', resource, doc._id, label(doc));
    res.status(201).json(doc);
  });

  r.put('/:id', write, async (req, res) => {
    const data = (schema.partial ? schema.partial() : schema).parse(req.body);
    const doc = await Model.findById(req.params.id);
    if (!doc) throw new HttpError(404, 'Not found');
    if (hasSlug && data.slug !== undefined) data.slug = await uniqueSlug(Model, data.slug || doc[slugFrom], doc._id);
    doc.set(data);
    await doc.save();
    await audit(req, 'update', resource, doc._id, `${label(doc)}${data.status ? ` (status: ${data.status})` : ''}`);
    res.json(doc);
  });

  r.delete('/:id', write, async (req, res) => {
    const doc = await Model.findById(req.params.id);
    if (!doc) throw new HttpError(404, 'Not found');
    if (onDelete) await onDelete(doc);
    await doc.deleteOne();
    await audit(req, 'delete', resource, doc._id, label(doc));
    res.json({ ok: true });
  });

  return r;
}
