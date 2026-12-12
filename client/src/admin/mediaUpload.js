import { ApiError } from '@/lib/api';

export const MAX_UPLOAD_MB = 8;
export const ACCEPTED_IMAGES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml'];

/** Client-side pre-validation (the server re-validates by decoding the file). */
export function validateFiles(files) {
  const ok = [];
  const errors = [];
  for (const f of files) {
    if (!ACCEPTED_IMAGES.includes(f.type)) errors.push(`${f.name}: only JPG, PNG, WebP, GIF, AVIF or SVG images are allowed`);
    else if (f.size > MAX_UPLOAD_MB * 1024 * 1024) errors.push(`${f.name}: larger than ${MAX_UPLOAD_MB} MB`);
    else ok.push(f);
  }
  if (ok.length > 20) {
    errors.push('You can upload up to 20 files at a time; extra files were skipped');
    ok.length = 20;
  }
  return { ok, errors };
}

/** Upload with progress via XHR (fetch has no upload progress). Resolves to { items }. */
export function uploadFiles(files, { folder = '', alt = '', onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    if (folder) fd.append('folder', folder);
    if (alt) fd.append('alt', alt);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/admin/media/upload');
    xhr.withCredentials = true;
    xhr.setRequestHeader('X-Requested-With', 'fetch');
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* non-JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data || { items: [] });
      else reject(new ApiError(xhr.status, data?.message || 'Upload failed', data?.errors));
    };
    xhr.onerror = () => reject(new ApiError(0, 'Network error during upload'));
    xhr.send(fd);
  });
}
