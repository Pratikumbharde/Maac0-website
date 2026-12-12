import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useApi } from '@/lib/hooks';
import { LABELS, NOT_FOUND } from './defaults';
import { applyTheme, clearTheme, listenForThemePreview, mergeThemeOverrides, normalizeTheme } from './theme';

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

/** Labels never render blank: empty stored values fall back to the default wording. */
function mergeLabels(stored) {
  const out = { ...LABELS };
  if (isObj(stored)) for (const [k, v] of Object.entries(stored)) if (typeof v === 'string' && v.trim()) out[k] = v;
  return out;
}

const interpolate = (str, vars) => (vars ? str.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m)) : str);

/* ---------- Theme ---------- */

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
  const [dark, setDarkState] = useState(() => document.documentElement.classList.contains('dark'));
  // Live preview from the admin theme builder (only inside its iframe) overrides the stored theme.
  const [previewTheme, setPreviewTheme] = useState(null);
  // A page with its own look (product pages) sets overrides of the website theme while it is shown.
  const [pageTheme, setPageTheme] = useState(null);
  const pageActive = useMemo(() => (pageTheme ? mergeThemeOverrides(theme, pageTheme) : theme), [theme, pageTheme]);
  const active = previewTheme || pageActive;

  // Layout effect: the stylesheet changes in the same frame as the page that asked for it (no colour flash).
  useLayoutEffect(() => {
    applyTheme(active);
  }, [active]);
  useEffect(() => () => clearTheme(), []);
  useEffect(
    () =>
      listenForThemePreview((t, m) => {
        setPreviewTheme(t);
        if (m === 'light' || m === 'dark') setDarkState(m === 'dark');
      }),
    [],
  );

  const mode = theme.defaultMode;
  useEffect(() => {
    // Wait for the CMS setting so a dark/system default doesn't flash light first.
    if (!ready || storedMode() || (window.parent !== window && /[?&]themePreview=1/.test(window.location.search))) return undefined;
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

  return { dark, toggleDark, active, setPageTheme };
}

export function SiteProvider({ children }) {
  const { data, error, loading, reload } = useApi('/public/bootstrap');
  const settings = useMemo(() => data?.settings || {}, [data]);
  const theme = useMemo(() => normalizeTheme(isObj(settings.theme) ? settings.theme : {}), [settings]);
  const { dark, toggleDark, active: activeTheme, setPageTheme } = useThemeRuntime(theme, !!data);

  const value = useMemo(() => {
    const navigation = data?.navigation || {};
    const siteName = settings.siteName || 'MAAC0';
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
      /** Wording of the 404 page (Settings → page headers → notFound); blank values fall back to the defaults. */
      notFound: { ...NOT_FOUND, ...Object.fromEntries(Object.entries(isObj(settings.pageHeaders?.notFound) ? settings.pageHeaders.notFound : {}).filter(([, v]) => typeof v === 'string' && v.trim())) },
      /** Effective theme (the admin theme-builder preview overrides the stored one inside its iframe). */
      theme: activeTheme,
      /** Website theme without page overrides. */
      siteTheme: theme,
      /** Set (or clear with null) the current page's overrides of the website theme — see usePageTheme. */
      setPageTheme,
      dark,
      toggleDark,
      header: navigation.header?.length ? navigation.header : FALLBACK_HEADER,
      headerCta: navigation.headerCta?.label ? navigation.headerCta : { label: labels.requestDemo, url: '/contact?type=demo' },
      /** Plain “Contact” button beside the highlighted button (Admin → Menus). Hidden only when switched off. */
      headerContact: navigation.headerContact?.show === false ? null : { label: navigation.headerContact?.label?.trim() || 'Contact', url: navigation.headerContact?.url || '/contact' },
      footer: navigation.footer || [],
      categories: data?.categories || [],
      megaProducts: data?.megaProducts || [],
      solutions: data?.solutions || [],
    };
  }, [data, settings, error, loading, reload, activeTheme, theme, setPageTheme, dark, toggleDark]);
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export const useSite = () => useContext(SiteContext);

/**
 * Give the current page its own look: `overrides` are values that differ from the website theme
 * (`Product.theme`). Applied while the calling component is mounted; leaving the page restores the website theme.
 */
export function usePageTheme(overrides) {
  const setPageTheme = useContext(SiteContext)?.setPageTheme;
  const key = overrides && typeof overrides === 'object' ? JSON.stringify(overrides) : '';
  useLayoutEffect(() => {
    if (!setPageTheme || !key) return undefined;
    setPageTheme(JSON.parse(key));
    return () => setPageTheme(null);
  }, [setPageTheme, key]);
}
