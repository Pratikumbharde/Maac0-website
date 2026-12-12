import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Button, LoadingBlock, cx } from '@/components/ui';
import Seo from '@/components/Seo';
import { IconButton, Modal } from '../ui';
import { AdminError, Forbidden, useAuthAware } from '../guards';
import { useAuth, useConfirm, useToast } from '../providers';
import { useUnsavedWarning } from '../ResourceManager';
import { COLOR_KEYS, DEFAULT_THEME, HEX, contrast, mergeThemeOverrides, normalizeTheme, safeFont, themeCss, themeOverrides } from '@/site/theme';

/* ---------- constants ---------- */
const DEVICES = [
  { key: 'desktop', label: 'Desktop', width: null },
  { key: 'tablet', label: 'Tablet', width: 820 },
  { key: 'mobile', label: 'Mobile', width: 390 },
];
const GROUP_ORDER = ['Text', 'Page background', 'Cards & panels', 'Brand', 'Buttons & forms', 'Header & footer', 'Status'];
const FONTS = [
  { label: 'Segoe UI / Inter (standard)', value: DEFAULT_THEME.fontFamily },
  { label: 'The device’s own font', value: "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" },
  { label: 'Helvetica / Arial', value: "'Helvetica Neue', Helvetica, Arial, sans-serif" },
  { label: 'Verdana', value: 'Verdana, Geneva, Tahoma, sans-serif' },
  { label: 'Trebuchet', value: "'Trebuchet MS', 'Lucida Grande', Arial, sans-serif" },
  { label: 'Georgia (serif)', value: "Georgia, 'Times New Roman', serif" },
  { label: 'Palatino (serif)', value: "'Palatino Linotype', Palatino, 'Book Antiqua', serif" },
  { label: 'Garamond (serif)', value: "Garamond, 'EB Garamond', Georgia, serif" },
  { label: 'Typewriter style', value: "ui-monospace, 'Cascadia Code', Consolas, 'Courier New', monospace" },
];
const WEIGHTS = [300, 400, 500, 600, 700, 800, 900];
const BUTTON_SHAPES = [
  { label: 'Fully round', value: 999 },
  { label: 'Slightly round', value: 12 },
  { label: 'Almost square', value: 4 },
];
/** [foreground, background, minimum ratio] — 3 for large text / UI elements. */
const CONTRAST_PAIRS = [
  ['ink', 'panel', 4.5],
  ['muted', 'panel', 4.5],
  ['heading', 'panel', 3],
  ['onLime', 'lime', 4.5],
  ['footerText', 'footerBg', 4.5],
  ['headerText', 'headerBg', 4.5],
  ['deepText', 'deep', 4.5],
  ['btnDarkText', 'btnDarkBg', 4.5],
  ['btnSecondaryText', 'btnSecondaryBg', 4.5],
  ['announceText', 'announceBg', 4.5],
  ['onMint', 'mint', 4.5],
  ['link', 'panel', 4.5],
];

const D = DEFAULT_THEME;
const preset = (name, light, dark) => ({ name, theme: normalizeTheme({ ...D, light: { ...D.light, ...light }, dark: { ...D.dark, ...dark } }), swatch: [light.lime || D.light.lime, light.footerBg || D.light.footerBg, dark.panel || D.dark.panel] });
const PRESETS = [
  preset('MAAC0 Original', {}, {}),
  preset(
    'Ocean blue',
    { lime: '#7dd3fc', limeStrong: '#38bdf8', onLime: '#0c2a3d', mint: '#bfdbfe', mintSoft: '#dbeafe', onMint: '#1e3a8a', moss: '#1d4ed8', link: '#1d4ed8', overline: '#46607a', forest: '#0c4a6e', teal: '#082f49', footerBg: '#0c4a6e', deep: '#0b1a2b', announceBg: '#7dd3fc', announceText: '#0c2a3d', badgeLiveBg: '#7dd3fc', badgeBetaBg: '#bfdbfe', badgeSoonBg: '#e8eef6', pageBg1: '#dbe7f2', pageBg2: '#f1f4f8', pageBg3: '#e3e9f1', glow1: '#bcd3f0', glow2: '#e0f2fe', sage: '#eaf1f8', focus: '#2563eb' },
    { lime: '#7dd3fc', limeStrong: '#38bdf8', onLime: '#0c2a3d', moss: '#93c5fd', link: '#93c5fd', overline: '#93c5fd', pageBg1: '#0f1c2b', pageBg2: '#0b1520', pageBg3: '#0b1520', glow1: '#0f1c2b', glow2: '#0f1c2b', surface: '#1a2736', panel: '#1a2736', cardBorder: '#2f4256', line: '#2f4256', sage: '#24364a', btnDarkBg: '#7dd3fc', btnDarkText: '#0c2a3d', btnSecondaryBg: '#1a2736', inputBg: '#1a2736', inputBorder: '#2f4256', headerBg: '#132131', ink: '#e8f0f8', heading: '#e8f0f8', muted: '#a9b8c8', footerBg: '#0c4a6e', teal: '#082f49', deep: '#0b1a2b', announceBg: '#7dd3fc', announceText: '#0c2a3d', badgeLiveBg: '#7dd3fc', badgeBetaBg: '#bfdbfe', badgeSoonBg: '#24364a' },
  ),
  preset(
    'Sunset',
    { lime: '#fdba74', limeStrong: '#fb923c', onLime: '#3b1a07', mint: '#fecdd3', mintSoft: '#ffe4e6', onMint: '#881337', moss: '#c2410c', link: '#c2410c', overline: '#8a5a44', forest: '#9a3412', teal: '#7c2d12', footerBg: '#9a3412', deep: '#2a130b', announceBg: '#fdba74', announceText: '#3b1a07', badgeLiveBg: '#fdba74', badgeBetaBg: '#fecdd3', badgeSoonBg: '#f6ece6', pageBg1: '#f6e3d8', pageBg2: '#fbf4ee', pageBg3: '#f3e6dc', glow1: '#fcd9c4', glow2: '#fde7c7', sage: '#f8ede6', focus: '#ea580c' },
    { lime: '#fdba74', limeStrong: '#fb923c', onLime: '#3b1a07', moss: '#fdba74', link: '#fdba74', overline: '#fdba74', pageBg1: '#24160f', pageBg2: '#1a100b', pageBg3: '#1a100b', glow1: '#24160f', glow2: '#24160f', surface: '#33231b', panel: '#33231b', cardBorder: '#553a2c', line: '#553a2c', sage: '#422d22', btnDarkBg: '#fdba74', btnDarkText: '#3b1a07', btnSecondaryBg: '#33231b', inputBg: '#33231b', inputBorder: '#553a2c', headerBg: '#2a1b14', ink: '#f8ece4', heading: '#f8ece4', muted: '#cdb7aa', footerBg: '#9a3412', teal: '#7c2d12', deep: '#2a130b', announceBg: '#fdba74', announceText: '#3b1a07', badgeLiveBg: '#fdba74', badgeBetaBg: '#fecdd3', badgeSoonBg: '#422d22' },
  ),
  preset(
    'Graphite mono',
    { lime: '#202124', limeStrong: '#000000', onLime: '#ffffff', mint: '#d4d4d8', mintSoft: '#e4e4e7', onMint: '#18181b', moss: '#3f3f46', link: '#18181b', overline: '#52525b', forest: '#27272a', teal: '#18181b', footerBg: '#27272a', deep: '#111113', announceBg: '#202124', announceText: '#ffffff', badgeLiveBg: '#d4d4d8', badgeBetaBg: '#e4e4e7', badgeSoonBg: '#f4f4f5', pageBg1: '#e7e7e9', pageBg2: '#f5f5f6', pageBg3: '#ececee', glow1: '#dcdce0', glow2: '#f0f0f0', sage: '#f0f0f1', focus: '#52525b', ink: '#18181b', heading: '#09090b', muted: '#5f5f68' },
    { lime: '#f4f4f5', limeStrong: '#ffffff', onLime: '#111113', moss: '#d4d4d8', link: '#e4e4e7', overline: '#a1a1aa', pageBg1: '#18181b', pageBg2: '#111113', pageBg3: '#111113', glow1: '#18181b', glow2: '#18181b', surface: '#232326', panel: '#232326', cardBorder: '#3f3f46', line: '#3f3f46', sage: '#2e2e33', btnDarkBg: '#f4f4f5', btnDarkText: '#111113', btnSecondaryBg: '#232326', inputBg: '#232326', inputBorder: '#3f3f46', headerBg: '#1c1c1f', ink: '#f4f4f5', heading: '#ffffff', muted: '#b4b4bc', footerBg: '#27272a', teal: '#18181b', deep: '#0b0b0c', announceBg: '#f4f4f5', announceText: '#111113', badgeLiveBg: '#d4d4d8', badgeBetaBg: '#a1a1aa', badgeSoonBg: '#2e2e33', onMint: '#18181b' },
  ),
  preset(
    'Forest',
    { lime: '#86efac', limeStrong: '#4ade80', onLime: '#052e16', mint: '#a7d7b8', mintSoft: '#d1eadb', onMint: '#14532d', moss: '#166534', link: '#166534', overline: '#4d6b57', forest: '#14532d', teal: '#0b3b22', footerBg: '#14532d', deep: '#0a1f14', announceBg: '#86efac', announceText: '#052e16', badgeLiveBg: '#86efac', badgeBetaBg: '#a7d7b8', badgeSoonBg: '#e7f0e9', pageBg1: '#d9e8dd', pageBg2: '#f0f4ef', pageBg3: '#e1ebe2', glow1: '#c7e0cf', glow2: '#ecf3d6', sage: '#e8f1ea', focus: '#16a34a' },
    { lime: '#86efac', limeStrong: '#4ade80', onLime: '#052e16', moss: '#86efac', link: '#86efac', overline: '#a7d7b8', btnDarkBg: '#86efac', btnDarkText: '#052e16', footerBg: '#14532d', teal: '#0b3b22', deep: '#0a1f14', announceBg: '#86efac', announceText: '#052e16', badgeLiveBg: '#86efac', badgeBetaBg: '#a7d7b8' },
  ),
  preset(
    'Royal purple',
    { lime: '#c4b5fd', limeStrong: '#a78bfa', onLime: '#2e1065', mint: '#fbcfe8', mintSoft: '#fce7f3', onMint: '#831843', moss: '#6d28d9', link: '#6d28d9', overline: '#6a5a85', forest: '#4c1d95', teal: '#2e1065', footerBg: '#4c1d95', deep: '#1a0f2e', announceBg: '#c4b5fd', announceText: '#2e1065', badgeLiveBg: '#c4b5fd', badgeBetaBg: '#fbcfe8', badgeSoonBg: '#efeaf7', pageBg1: '#e6e0f2', pageBg2: '#f5f3f9', pageBg3: '#ebe6f3', glow1: '#d8ccf3', glow2: '#f6e1f0', sage: '#f0ecf7', focus: '#7c3aed' },
    { lime: '#c4b5fd', limeStrong: '#a78bfa', onLime: '#2e1065', moss: '#c4b5fd', link: '#c4b5fd', overline: '#c4b5fd', pageBg1: '#1d1630', pageBg2: '#150f24', pageBg3: '#150f24', glow1: '#1d1630', glow2: '#1d1630', surface: '#2a2240', panel: '#2a2240', cardBorder: '#463a63', line: '#463a63', sage: '#352b4f', btnDarkBg: '#c4b5fd', btnDarkText: '#2e1065', btnSecondaryBg: '#2a2240', inputBg: '#2a2240', inputBorder: '#463a63', headerBg: '#211a35', ink: '#f1edf9', heading: '#f1edf9', muted: '#bdb3d1', footerBg: '#4c1d95', teal: '#2e1065', deep: '#1a0f2e', announceBg: '#c4b5fd', announceText: '#2e1065', badgeLiveBg: '#c4b5fd', badgeBetaBg: '#fbcfe8', badgeSoonBg: '#352b4f' },
  ),
];

const ser = (t) => JSON.stringify(normalizeTheme(t));
const SHADOW_LABELS = { none: 'None', soft: 'Soft', strong: 'Strong' };
const isTyping = (el) => el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/* ================= Page ================= */
export default function ThemeBuilder() {
  const { can } = useAuth();
  // ?product=<id> → edit that product's own look (stored as overrides of the website theme).
  const [params] = useSearchParams();
  const productId = params.get('product') || '';
  if (!can('settings:read')) return <Forbidden perm="settings:read" />;
  if (productId && !can('products:read')) return <Forbidden perm="products:read" />;
  return (
    <Builder
      key={productId || 'site'}
      productId={productId}
      canWrite={productId ? can('products:write') : can('settings:write')}
      canProducts={can('products:read')}
    />
  );
}

function Builder({ canWrite, productId, canProducts }) {
  const [, setParams] = useSearchParams();
  const toast = useToast();
  const confirm = useConfirm();
  const onAuthErr = useAuthAware();
  const navigate = useNavigate();
  const { data: settings, error: loadErr, reload } = useApi('/admin/settings');
  const { data: defaults } = useApi('/admin/settings/defaults');
  const { data: productList } = useApi('/public/products?limit=1');
  // Product mode: the website theme is the starting point; only differences are saved on the product.
  const siteTheme = useMemo(() => (settings ? normalizeTheme(settings.theme) : null), [settings]);
  const { data: product, error: productErr, reload: reloadProduct } = useApi(productId ? `/admin/products/${productId}` : null);
  const { data: allProducts, reload: reloadProducts } = useApi(canProducts ? '/admin/products?limit=500&sort=name' : null);
  const productPage = product?.slug ? `/products/${product.slug}?preview=1` : '';

  const [theme, setThemeState] = useState(null);
  const themeRef = useRef(null);
  const [saved, setSaved] = useState('');
  const [hist, setHist] = useState({ past: [], future: [] });
  const histRef = useRef(hist);
  const lastCommit = useRef({ key: null, t: 0 });
  const [mode, setMode] = useState('light');
  const [device, setDevice] = useState('desktop');
  const [page, setPage] = useState('/');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [jsonOpen, setJsonOpen] = useState(false);
  const [frameKey, setFrameKey] = useState(0);

  useEffect(() => {
    if (productId ? !siteTheme || !product : !settings) return;
    const t = productId ? mergeThemeOverrides(siteTheme, product.theme) : normalizeTheme(settings.theme);
    if (productId && product.slug) setPage(`/products/${product.slug}?preview=1`);
    themeRef.current = t;
    setThemeState(t);
    setSaved(ser(t));
    histRef.current = { past: [], future: [] };
    setHist(histRef.current);
  }, [settings, productId, siteTheme, product]);

  const dirty = theme && ser(theme) !== saved;
  useUnsavedWarning(dirty);

  /* ---------- history ---------- */
  const commit = useCallback((updater, coalesceKey) => {
    const prev = themeRef.current;
    if (!prev) return;
    const next = normalizeTheme(typeof updater === 'function' ? updater(prev) : updater);
    if (ser(next) === ser(prev)) return;
    const now = Date.now();
    const merge = coalesceKey && lastCommit.current.key === coalesceKey && now - lastCommit.current.t < 900;
    lastCommit.current = { key: coalesceKey || null, t: now };
    const h = histRef.current;
    histRef.current = { past: merge ? h.past : [...h.past.slice(-79), prev], future: [] };
    setHist(histRef.current);
    themeRef.current = next;
    setThemeState(next);
  }, []);
  const undo = useCallback(() => {
    const h = histRef.current;
    if (!h.past.length) return;
    const prev = h.past[h.past.length - 1];
    histRef.current = { past: h.past.slice(0, -1), future: [themeRef.current, ...h.future] };
    setHist(histRef.current);
    themeRef.current = prev;
    setThemeState(prev);
    lastCommit.current = { key: null, t: 0 };
  }, []);
  const redo = useCallback(() => {
    const h = histRef.current;
    if (!h.future.length) return;
    const [next, ...rest] = h.future;
    histRef.current = { past: [...h.past, themeRef.current], future: rest };
    setHist(histRef.current);
    themeRef.current = next;
    setThemeState(next);
    lastCommit.current = { key: null, t: 0 };
  }, []);
  useEffect(() => {
    const on = (e) => {
      if (!(e.ctrlKey || e.metaKey) || isTyping(document.activeElement)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault();
        redo();
      } else if (k === 's') {
        e.preventDefault();
        document.getElementById('theme-save')?.click();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [undo, redo]);

  const setColor = (key, value) => commit((t) => ({ ...t, [mode]: { ...t[mode], [key]: value } }), `${mode}.${key}`);
  const setField = (key, value, coalesce) => commit((t) => ({ ...t, [key]: value }), coalesce ? key : undefined);

  /* ---------- preview ---------- */
  const frame = useRef(null);
  const ready = useRef(false);
  const push = useCallback(() => {
    const t = themeRef.current;
    const win = frame.current?.contentWindow;
    if (!t || !win) return;
    // Message channel (the site applies it via listenForThemePreview)…
    if (ready.current) win.postMessage({ type: 'mb-theme', theme: t, mode }, window.location.origin);
    // …and direct injection as a fallback (same origin).
    try {
      const doc = frame.current.contentDocument;
      if (!doc?.head) return;
      let el = doc.getElementById('site-theme-preview');
      if (!el) {
        el = doc.createElement('style');
        el.id = 'site-theme-preview';
      }
      el.textContent = themeCss(t);
      if (doc.head.lastElementChild !== el) doc.head.appendChild(el);
      doc.documentElement.classList.toggle('dark', mode === 'dark');
    } catch {
      /* cross-origin or not loaded yet */
    }
  }, [mode]);
  useEffect(() => {
    const on = (e) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type === 'mb-theme-ready') {
        ready.current = true;
        push();
      }
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, [push]);
  useEffect(() => {
    push();
  }, [theme, push]);
  // Latest push (current light/dark choice) for the timer below — a switch right after load must not be undone.
  const pushRef = useRef(push);
  pushRef.current = push;
  const onFrameLoad = () => {
    push();
    // The site keeps adding its own <style id="site-theme"> after load; keep ours last for a moment.
    let n = 0;
    const iv = setInterval(() => {
      pushRef.current();
      if (++n > 8) clearInterval(iv);
    }, 250);
  };
  useEffect(() => {
    ready.current = false;
  }, [page, frameKey]);

  const productSlug = productList?.items?.[0]?.slug;
  const pages = useMemo(
    () => productId ? (productPage ? [{ value: productPage, label: `This product: ${product.name}` }] : []) : [
      { value: '/', label: 'Home' },
      { value: '/products', label: 'Products' },
      ...(productSlug ? [{ value: `/products/${productSlug}`, label: `Product: ${productList.items[0].name || productSlug}` }] : []),
      { value: '/pricing', label: 'Pricing' },
      { value: '/contact', label: 'Contact' },
    ],
    [productSlug, productList, productId, productPage, product],
  );

  /* ---------- actions ---------- */
  const save = async () => {
    if (!canWrite || !theme) return;
    if (productId) return saveProduct();
    setSaving(true);
    setErrors({});
    try {
      const doc = await api.put('/admin/settings', { theme });
      const t = normalizeTheme(doc?.theme || theme);
      themeRef.current = t;
      setThemeState(t);
      setSaved(ser(t));
      // Refresh this browser's cached copy of the public bootstrap (served with max-age) so "View live" shows the new theme.
      fetch('/api/public/bootstrap', { cache: 'reload', credentials: 'same-origin' }).catch(() => {});
      toast.success('Saved. Your website now uses these colours and fonts.');
    } catch (err) {
      onAuthErr(err);
      setErrors(err.fieldErrors || {});
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };
  /** Product mode: store only what differs from the website theme (nothing left = website theme again). */
  async function saveProduct() {
    setSaving(true);
    setErrors({});
    try {
      const doc = await api.put(`/admin/products/${productId}/theme`, { theme: themeOverrides(theme, siteTheme) });
      const t = mergeThemeOverrides(siteTheme, doc?.theme);
      themeRef.current = t;
      setThemeState(t);
      setSaved(ser(t));
      reloadProducts();
      toast.success(doc?.theme ? `Saved. “${product.name}” now has its own look.` : `Saved. “${product.name}” looks like the rest of the website again.`);
    } catch (err) {
      onAuthErr(err);
      setErrors(Object.fromEntries(Object.entries(err.fieldErrors || {}).map(([k, m]) => [k.startsWith('theme.') ? k : `theme.${k}`, m])));
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }
  /** Switch between the whole website and one product ("Theme for:"). */
  const switchTarget = async (id) => {
    if (id === productId) return;
    if (dirty && !(await confirm({ title: 'Switch without saving?', message: 'Your changes to colours and fonts are not saved yet. They will be lost.', confirmLabel: 'Switch anyway', danger: true }))) return;
    setParams(id ? { product: id } : {});
  };
  const backToSiteTheme = async () => {
    if (!(await confirm({ title: 'Use the website’s look again?', message: `All of this product’s own colours, fonts and shapes are removed, so “${product?.name}” looks like the rest of the website. You can undo this, and nothing is saved until you click Save.`, confirmLabel: 'Use the website’s look' }))) return;
    commit(siteTheme);
    toast.success('This product now uses the website’s look. Click Save to keep it.');
  };
  const discard = async () => {
    if (!(await confirm({ title: 'Throw away your changes?', message: 'Colours and fonts go back to how they were when you last saved.', confirmLabel: 'Throw away changes', danger: true }))) return;
    commit(JSON.parse(saved));
  };
  const resetAll = async () => {
    if (!(await confirm({ title: 'Go back to the standard look?', message: 'All colours, fonts and shapes go back to the original MAAC0 look. You can undo this, and nothing is saved until you click Save.', confirmLabel: 'Use the standard look' }))) return;
    commit(DEFAULT_THEME);
    toast.success('Standard look applied. Click Undo (↶) to go back.');
  };
  const leave = async (to) => {
    if (dirty && !(await confirm({ title: 'Leave without saving?', message: 'Your changes to colours and fonts are not saved yet. They will be lost.', confirmLabel: 'Leave anyway', danger: true }))) return;
    navigate(to);
  };

  if (loadErr) return <AdminError error={loadErr} onRetry={reload} />;
  if (productErr) return <AdminError error={productErr} onRetry={reloadProduct} />;
  if (!theme) return <LoadingBlock className="min-h-screen" label="Opening colours & fonts…" />;

  const dev = DEVICES.find((d) => d.key === device);
  const colors = theme[mode];
  // What the ↺ buttons go back to: the original theme (whole website) or the website theme (one product).
  const base = productId ? siteTheme : D;
  const own = productId ? themeOverrides(theme, siteTheme) : {};
  const ownCount = Object.entries(own).reduce((n, [, v]) => n + (v && typeof v === 'object' ? Object.keys(v).length : 1), 0);
  const fields = defaults?.themeFields || {};
  const errorList = Object.entries(errors);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#eef2ed] text-ink dark:bg-[#121b16]">
      <Seo title="Colours & fonts" noindex />
      {/* ---------- top bar ---------- */}
      <header className="z-30 flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line bg-white/90 px-3 py-2 backdrop-blur dark:bg-[#1b2821]/95">
        <a
          href={productId ? `/admin/products/${productId}` : '/admin/settings'}
          className="btn btn-ghost btn-sm"
          onClick={(e) => {
            e.preventDefault();
            leave(productId ? `/admin/products/${productId}` : '/admin/settings');
          }}
        >
          {productId ? '← Product' : '← Settings'}
        </a>
        <div className="min-w-0">
          <h1 className="text-sm font-semibold">Colours & fonts</h1>
          <p role="status" aria-live="polite" className={cx('text-xs font-medium', dirty ? 'text-[#8a6a12]' : 'text-moss')}>
            {!canWrite ? 'You can look but not change' : dirty ? '● Changes not saved yet' : 'All changes saved'}
          </p>
        </div>

        {canProducts && (
          <label className="ml-2 flex items-center gap-1.5 text-xs font-semibold" htmlFor="theme-target">
            Change the look of:
            <select
              id="theme-target"
              className={cx('input !w-auto max-w-[240px] !py-1 text-xs', productId && '!border-[#78952a] !bg-[#f4fbe3] dark:!bg-[#26331d]')}
              value={productId}
              onChange={(e) => switchTarget(e.target.value)}
            >
              <option value="">The whole website</option>
              <optgroup label="Only one product">
                {(allProducts?.items || (product ? [product] : [])).map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name}
                    {p.theme && Object.keys(p.theme).length ? ' (own look)' : ''}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
        )}

        <div className="mx-auto flex items-center gap-2">
          <label className="sr-only" htmlFor="theme-page">
            Page to look at
          </label>
          <select id="theme-page" className="input !w-auto !py-1 text-xs" value={page} onChange={(e) => setPage(e.target.value)}>
            {pages.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-0.5 rounded-full border border-line bg-surface p-0.5" role="group" aria-label="Screen size">
            {DEVICES.map((d) => (
              <button
                key={d.key}
                type="button"
                aria-pressed={device === d.key}
                title={`${d.label}${d.width ? ` (${d.width}px)` : ''}`}
                onClick={() => setDevice(d.key)}
                className={cx('rounded-full px-2.5 py-1 text-xs font-medium', device === d.key ? 'bg-[#202522] text-white dark:bg-lime dark:text-on-lime' : 'hover:bg-sage')}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <IconButton label="Undo the last change (Ctrl+Z)" disabled={!canWrite || !hist.past.length} onClick={undo}>
            ↶
          </IconButton>
          <IconButton label="Redo (Ctrl+Y)" disabled={!canWrite || !hist.future.length} onClick={redo}>
            ↷
          </IconButton>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setJsonOpen(true)}>
            Back up / restore
          </button>
          {canWrite && productId && ownCount > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={backToSiteTheme}>
              Use the website’s look again
            </button>
          )}
          {canWrite && !productId && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetAll}>
              Go back to the standard look
            </button>
          )}
          {canWrite && dirty && (
            <button type="button" className="btn btn-ghost btn-sm text-[#b42318]" onClick={discard}>
              Throw away changes
            </button>
          )}
          <a href={page} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
            See the live website ↗
          </a>
          {canWrite && (
            <Button id="theme-save" size="sm" loading={saving} disabled={!dirty} onClick={save}>
              {productId ? 'Save for this product' : 'Save'}
            </Button>
          )}
        </div>
      </header>
      {errorList.length > 0 && (
        <ul role="alert" className="border-b border-[#f3c4bf] bg-[#fff4f2] px-4 py-2 text-sm text-[#7a1c12]">
          {errorList.map(([k, m]) => (
            <li key={k}>
              {m}
            </li>
          ))}
        </ul>
      )}

      {productId && product && (
        <div role="note" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[#d6e7b0] bg-[#f4fbe3] px-4 py-2 text-sm text-[#2f4a12] dark:border-[#3a4a2a] dark:bg-[#1f2a19] dark:text-[#dcefb8]">
          <span>
            <b>{product.name}</b>
            {' · '}
            {ownCount
              ? `This product has its own look (${ownCount} ${ownCount === 1 ? 'change' : 'changes'}, marked “Changed for this product”). Everything else follows the website’s look.`
              : 'This product looks like the rest of the website. Change anything below to give it its own look.'}
          </span>
          {canWrite && ownCount > 0 && (
            <button type="button" className="font-semibold underline" onClick={backToSiteTheme}>
              Use the website’s look again
            </button>
          )}
        </div>
      )}

      {/* ---------- body ---------- */}
      <div className="flex min-h-0 flex-1">
        <aside className="w-[360px] shrink-0 overflow-y-auto border-r border-line bg-[#f7faf5] dark:bg-[#18231d]" aria-label="Colours and fonts">
          <fieldset disabled={!canWrite} className="contents">
            <Section title="Ready-made looks" defaultOpen>
              <p className="mb-2 text-xs text-muted">Changes all light and dark colours in one click. You can undo it.</p>
              <div className="grid grid-cols-2 gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    className="flex items-center gap-2 rounded-xl border border-line bg-surface p-2 text-left text-xs font-medium hover:bg-sage"
                    onClick={() => {
                      commit((t) => ({ ...t, light: p.theme.light, dark: p.theme.dark }));
                      toast.success(`“${p.name}” applied. Click Undo (↶) to go back.`);
                    }}
                  >
                    <span className="flex shrink-0" aria-hidden="true">
                      {p.swatch.map((c, i) => (
                        <span key={i} className="-ml-1 h-5 w-5 rounded-full border-2 border-white first:ml-0" style={{ background: c }} />
                      ))}
                    </span>
                    {p.name}
                  </button>
                ))}
              </div>
            </Section>

            <div className="sticky top-0 z-10 border-b border-line bg-[#f7faf5] px-4 py-3 dark:bg-[#18231d]">
              <div className="grid grid-cols-2 gap-1 rounded-full border border-line bg-surface p-1" role="group" aria-label="Light or dark colours">
                {['light', 'dark'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={mode === m}
                    disabled={false}
                    onClick={() => setMode(m)}
                    className={cx('rounded-full px-3 py-1.5 text-xs font-semibold', mode === m ? 'bg-[#202522] text-white dark:bg-lime dark:text-on-lime' : 'hover:bg-sage')}
                  >
                    {m === 'light' ? '☀ Light colours' : '☾ Dark colours'}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-center text-[11px] text-muted">You are changing the {mode} colours. The preview shows the {mode} version.</p>
            </div>

            {GROUP_ORDER.map((group) => {
              const keys = COLOR_KEYS.filter((k) => (fields[k]?.group || 'Other') === group);
              if (!keys.length) return null;
              return (
                <Section key={group} title={group} defaultOpen={group === 'Brand' || group === 'Text'}>
                  <div className="grid gap-2.5">
                    {keys.map((k) => (
                      <ColorRow
                        key={`${mode}.${k}`}
                        id={`${mode}.${k}`}
                        label={fields[k]?.label || k}
                        help={fields[k]?.help}
                        value={colors[k]}
                        dflt={base[mode][k]}
                        product={!!productId}
                        warning={contrastWarning(colors, k, fields)}
                        error={errors[`theme.${mode}.${k}`]}
                        onChange={(v) => setColor(k, v)}
                      />
                    ))}
                  </div>
                </Section>
              );
            })}
            {!Object.keys(fields).length && (
              <Section title="Colours" defaultOpen>
                <div className="grid gap-2.5">
                  {COLOR_KEYS.map((k) => (
                    <ColorRow key={`${mode}.${k}`} id={`${mode}.${k}`} label={k} value={colors[k]} dflt={base[mode][k]} product={!!productId} warning={contrastWarning(colors, k, {})} onChange={(v) => setColor(k, v)} />
                  ))}
                </div>
              </Section>
            )}

            <Section title="Text & fonts" defaultOpen>
              <FontPicker id="tb-font" label="Font for normal text" value={theme.fontFamily} onChange={(v) => setField('fontFamily', v, true)} error={errors['theme.fontFamily']} />
              {productId && <ProductMark on={theme.fontFamily !== base.fontFamily} onReset={() => setField('fontFamily', base.fontFamily)} />}
              <FontPicker id="tb-hfont" label="Font for headings" value={theme.headingFont} allowSame onChange={(v) => setField('headingFont', v, true)} error={errors['theme.headingFont']} />
              {productId && <ProductMark on={theme.headingFont !== base.headingFont} onReset={() => setField('headingFont', base.headingFont)} />}
              <Slider id="tb-size" label="Normal text size" unit="px" min={13} max={18} step={1} value={theme.fontSize} dflt={base.fontSize} product={!!productId} onChange={(v) => setField('fontSize', v, true)} />
              <label className="label mt-3" htmlFor="tb-weight">
                How bold headings are
                <select id="tb-weight" className="input" value={theme.headingWeight} onChange={(e) => setField('headingWeight', Number(e.target.value))}>
                  {WEIGHTS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                      {w === D.headingWeight ? ' (standard)' : w <= 400 ? ' (normal)' : w >= 700 ? ' (bold)' : ''}
                    </option>
                  ))}
                </select>
              </label>
              {productId && <ProductMark on={theme.headingWeight !== base.headingWeight} onReset={() => setField('headingWeight', base.headingWeight)} />}
            </Section>

            <Section title="Corners & shadows" defaultOpen>
              <Slider id="tb-radius" label="Corner roundness of boxes" unit="px" min={0} max={40} step={1} value={theme.radius} dflt={base.radius} product={!!productId} onChange={(v) => setField('radius', v, true)} />
              <div className="mt-3">
                <span className="text-[13px] font-semibold">Shape of buttons</span>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {BUTTON_SHAPES.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      aria-pressed={theme.buttonRadius === s.value}
                      onClick={() => setField('buttonRadius', s.value)}
                      className={cx('border border-line px-3 py-1.5 text-xs font-medium', theme.buttonRadius === s.value ? 'bg-[#202522] text-white dark:bg-lime dark:text-on-lime' : 'bg-surface hover:bg-sage')}
                      style={{ borderRadius: Math.min(s.value, 18) }}
                    >
                      {s.label}
                    </button>
                  ))}
                  <label className="ml-auto flex items-center gap-1 text-xs text-muted">
                    Your own
                    <input
                      type="number"
                      min={0}
                      max={999}
                      className="input !w-20 !py-1"
                      value={theme.buttonRadius}
                      onChange={(e) => e.target.value !== '' && setField('buttonRadius', Math.max(0, Math.min(999, Number(e.target.value) || 0)), true)}
                    />
                    px
                  </label>
                </div>
                {productId && <ProductMark on={theme.buttonRadius !== base.buttonRadius} onReset={() => setField('buttonRadius', base.buttonRadius)} />}
              </div>
              <div className="mt-3">
                <span className="text-[13px] font-semibold">Depth / shadow</span>
                <div className="mt-1 grid grid-cols-3 gap-1 rounded-full border border-line bg-surface p-1">
                  {['none', 'soft', 'strong'].map((s) => (
                    <button key={s} type="button" aria-pressed={theme.shadow === s} onClick={() => setField('shadow', s)} className={cx('rounded-full px-2 py-1 text-xs font-medium capitalize', theme.shadow === s ? 'bg-[#202522] text-white dark:bg-lime dark:text-on-lime' : 'hover:bg-sage')}>
                      {SHADOW_LABELS[s]}
                    </button>
                  ))}
                </div>
                {productId && <ProductMark on={theme.shadow !== base.shadow} onReset={() => setField('shadow', base.shadow)} />}
              </div>
            </Section>

            {!productId && (
            <Section title="Light or dark for visitors" defaultOpen>
              <label className="label" htmlFor="tb-mode">
                Default colour mode for new visitors
                <select id="tb-mode" className="input" value={theme.defaultMode} onChange={(e) => setField('defaultMode', e.target.value)}>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="system">Follow the visitor’s device</option>
                </select>
              </label>
              <p className="mt-1 text-xs text-muted">Visitors can still switch with the moon or sun button at the top. Their choice is remembered.</p>
            </Section>
            )}
          </fieldset>
        </aside>

        <main className="relative min-w-0 flex-1 overflow-auto" aria-label="Preview of your website">
          <div className="mx-auto h-full transition-[max-width] duration-300" style={{ maxWidth: dev.width ? dev.width : '100%', padding: dev.width ? '16px 0' : 0 }}>
            <div className={cx('relative h-full overflow-hidden bg-white', dev.width && 'rounded-xl border border-line shadow-xl')}>
              <iframe
                key={`${page}:${frameKey}`}
                ref={frame}
                src={`${page}${page.includes('?') ? '&' : '?'}themePreview=1`}
                title="Preview of your website"
                className="h-full w-full border-0"
                onLoad={onFrameLoad}
              />
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm absolute bottom-3 right-3 shadow-lg" onClick={() => setFrameKey((k) => k + 1)}>
            ⟳ Refresh preview
          </button>
        </main>
      </div>

      {jsonOpen && <JsonModal theme={theme} canWrite={canWrite} onClose={() => setJsonOpen(false)} onImport={(t) => commit(t)} />}
    </div>
  );
}

/* ---------- contrast ---------- */
function contrastWarning(colors, key, fields) {
  const out = [];
  for (const [fg, bg, min] of CONTRAST_PAIRS) {
    if (key !== fg && key !== bg) continue;
    const r = contrast(colors[fg], colors[bg]);
    if (r != null && r < min) out.push(`${(fields[fg]?.label || fg).toLowerCase()} and ${(fields[bg]?.label || bg).toLowerCase()} are too alike (score ${r.toFixed(1)}, needs ${min})`);
  }
  return out.length ? `Hard to read: ${out.join('; ')}` : '';
}

/* ---------- pieces ---------- */
function Section({ title, defaultOpen, children }) {
  return (
    <details open={defaultOpen} className="group border-b border-line">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold hover:bg-sage">
        {title}
        <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}

/** Product mode: shows that a value differs from the website theme, with a one-click way back. */
function ProductMark({ on, onReset }) {
  if (!on) return null;
  return (
    <p className="mt-1 flex items-center gap-2 text-[11px] font-semibold text-[#4d6b12] dark:text-[#cbe88a]">
      <span className="rounded-full bg-[#e8f5c8] px-1.5 py-0.5 dark:bg-[#2c3b1d]">Changed for this product</span>
      <button type="button" className="underline" onClick={onReset}>
        Use the website’s look
      </button>
    </p>
  );
}

function ColorRow({ id, label, help, value, dflt, warning, error, onChange, product }) {
  const [text, setText] = useState(value);
  const [bad, setBad] = useState('');
  useEffect(() => {
    setText(value);
    setBad('');
  }, [value]);
  const changed = value !== dflt;
  return (
    <div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`Pick a colour for ${label}`}
          className="h-8 w-9 shrink-0 cursor-pointer rounded-lg border border-line bg-transparent p-0.5"
          value={value.slice(0, 7)}
          onChange={(e) => onChange(e.target.value + value.slice(7))}
        />
        <label htmlFor={id} className="min-w-0 flex-1 truncate text-[13px]" title={help || label}>
          {label}
        </label>
        {warning && (
          <span className="shrink-0 cursor-help rounded-full bg-[#fff1d6] px-1.5 py-0.5 text-[10px] font-bold text-[#8a5a00]" title={warning} aria-label={warning} role="img">
            ⚠ AA
          </span>
        )}
        <input
          id={id}
          className={cx('input !w-[92px] !px-2 !py-1 font-mono text-xs', (bad || error) && '!border-[#b42318]')}
          value={text}
          spellCheck={false}
          maxLength={9}
          aria-invalid={!!(bad || error)}
          onChange={(e) => {
            let v = e.target.value.trim();
            if (v && v[0] !== '#') v = `#${v}`;
            setText(v);
            if (HEX.test(v)) {
              setBad('');
              onChange(v.toLowerCase());
            } else setBad('Use a colour code like #d7f969');
          }}
          onBlur={() => {
            if (bad) {
              setText(value);
              setBad('');
            }
          }}
        />
        <button
          type="button"
          className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm hover:bg-sage', !changed && 'invisible')}
          aria-label={product ? `Use the website colour for ${label} (${dflt})` : `Go back to the standard colour for ${label} (${dflt})`}
          title={product ? `Use the website colour (${dflt})` : `Go back to the standard colour (${dflt})`}
          onClick={() => onChange(dflt)}
        >
          ↺
        </button>
      </div>
      {product && changed && (
        <p className="ml-11 mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#4d6b12] dark:text-[#cbe88a]">Changed for this product</p>
      )}
      {(bad || error) && <p className="ml-11 mt-0.5 text-[11px] text-[#b42318]">{bad || error}</p>}
    </div>
  );
}

function FontPicker({ id, label, value, onChange, allowSame, error }) {
  const preset = FONTS.find((f) => f.value === value);
  const [custom, setCustom] = useState(!preset && !!value);
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const sel = allowSame && !value && !custom ? '' : preset && !custom ? value : '__custom';
  const invalid = text && !safeFont(text);
  return (
    <div className="mb-3">
      <label className="label" htmlFor={id}>
        {label}
        <select
          id={id}
          className="input"
          value={sel}
          style={{ fontFamily: value || undefined }}
          onChange={(e) => {
            const v = e.target.value;
            if (v === '__custom') setCustom(true);
            else {
              setCustom(false);
              onChange(v);
            }
          }}
        >
          {allowSame && <option value="">Same as normal text</option>}
          {FONTS.map((f) => (
            <option key={f.value} value={f.value} style={{ fontFamily: f.value }}>
              {f.label}
            </option>
          ))}
          <option value="__custom">Type a font name…</option>
        </select>
      </label>
      {sel === '__custom' && (
        <>
          <input
            className={cx('input mt-1.5 font-mono text-xs', invalid && '!border-[#b42318]')}
            value={text}
            placeholder="'My Font', Arial, sans-serif"
            aria-label={`${label}: font name`}
            onChange={(e) => {
              setText(e.target.value);
              if (e.target.value.trim() && safeFont(e.target.value)) onChange(e.target.value.trim());
            }}
          />
          <p className={cx('mt-0.5 text-[11px]', invalid ? 'text-[#b42318]' : 'text-muted')}>
            {invalid ? 'Use only letters, numbers, spaces, quotes, commas, dots and dashes.' : 'The font must be on the visitor’s device. Add back-up fonts after a comma, for example: Inter, Arial.'}
          </p>
        </>
      )}
      {error && <p className="mt-0.5 text-[11px] text-[#b42318]">{error}</p>}
    </div>
  );
}

function Slider({ id, label, unit, min, max, step, value, dflt, onChange, product }) {
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between text-[13px]">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <span className="flex items-center gap-1 text-xs text-muted">
          {value}
          {unit}
          {value !== dflt && (
            <button type="button" className="rounded-full px-1 hover:bg-sage" aria-label={product ? `Use the website’s setting for ${label}` : `Go back to the standard ${label.toLowerCase()}`} title={product ? `Use the website’s setting (${dflt}${unit})` : `Go back to the standard (${dflt}${unit})`} onClick={() => onChange(dflt)}>
              ↺
            </button>
          )}
        </span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[#78952a]" />
      {product && value !== dflt && <p className="text-[10px] font-semibold uppercase tracking-wide text-[#4d6b12] dark:text-[#cbe88a]">Changed for this product</p>}
    </div>
  );
}

function JsonModal({ theme, canWrite, onClose, onImport }) {
  const json = useMemo(() => JSON.stringify(theme, null, 2), [theme]);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const download = () => {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'site-theme.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const doImport = () => {
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('This text is not a colours & fonts backup. Paste the whole backup text.');
      const src = parsed.theme && typeof parsed.theme === 'object' ? parsed.theme : parsed;
      if (!src.light && !src.dark && !src.fontFamily) throw new Error('This text is not a colours & fonts backup. It has no light or dark colours.');
      onImport(normalizeTheme(src));
      onClose();
    } catch (e) {
      setErr(e instanceof SyntaxError ? 'This text is not complete or was changed. Copy the whole backup text again and paste it here.' : e.message || 'This backup could not be read.');
    }
  };
  return (
    <Modal title="Back up / restore colours & fonts (copy-paste text)" onClose={onClose}>
      <h3 className="text-sm font-semibold">Back up</h3>
      <p className="mb-2 text-xs text-muted">This text holds all your current colours and fonts, including changes not saved yet. Copy it or download it to keep it safe, or to use it on another website.</p>
      <textarea readOnly className="input h-40 font-mono text-xs" value={json} aria-label="Backup text" onFocus={(e) => e.target.select()} />
      <div className="mt-2 flex gap-2">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigator.clipboard?.writeText(json)}>
          Copy
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={download}>
          Download as a file
        </button>
      </div>
      {canWrite && (
        <>
          <h3 className="mt-6 text-sm font-semibold">Restore</h3>
          <p className="mb-2 text-xs text-muted">Paste backup text you copied before. Any colour that can’t be read uses the standard colour. You can undo this, and nothing is saved until you click Save.</p>
          <textarea
            className="input h-32 font-mono text-xs"
            value={text}
            aria-label="Backup text to restore"
            onChange={(e) => {
              setText(e.target.value);
              setErr('');
            }}
            placeholder="Paste the backup text here"
          />
          {err && (
            <p role="alert" className="mt-1 text-xs text-[#b42318]">
              {err}
            </p>
          )}
          <div className="mt-2 flex justify-end">
            <button type="button" className="btn btn-primary btn-sm" disabled={!text.trim()} onClick={doImport}>
              Restore
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
