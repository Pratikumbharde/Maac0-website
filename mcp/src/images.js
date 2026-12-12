// Local image files: recognising them, checking they are really images, and reading them safely.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Maac0Error } from './client.js';

export const IMAGE_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
};
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // the website's default upload limit (MAX_UPLOAD_MB=8)

export const isImageName = (name) => Object.hasOwn(IMAGE_TYPES, path.extname(name).toLowerCase());

/** Case-insensitive on Windows, exact elsewhere. */
const norm = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
export function isInside(child, root) {
  const rel = path.relative(norm(root), norm(child));
  return rel === '' || (!!rel && !rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * Is this string a path on this computer (rather than a web address or a /uploads/... path on the website)?
 * Windows drive paths, UNC paths and file:// URLs always count. A POSIX absolute path counts only when it lies
 * inside one of the allowed folders, because "/uploads/x.png" is also a valid website path.
 */
export function asLocalPath(value, allowedRoots = []) {
  if (typeof value !== 'string' || !value) return null;
  const s = value.trim();
  if (/^file:\/\//i.test(s)) {
    try {
      return fileURLToPath(s);
    } catch {
      return null;
    }
  }
  if (/^[a-zA-Z]:[\\/]/.test(s) || s.startsWith('\\\\')) return path.resolve(s);
  if (s.startsWith('/') && !s.startsWith('//') && allowedRoots.some((r) => isInside(path.resolve(s), r))) return path.resolve(s);
  return null;
}

/** Check the first bytes really are an image of the claimed kind (so a renamed text file is never uploaded). */
export function sniffImage(buf, ext) {
  const b = buf;
  const ascii = (from, to) => b.subarray(from, to).toString('latin1');
  switch (ext) {
    case '.png':
      return b.length > 8 && b[0] === 0x89 && ascii(1, 4) === 'PNG';
    case '.jpg':
    case '.jpeg':
      return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case '.gif':
      return ascii(0, 4) === 'GIF8';
    case '.webp':
      return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
    case '.avif':
      return ascii(4, 8) === 'ftyp' && /^avi[fs]$/.test(ascii(8, 12));
    case '.svg': {
      const head = b.subarray(0, 2048).toString('utf8').replace(/^﻿/, '').trimStart();
      return /^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?<svg[\s>]/i.test(head);
    }
    default:
      return false;
  }
}

/**
 * Read a local image for upload. Only files inside `allowedRoots` (folders read with maac0_read_project_folder in
 * this session) are allowed, and only real image files up to MAX_IMAGE_BYTES.
 */
export async function readLocalImage(filePath, allowedRoots) {
  const shown = path.basename(filePath);
  if (!allowedRoots.length) {
    throw new Maac0Error(`To upload the picture "${shown}" from this computer, first read its project folder with maac0_read_project_folder (pictures can only be taken from a folder that was read in this session).`);
  }
  let real;
  try {
    real = await fs.realpath(filePath);
  } catch {
    throw new Maac0Error(`The picture "${filePath}" was not found on this computer.`);
  }
  if (!allowedRoots.some((r) => isInside(real, r))) {
    throw new Maac0Error(`The picture "${filePath}" is outside the project folder(s) read in this session (${allowedRoots.join(', ')}). Only pictures inside a folder read with maac0_read_project_folder can be uploaded.`);
  }
  const ext = path.extname(real).toLowerCase();
  if (!IMAGE_TYPES[ext]) throw new Maac0Error(`"${shown}" is not a picture the website accepts (use PNG, JPG, WebP, GIF, AVIF or SVG).`);
  const st = await fs.stat(real);
  if (!st.isFile()) throw new Maac0Error(`"${filePath}" is not a file.`);
  if (st.size > MAX_IMAGE_BYTES) throw new Maac0Error(`The picture "${shown}" is too large (${(st.size / 1048576).toFixed(1)} MB; the limit is ${MAX_IMAGE_BYTES / 1048576} MB). Please use a smaller version.`);
  const buffer = await fs.readFile(real);
  if (!sniffImage(buffer, ext)) throw new Maac0Error(`"${shown}" does not look like a real ${ext.slice(1).toUpperCase()} picture, so it was not uploaded.`);
  return { buffer, filename: path.basename(real), type: IMAGE_TYPES[ext], realPath: real };
}
