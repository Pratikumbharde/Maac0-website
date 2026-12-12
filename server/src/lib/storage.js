import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import env from '../config/env.js';
import { HttpError, randomToken } from './util.js';

/**
 * Storage driver. The local-disk driver is used by default; to move to S3/R2/Cloudinary,
 * implement the same { put, remove } interface and select it with STORAGE_DRIVER.
 */
const localDriver = {
  root: path.resolve(env.uploadDir),
  async put(key, buffer) {
    const full = path.join(this.root, key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, buffer);
    return `/uploads/${key.replace(/\\/g, '/')}`;
  },
  async remove(url) {
    if (!url?.startsWith('/uploads/')) return;
    const full = path.resolve(this.root, url.slice('/uploads/'.length));
    if (!full.startsWith(this.root)) return; // path traversal guard
    await fs.rm(full, { force: true });
  },
};

/** Vercel Blob driver — used automatically when a Blob store is connected: BLOB_READ_WRITE_TOKEN (classic) or
 *  BLOB_STORE_ID (newer stores; the SDK authenticates with Vercel OIDC). Vercel's disk is read-only. */
const blobDriver = {
  async put(key, buffer) {
    const { put } = await import('@vercel/blob');
    const res = await put(`uploads/${key}`, buffer, {
      access: 'public',
      contentType: 'image/webp',
      addRandomSuffix: false, // keep base-480.webp naming so responsive variants can be derived
      cacheControlMaxAge: 31536000,
    });
    return res.url;
  },
  async remove(url) {
    if (!/^https:\/\/[^/]+\.blob\.vercel-storage\.com\//.test(url || '')) return;
    const { del } = await import('@vercel/blob');
    await del(url);
  },
};

export const usesBlob = Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
export const storage = usesBlob ? blobDriver : localDriver;

const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp', 'gif', 'avif', 'svg']);
const WIDTHS = [480, 960, 1600];

/**
 * Validate an uploaded image by decoding it (not trusting the client mime type),
 * then store an optimized WebP original plus responsive variants.
 */
export async function storeImage(file) {
  let meta;
  try {
    meta = await sharp(file.buffer).metadata();
  } catch {
    throw new HttpError(400, `${file.originalname}: not a valid image`);
  }
  if (!ALLOWED_FORMATS.has(meta.format)) throw new HttpError(400, `${file.originalname}: unsupported format ${meta.format}`);

  const now = new Date();
  const dir = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const base = `${randomToken(9)}`;

  // SVGs are rasterised for safety (raw SVG can carry scripts).
  const pipeline = () => sharp(file.buffer, { animated: meta.format === 'gif' }).rotate();
  const full = await pipeline().resize({ width: 2400, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
  const url = await storage.put(`${dir}/${base}.webp`, full.data);

  const variants = [];
  for (const w of WIDTHS) {
    if (full.info.width <= w) break;
    const buf = await pipeline().resize({ width: w }).webp({ quality: 78 }).toBuffer();
    variants.push({ width: w, url: await storage.put(`${dir}/${base}-${w}.webp`, buf) });
  }
  return {
    url,
    variants,
    filename: `${base}.webp`,
    mimeType: 'image/webp',
    size: full.info.size,
    width: full.info.width,
    height: full.info.height,
  };
}

export async function removeImage(media) {
  await storage.remove(media.url);
  for (const v of media.variants || []) await storage.remove(v.url);
}
