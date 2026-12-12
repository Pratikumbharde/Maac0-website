/** Thin fetch wrapper. Same-origin (Vite proxies /api in dev; Express serves the build in prod). */
export class ApiError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors || [];
  }
  /** Map server validation errors to { fieldPath: message } */
  get fieldErrors() {
    return Object.fromEntries(this.errors.map((e) => [e.path, e.message]));
  }
}

async function request(method, path, body, { signal, raw } = {}) {
  const headers = { 'X-Requested-With': 'fetch' };
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`/api${path}`, { method, headers, body: payload, credentials: 'same-origin', signal });
  if (raw) return res;
  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = res.status === 204 ? null : isJson ? await res.json() : await res.text();
  if (!res.ok) throw new ApiError(res.status, data?.message || res.statusText || 'Request failed', data?.errors);
  return data;
}

export const api = {
  get: (p, o) => request('GET', p, undefined, o),
  post: (p, b, o) => request('POST', p, b, o),
  put: (p, b, o) => request('PUT', p, b, o),
  del: (p, o) => request('DELETE', p, undefined, o),
};

/** Build a query string, skipping empty values. */
export const qs = (params = {}) => {
  const s = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false),
  ).toString();
  return s ? `?${s}` : '';
};
