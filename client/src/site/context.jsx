import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useApi } from '@/lib/hooks';
import { LABELS, NOT_FOUND } from './defaults';
import { applyTheme, clearTheme, listenForThemePreview, normalizeTheme } from './theme';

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
  const active = previewTheme || theme;

  useEffect(() => {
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

  return { dark, toggleDark, active };
}

export function SiteProvider({ children }) {
  const { data, error, loading, reload } = useApi('/public/bootstrap');
  const settings = useMemo(() => data?.settings || {}, [data]);
  const theme = useMemo(() => normalizeTheme(isObj(settings.theme) ? settings.theme : {}), [settings]);
  const { dark, toggleDark, active: activeTheme } = useThemeRuntime(theme, !!data);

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
      /** Wording of the 404 page (Settings → page headers → notFound); blank values fall back to the defaults. */
      notFound: { ...NOT_FOUND, ...Object.fromEntries(Object.entries(isObj(settings.pageHeaders?.notFound) ? settings.pageHeaders.notFound : {}).filter(([, v]) => typeof v === 'string' && v.trim())) },
      /** Effective theme (the admin theme-builder preview overrides the stored one inside its iframe). */
      theme: activeTheme,
      dark,
      toggleDark,
      header: navigation.header?.length ? navigation.header : FALLBACK_HEADER,
      headerCta: navigation.headerCta?.label ? navigation.headerCta : { label: labels.requestDemo, url: '/contact?type=demo' },
      footer: navigation.footer || [],
      categories: data?.categories || [],
      megaProducts: data?.megaProducts || [],
      solutions: data?.solutions || [],
    };
  }, [data, settings, error, loading, reload, activeTheme, dark, toggleDark]);
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export const useSite = () => useContext(SiteContext);
