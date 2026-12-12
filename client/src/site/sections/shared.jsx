import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { cx } from '@/components/ui';
import { useSite } from '../context';
import { SectionHead } from '../components/common';

/** True inside the admin visual editor preview (/__preview). Enables placeholders for empty content. */
export const PreviewContext = createContext(false);
export const usePreview = () => useContext(PreviewContext);

/**
 * Editor state for the section renderer inside /__preview: { sel, remount: { [i]: n } }.
 * When present, every section is wrapped in an editable block with a toolbar.
 */
export const EditorContext = createContext(null);
export const useEditor = () => useContext(EditorContext);

/* ---------- small shared fetch cache (many sections read the same endpoint, e.g. /public/home) ---------- */

const cache = new Map(); // path -> { t, p, v }
const TTL = 60_000;

export function fetchCached(path) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.t < TTL) return hit.p;
  const entry = { t: Date.now(), v: undefined };
  entry.p = api.get(path).then(
    (v) => {
      entry.v = v;
      return v;
    },
    (e) => {
      cache.delete(path);
      throw e;
    },
  );
  cache.set(path, entry);
  return entry.p;
}

/** useCached('/public/home') → { data, error, loading }. Pass null to skip. */
export function useCached(path) {
  const initial = () => {
    const hit = path && cache.get(path);
    return hit?.v !== undefined && Date.now() - hit.t < TTL ? { data: hit.v, error: null, loading: false } : { data: null, error: null, loading: !!path };
  };
  const [state, setState] = useState(initial);
  useEffect(() => {
    if (!path) {
      setState({ data: null, error: null, loading: false });
      return undefined;
    }
    let live = true;
    const hit = cache.get(path);
    if (!(hit?.v !== undefined && Date.now() - hit.t < TTL)) setState((s) => ({ ...s, loading: true }));
    fetchCached(path).then(
      (data) => live && setState({ data, error: null, loading: false }),
      (error) => live && setState({ data: null, error, loading: false }),
    );
    return () => {
      live = false;
    };
  }, [path]);
  return state;
}

/* ---------- headings ---------- */

/** Section heading from section data: eyebrow (or a fallback overline), heading, intro and an optional action. */
export function H({ d = {}, overline, title, action, className }) {
  const { fill } = useSite();
  const o = d.eyebrow || overline;
  const t = d.heading || title;
  if (!o && !t && !d.intro && !action) return null;
  return <SectionHead className={cx('sec-head', className)} overline={fill(o)} title={fill(t)} intro={fill(d.intro)} action={action} />;
}

/* ---------- images ---------- */

/** Props marking an <img> as coming from section.data at `path` (clickable in the editor preview). */
export const mbImg = (path) => ({ 'data-mb-img': JSON.stringify(path) });

/** Empty image field: a "Click to add an image" slot in the preview only; nothing on the live site. */
export function ImageSlot({ path, className, label = 'Click to add a picture' }) {
  const preview = usePreview();
  if (!preview) return null;
  return (
    <div data-mb-imgpath={JSON.stringify(path)} className={cx('mb-slot', className)}>
      <span>{label}</span>
    </div>
  );
}

/** Dashed note shown in the preview when a section has nothing to show (it is hidden on the live site). */
export function EmptyNote({ children }) {
  return <div className="mb-empty">{children}</div>;
}

/* ---------- appearance wrapper ---------- */

const TONES = { muted: 'tone tone-muted', mint: 'tone tone-band light-band tone-mint', dark: 'tone tone-dark deep-band', accent: 'tone tone-band light-band tone-accent' };

/** Types whose component doesn't render eyebrow/intro itself: the wrapper shows them above the section. */
const WRAP_HEAD = new Set(['module', 'quote', 'image', 'spacer']);

const BUTTON_SIZES = new Set(['small', 'medium', 'large']);
const CORNERS = new Set(['square', 'rounded', 'round']);
const TEXT_SIZES = new Set(['small', 'large']); // 'normal' = today's look
const WIDTHS = new Set(['narrow', 'normal', 'wide', 'full']);

/** Clamp a picture size (percent) to 25–100, snapped to whole numbers; null when unset/invalid. */
export const imageSizeOf = (v) => {
  const n = Math.round(Number(v));
  return v === '' || v == null || !Number.isFinite(n) ? null : Math.min(100, Math.max(25, n));
};

/** Class names + CSS variables for the per-section look options in `style` (see index.css "Section look"). */
export function lookOf(st = {}) {
  const size = imageSizeOf(st.imageSize);
  return {
    className: cx(
      BUTTON_SIZES.has(st.buttonSize) && `sec-btn-${st.buttonSize}`,
      size != null && 'sec-imgsize',
      CORNERS.has(st.imageCorners) && `sec-corners-${st.imageCorners}`,
      TEXT_SIZES.has(st.textSize) && `sec-text-${st.textSize}`,
      WIDTHS.has(st.contentWidth) && `sec-w-${st.contentWidth}`,
    ),
    style: size != null ? { '--sec-img': `${size}%` } : undefined,
  };
}

/** Applies the common `style` options (tone, align, spacing, anchor, sizes, corners, width) and eyebrow/intro to any section. */
export function Frame({ type, data = {}, className, children }) {
  const { fill } = useSite();
  const st = data.style || {};
  const tone = TONES[st.tone];
  const head = WRAP_HEAD.has(type) && (data.eyebrow || data.intro);
  const look = lookOf(st);
  return (
    <div
      id={st.anchor || undefined}
      data-section={type}
      style={look.style}
      className={cx('sec', st.spacing && st.spacing !== 'normal' && `sec-${st.spacing}`, st.align === 'center' && 'sec-center', tone, look.className, className)}
    >
      {head && (
        <div className="sec-head sec-wraphead">
          {data.eyebrow && <span className="overline">{fill(data.eyebrow)}</span>}
          {data.intro && <p className="mt-1 max-w-3xl text-muted">{fill(data.intro)}</p>}
        </div>
      )}
      {children}
    </div>
  );
}
