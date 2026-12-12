import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useApi } from '@/lib/hooks';
import { HOME_SECTIONS, LABELS, PAGE_HEADERS, THEME } from './defaults';

const SiteContext = createContext(null);

/** Structural fallback navigation (routes only, no product content) used until the CMS navigation is configured. */
const FALLBACK_HEADER = [
  { label: 'Products', url: '/products', mega: 'products', children: [] },
  { label: 'Solutions', url: '/solutions', mega: 'solutions', children: [] },
  { label: 'Demos', url: '/demos', mega: 'none', children: [] },
  { label: 'Integrations', url: '/integrations', mega: 'none', children: [] },
  { label: 'Pricing', url: '/pricing', mega: 'none', children: [] },
  { label: 'Resources', url: '/resources', mega: 'none', children: [] },
];

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const SECTION_DEFAULTS = Object.fromEntries(HOME_SECTIONS.map((s) => [s.key, s]));

/** Stored order wins; unknown/duplicate keys are dropped and missing sections appended (mirrors the server merge). */
function mergeSections(stored) {
  if (!Array.isArray(stored) || !stored.length) return HOME_SECTIONS;
  const seen = new Set();
  const out = [];
  for (const s of stored) {
    if (!s?.key || !SECTION_DEFAULTS[s.key] || seen.has(s.key)) continue;
    seen.add(s.key);
    out.push({ ...SECTION_DEFAULTS[s.key], ...s });
  }
  for (const s of HOME_SECTIONS) if (!seen.has(s.key)) out.push(s);
  return out;
}

function mergePageHeaders(stored) {
  const out = {};
  for (const [k, v] of Object.entries(PAGE_HEADERS)) {
    const s = isObj(stored?.[k]) ? stored[k] : {};
    // Intro may be blank on purpose; overline/title fall back when empty.
    out[k] = { ...v, ...s, overline: s.overline ?? v.overline, title: s.title || v.title };
  }
  return out;
}

/** Labels never render blank: empty stored values fall back to the default wording. */
function mergeLabels(stored) {
  const out = { ...LABELS };
  if (isObj(stored)) for (const [k, v] of Object.entries(stored)) if (typeof v === 'string' && v.trim()) out[k] = v;
  return out;
}

const interpolate = (str, vars) => (vars ? str.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m)) : str);

/* ---------- Theme ---------- */

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FONT = /^[\w\s,'"-]+$/;
// Tokens that `.dark` redefines get light-mode-only overrides; brand colours shared by both modes apply everywhere.
const LIGHT_ONLY = { ink: '--ink', muted: '--muted', moss: '--moss' };
const SHARED = { lime: '--lime', limeStrong: '--lime-strong', onLime: '--on-lime', mint: '--mint', mintSoft: '--mint-soft', forest: '--forest', teal: '--teal', deep: '--deep' };

function themeCss(theme) {
  const decls = (map) =>
    Object.entries(map)
      .filter(([k]) => typeof theme[k] === 'string' && HEX.test(theme[k].trim()) && theme[k].trim().toLowerCase() !== THEME[k])
      .map(([k, v]) => `${v}:${theme[k].trim()};`)
      .join('');
  const shared = decls(SHARED);
  const light = decls(LIGHT_ONLY);
  let root = shared;
  let body = '';
  const font = typeof theme.fontFamily === 'string' ? theme.fontFamily.trim() : '';
  if (font && font !== THEME.fontFamily && font.length <= 200 && FONT.test(font)) {
    root += `--font-sans:${font};`;
    body = `body{font-family:${font};}`;
  }
  const radius = Number(theme.radius);
  if (Number.isFinite(radius) && radius >= 0 && radius <= 48 && radius !== THEME.radius) root += `--radius-card:${radius}px;`;
  return [root && `:root{${root}}`, light && `:root:not(.dark){${light}}`, body].filter(Boolean).join('\n');
}

function storedMode() {
  try {
    const v = localStorage.getItem('theme');
    return v === 'dark' || v === 'light' ? v : null;
  } catch {
    return null;
  }
}

/** Injects validated theme tokens and applies the default colour mode when the visitor has no saved preference. */
function useThemeRuntime(theme, ready) {
  const css = useMemo(() => themeCss(theme), [theme]);
  const [dark, setDarkState] = useState(() => document.documentElement.classList.contains('dark'));

  useEffect(() => {
    if (!css) return undefined;
    const el = document.createElement('style');
    el.id = 'site-theme';
    el.textContent = css;
    document.head.appendChild(el);
    return () => el.remove();
  }, [css]);

  const mode = ['light', 'dark', 'system'].includes(theme.defaultMode) ? theme.defaultMode : THEME.defaultMode;
  useEffect(() => {
    // Wait for the CMS setting so a dark/system default doesn't flash light first.
    if (!ready || storedMode()) return undefined;
    const apply = (isDark) => {
      document.documentElement.classList.toggle('dark', isDark);
      setDarkState(isDark);
    };
    if (mode !== 'system') {
      apply(mode === 'dark');
      return undefined;
    }
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    apply(!!mq?.matches);
    if (!mq) return undefined;
    const onChange = (e) => !storedMode() && apply(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [mode, ready]);

  const toggleDark = useCallback(() => {
    setDarkState((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      try {
        localStorage.setItem('theme', next ? 'dark' : 'light');
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }, []);

  return { dark, toggleDark };
}

export function SiteProvider({ children }) {
  const { data, error, loading, reload } = useApi('/public/bootstrap');
  const settings = useMemo(() => data?.settings || {}, [data]);
  const theme = useMemo(() => ({ ...THEME, ...(isObj(settings.theme) ? settings.theme : {}) }), [settings]);
  const { dark, toggleDark } = useThemeRuntime(theme, !!data);

  const value = useMemo(() => {
    const navigation = data?.navigation || {};
    const siteName = settings.siteName || 'MAA0';
    const labels = mergeLabels(settings.labels);
    const baseVars = { year: new Date().getFullYear(), company: settings.companyName || siteName, siteName };
    /** Fill {year}/{company}/{siteName} placeholders in any CMS text. */
    const fill = (str, vars) => (typeof str === 'string' ? interpolate(str, { ...baseVars, ...vars }) : str);
    /** Interface wording by LABELS key, with placeholder interpolation. */
    const t = (key, vars) => fill(labels[key] ?? key, vars);
    return {
      loading,
      error,
      reload,
      settings,
      siteName,
      labels,
      t,
      fill,
      pageHeaders: mergePageHeaders(settings.pageHeaders),
      homeSections: mergeSections(settings.home?.sections),
      theme,
      dark,
      toggleDark,
      header: navigation.header?.length ? navigation.header : FALLBACK_HEADER,
      headerCta: navigation.headerCta?.label ? navigation.headerCta : { label: labels.requestDemo, url: '/contact?type=demo' },
      footer: navigation.footer || [],
      categories: data?.categories || [],
      megaProducts: data?.megaProducts || [],
      solutions: data?.solutions || [],
    };
  }, [data, settings, error, loading, reload, theme, dark, toggleDark]);
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export const useSite = () => useContext(SiteContext);
