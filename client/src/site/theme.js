/**
 * Theme runtime: turns the CMS theme (Settings → Theme builder) into CSS variables.
 * Every value is validated before it reaches a stylesheet — never inject raw strings.
 * Defaults mirror server/src/lib/siteDefaults.js (THEME).
 */

const LIGHT = {
  ink: '#202522', muted: '#647069', overline: '#607168', link: '#426851', heading: '#202522',
  pageBg1: '#dce7e4', pageBg2: '#f1f2ee', pageBg3: '#e5eae3', glow1: '#c5d6e9', glow2: '#f5eccd',
  surface: '#ffffff', panel: '#ffffff', cardBorder: '#ffffff', line: '#e5e8e4', sage: '#edf2e9',
  lime: '#d7f969', limeStrong: '#b5e532', onLime: '#17251c', mint: '#b7dcc8', mintSoft: '#d8e9df', onMint: '#204d3b', moss: '#426851',
  btnDarkBg: '#202522', btnDarkText: '#ffffff', btnSecondaryBg: '#ffffff', btnSecondaryText: '#202522', inputBg: '#ffffff', inputBorder: '#e5e8e4', focus: '#78952a',
  headerBg: '#ffffff', headerText: '#202522', announceBg: '#d7f969', announceText: '#17251c',
  deep: '#101d18', deepText: '#ffffff', footerBg: '#0f5c45', footerText: '#ffffff', teal: '#004a4b', forest: '#0f5c45',
  success: '#1f7a4d', warning: '#8a6d1d', danger: '#b42318', badgeLiveBg: '#d7f969', badgeBetaBg: '#b7dcc8', badgeSoonBg: '#edf2e9',
};
const DARK = {
  ...LIGHT,
  ink: '#eef4ed', muted: '#b5c1b8', overline: '#b7dcc8', link: '#b7dcc8', heading: '#eef4ed',
  pageBg1: '#16231c', pageBg2: '#121c17', pageBg3: '#121c17', glow1: '#16231c', glow2: '#16231c',
  surface: '#29332d', panel: '#29332d', cardBorder: '#435147', line: '#435147', sage: '#33423a', moss: '#b7dcc8',
  btnDarkBg: '#d7f969', btnDarkText: '#17251c', btnSecondaryBg: '#29332d', btnSecondaryText: '#eef4ed', inputBg: '#29332d', inputBorder: '#435147',
  headerBg: '#1b2620', headerText: '#eef4ed', badgeSoonBg: '#33423a',
};

export const DEFAULT_THEME = Object.freeze({
  light: Object.freeze({ ...LIGHT }),
  dark: Object.freeze({ ...DARK }),
  fontFamily: "'Segoe UI', 'Inter', system-ui, -apple-system, Arial, sans-serif",
  headingFont: '',
  fontSize: 15,
  headingWeight: 600,
  radius: 18,
  buttonRadius: 999,
  shadow: 'soft',
  defaultMode: 'light',
});
export const COLOR_KEYS = Object.keys(LIGHT);

/** Colour token → CSS variable. */
export const VAR_OF = {
  ink: '--ink', muted: '--muted', overline: '--overline', link: '--link', heading: '--heading',
  surface: '--surface', panel: '--panel', cardBorder: '--card-border', line: '--line', sage: '--sage',
  lime: '--lime', limeStrong: '--lime-strong', onLime: '--on-lime', mint: '--mint', mintSoft: '--mint-soft', onMint: '--on-mint', moss: '--moss',
  btnDarkBg: '--btn-dark-bg', btnDarkText: '--btn-dark-text', btnSecondaryBg: '--btn-secondary-bg', btnSecondaryText: '--btn-secondary-text',
  inputBg: '--input-bg', inputBorder: '--input-border', focus: '--focus',
  headerBg: '--header-bg', headerText: '--header-text', announceBg: '--announce-bg', announceText: '--announce-text',
  deep: '--deep', deepText: '--deep-text', footerBg: '--footer-bg', footerText: '--footer-text', teal: '--teal', forest: '--forest',
  success: '--success', warning: '--warning', danger: '--danger', badgeLiveBg: '--badge-live-bg', badgeBetaBg: '--badge-beta-bg', badgeSoonBg: '--badge-soon-bg',
};

export const HEX = /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FONT = /^[\w\s'",.\-]*$/;
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const clamp = (v, min, max, dflt) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== '' && v !== null ? Math.min(max, Math.max(min, n)) : dflt;
};
const color = (v, dflt) => (typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toLowerCase() : dflt);
export const safeFont = (v) => {
  const s = typeof v === 'string' ? v.trim() : '';
  return s && s.length <= 200 && FONT.test(s) && !/[;{}<>\\]/.test(s) ? s : '';
};

/** Normalise any stored/partial theme into a complete, validated theme. */
export function normalizeTheme(theme) {
  const t = isObj(theme) ? theme : {};
  const set = (src, base) => Object.fromEntries(COLOR_KEYS.map((k) => [k, color(isObj(src) ? src[k] : undefined, base[k])]));
  return {
    light: set(t.light, LIGHT),
    dark: set(t.dark, DARK),
    fontFamily: safeFont(t.fontFamily) || DEFAULT_THEME.fontFamily,
    headingFont: safeFont(t.headingFont),
    fontSize: clamp(t.fontSize, 12, 20, DEFAULT_THEME.fontSize),
    headingWeight: Math.round(clamp(t.headingWeight, 300, 900, DEFAULT_THEME.headingWeight) / 100) * 100,
    radius: clamp(t.radius, 0, 40, DEFAULT_THEME.radius),
    buttonRadius: clamp(t.buttonRadius, 0, 999, DEFAULT_THEME.buttonRadius),
    shadow: ['none', 'soft', 'strong'].includes(t.shadow) ? t.shadow : DEFAULT_THEME.shadow,
    defaultMode: ['light', 'dark', 'system'].includes(t.defaultMode) ? t.defaultMode : DEFAULT_THEME.defaultMode,
  };
}

/** Keys a product page may override (everything except the site-wide default colour mode). */
export const OVERRIDE_KEYS = ['fontFamily', 'headingFont', 'fontSize', 'headingWeight', 'radius', 'buttonRadius', 'shadow'];

/** Website theme + a product's overrides → complete validated theme. No overrides = the website theme unchanged. */
export function mergeThemeOverrides(base, overrides) {
  const b = normalizeTheme(base);
  if (!isObj(overrides)) return b;
  const out = { ...b, light: { ...b.light }, dark: { ...b.dark } };
  for (const m of ['light', 'dark']) if (isObj(overrides[m])) Object.assign(out[m], overrides[m]);
  for (const k of OVERRIDE_KEYS) if (overrides[k] !== undefined && overrides[k] !== null) out[k] = overrides[k];
  return normalizeTheme(out);
}

/** Only the values of `theme` that differ from `base` (what a product stores). Empty object = no own theme. */
export function themeOverrides(theme, base) {
  const t = normalizeTheme(theme);
  const b = normalizeTheme(base);
  const out = {};
  for (const m of ['light', 'dark']) {
    const diff = Object.fromEntries(COLOR_KEYS.filter((k) => t[m][k] !== b[m][k]).map((k) => [k, t[m][k]]));
    if (Object.keys(diff).length) out[m] = diff;
  }
  for (const k of OVERRIDE_KEYS) if (t[k] !== b[k]) out[k] = t[k];
  return out;
}

export const hasOverrides = (o) => isObj(o) && Object.keys(o).some((k) => (isObj(o[k]) ? Object.keys(o[k]).length > 0 : o[k] !== undefined && o[k] !== null));

const alpha = (hex, a) => (hex.length === 7 ? hex + a : hex);

function colorDecls(c, isLight) {
  const out = Object.entries(VAR_OF).map(([k, v]) => {
    // The default light card is slightly translucent over the page gradient (original design).
    if (k === 'panel' && isLight && c.panel === '#ffffff') return `${v}:#ffffffd9;`;
    return `${v}:${c[k]};`;
  });
  out.push(
    `--page-bg:radial-gradient(ellipse at 82% 6%, ${alpha(c.glow2, '90')}, transparent 30%),radial-gradient(ellipse at 24% 0%, ${c.glow1}, transparent 32%),linear-gradient(125deg, ${c.pageBg1}, ${c.pageBg2} 55%, ${c.pageBg3});`,
  );
  return out.join('');
}

const SHADOWS = {
  none: ['none', 'none', 'none'],
  soft: ['0 3px 15px #303c3010', '0 9px 25px #304b3818', '0 25px 65px #304b3820'],
  strong: ['0 4px 18px #303c3024', '0 12px 32px #304b3833', '0 30px 80px #304b3840'],
};

/** Complete CSS for a theme: light set on :root:not(.dark), dark set on .dark, plus global type/shape tokens. */
export function themeCss(theme) {
  const t = normalizeTheme(theme);
  const [sc, sl, sf] = SHADOWS[t.shadow];
  const heading = t.headingFont || t.fontFamily;
  const global = [
    `--font-sans:${t.fontFamily};`,
    `--font-heading:${heading};`,
    `--heading-weight:${t.headingWeight};`,
    `--radius-card:${t.radius}px;`,
    `--radius-btn:${t.buttonRadius}px;`,
    `--shadow-card:${sc};`,
    `--shadow-lift:${sl};`,
    `--shadow-float:${sf};`,
  ].join('');
  const rules = [
    `:root{${global}}`,
    `:root:not(.dark){${colorDecls(t.light, true)}}`,
    `.dark{${colorDecls(t.dark, false)}}`,
    `body{font-family:${t.fontFamily};font-size:${t.fontSize}px;}`,
  ];
  // Headings follow body text unless a different heading colour is chosen (layered so utilities still win).
  if (t.light.heading !== t.light.ink || t.dark.heading !== t.dark.ink) rules.push('@layer base{:where(h1,h2,h3,h4){color:var(--heading);}}');
  if (t.headingFont) rules.push(`h1,h2,h3,h4{font-family:${heading};}`);
  // Unlayered so it beats per-heading utility weights — only when changed from the default.
  if (t.headingWeight !== DEFAULT_THEME.headingWeight) rules.push(`h1,h2,h3,h4{font-weight:${t.headingWeight};}`);
  return rules.join('\n');
}

/** Upsert the theme stylesheet in <head> (kept last so it wins over the bundle CSS). */
export function applyTheme(theme, id = 'site-theme', doc = document) {
  let el = doc.getElementById(id);
  if (!el) {
    el = doc.createElement('style');
    el.id = id;
  }
  el.textContent = themeCss(theme);
  if (el.parentNode !== doc.head || doc.head.lastElementChild !== el) doc.head.appendChild(el);
  return el;
}

export function clearTheme(id = 'site-theme', doc = document) {
  doc.getElementById(id)?.remove();
}

/**
 * Live preview channel for the admin theme builder. Active only inside an iframe; accepts same-origin
 * `{ type: 'mb-theme', theme, mode? }` messages and announces itself with `{ type: 'mb-theme-ready' }`.
 */
export function listenForThemePreview(onTheme) {
  if (typeof window === 'undefined' || window.parent === window) return () => {};
  const on = (e) => {
    if (e.origin !== window.location.origin || e.source !== window.parent) return;
    const d = e.data;
    if (!isObj(d) || d.type !== 'mb-theme') return;
    const theme = normalizeTheme(d.theme);
    applyTheme(theme);
    if (d.mode === 'light' || d.mode === 'dark') document.documentElement.classList.toggle('dark', d.mode === 'dark');
    onTheme?.(theme, d.mode);
  };
  window.addEventListener('message', on);
  try {
    window.parent.postMessage({ type: 'mb-theme-ready' }, window.location.origin);
  } catch {
    /* parent unavailable */
  }
  return () => window.removeEventListener('message', on);
}

/** WCAG relative luminance contrast ratio between two hex colours (alpha ignored). */
export function contrast(a, b) {
  const lum = (hex) => {
    if (typeof hex !== 'string' || !HEX.test(hex)) return null;
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const la = lum(a);
  const lb = lum(b);
  if (la == null || lb == null) return null;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
