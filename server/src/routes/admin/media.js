import { Router } from 'express';
import multer from 'multer';
import { Media } from '../../models/index.js';
import { requirePermission } from '../../middleware/auth.js';
import { HttpError, escapeRegex } from '../../lib/util.js';
import { parseListQuery } from '../../lib/crud.js';
import { audit } from '../../lib/audit.js';
import { storeImage, removeImage } from '../../lib/storage.js';
import { mediaUpdateSchema, mediaVideoSchema } from '../../validators/schemas.js';
import env from '../../config/env.js';
import { isProductOwner } from '../../lib/permissions.js';

const r = Router();
const IMAGE_MIME = /^image\/(jpeg|png|webp|gif|avif|svg\+xml)$/;

// Files are held in memory, validated by decoding with sharp, then written to server/uploads.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 20 },
  fileFilter: (req, file, cb) =>
    IMAGE_MIME.test(file.mimetype) ? cb(null, true) : cb(new HttpError(400, `${file.originalname}: only image files are allowed`)),
});

/** Product owners only ever see the pictures they uploaded themselves. */
const ownOnly = (req) => (isProductOwner(req.user) ? { uploadedBy: req.user._id } : {});

const cleanFolder = (f) => (String(f || 'general').toLowerCase().replace(/[^a-z0-9-_ ]/g, '').trim().slice(0, 60) || 'general');

r.get('/folders', requirePermission('media:read'), async (req, res) => {
  const folders = await Media.distinct('folder', ownOnly(req));
  res.json({ folders: folders.sort() });
});

r.get('/', requirePermission('media:read'), async (req, res) => {
  const { page, limit, skip } = parseListQuery(req.query, { defaultLimit: 48, maxLimit: 200 });
  const filter = ownOnly(req);
  if (req.query.folder) filter.folder = String(req.query.folder);
  if (req.query.kind) filter.kind = String(req.query.kind);
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(String(req.query.q).slice(0, 100)), 'i');
    filter.$or = [{ originalName: rx }, { alt: rx }, { folder: rx }];
  }
  const [items, total] = await Promise.all([
    Media.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Media.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) || 1, limit });
});

r.post('/upload', requirePermission('media:write'), upload.array('files', 20), async (req, res) => {
  if (!req.files?.length) throw new HttpError(400, 'No files uploaded');
  const folder = isProductOwner(req.user) ? 'product-teams' : cleanFolder(req.body.folder);
  const items = [];
  for (const file of req.files) {
    const stored = await storeImage(file);
    items.push(
      await Media.create({
        ...stored,
        kind: 'image',
        originalName: file.originalname.slice(0, 200),
        alt: String(req.body.alt || '').slice(0, 300),
        folder,
        uploadedBy: req.user._id,
      }),
    );
  }
  await audit(req, 'upload', 'media', null, `${items.length} file(s) to ${folder}`);
  res.status(201).json({ items });
});

r.post('/video', requirePermission('media:write'), async (req, res) => {
  const data = mediaVideoSchema.parse(req.body);
  const doc = await Media.create({ kind: 'video', url: data.url, alt: data.alt || '', folder: cleanFolder(data.folder), originalName: data.url, uploadedBy: req.user._id });
  await audit(req, 'create', 'media', doc._id, `video ${data.url}`);
  res.status(201).json(doc);
});

r.put('/:id', requirePermission('media:write'), async (req, res) => {
  const data = mediaUpdateSchema.parse(req.body);
  if (data.folder !== undefined) data.folder = cleanFolder(data.folder);
  const doc = await Media.findByIdAndUpdate(req.params.id, data, { new: true });
  if (!doc) throw new HttpError(404, 'Not found');
  res.json(doc);
});

r.delete('/:id', requirePermission('media:write'), async (req, res) => {
  const doc = await Media.findById(req.params.id);
  if (!doc) throw new HttpError(404, 'Not found');
  if (doc.kind === 'image') await removeImage(doc);
  await doc.deleteOne();
  await audit(req, 'delete', 'media', doc._id, doc.originalName);
  res.json({ ok: true });
});

export default r;
