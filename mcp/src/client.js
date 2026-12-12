// Small HTTP client for the MAAC0 admin API.
// - Signs in lazily with MAAC0_EMAIL / MAAC0_PASSWORD and keeps the session cookie in memory only.
// - Signs in again once when the session has expired (401).
// - Sends the CSRF headers the server requires on every non-GET request.
// - Turns API errors into plain-language messages. The password and cookie never appear in any message.

export const DEFAULT_URL = 'https://maac0-website.vercel.app';

/** An error whose message is safe and friendly enough to show to a non-technical user. */
export class Maac0Error extends Error {
  constructor(message, { status, code } = {}) {
    super(message);
    this.name = 'Maac0Error';
    this.status = status;
    this.code = code;
  }
}

export function configFromEnv(env = process.env) {
  const raw = String(env.MAAC0_URL || DEFAULT_URL).trim();
  let baseUrl;
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol)) throw new Error('bad protocol');
    baseUrl = u.origin;
  } catch {
    throw new Maac0Error(`MAAC0_URL is not a valid web address (got "${raw}"). Use something like ${DEFAULT_URL}`);
  }
  return { baseUrl, email: env.MAAC0_EMAIL || '', password: env.MAAC0_PASSWORD || '' };
}

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** "The MAAC0 website said: Please check the highlighted fields — tagline: Please keep this under 300 characters." */
export function describeApiError(status, body, { path = '' } = {}) {
  const msg = (body && typeof body === 'object' && body.message) || '';
  const fieldErrors = Array.isArray(body?.errors)
    ? body.errors.map((e) => (e.path ? `${e.path}: ${e.message}` : e.message)).filter(Boolean)
    : [];
  if (status === 403 && /^Missing permission: (.+)$/.test(msg)) {
    const perm = msg.replace('Missing permission: ', '');
    return `The MAAC0 account this assistant signs in with is not allowed to do this (it needs the "${perm}" permission). Ask a Super Admin to add that permission to the account's access level in Admin → Users.`;
  }
  if (status === 403 && /CSRF|Origin not allowed/i.test(msg)) {
    return `The MAAC0 website refused the request as a security precaution (${msg}). Check that MAAC0_URL is exactly the website's address (e.g. ${DEFAULT_URL}) and that this address is in the server's ALLOWED_ORIGINS.`;
  }
  if (status === 404 && /\/api\/admin\/import\//.test(path) && /^Not found: /.test(msg)) {
    return 'This MAAC0 website does not have the import feature yet (the /api/admin/import endpoints are missing). Update the MAAC0 website first, or ask the developer.';
  }
  if (status === 429) return 'The MAAC0 website says there have been too many requests. Please wait a minute and try again.';
  if (status === 413) return 'The MAAC0 website says this is too large. Please use a smaller image or less text.';
  if (status >= 500 && !msg) return `The MAAC0 website had a problem (HTTP ${status}). Please try again in a moment.`;
  const base = msg || `HTTP ${status}`;
  return `The MAAC0 website said: ${base}${fieldErrors.length ? ` — ${fieldErrors.join('; ')}` : ''}`;
}

export class Maac0Client {
  /**
   * @param {{ baseUrl: string, email?: string, password?: string, fetch?: typeof fetch, timeoutMs?: number }} opts
   */
  constructor({ baseUrl = DEFAULT_URL, email = '', password = '', fetch: fetchImpl, timeoutMs = 60000 } = {}) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.timeoutMs = timeoutMs;
    // Credentials and cookie live in private fields so they are never serialised or logged by accident.
    this.#email = email;
    this.#password = password;
    this.#fetch = fetchImpl || globalThis.fetch;
  }

  #email;
  #password;
  #fetch;
  #cookie = null;
  #loggingIn = null;
  user = null;
  permissions = [];

  adminLink(path = '') {
    return `${this.baseUrl}/admin${path}`;
  }

  /** Make an absolute URL for a stored path like /uploads/x.webp. */
  absolute(u) {
    if (!u) return u;
    return /^https?:\/\//i.test(u) ? u : `${this.baseUrl}${u.startsWith('/') ? '' : '/'}${u}`;
  }

  #headers(method, extra = {}) {
    const h = { Accept: 'application/json', 'User-Agent': 'maac0-mcp/1.0', ...extra };
    if (method !== 'GET' && method !== 'HEAD') {
      h['X-Requested-With'] = 'fetch';
      h.Origin = this.baseUrl;
    }
    if (this.#cookie) h.Cookie = this.#cookie;
    return h;
  }

  async #send(method, path, { body, form, query } = {}) {
    const url = new URL(`/api${path}`, this.baseUrl);
    for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    const extra = {};
    let payload;
    if (form) payload = form; // fetch sets the multipart boundary itself
    else if (body !== undefined) {
      extra['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    let res;
    try {
      res = await this.#fetch(url, {
        method,
        headers: this.#headers(method, extra),
        body: payload,
        redirect: 'manual',
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const why = err?.name === 'TimeoutError' ? 'it did not answer in time' : err?.cause?.code || err?.message || 'network error';
      throw new Maac0Error(`Can't reach the MAAC0 website at ${this.baseUrl} (${why}). Check the internet connection and MAAC0_URL.`, { code: 'network' });
    }
    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { message: res.ok ? '' : text.slice(0, 200).replace(/\s+/g, ' ').trim() };
      }
    }
    return { res, data };
  }

  async login() {
    if (!this.#email || !this.#password) {
      throw new Maac0Error("Can't sign in to MAAC0 — MAAC0_EMAIL and MAAC0_PASSWORD are not set. Add them to this MCP server's settings (see docs/MCP.md).", { code: 'auth' });
    }
    if (this.#loggingIn) return this.#loggingIn;
    this.#loggingIn = (async () => {
      this.#cookie = null;
      const { res, data } = await this.#send('POST', '/auth/login', { body: { email: this.#email, password: this.#password } });
      if (res.status === 401 || res.status === 400) {
        throw new Maac0Error("Can't sign in to MAAC0 — check MAAC0_EMAIL / MAAC0_PASSWORD.", { status: res.status, code: 'auth' });
      }
      if (res.status === 423) {
        throw new Maac0Error("Can't sign in to MAAC0 — the account is temporarily locked after repeated failed sign-ins. Wait 15 minutes, then check MAAC0_EMAIL / MAAC0_PASSWORD.", { status: 423, code: 'auth' });
      }
      if (res.status === 429) {
        throw new Maac0Error("Can't sign in to MAAC0 right now — too many sign-in attempts. Please wait a few minutes and try again.", { status: 429, code: 'auth' });
      }
      if (!res.ok) throw new Maac0Error(`Can't sign in to MAAC0. ${describeApiError(res.status, data, { path: '/api/auth/login' })}`, { status: res.status, code: 'auth' });
      const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie') || ''];
      const sid = cookies.map((c) => c.split(';')[0].trim()).find((c) => c.startsWith('sid='));
      if (!sid) throw new Maac0Error("Signed in to MAAC0, but the website did not return a session. Check that MAAC0_URL points to the website itself (not a preview or redirect address).", { code: 'auth' });
      this.#cookie = sid;
      this.user = data?.user || null;
      this.permissions = data?.permissions || [];
    })();
    try {
      await this.#loggingIn;
    } finally {
      this.#loggingIn = null;
    }
  }

  /** Call the API (path relative to /api). Returns parsed JSON; throws Maac0Error with a friendly message. */
  async request(method, path, opts = {}) {
    if (!this.#cookie) await this.login();
    let { res, data } = await this.#send(method, path, opts);
    if (res.status === 401) {
      await this.login();
      ({ res, data } = await this.#send(method, path, opts));
      if (res.status === 401) throw new Maac0Error("Can't sign in to MAAC0 — check MAAC0_EMAIL / MAAC0_PASSWORD.", { status: 401, code: 'auth' });
    }
    if (res.status >= 300 && res.status < 400) {
      throw new Maac0Error(`The MAAC0 website redirected the request (HTTP ${res.status}). Set MAAC0_URL to the final website address, e.g. ${DEFAULT_URL}`, { status: res.status });
    }
    if (!res.ok) throw new Maac0Error(describeApiError(res.status, data, { path: `/api${path}` }), { status: res.status });
    return data;
  }

  get(path, query) {
    return this.request('GET', path, { query });
  }
  post(path, body) {
    return this.request('POST', path, { body });
  }
  put(path, body) {
    return this.request('PUT', path, { body });
  }

  /** Upload image files ({ buffer, filename, type }) to the media library. Returns the created media items. */
  async uploadImages(files, { folder = 'products', alt = '' } = {}) {
    const form = new FormData();
    for (const f of files) form.append('files', new Blob([f.buffer], { type: f.type }), f.filename);
    form.append('folder', folder);
    if (alt) form.append('alt', alt);
    const data = await this.request('POST', '/admin/media/upload', { form });
    return data?.items || [];
  }

  /** For tests: whether a session is held (never exposes the cookie itself). */
  get signedIn() {
    return Boolean(this.#cookie);
  }

  toJSON() {
    return { baseUrl: this.baseUrl, signedIn: this.signedIn };
  }
}

export { plural };
