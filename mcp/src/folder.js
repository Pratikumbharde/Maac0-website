// Read a LOCAL project folder and turn it into a draft product (same shape as POST /api/admin/import/read).
// Read-only. Never leaves the folder (real paths are checked, links are not followed), skips node_modules/.git
// and other tool folders, never opens .env files or anything that looks like a secret, and caps sizes and counts.
import fs from 'node:fs/promises';
import path from 'node:path';
import { Maac0Error } from './client.js';
import { isImageName, isInside, MAX_IMAGE_BYTES } from './images.js';

export const LIMITS = {
  maxEntries: 4000, // files + folders looked at while scanning
  maxDepth: 5,
  maxTextBytes: 256 * 1024, // per text file read
  snippetChars: 4000,
  maxImageCandidates: 30,
  maxItems: 12, // features / steps / questions taken from a page
};

const SKIP_DIRS = new Set([
  'node_modules', 'bower_components', 'jspm_packages', 'vendor', '.git', '.hg', '.svn', '.next', '.nuxt', '.svelte-kit',
  '.vercel', '.netlify', '.turbo', '.cache', '.parcel-cache', '.idea', '.vscode', 'coverage', '__pycache__', 'venv',
  '.venv', 'env', 'secrets', 'private', '.aws', '.ssh', '.gnupg', 'tmp', 'temp', 'logs',
]);

/** Files we never open (or even list), whatever their extension. */
export function looksSecret(name) {
  const n = name.toLowerCase();
  return (
    n.startsWith('.env') || n.endsWith('.env') || n.startsWith('.') && !['.well-known'].includes(n) ||
    /(secret|credential|passw|token|apikey|api[-_]key|private[-_]?key|service[-_]?account)/.test(n) ||
    /\.(pem|key|p12|pfx|crt|cer|der|jks|keystore|kdbx|asc|gpg|ppk)$/.test(n) ||
    /^(id_rsa|id_dsa|id_ecdsa|id_ed25519)/.test(n) ||
    ['.npmrc', '.netrc', '.pypirc', '.htpasswd', 'auth.json', 'firebase-adminsdk.json'].includes(n)
  );
}

const MANIFEST_FILES = ['maac0.json', 'public/maac0.json', 'static/maac0.json', '.well-known/maac0.json', 'dist/maac0.json'];
const HTML_FILES = ['index.html', 'public/index.html', 'dist/index.html', 'src/index.html', 'build/index.html', 'out/index.html'];
const MATURITY = ['live', 'beta', 'coming_soon', 'internal'];
/** Section names used by the website's importer; re-importing replaces sections with the same type + name. */
export const SECTION_NAMES = { featuresGrid: 'Features (from website)', workflow: 'Steps (from website)', faq: 'Questions (from website)', cta: 'Closing banner (from website)' };

// ---------- small text helpers ----------
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…', middot: '·', copy: '©', reg: '®', trade: '™', rarr: '→', larr: '←', darr: '↓', uarr: '↑' };
export function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try {
        return String.fromCodePoint(code);
      } catch {
        return m;
      }
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}
export const stripTags = (html) =>
  decodeEntities(String(html).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const clip = (s, n) => (s && s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s || '');
export const slugify = (s) =>
  String(s || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
const isHttp = (u) => typeof u === 'string' && /^https?:\/\//i.test(u.trim());

// ---------- HTML ----------
function attr(tag, name) {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? decodeEntities(m[2] ?? m[3] ?? m[4] ?? '') : '';
}
function meta(html, key) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    if (attr(tag, 'name').toLowerCase() === key || attr(tag, 'property').toLowerCase() === key) return attr(tag, 'content').trim();
  }
  return '';
}
function linkHref(html, rel) {
  for (const tag of html.match(/<link\b[^>]*>/gi) || []) if (attr(tag, 'rel').toLowerCase().split(/\s+/).includes(rel)) return attr(tag, 'href');
  return '';
}

/** Pairs of (h3 title, first paragraph after it) inside a block of HTML. */
function titledItems(block) {
  const out = [];
  const rx = /<h[34]\b[^>]*>([\s\S]*?)<\/h[34]>([\s\S]*?)(?=<h[234]\b|$)/gi;
  let m;
  while ((m = rx.exec(block)) && out.length < LIMITS.maxItems) {
    const title = stripTags(m[1]);
    const p = m[2].match(/<p\b[^>]*>([\s\S]*?)<\/p>/i);
    if (title) out.push({ title: clip(title, 160), description: clip(p ? stripTags(p[1]) : '', 1000) });
  }
  return out;
}

export function parseHtml(html) {
  const clean = html.replace(/<!--[\s\S]*?-->/g, '');
  const body = clean.replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ');
  const title = stripTags(clean.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
  const h1 = stripTags(body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '');
  const headings = [...body.matchAll(/<h([23])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m) => stripTags(m[2])).filter(Boolean).slice(0, 40);
  const info = {
    title,
    metaDescription: meta(clean, 'description'),
    ogTitle: meta(clean, 'og:title'),
    ogDescription: meta(clean, 'og:description'),
    ogImage: meta(clean, 'og:image'),
    ogUrl: meta(clean, 'og:url'),
    canonical: linkHref(clean, 'canonical'),
    h1,
    headings,
    text: clip(stripTags(body.match(/<body\b[^>]*>([\s\S]*)<\/body>/i)?.[1] || body), LIMITS.snippetChars),
  };

  // Sections we can recognise on a typical product landing page.
  const features = [];
  const steps = [];
  const faq = [];
  for (const m of body.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/gi)) {
    const id = attr(`<x ${m[1]}>`, 'id');
    const inner = m[2];
    const h2 = stripTags(inner.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i)?.[1] || '');
    const eyebrow = stripTags(inner.match(/<p\b[^>]*class\s*=\s*["'][^"']*eyebrow[^"']*["'][^>]*>([\s\S]*?)<\/p>/i)?.[1] || '');
    const label = `${id} ${eyebrow} ${h2}`.toLowerCase();
    if (!features.length && /feature/.test(label)) features.push({ heading: h2 || 'Features', eyebrow, items: titledItems(inner) });
    else if (!steps.length && /(how it works|how-it-works|\bhow\b|steps?\b|process|getting started)/.test(label)) steps.push({ heading: h2 || 'How it works', eyebrow, items: titledItems(inner) });
    else if (!faq.length && /(faq|question)/.test(label) && !/<details\b/i.test(inner)) {
      faq.push({ heading: h2 || 'Frequently asked questions', items: titledItems(inner).map((x) => ({ question: x.title, answer: x.description })) });
    }
  }
  const details = [...body.matchAll(/<details\b[^>]*>\s*<summary\b[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi)]
    .map((m) => ({ question: clip(stripTags(m[1]), 300), answer: clip(stripTags(m[2]), 5000) }))
    .filter((x) => x.question && x.answer)
    .slice(0, LIMITS.maxItems);
  if (details.length) {
    const faqSection = body.match(/<section\b[^>]*>(?:(?!<\/section>)[\s\S])*?<details\b/i)?.[0] || '';
    faq.push({ heading: stripTags(faqSection.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i)?.[1] || '') || 'Frequently asked questions', items: details });
  }
  return { info, features: features[0], steps: steps[0], faq: faq[0] };
}

// ---------- manifest ----------
const str = (v, max) => (typeof v === 'string' ? clip(v.trim(), max) : '');
const linkOf = (l) => (l && typeof l === 'object' ? { label: str(l.label, 80), url: str(l.url, 2000) } : undefined);

/** Map a parsed maac0.json manifest to { product, images, sections, warnings }. */
export function manifestToDraft(m) {
  const warnings = [];
  if (!m || typeof m !== 'object' || Array.isArray(m)) return { product: {}, images: {}, sections: [], warnings: ['maac0.json is not a JSON object, so it was ignored.'] };
  const product = {};
  for (const [k, max] of [['name', 120], ['slug', 100], ['tagline', 300], ['description', 20000], ['websiteUrl', 2000], ['demoUrl', 2000], ['category', 120]]) {
    const v = str(m[k], max);
    if (v) product[k] = v;
  }
  if (product.slug) product.slug = slugify(product.slug);
  if (m.maturity !== undefined) {
    const mat = String(m.maturity).trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (MATURITY.includes(mat)) product.maturity = mat;
    else warnings.push(`maac0.json: maturity "${m.maturity}" is not one of ${MATURITY.join(', ')}, so it was left out.`);
  }
  if (Array.isArray(m.tags)) product.tags = m.tags.filter((t) => typeof t === 'string' && t.trim()).map((t) => clip(t.trim(), 40)).slice(0, 30);
  if (m.cta && typeof m.cta === 'object') {
    const cta = { primary: linkOf(m.cta.primary), secondary: linkOf(m.cta.secondary) };
    if (cta.primary || cta.secondary) product.cta = JSON.parse(JSON.stringify(cta));
  }
  if (m.seo && typeof m.seo === 'object') {
    const seo = { title: str(m.seo.title, 120), description: str(m.seo.description, 320) };
    if (seo.title || seo.description) product.seo = seo;
  }
  const images = {};
  if (str(m.logo, 2000)) images.logo = m.logo.trim();
  if (str(m.coverImage, 2000)) images.coverImage = m.coverImage.trim();

  // Same mapping and section names as the website's importer (server/src/lib/productImport.js), so importing again
  // later replaces these sections instead of adding copies. Lists may be an array or { eyebrow, heading, intro, items }.
  const sections = [];
  const listOf = (v) => (Array.isArray(v) ? { items: v } : v && typeof v === 'object' ? v : null);
  const head = (o) => ({ ...(str(o.eyebrow, 120) && { eyebrow: str(o.eyebrow, 120) }), ...(str(o.heading, 200) && { heading: str(o.heading, 200) }), ...(str(o.intro, 1000) && { intro: str(o.intro, 1000) }) });
  const arr = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
  const f = listOf(m.features);
  const features = arr(f?.items).slice(0, 40).map((x) => ({ ...(str(x.icon, 16) && { icon: [...x.icon.trim()].slice(0, 4).join('').slice(0, 16) }), title: str(x.title, 160), description: str(x.description, 1000) })).filter((x) => x.title);
  if (features.length) sections.push({ type: 'featuresGrid', name: SECTION_NAMES.featuresGrid, data: { ...head(f), items: features } });
  const st = listOf(m.steps);
  const steps = arr(st?.items).slice(0, 20).map((x) => ({ title: str(x.title, 160), description: str(x.description, 1000) })).filter((x) => x.title);
  if (steps.length) sections.push({ type: 'workflow', name: SECTION_NAMES.workflow, data: { ...head(st), steps } });
  const q = listOf(m.faq);
  const faq = arr(q?.items).slice(0, 50).map((x) => ({ question: str(x.question, 300), answer: str(x.answer, 5000) })).filter((x) => x.question && x.answer);
  if (faq.length) sections.push({ type: 'faq', name: SECTION_NAMES.faq, data: { ...head(q), items: faq } });
  const b = m.banner && typeof m.banner === 'object' ? m.banner : null;
  if (b && str(b.heading, 200)) {
    const data = { ...(str(b.eyebrow, 120) && { eyebrow: str(b.eyebrow, 120) }), heading: str(b.heading, 200), body: str(b.body, 1000) };
    const p = linkOf(b.primary) || product.cta?.primary;
    const s2 = linkOf(b.secondary) || product.cta?.secondary;
    if (p?.label && p?.url) data.primaryCta = p;
    if (s2?.label && s2?.url) data.secondaryCta = s2;
    sections.push({ type: 'cta', name: SECTION_NAMES.cta, data });
  }
  return { product, images, sections, warnings };
}

// ---------- file system ----------
async function readTextCapped(abs, root) {
  const real = await fs.realpath(abs);
  if (!isInside(real, root)) throw new Maac0Error('A file pointed outside the project folder, so it was skipped.');
  const fh = await fs.open(real, 'r');
  try {
    const st = await fh.stat();
    const n = Math.min(st.size, LIMITS.maxTextBytes);
    const buf = Buffer.alloc(n);
    await fh.read(buf, 0, n, 0);
    return { text: buf.toString('utf8').replace(/^\uFEFF/, ''), truncated: st.size > n, size: st.size };
  } finally {
    await fh.close();
  }
}

/** List files (not following links) up to the limits. */
async function scan(root) {
  const files = [];
  let seen = 0;
  let capped = false;
  const queue = [{ dir: root, rel: '', depth: 0 }];
  while (queue.length) {
    const { dir, rel, depth } = queue.shift();
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      if (++seen > LIMITS.maxEntries) {
        capped = true;
        break;
      }
      if (e.isSymbolicLink()) continue;
      const relPath = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        const lower = e.name.toLowerCase();
        if (SKIP_DIRS.has(lower) || (lower.startsWith('.') && lower !== '.well-known')) continue;
        if (depth + 1 <= LIMITS.maxDepth) queue.push({ dir: path.join(dir, e.name), rel: relPath, depth: depth + 1 });
      } else if (e.isFile() && !looksSecret(e.name)) {
        files.push({ rel: relPath, abs: path.join(dir, e.name), name: e.name });
      }
    }
    if (capped) break;
  }
  return { files, capped };
}

function scoreLogo(rel) {
  const n = rel.toLowerCase();
  const base = path.basename(n);
  let s = 0;
  if (/logo/.test(base)) s += 10;
  if (/wordmark|full|horizontal|text/.test(base)) s -= 4;
  if (/apple-touch-icon|icon-512|icon-192|favicon-192|android-chrome-512|android-chrome-192/.test(base)) s += 6;
  else if (/icon|favicon/.test(base)) s += 3;
  if (/(cover|screenshot|hero|(^|[-_.])og([-_.]|$)|banner|mockup)/.test(base)) s -= 10;
  if (/(brand|logo|assets|public|static)/.test(path.dirname(n))) s += 1;
  return s;
}
function scoreCover(rel) {
  const n = rel.toLowerCase();
  const base = path.basename(n);
  let s = 0;
  if (/(cover|screenshot|screen-shot|hero|preview|og[-_]?image|social|banner|mockup|showcase)/.test(base)) s += 10;
  if (/(screenshots?|screens|preview)/.test(path.dirname(n))) s += 5;
  if (/(logo|icon|favicon|wordmark|sprite|avatar)/.test(base)) s -= 20;
  return s;
}

/**
 * Read a project folder and build a draft product.
 * @returns {Promise<{source, folder, product, images, sections, warnings, snippets, imageCandidates, filesRead}>}
 */
export async function readProjectFolder(inputPath) {
  if (typeof inputPath !== 'string' || !inputPath.trim()) throw new Maac0Error('Please give the full path of the project folder, for example D:\\projects\\taskpilot.');
  const wanted = path.resolve(inputPath.trim().replace(/^file:\/\/\/?/i, ''));
  let root;
  try {
    root = await fs.realpath(wanted);
  } catch {
    throw new Maac0Error(`The folder "${wanted}" was not found on this computer. Check the path and try again.`);
  }
  const st = await fs.stat(root);
  if (!st.isDirectory()) throw new Maac0Error(`"${wanted}" is a file, not a folder. Give the project's folder instead.`);
  if (path.parse(root).root === root || root === path.resolve(process.env.USERPROFILE || process.env.HOME || '/__none__')) {
    throw new Maac0Error('That is a whole drive or your home folder. Please give the project\'s own folder instead.');
  }

  const { files, capped } = await scan(root);
  const byRel = new Map(files.map((f) => [f.rel.toLowerCase(), f]));
  const warnings = [];
  const filesRead = [];
  if (capped) warnings.push(`The folder is very large; only the first ${LIMITS.maxEntries} files and folders were looked at.`);
  const read = async (f) => {
    try {
      const r = await readTextCapped(f.abs, root);
      filesRead.push(f.rel);
      if (r.truncated) warnings.push(`${f.rel} is large; only its first ${LIMITS.maxTextBytes / 1024} KB was read.`);
      return r.text;
    } catch (err) {
      warnings.push(`${f.rel} could not be read (${err instanceof Maac0Error ? err.message : err.code || 'error'}).`);
      return null;
    }
  };

  // 1. maac0.json
  let manifestDraft = null;
  let manifestRaw = '';
  let manifestFile = null;
  for (const name of MANIFEST_FILES) {
    const f = byRel.get(name);
    if (!f) continue;
    manifestFile = f;
    manifestRaw = (await read(f)) || '';
    try {
      manifestDraft = manifestToDraft(JSON.parse(manifestRaw));
      warnings.push(...manifestDraft.warnings);
    } catch {
      warnings.push(`${f.rel} is not valid JSON, so it was ignored. Fix it so the next import can use it.`);
    }
    break;
  }

  // 2. package.json
  let pkg = null;
  const pkgFile = byRel.get('package.json');
  if (pkgFile) {
    try {
      const j = JSON.parse((await read(pkgFile)) || '');
      pkg = { name: str(j.name, 200), description: str(j.description, 2000), homepage: str(j.homepage, 2000), version: str(j.version, 40), keywords: Array.isArray(j.keywords) ? j.keywords.filter((k) => typeof k === 'string').slice(0, 30) : [] };
    } catch {
      warnings.push('package.json is not valid JSON, so it was ignored.');
    }
  }

  // 3. README
  let readme = '';
  const readmeFile = files.find((f) => !f.rel.includes('/') && /^readme(\.(md|markdown|txt|rst))?$/i.test(f.name));
  if (readmeFile) readme = (await read(readmeFile)) || '';

  // 4. index.html
  let html = null;
  let htmlFile = null;
  for (const name of HTML_FILES) {
    const f = byRel.get(name);
    if (!f) continue;
    const text = await read(f);
    if (text) {
      html = parseHtml(text);
      htmlFile = f;
      break;
    }
  }

  // ---------- build the draft ----------
  const info = html?.info || {};
  const titleParts = (info.ogTitle || info.title || '').split(/\s+[—–|-]\s+|\s*\|\s*/).map((s) => s.trim()).filter(Boolean);
  const readmeTitle = readme.match(/^#\s+(.+)$/m)?.[1]?.split(/\s+[—–|-]\s+/)[0]?.trim() || '';
  const readmePara = (readme.replace(/^#.*$/gm, '').split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim()).find((p) => p.length > 30 && !/^[-*>|`!\[]/.test(p)) || '').replace(/[*_`]/g, '');
  const pkgNice = pkg?.name ? pkg.name.replace(/^@[^/]+\//, '').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '';

  const product = {};
  const m = manifestDraft?.product || {};
  product.name = m.name || titleParts[0] || readmeTitle || pkgNice || path.basename(root);
  product.slug = m.slug || slugify(product.name);
  product.tagline = m.tagline || clip(info.ogDescription || (titleParts.length > 1 ? titleParts.slice(1).join(' — ') : '') || pkg?.description || '', 300);
  product.description = m.description || info.metaDescription || pkg?.description || readmePara || '';
  const site = m.websiteUrl || (isHttp(pkg?.homepage) ? pkg.homepage : '') || (isHttp(info.canonical) ? info.canonical : '') || (isHttp(info.ogUrl) ? info.ogUrl : '');
  if (site) product.websiteUrl = site;
  for (const k of ['demoUrl', 'maturity', 'category', 'cta', 'seo']) if (m[k]) product[k] = m[k];
  product.tags = m.tags || (pkg?.keywords?.length ? pkg.keywords.map((k) => clip(k, 40)).slice(0, 30) : []);
  if (!product.seo && (info.title || info.metaDescription)) product.seo = { title: clip(info.title, 120), description: clip(info.metaDescription, 320) };
  if (!product.websiteUrl) warnings.push('No website address was found. That is fine: the product can be imported from this folder. Add one later if the product gets a website.');
  if (!m.category) warnings.push('No category was found. Use maac0_list_categories and ask the user which one fits.');
  if (!m.maturity) warnings.push('The product stage (live, beta, coming_soon or internal) is unknown. Ask the user, or leave it out.');

  // Sections
  let sections = manifestDraft?.sections || [];
  if (!sections.length && html) {
    if (html.features?.items.length) sections.push({ type: 'featuresGrid', name: SECTION_NAMES.featuresGrid, data: { heading: html.features.heading, ...(html.features.eyebrow && { eyebrow: html.features.eyebrow }), items: html.features.items } });
    if (html.steps?.items.length) sections.push({ type: 'workflow', name: SECTION_NAMES.workflow, data: { heading: html.steps.heading, ...(html.steps.eyebrow && { eyebrow: html.steps.eyebrow }), steps: html.steps.items } });
    if (html.faq?.items.length) sections.push({ type: 'faq', name: SECTION_NAMES.faq, data: { heading: html.faq.heading, items: html.faq.items } });
  }

  // Images
  const imageFiles = [];
  for (const f of files) {
    if (!isImageName(f.name)) continue;
    try {
      const s = await fs.stat(f.abs);
      if (s.size > 0 && s.size <= MAX_IMAGE_BYTES) imageFiles.push({ ...f, size: s.size });
    } catch {
      /* ignore */
    }
  }
  const resolveLocal = (ref, baseDir = '') => {
    if (!ref || isHttp(ref) || /^(data|javascript):/i.test(ref)) return null;
    const rel = path.posix.normalize(path.posix.join(baseDir, ref.replace(/^\.?\//, '').split(/[?#]/)[0])).toLowerCase();
    return imageFiles.find((f) => f.rel.toLowerCase() === rel) || null;
  };
  const images = {};
  const mi = manifestDraft?.images || {};
  const manifestDir = manifestFile ? path.posix.dirname(manifestFile.rel).replace(/^\.$/, '') : '';
  for (const k of ['logo', 'coverImage']) {
    if (!mi[k]) continue;
    if (isHttp(mi[k])) images[k] = mi[k];
    else {
      const f = resolveLocal(mi[k], manifestDir) || resolveLocal(mi[k]);
      if (f) images[k] = f.abs;
      else warnings.push(`maac0.json names ${k} "${mi[k]}", but that picture is not in the folder.`);
    }
  }
  const htmlDir = htmlFile ? path.posix.dirname(htmlFile.rel).replace(/^\.$/, '') : '';
  if (!images.coverImage && info.ogImage) {
    const f = resolveLocal(info.ogImage, htmlDir);
    if (f) images.coverImage = f.abs;
    else if (isHttp(info.ogImage)) images.coverImage = info.ogImage;
  }
  if (!images.logo) {
    const best = imageFiles.map((f) => ({ f, s: scoreLogo(f.rel) })).filter((x) => x.s >= 5).sort((a, b) => b.s - a.s || b.f.size - a.f.size)[0];
    if (best) images.logo = best.f.abs;
  }
  if (!images.coverImage) {
    const ranked = imageFiles.filter((f) => f.abs !== images.logo).map((f) => ({ f, s: scoreCover(f.rel) })).sort((a, b) => b.s - a.s || b.f.size - a.f.size);
    if (ranked[0]?.s >= 5) images.coverImage = ranked[0].f.abs;
    else if (ranked[0] && ranked[0].s >= 0 && ranked[0].f.size >= 20 * 1024) {
      images.coverImage = ranked[0].f.abs;
      warnings.push(`No picture is clearly named as a cover or screenshot; guessed ${ranked[0].f.rel}. Check it with the user.`);
    }
  }
  if (!images.logo) warnings.push('No logo picture was found in the folder.');
  if (!images.coverImage) warnings.push('No cover picture or screenshot was found in the folder.');

  const imageCandidates = imageFiles
    .map((f) => ({ path: f.abs, relative: f.rel, sizeKB: Math.max(1, Math.round(f.size / 1024)), looksLike: scoreLogo(f.rel) >= 5 ? 'logo' : scoreCover(f.rel) >= 5 ? 'cover/screenshot' : 'picture' }))
    .sort((a, b) => b.sizeKB - a.sizeKB)
    .slice(0, LIMITS.maxImageCandidates);

  const snippets = {};
  if (manifestRaw) snippets.manifest = clip(manifestRaw, LIMITS.snippetChars);
  if (pkg) snippets.packageJson = pkg;
  if (readme) snippets.readme = clip(readme, LIMITS.snippetChars);
  if (html) snippets.indexHtml = { file: htmlFile.rel, ...info };

  // Source files that usually hold the real product content (texts, features, plans, FAQ). The assistant should
  // read these with its own file tools to write a complete, accurate draft before importing.
  const CONTENT_RE = /(^|\/)(content|copy|config|brand|site|pages?|landing|marketing|i18n|locales?|data|constants|features?|pricing|plans?|faq|docs?)(\/|\.|-|_|$)/i;
  const SKIP_RE = /(^|\/)(tests?|__tests__|spec|e2e|dist|build|coverage|vendor|migrations?)(\/|$)|\.(test|spec)\.|\.min\./i;
  const contentFiles = files
    .filter((x) => /\.(jsx?|tsx?|json|md|mdx|ya?ml|html?|vue|svelte)$/i.test(x.name) && !looksSecret(x.name) && !SKIP_RE.test(x.rel) && CONTENT_RE.test(x.rel))
    .map((x) => x.rel)
    .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b))
    .slice(0, 40);

  return {
    source: manifestDraft ? 'manifest' : 'folder',
    contentFiles,
    nextStep: contentFiles.length
      ? 'This draft only uses the README, package.json, index.html and maac0.json. Read the contentFiles (with your own file tools) for the real product texts, features, steps, plans and FAQ, improve the draft, show it to the user, then call maac0_import_product. Never include placeholder numbers, quotes or prices marked as placeholders.'
      : 'Improve the draft with the user, then call maac0_import_product.',
    folder: root,
    product,
    images,
    sections,
    warnings,
    snippets,
    imageCandidates,
    filesRead,
  };
}
