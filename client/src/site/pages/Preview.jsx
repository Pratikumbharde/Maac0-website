import { useEffect, useMemo, useRef, useState } from 'react';
import { useApi } from '@/lib/hooks';
import { LoadingBlock } from '@/components/ui';
import PageSeo from '../components/PageSeo';
import { EditorContext, PreviewContext } from '../sections/shared';
import { PageView } from './DynamicPage';
import { ProductView } from './ProductDetail';
import { SolutionView } from './SolutionDetail';
import { CategoryView } from './Category';

/*
 * /__preview — the public site inside the admin visual editor (an iframe). The editor posts the draft here
 * (see docs/BUILDER.md → Preview protocol); this renders it with the real site components and lets the editor
 * select sections, use the section toolbar, edit text in place and pick images. Does nothing outside an iframe.
 */

/** Keys whose string values are never inline-editable text (urls, ids, enum options…). */
const SKIP = new Set([
  'type', 'url', 'image', 'images', 'icon', 'variant', 'style', 'module', 'source', 'category', 'products', 'product', 'demo',
  'width', 'overlay', 'height', 'size', 'limit', 'imagePosition', 'enquiryType', 'device', 'poster', 'videoUrl', 'avatar', 'logo',
  'alt', 'imageAlt', 'demoDoc', '_id', 'id', 'key', 'href',
]);
const IMAGE_KEYS = new Set(['image', 'poster', 'avatar', 'logo']);
const clean = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
const post = (msg) => window.parent.postMessage(msg, window.location.origin);

/** Every inline-editable string in section data as { path, value }. */
function editableStrings(o, path = [], out = []) {
  if (typeof o === 'string') {
    const v = clean(o);
    if (v && v.length < 1000 && !/^(\/|https?:|#|mailto:|tel:)/i.test(v)) out.push({ path, value: v });
  } else if (Array.isArray(o)) o.forEach((x, i) => editableStrings(x, [...path, i], out));
  else if (o && typeof o === 'object')
    Object.entries(o).forEach(([k, v]) => {
      if (SKIP.has(k)) return;
      if (k === 'link' && typeof v === 'string') return; // image.link is a URL; cards' link {label,url} stays editable
      editableStrings(v, [...path, k], out);
    });
  return out;
}

/** Image fields with a value, as { path, value } (for images rendered without an explicit data-mb-img marker). */
function imageFields(o, path = [], out = []) {
  if (Array.isArray(o)) o.forEach((x, i) => imageFields(x, [...path, i], out));
  else if (o && typeof o === 'object')
    Object.entries(o).forEach(([k, v]) => {
      if (k === 'demoDoc' || k === 'style') return;
      if (typeof v === 'string' && IMAGE_KEYS.has(k)) {
        if (v) out.push({ path: [...path, k], value: v });
      } else imageFields(v, [...path, k], out);
    });
  return out;
}

const NOT_EDITABLE = 'svg, button, input, textarea, select, option, script, style, .mb-bar, .mb-add, .mb-badge, .mb-empty, .mb-slot, [data-section="module"]';

/** Makes the leaf elements that show a string from `data` editable in place; report(path, value, done). */
function decorateBlock(w, data, report) {
  const leaves = [...w.querySelectorAll('*')].filter((e) => e.children.length === 0 && !e.closest(NOT_EDITABLE) && clean(e.textContent));
  const have = new Map([...w.querySelectorAll('.mb-edit')].map((e) => [e.dataset.mbPath, e]));
  const used = new Set();
  for (const { path, value } of editableStrings(data)) {
    const key = JSON.stringify(path);
    const old = have.get(key);
    if (old && old.isConnected && (clean(old.textContent) === value || document.activeElement === old)) {
      used.add(old);
      continue;
    }
    const el = leaves.find((e) => !used.has(e) && !e.classList.contains('mb-edit') && clean(e.textContent) === value);
    if (!el) continue;
    used.add(el);
    el.classList.add('mb-edit');
    el.dataset.mbPath = key;
    el.spellcheck = true;
    el.contentEditable = 'plaintext-only';
    if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
    let t;
    const p = () => JSON.parse(el.dataset.mbPath);
    el.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => report(p(), el.innerText, false), 150);
    });
    el.addEventListener('blur', () => {
      clearTimeout(t);
      report(p(), el.innerText.replace(/\n+$/, ''), true);
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        el.blur();
      }
      e.stopPropagation();
    });
    el.addEventListener('click', (e) => {
      e.preventDefault();
      el.focus();
    });
  }
  // Images that came from section data but were rendered without a marker (e.g. gallery thumbnails).
  const imgs = [...w.querySelectorAll('img:not([data-mb-img])')];
  for (const { path, value } of imageFields(data)) {
    const img = imgs.find((m) => !m.dataset.mbImg && (m.getAttribute('src') === value || m.src.endsWith(value)));
    if (img) img.dataset.mbImg = JSON.stringify(path);
  }
  w.querySelectorAll('img[data-mb-img]').forEach((m) => {
    if (!m.title) m.title = 'Click to change image';
  });
}

function decorate(root, sections) {
  root.querySelectorAll('[data-mb]').forEach((w) => {
    const i = Number(w.dataset.mb);
    const s = sections[i];
    if (!s) return;
    decorateBlock(w, s.data || {}, (path, value, done) => post({ type: 'mb-edit', i, path, value, done }));
  });
}

/** Live owner data (product/solution/category/page children) for the draft's owner. */
function ownerPath(ownerType, owner) {
  const slug = owner?.slug && encodeURIComponent(owner.slug);
  if (ownerType === 'Product') return slug ? `/public/products/${slug}?preview=1` : null;
  if (ownerType === 'Solution') return slug ? `/public/solutions/${slug}?preview=1` : null;
  if (ownerType === 'Category') return slug ? `/public/categories/${slug}` : null;
  if (ownerType === 'Page') return owner?.path ? `/public/page?path=${encodeURIComponent(owner.path)}&preview=1` : null;
  return null;
}

function Note({ children }) {
  return (
    <div className="wrap py-16">
      <div className="card mx-auto max-w-xl p-8 text-center text-muted">{children}</div>
    </div>
  );
}

function DraftView({ draft }) {
  const { ownerType, owner, sections, fields } = draft;
  const path = ownerPath(ownerType, owner);
  const { data, error } = useApi(path);
  // A different item starts at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  if (ownerType === 'Page') {
    const page = { ...owner, ...fields };
    if (!page.path) page.path = owner.path || '/';
    return <PageView page={page} sections={sections} subpages={data?.children || []} parent={data?.parent || null} preview />;
  }
  if (!['Product', 'Solution', 'Category'].includes(ownerType)) return <Note>Unsupported preview type “{String(ownerType)}”.</Note>;
  if (!path) return <Note>Save this item with a web address (slug) to preview it.</Note>;
  if (error && !data) return <Note>Could not load the live {ownerType.toLowerCase()} data ({error.message}).</Note>;
  const entity = { Product: 'product', Solution: 'solution', Category: 'category' }[ownerType];
  if (!data?.[entity]) return <LoadingBlock className="min-h-[60vh]" />;
  if (ownerType === 'Product') return <ProductView data={{ ...data, sections }} preview />;
  if (ownerType === 'Solution') return <SolutionView data={{ ...data, sections }} preview />;
  const { name, description, icon, image, seo } = owner;
  const category = { ...data.category, ...Object.fromEntries(Object.entries({ name, description, icon, image, seo }).filter(([, v]) => v !== undefined)) };
  return <CategoryView data={{ ...data, category, sections }} preview />;
}

export default function Preview() {
  const inEditor = window.parent !== window;
  const [draft, setDraft] = useState(null);
  const [remount, setRemount] = useState({});
  const [sel, setSel] = useState(-1);
  const root = useRef(null);
  const sectionsRef = useRef([]);
  sectionsRef.current = draft?.sections || [];

  // Messages from the editor.
  useEffect(() => {
    if (!inEditor) return undefined;
    document.documentElement.classList.add('mb-preview');
    const onMsg = (e) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const d = e.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'mb-draft') {
        setDraft({
          ownerType: d.ownerType || 'Page',
          owner: d.owner && typeof d.owner === 'object' ? d.owner : {},
          sections: Array.isArray(d.sections) ? d.sections : [],
          fields: d.fields && typeof d.fields === 'object' ? d.fields : {},
        });
        if (Number.isInteger(d.remount)) setRemount((r) => ({ ...r, [d.remount]: (r[d.remount] || 0) + 1 }));
      } else if (d.type === 'mb-select' && Number.isInteger(d.i)) {
        setSel(d.i);
        setTimeout(() => document.querySelector(`[data-mb="${d.i}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
      }
    };
    window.addEventListener('message', onMsg);
    post({ type: 'mb-ready' });
    return () => {
      window.removeEventListener('message', onMsg);
      document.documentElement.classList.remove('mb-preview');
    };
  }, [inEditor]);

  // Links never navigate and forms never submit inside the preview (header and footer included).
  useEffect(() => {
    if (!inEditor) return undefined;
    const onClick = (e) => {
      if (e.target.closest?.('a[href]')) e.preventDefault();
    };
    const onSubmit = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };
    // "Click to change image" hint following the pointer over editable images.
    const hint = document.createElement('div');
    hint.className = 'mb-hint';
    hint.textContent = 'Click to change image';
    hint.hidden = true;
    document.body.appendChild(hint);
    const onMove = (e) => {
      const over = e.target.closest?.('[data-mb] img[data-mb-img]');
      hint.hidden = !over;
      if (over) {
        hint.style.left = `${e.clientX + 14}px`;
        hint.style.top = `${e.clientY + 14}px`;
      }
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('submit', onSubmit, true);
    document.addEventListener('mousemove', onMove, { passive: true });
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('submit', onSubmit, true);
      document.removeEventListener('mousemove', onMove);
      hint.remove();
    };
  }, [inEditor]);

  // Section selection, toolbar buttons, image picking.
  useEffect(() => {
    const el = root.current;
    if (!el) return undefined;
    const onClick = (e) => {
      const w = e.target.closest('[data-mb]');
      const act = e.target.closest('[data-act]');
      if (act) {
        e.preventDefault();
        e.stopPropagation();
        const a = act.dataset.act;
        if (a === 'add') post({ type: 'mb-add', at: Number(act.dataset.at) });
        else if (w) {
          const i = Number(w.dataset.mb);
          if (a === 'details') post({ type: 'mb-details', i });
          else post({ type: 'mb-action', action: a, i });
        }
        return;
      }
      if (!w) return;
      const i = Number(w.dataset.mb);
      setSel(i);
      post({ type: 'mb-select', i });
      const slot = e.target.closest('[data-mb-imgpath]');
      const img = e.target.closest('img[data-mb-img]');
      if (slot || img) {
        e.preventDefault();
        e.stopPropagation();
        post({ type: 'mb-image', i, path: JSON.parse(slot ? slot.dataset.mbImgpath : img.dataset.mbImg) });
        return;
      }
      if (e.target.closest('a')) e.preventDefault();
    };
    el.addEventListener('click', onClick, true);
    return () => el.removeEventListener('click', onClick, true);
  }, [draft !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-decorate (debounced) after every render and whenever the DOM inside changes (lists load later).
  useEffect(() => {
    const el = root.current;
    if (!el) return undefined;
    let t;
    const run = () => {
      clearTimeout(t);
      t = setTimeout(() => root.current && decorate(root.current, sectionsRef.current), 200);
    };
    run();
    const mo = new MutationObserver(run);
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    return () => {
      clearTimeout(t);
      mo.disconnect();
    };
  });

  const editor = useMemo(() => ({ sel, remount }), [sel, remount]);

  if (!inEditor)
    return (
      <>
        <PageSeo title="Preview" noindex />
        <Note>This preview opens from the admin panel (Website → visual editor).</Note>
      </>
    );
  if (!draft)
    return (
      <>
        <PageSeo title="Preview" noindex />
        <LoadingBlock className="min-h-[60vh]" label="Waiting for the editor…" />
      </>
    );
  return (
    <PreviewContext.Provider value={true}>
      <EditorContext.Provider value={editor}>
        <div ref={root} className="mb-root">
          <DraftView key={`${draft.ownerType}:${draft.owner._id || draft.owner.slug || draft.owner.path || ''}`} draft={draft} />
        </div>
      </EditorContext.Provider>
    </PreviewContext.Provider>
  );
}
