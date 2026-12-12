/** Admin-only helpers. */

export const getIn = (obj, path) => {
  if (!path) return obj;
  return String(path)
    .split('.')
    .reduce((o, k) => (o == null ? undefined : o[k]), obj);
};

export const setIn = (obj, path, value) => {
  const keys = String(path).split('.');
  const [head, ...rest] = keys;
  const base = Array.isArray(obj) ? [...obj] : { ...(obj || {}) };
  base[head] = rest.length ? setIn(base[head], rest.join('.'), value) : value;
  return base;
};

/** Permission check: '*' = all, write implies read. */
export const hasPerm = (perms = [], needed) => {
  if (!needed) return true;
  if (perms.includes('*') || perms.includes(needed)) return true;
  return needed.endsWith(':read') && perms.includes(needed.replace(':read', ':write'));
};

/** Mongo refs may arrive populated ({_id,...}) or as ids. */
export const idOf = (v) => (v && typeof v === 'object' ? v._id : v || '');
export const idsOf = (arr) => (Array.isArray(arr) ? arr.map(idOf).filter(Boolean) : []);

export const slugify = (s = '') =>
  String(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);

export const labelOf = (o) => (o ? o.name || o.title || o.email || o.label || o.slug || '' : '');

export const STATUS_OPTIONS = [
  { value: 'draft', label: 'Hidden (draft)' },
  { value: 'published', label: 'Live on the website' },
  { value: 'archived', label: 'Archived (hidden)' },
];

export const MATURITY_OPTIONS = [
  { value: 'live', label: 'Live' },
  { value: 'beta', label: 'Beta (still being tested)' },
  { value: 'coming_soon', label: 'Coming soon' },
  { value: 'internal', label: 'Only for our team (not listed)' },
];

/** Progress of an enquiry. Values are stored as-is; labels are what the team sees. */
const LEAD_STATUS_LABELS = { new: 'New', contacted: 'Contacted', qualified: 'Interested', won: 'Became a customer', lost: 'Not interested', closed: 'Closed' };
export const LEAD_STATUS_OPTIONS = ['new', 'contacted', 'qualified', 'won', 'lost', 'closed'].map((v) => ({
  value: v,
  label: LEAD_STATUS_LABELS[v],
}));

export const formatBytes = (n = 0) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Strip server-managed fields before re-sending a document. */
export const stripMeta = (doc = {}) => {
  // eslint-disable-next-line no-unused-vars
  const { _id, __v, createdAt, updatedAt, publishedAt, ...rest } = doc;
  return rest;
};

export const timeAgo = (d) => {
  if (!d) return '';
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`;
  return new Date(d).toLocaleDateString();
};
