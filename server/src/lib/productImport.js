// "Import from a website": read a product project's own website (its maac0.json manifest, or else the HTML page)
// and turn it into MAAC0 product fields, pictures and page sections. See docs/PRODUCT-MANIFEST.md.
import * as cheerio from 'cheerio';
import { safeFetch, assertPublicUrl, FetchBlockedError } from './safeFetch.js';
import { slugify } from './util.js';
import { sectionDataSchemas, url as urlSchema } from '../validators/schemas.js';
import { MATURITY } from '../models/catalog.js';

export const LIMITS = { html: 2 * 1024 * 1024, manifest: 256 * 1024, image: 8 * 1024 * 1024 };
export const IMPORT_FIELDS = ['name', 'slug', 'tagline', 'description', 'websiteUrl', 'demoUrl', 'maturity', 'tags', 'category', 'cta', 'seo'];
/** Names given to imported sections. "Update from website" replaces a section with the same type and name. */
export const SECTION_NAMES = { featuresGrid: 'Features (from website)', workflow: 'Steps (from website)', faq: 'Questions (from website)', cta: 'Closing banner (from website)' };

/* ---------------- small text helpers ---------------- */
const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
/** Collapse spaces and cut to `max` characters, preferring a sentence or word boundary. */
export function clip(s, max) {
  const t = squash(s);
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sentence = cut.lastIndexOf('. ');
  if (sentence > max * 0.5) return cut.slice(0, sentence + 1);
  const word = cut.lastIndexOf(' ');
  return (word > max * 0.6 ? cut.slice(0, word) : cut).replace(/[\s,;:–—-]+$/, '');
}
/** The button used when a website has none: opens the MAAC0 contact form with the product chosen. */
export const defaultCta = (slug) => ({ label: 'Request a demo', url: `/contact?type=demo&product=${slug}` });
const isStr = (v) => typeof v === 'string' && v.trim() !== '';

/** Absolute http(s) link, or null. */
function absHttp(href, base) {
  if (!isStr(href)) return null;
  try {
    const u = new URL(href.trim(), base);
    if (!['http:', 'https:'].includes(u.protocol)) return null;
    return u.toString();
  } catch {
    return null;
  }
}
/** A button/link value valid for MAAC0: '/page' (a MAAC0 page), https://…, mailto:, tel:. Relative links resolve against base. */
function linkValue(v, base, { siteRelative }) {
  if (!isStr(v)) return '';
  const t = v.trim();
  if (/^(mailto:|tel:)/i.test(t)) return urlSchema.safeParse(t).success ? t : '';
  if (siteRelative && /^\/(?!\/)/.test(t)) return t.slice(0, 2000);
  const a = absHttp(t, base);
  return a && a.length <= 2000 ? a : '';
}
const samePage = (a, b) => {
  try {
    const x = new URL(a), y = new URL(b);
    return x.origin === y.origin && x.pathname.replace(/\/$/, '') === y.pathname.replace(/\/$/, '') && x.search === y.search;
  } catch {
    return false;
  }
};

/** Accept "taskpilot.app" as https://taskpilot.app; anything with another scheme is kept (and then refused). */
export function normalizeInputUrl(raw) {
  const t = String(raw ?? '').trim();
  if (!t) throw new FetchBlockedError('Please paste the link of the website.');
  if (t.length > 2000) throw new FetchBlockedError('This link is too long.');
  if (/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[^/:]+\.[^/:]+:\d+/.test(t)) return t;
  return `https://${t.replace(/^\/+/, '')}`;
}

/* ---------------- sections ---------------- */
/** Keep only sections whose data passes this project's section schema. */
function finishSections(candidates, warnings) {
  const out = [];
  for (const s of candidates) {
    if (!s) continue;
    const r = sectionDataSchemas[s.type].safeParse(s.data);
    if (r.success) out.push({ type: s.type, name: s.name || SECTION_NAMES[s.type] || s.type, data: r.data });
    else warnings.push(`Part of the website (${SECTION_NAMES[s.type] || s.type}) could not be used, so it was left out.`);
  }
  return out;
}

const listOf = (v) => (Array.isArray(v) ? { items: v } : v && typeof v === 'object' ? v : null);
const head = (o) => ({
  ...(isStr(o.eyebrow) && { eyebrow: clip(o.eyebrow, 120) }),
  ...(isStr(o.heading) && { heading: clip(o.heading, 200) }),
  ...(isStr(o.intro) && { intro: clip(o.intro, 1000) }),
});

/* ---------------- manifest ---------------- */
function mapManifest(m, manifestUrl, pageUrl) {
  const warnings = [];
  const base = manifestUrl;
  const name = clip(m.name, 120);
  let maturity = 'coming_soon';
  if (isStr(m.maturity)) {
    const v = m.maturity.trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (MATURITY.includes(v)) maturity = v;
    else warnings.push(`The product stage “${clip(m.maturity, 40)}” is not known, so it is set to “Coming soon”. Allowed: live, beta, coming_soon, internal.`);
  } else warnings.push('The file does not say the product stage, so it is set to “Coming soon”. Change it if customers can already use it.');

  const btn = (b) => (b && typeof b === 'object' ? { label: clip(b.label, 80), url: linkValue(b.url, base, { siteRelative: true }) } : { label: '', url: '' });
  const cta = { primary: btn(m.cta?.primary), secondary: btn(m.cta?.secondary) };
  if (!cta.primary.label || !cta.primary.url) {
    cta.primary = defaultCta(slugify(isStr(m.slug) ? m.slug : name));
    warnings.push('No main button given (cta.primary), so a “Request a demo” button that opens your contact form is used.');
  }
  const tags = Array.isArray(m.tags) ? [...new Set(m.tags.filter(isStr).map((t) => clip(t, 40)))].slice(0, 30) : [];

  const product = {
    name,
    slug: slugify(isStr(m.slug) ? m.slug : name),
    tagline: clip(m.tagline, 300),
    description: isStr(m.description) ? m.description.trim().slice(0, 20000) : '',
    websiteUrl: absHttp(m.websiteUrl, base) || pageUrl || new URL('/', base).toString(),
    demoUrl: linkValue(m.demoUrl, base, { siteRelative: true }),
    maturity,
    tags,
    category: isStr(m.category) ? clip(m.category, 120) : null,
    cta,
    seo: { title: clip(m.seo?.title, 120), description: clip(m.seo?.description, 320) },
  };
  const images = { logo: absHttp(m.logo, base), coverImage: absHttp(m.coverImage, base) };

  const candidates = [];
  const f = listOf(m.features);
  if (f?.items?.length) {
    candidates.push({
      type: 'featuresGrid',
      data: { ...head(f), items: f.items.filter((x) => isStr(x?.title)).slice(0, 40).map((x) => ({ ...(isStr(x.icon) && { icon: [...x.icon.trim()].slice(0, 4).join('').slice(0, 16) }), title: clip(x.title, 160), description: clip(x.description, 1000) })) },
    });
  }
  const st = listOf(m.steps);
  if (st?.items?.length) {
    candidates.push({ type: 'workflow', data: { ...head(st), steps: st.items.filter((x) => isStr(x?.title)).slice(0, 20).map((x) => ({ title: clip(x.title, 160), description: clip(x.description, 1000) })) } });
  }
  const q = listOf(m.faq);
  if (q?.items?.length) {
    candidates.push({
      type: 'faq',
      data: { ...head(q), items: q.items.filter((x) => isStr(x?.question) && isStr(x?.answer)).slice(0, 50).map((x) => ({ question: clip(x.question, 300), answer: String(x.answer).trim().slice(0, 5000) })) },
    });
  }
  const b = m.banner && typeof m.banner === 'object' ? m.banner : null;
  if (b && isStr(b.heading)) {
    const p = b.primary ? btn(b.primary) : cta.primary;
    const s = b.secondary ? btn(b.secondary) : cta.secondary;
    candidates.push({ type: 'cta', data: { ...(isStr(b.eyebrow) && { eyebrow: clip(b.eyebrow, 120) }), heading: clip(b.heading, 200), body: clip(b.body, 1000), primaryCta: p, secondaryCta: s } });
  }
  return { product, images, candidates, warnings };
}

/* ---------------- HTML page ---------------- */
const SEP = /\s+[—–|·:•-]\s+/;
const firstPart = (s) => squash(String(s || '').split(SEP)[0]);

function mapPage(html, pageUrl) {
  const $ = cheerio.load(html);
  $('script, style, noscript, template, svg, iframe').remove();
  $('br').replaceWith(' ');
  const txt = (el) => squash($(el).text());
  const meta = (sel) => squash($(sel).first().attr('content') || '');
  const warnings = [];

  const title = txt($('head > title').first().length ? $('head > title').first() : $('title').first());
  const ogTitle = meta('meta[property="og:title"]');
  const ogSite = meta('meta[property="og:site_name"]');
  const metaDesc = meta('meta[name="description"]');
  const ogDesc = meta('meta[property="og:description"]') || meta('meta[name="twitter:description"]');
  const ogImage = $('meta[property="og:image"], meta[property="og:image:url"], meta[property="og:image:secure_url"], meta[name="twitter:image"], meta[name="twitter:image:src"]').first().attr('content');
  const h1El = $('h1').first();
  const h1 = txt(h1El);

  // ---- name ----
  let name = ogSite || '';
  if (!name && title && ogTitle && firstPart(title).toLowerCase() === firstPart(ogTitle).toLowerCase()) name = firstPart(title);
  if (!name) name = firstPart(title) || firstPart(ogTitle) || h1;
  if (!name || name.length > 60) {
    const host = new URL(pageUrl).hostname.replace(/^www\./, '').split('.')[0];
    if (!name) warnings.push('No product name found on the website. Please type the name.');
    name = name ? clip(name, 60) : host.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
  name = clip(name, 120);

  // ---- lead paragraph & short description ----
  let leadEl = $('p.lead, .lead p, p[class*="subtitle"], p[class*="intro"], p[class*="lede"]').first();
  if (!leadEl.length && h1El.length) leadEl = h1El.nextAll('p').filter((i, el) => txt(el).length >= 40).first();
  if (!leadEl.length && h1El.length) leadEl = h1El.parent().find('p').filter((i, el) => txt(el).length >= 40).first();
  const lead = leadEl.length ? txt(leadEl) : '';
  const tagline = clip(ogDesc || metaDesc || lead, 300);
  if (!tagline) warnings.push('No short description found. Please write one sentence that says what the product does.');

  // A short plain list right next to the lead text (for example "Boards, lists and calendar views").
  let bullets = [];
  if (leadEl.length) {
    const box = leadEl.parent();
    const ul = box.children('ul').first().length ? box.children('ul').first() : leadEl.nextAll('ul').first();
    const lis = ul.children('li');
    if (lis.length >= 2 && lis.length <= 8 && !ul.find('a').length) {
      bullets = lis.toArray().map((li) => txt(li)).filter((t) => t && t.length <= 140);
      if (bullets.length !== lis.length) bullets = [];
    }
  }
  let description = lead || metaDesc;
  if (description && bullets.length) description += `\n\n${bullets.map((b) => `- ${b}`).join('\n')}`;
  description = description.slice(0, 20000);

  // ---- logo: the largest app icon ----
  const icons = [];
  $('link[rel][href]').each((i, el) => {
    const rel = String($(el).attr('rel')).toLowerCase().split(/\s+/);
    if (!rel.some((r) => r === 'icon' || r === 'apple-touch-icon' || r === 'apple-touch-icon-precomposed')) return;
    const href = absHttp($(el).attr('href'), pageUrl);
    if (!href) return;
    const type = String($(el).attr('type') || '').toLowerCase();
    const isSvg = type.includes('svg') || /\.svg(\?|$)/i.test(href);
    const isIco = type.includes('icon') && !type.includes('png') || /\.ico(\?|$)/i.test(href);
    if (isIco) return; // .ico files cannot be stored as pictures
    const sizes = String($(el).attr('sizes') || '').toLowerCase();
    let size = Math.max(0, ...sizes.split(/\s+/).map((s) => Number(s.split('x')[0]) || 0));
    if (!size) size = rel.some((r) => r.startsWith('apple-touch-icon')) ? 180 : isSvg ? 64 : 16;
    icons.push({ href, size, isSvg });
  });
  icons.sort((a, b) => b.size - a.size || Number(a.isSvg) - Number(b.isSvg));
  const logo = icons.find((i) => i.size >= 48)?.href || null;
  if (!logo) warnings.push('No logo found on the website. Please add one (a square picture works best).');

  const coverImage = absHttp(ogImage, pageUrl);
  if (!coverImage) warnings.push('No main picture found — add one before putting the product live.');

  // ---- areas of the page ----
  const areas = $('section, article, [id]').toArray();
  const headingOf = (el) => squash(`${txt($(el).find('h2').first())} ${txt($(el).find('.eyebrow, .overline, .kicker, .label, .pill').first())}`);
  const findArea = (idRx, headRx) =>
    areas.find((el) => idRx.test($(el).attr('id') || '')) || areas.find((el) => (el.name || el.tagName) === 'section' && headRx.test(headingOf(el)));
  const areaHead = (el) => {
    const h2 = $(el).find('h2').first();
    const eyebrow = $(el).find('.eyebrow, .overline, .kicker').first();
    const intro = h2.nextAll('p').first();
    return {
      ...(eyebrow.length && txt(eyebrow) && { eyebrow: clip(txt(eyebrow), 120) }),
      ...(h2.length && txt(h2) && { heading: clip(txt(h2), 200) }),
      ...(intro.length && !intro.closest('article, li, .card').length && txt(intro) && { intro: clip(txt(intro), 1000) }),
    };
  };
  /** Cards: a small heading followed by a paragraph. */
  const cardsIn = (el) =>
    $(el)
      .find('h3, h4')
      .toArray()
      .map((h) => {
        const p = $(h).nextAll('p').first();
        const prev = $(h).prevAll().first();
        const icon = prev.length && !prev.is('h2, h3, h4, p, img') ? txt(prev) : '';
        return {
          ...(icon && icon.length <= 4 && !/[a-z0-9]/i.test(icon) && { icon }),
          title: clip(txt(h), 160),
          description: p.length ? clip(txt(p), 1000) : '',
        };
      })
      .filter((c) => c.title && c.description);

  const candidates = [];
  const fEl = findArea(/feature/i, /feature/i);
  const features = fEl ? cardsIn(fEl).slice(0, 40) : [];
  if (features.length >= 2) candidates.push({ type: 'featuresGrid', data: { ...areaHead(fEl), items: features } });
  else warnings.push('No list of features found. You can add “Feature cards” in the page editor.');

  const sEl = findArea(/^how|how-it-works|steps|getting-started|get-started/i, /how it works|steps|get(ting)? started/i);
  let steps = [];
  if (sEl) {
    const ol = $(sEl).find('ol').first();
    if (ol.length) {
      steps = ol
        .children('li')
        .toArray()
        .map((li) => {
          const h = $(li).find('h3, h4, strong, b').first();
          const p = $(li).find('p').first();
          if (h.length) return { title: clip(txt(h), 160), description: p.length ? clip(txt(p), 1000) : '' };
          const t = txt(li);
          return t.length <= 160 ? { title: t, description: '' } : null;
        })
        .filter((s) => s?.title);
    } else steps = cardsIn(sEl).map(({ title, description }) => ({ title, description }));
  }
  if (steps.length >= 2) candidates.push({ type: 'workflow', data: { ...areaHead(sEl), steps: steps.slice(0, 20) } });
  else warnings.push('No “how it works” steps found. You can add “Steps” in the page editor.');

  let faq = [];
  let faqEl = null;
  $('details').each((i, el) => {
    const s = $(el).children('summary').first();
    if (!s.length) return;
    const q = clip(txt(s), 300);
    const a = squash($(el).clone().children('summary').remove().end().text());
    if (q && a) {
      faq.push({ question: q, answer: a.slice(0, 5000) });
      faqEl ||= $(el).closest('section').get(0) || null;
    }
  });
  if (!faq.length) {
    const qEl = findArea(/faq|question/i, /faq|question/i);
    if (qEl) {
      faqEl = qEl;
      $(qEl).find('dt').each((i, dt) => {
        const dd = $(dt).nextAll('dd').first();
        if (dd.length && txt(dt) && txt(dd)) faq.push({ question: clip(txt(dt), 300), answer: txt(dd).slice(0, 5000) });
      });
      if (!faq.length) {
        $(qEl).find('h3, h4').each((i, h) => {
          const q = txt(h);
          const p = $(h).nextAll('p').first();
          if (q.endsWith('?') && p.length && txt(p)) faq.push({ question: clip(q, 300), answer: txt(p).slice(0, 5000) });
        });
      }
    }
  }
  faq = faq.slice(0, 50);
  if (faq.length) {
    const h = faqEl ? areaHead(faqEl) : {};
    delete h.intro;
    candidates.push({ type: 'faq', data: { ...h, items: faq } });
  } else warnings.push('No questions and answers found. You can add “Questions & answers” in the page editor.');

  // ---- links: demo, sign up, contact ----
  const links = { demo: [], signup: [], contact: [] };
  $('a[href]').each((i, a) => {
    const label = clip(txt(a), 80);
    const href = absHttp($(a).attr('href'), pageUrl);
    if (!label || !href || samePage(href, pageUrl)) return;
    if (/\bdemo\b|walkthrough|\btour\b|book a call/i.test(label)) links.demo.push({ label, url: href });
    else if (/sign ?up|get started|start (for )?free|free trial|try (it )?(for )?free|create (an )?account|register/i.test(label)) links.signup.push({ label, url: href });
    else if (/contact|talk to (sales|us)|get in touch/i.test(label)) links.contact.push({ label, url: href });
  });
  const demoUrl = links.demo[0]?.url || '';
  const buttons = [links.demo[0], links.signup[0], links.contact[0]].filter(Boolean);
  const cta = { primary: buttons[0] || defaultCta(slugify(name)), secondary: buttons[1] || { label: '', url: '' } };
  if (!buttons.length) warnings.push('No button links found (such as “Request a demo”). A “Request a demo” button that opens your contact form is used instead.');

  // ---- closing banner ----
  const bannerEl = $('section, div, aside')
    .toArray()
    .find((el) => String($(el).attr('class') || '').split(/\s+/).concat($(el).attr('id') || '').some((c) => /^(cta|cta-banner|cta-section|final|final-cta|call-to-action|closing)$/i.test(c)));
  if (bannerEl && !$(bannerEl).find('h1').length) {
    const h = $(bannerEl).find('h2, h3').first();
    const p = $(bannerEl).find('p').first();
    if (h.length && txt(h)) candidates.push({ type: 'cta', data: { heading: clip(txt(h), 200), body: p.length ? clip(txt(p), 1000) : '', primaryCta: cta.primary, secondaryCta: cta.secondary } });
  }

  const keywords = meta('meta[name="keywords"]');
  const product = {
    name,
    slug: slugify(name),
    tagline,
    description,
    websiteUrl: pageUrl,
    demoUrl,
    maturity: 'coming_soon',
    tags: keywords ? [...new Set(keywords.split(',').map((k) => clip(k, 40)).filter(Boolean))].slice(0, 10) : [],
    category: null,
    cta,
    seo: { title: clip(title, 120), description: clip(metaDesc || ogDesc, 320) },
  };
  warnings.push('We could not tell the product stage, so it is set to “Coming soon”. Change it if customers can already use it.');
  warnings.push('No category found — choose one before putting the product live.');
  return { product, images: { logo, coverImage }, candidates, warnings, title, metaDesc, ogDesc };
}

/* ---------------- fetching ---------------- */
async function fetchPage(url) {
  const res = await safeFetch(url, { maxBytes: LIMITS.html, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' });
  if (res.tooBig) throw new FetchBlockedError('This page is too large to read (more than 2 MB).');
  if (res.status >= 400) throw new FetchBlockedError(`The website answered with an error (code ${res.status}). Check that the link opens in your browser.`);
  if (res.status !== 200) throw new FetchBlockedError(`The website did not send a page (code ${res.status}).`);
  return res;
}

function dirOf(u) {
  const x = new URL(u);
  x.search = '';
  x.hash = '';
  if (!x.pathname.endsWith('/')) x.pathname = /\.[a-z0-9]{1,6}$/i.test(x.pathname.split('/').pop()) ? x.pathname.replace(/[^/]*$/, '') : `${x.pathname}/`;
  return x.toString();
}

/** Try one manifest address. Returns { json, url } or null; adds a warning when a file is there but unusable. */
async function tryManifest(candidate, warnings) {
  let res;
  try {
    res = await safeFetch(candidate, { maxBytes: LIMITS.manifest, accept: 'application/json,*/*;q=0.5' });
  } catch {
    return null;
  }
  if (res.status !== 200) return null;
  if (res.tooBig) {
    warnings.push('The maac0.json file is larger than 256 KB, so it was not used.');
    return null;
  }
  const text = res.body.toString('utf8').replace(/^﻿/, '').trim();
  if (!text.startsWith('{')) return null; // e.g. a website that shows its home page for every address
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    warnings.push('A maac0.json file was found, but it has a mistake in it (it is not valid JSON), so the page itself was read instead.');
    return null;
  }
  if (!json || typeof json !== 'object' || !isStr(json.name)) {
    warnings.push('A maac0.json file was found, but it has no product “name”, so the page itself was read instead.');
    return null;
  }
  return { json, url: res.url };
}

/**
 * Read a project website. Saves nothing.
 * → { source, url, finalUrl, product, images, sections, warnings }
 */
export async function readProject(rawUrl) {
  const url = normalizeInputUrl(rawUrl);
  await assertPublicUrl(url); // refuse private / non-http links before doing anything

  const warnings = [];
  let page = null;
  let pageErr = null;
  const looksLikeJson = /\.json(\?|#|$)/i.test(new URL(url).pathname);
  if (!looksLikeJson) {
    try {
      page = await fetchPage(url);
      if (!/html|xml/.test(page.contentType) && !page.body.toString('utf8', 0, 512).trim().startsWith('<')) {
        pageErr = new FetchBlockedError('This link does not open a web page.');
        page = null;
      }
    } catch (e) {
      pageErr = e;
    }
  }
  const html = page ? page.body.toString('utf8') : '';
  const pageUrl = page?.url || null;

  // Manifest: explicit <link rel="maac0-manifest">, then next to the page, then at the root of the website.
  const candidates = [];
  if (looksLikeJson) candidates.push(url);
  if (html) {
    const href = cheerio.load(html)('link[rel~="maac0-manifest"][href]').first().attr('href');
    const linked = absHttp(href, pageUrl);
    if (linked) candidates.push(linked);
  }
  const base = pageUrl || url;
  candidates.push(new URL('maac0.json', dirOf(base)).toString(), new URL('/maac0.json', base).toString());
  let manifest = null;
  for (const c of [...new Set(candidates)]) {
    manifest = await tryManifest(c, warnings);
    if (manifest) break;
  }

  let mapped;
  let source;
  if (manifest) {
    source = 'manifest';
    mapped = mapManifest(manifest.json, manifest.url, pageUrl);
    // Fill gaps from the page itself (pictures and Google text only).
    if (html && (!mapped.images.logo || !mapped.images.coverImage || !mapped.product.seo.title || !mapped.product.seo.description)) {
      const fromPage = mapPage(html, pageUrl);
      mapped.images.logo ||= fromPage.images.logo;
      mapped.images.coverImage ||= fromPage.images.coverImage;
      mapped.product.seo.title ||= clip(fromPage.title, 120);
      mapped.product.seo.description ||= clip(fromPage.metaDesc || fromPage.ogDesc, 320);
    }
    if (!mapped.images.logo) mapped.warnings.push('No logo found. Add “logo” to maac0.json, or add one by hand.');
    if (!mapped.images.coverImage) mapped.warnings.push('No main picture found — add one before putting the product live.');
    if (!mapped.product.category) mapped.warnings.push('No category given — choose one before putting the product live.');
    if (!mapped.candidates.length) mapped.warnings.push('maac0.json has no features, steps, questions or banner, so no page sections were made.');
  } else if (page) {
    source = 'page';
    mapped = mapPage(html, pageUrl);
  } else {
    throw pageErr || new FetchBlockedError('We could not read anything from this link.');
  }

  const all = [...warnings, ...mapped.warnings];
  const sections = finishSections(mapped.candidates, all);
  return {
    source,
    url,
    finalUrl: pageUrl || manifest?.url || url,
    product: mapped.product,
    images: mapped.images,
    sections,
    warnings: [...new Set(all)],
  };
}

/* ---------------- pictures ---------------- */
const IMAGE_TYPE = /^image\/(jpeg|jpg|pjpeg|png|webp|gif|avif|svg\+xml)\b/;

/** Download one picture from a public link (≤ 8 MB, image types only). → { buffer, originalname } */
export async function downloadImage(link) {
  const res = await safeFetch(link, { maxBytes: LIMITS.image, accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif,image/svg+xml;q=0.8' });
  if (res.tooBig) throw new FetchBlockedError('the picture is larger than 8 MB');
  if (res.status !== 200) throw new FetchBlockedError(`the website answered with code ${res.status}`);
  if (!IMAGE_TYPE.test(res.contentType)) throw new FetchBlockedError('the link is not a picture');
  const last = decodeURIComponent(new URL(res.url).pathname.split('/').pop() || 'picture').replace(/[^\w.-]+/g, '-').slice(0, 120);
  return { buffer: res.body, originalname: last || 'picture' };
}
