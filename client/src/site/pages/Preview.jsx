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
    if (!m.title) m.title = 'Click to change the picture';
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
  if (!['Product', 'Solution', 'Category'].includes(ownerType)) return <Note>This kind of item (“{String(ownerType)}”) can’t be shown here.</Note>;
  if (!path) return <Note>Give this item a web address and save it first — then you can see it here.</Note>;
  if (error && !data) return <Note>Could not load this {ownerType.toLowerCase()} from the website ({error.message}). Try “Reload preview”.</Note>;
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
  const readOnlyRef = useRef(false);
  const selRef = useRef(sel);
  selRef.current = sel;

  // Messages from the editor.
  useEffect(() => {
    if (!inEditor) return undefined;
    document.documentElement.classList.add('mb-preview');
    const onMsg = (e) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const d = e.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'mb-draft') {
        readOnlyRef.current = d.readOnly === true;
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
    hint.textContent = 'Click to change the picture';
    hint.hidden = true;
    document.body.appendChild(hint);
    const onMove = (e) => {
      const over = !document.documentElement.classList.contains('mb-dragging') && e.target.closest?.('[data-mb] img[data-mb-img]');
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
        if (a === 'drag') return; // handled by the pointer events below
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

  // Drag a section by its "Drag" handle and drop it between other sections → mb-move { from, to }.
  useEffect(() => {
    const el = root.current;
    if (!el) return undefined;
    const line = document.createElement('div');
    line.className = 'mb-dropline';
    line.hidden = true;
    line.innerHTML = '<span>Drop the section here</span>';
    const ghost = document.createElement('div');
    ghost.className = 'mb-ghost';
    ghost.hidden = true;
    document.body.append(line, ghost);
    let st = null;
    let raf = 0;

    /** Insert position (0…n) for a pointer at clientY, with the y of the gap and the block it belongs to. */
    const gapAt = (y) => {
      const blocks = [...el.querySelectorAll('[data-mb]')];
      for (const b of blocks) {
        const r = b.getBoundingClientRect();
        if (y < r.top + r.height / 2) return { at: Number(b.dataset.mb), y: r.top, r };
      }
      const last = blocks[blocks.length - 1];
      const r = last.getBoundingClientRect();
      return { at: Number(last.dataset.mb) + 1, y: r.bottom, r };
    };
    const update = () => {
      if (!st) return;
      const g = gapAt(st.y);
      st.at = g.at;
      const same = g.at === st.from || g.at === st.from + 1;
      line.hidden = same;
      if (!same) {
        line.style.left = `${Math.max(0, g.r.left)}px`;
        line.style.width = `${Math.min(window.innerWidth, g.r.right) - Math.max(0, g.r.left)}px`;
        line.style.top = `${Math.min(window.innerHeight - 3, Math.max(0, g.y - 2))}px`;
      }
      ghost.style.left = `${st.x + 14}px`;
      ghost.style.top = `${st.y + 14}px`;
      ghost.textContent = same ? `Moving ${st.label} — drag up or down` : `Move ${st.label} here`;
    };
    // Scroll the page while the pointer is near the top or bottom edge.
    const tick = () => {
      if (!st) return;
      const edge = 80;
      const h = window.innerHeight;
      const d = st.y < edge ? -(edge - st.y) : st.y > h - edge ? st.y - (h - edge) : 0;
      if (d) window.scrollBy(0, Math.round(d / 3));
      update();
      raf = requestAnimationFrame(tick);
    };
    const end = (drop) => {
      if (!st) return;
      cancelAnimationFrame(raf);
      const { from, at, moved, block } = st;
      st = null;
      line.hidden = true;
      ghost.hidden = true;
      block.classList.remove('mb-dragsrc');
      document.documentElement.classList.remove('mb-dragging');
      if (!drop || !moved || at == null) return;
      const to = at > from ? at - 1 : at;
      if (to !== from) post({ type: 'mb-move', from, to });
    };
    const onDown = (e) => {
      const h = e.target.closest?.('[data-act="drag"]');
      if (!h || e.button > 0) return;
      const block = h.closest('[data-mb]');
      if (!block) return;
      e.preventDefault();
      e.stopPropagation();
      const from = Number(block.dataset.mb);
      const s = sectionsRef.current[from];
      st = { from, at: null, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, block, label: `section ${from + 1}${s?.name ? ` (${s.name})` : ''}` };
      block.classList.add('mb-dragsrc');
      document.documentElement.classList.add('mb-dragging');
      raf = requestAnimationFrame(tick);
    };
    const onMove = (e) => {
      if (!st) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) return end(true);
      st.x = e.clientX;
      st.y = e.clientY;
      if (!st.moved && Math.hypot(st.x - st.x0, st.y - st.y0) > 6) {
        st.moved = true;
        ghost.hidden = false;
      }
    };
    const onUp = () => end(true);
    const onCancel = () => end(false);
    const onKey = (e) => e.key === 'Escape' && end(false);
    el.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onCancel);
    window.addEventListener('keydown', onKey);
    return () => {
      end(false);
      el.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onCancel);
      window.removeEventListener('keydown', onKey);
      line.remove();
      ghost.remove();
    };
  }, [draft !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  // Corner handle on the selected section's main picture: drag to resize (style.imageSize, 25–100 %, steps of 5).
  useEffect(() => {
    const el = root.current;
    if (!el) return undefined;
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'mb-resize';
    handle.hidden = true;
    handle.setAttribute('aria-label', 'Drag to make the picture bigger or smaller');
    const tag = document.createElement('div');
    tag.className = 'mb-resize-tag';
    tag.hidden = true;
    document.body.append(handle, tag);
    let raf = 0;
    let drag = null;
    let hover = false;
    const pctOf = (frame) => {
      const v = parseFloat(frame?.style.getPropertyValue('--sec-img'));
      return frame?.classList.contains('sec-imgsize') && Number.isFinite(v) ? v : 100;
    };
    const target = () => {
      const i = selRef.current;
      if (!(i >= 0) || readOnlyRef.current || window.innerWidth < 640) return null;
      const block = el.querySelector(`[data-mb="${i}"]`);
      const media = block?.querySelector('.sec-media');
      const frame = media?.closest('.sec');
      return media && frame && block.contains(frame) ? { i, media, frame } : null;
    };
    const place = () => {
      raf = requestAnimationFrame(place);
      const t = drag || target();
      const r = t?.media.getBoundingClientRect();
      const show = !!t && r.width > 40 && r.bottom > 0 && r.top < window.innerHeight && !document.documentElement.classList.contains('mb-dragging');
      handle.hidden = !show;
      tag.hidden = !show || !(drag || hover);
      if (!show) return;
      const x = Math.min(window.innerWidth - 14, r.right);
      const y = Math.min(window.innerHeight - 14, Math.max(14, r.bottom));
      handle.style.left = `${x}px`;
      handle.style.top = `${y}px`;
      tag.style.left = `${x}px`;
      tag.style.top = `${y}px`;
      const p = drag ? drag.pct : pctOf(t.frame);
      tag.textContent = drag ? `Picture size: ${p} %` : `Picture size: ${p} % — drag to resize`;
    };
    const onDown = (e) => {
      const t = target();
      if (!t || e.button > 0) return;
      e.preventDefault();
      e.stopPropagation();
      handle.setPointerCapture?.(e.pointerId);
      const r = t.media.getBoundingClientRect();
      const pct = pctOf(t.frame);
      drag = { ...t, pct, start: pct, center: r.left + r.width / 2, slot: r.width / (pct / 100) };
      t.media.classList.add('mb-resizing-now');
      document.documentElement.classList.add('mb-resizing');
    };
    const onMove = (e) => {
      if (!drag) return;
      const raw = ((2 * Math.abs(e.clientX - drag.center)) / drag.slot) * 100;
      const pct = Math.min(100, Math.max(25, Math.round(raw / 5) * 5));
      if (pct === drag.pct) return;
      drag.pct = pct;
      drag.frame.classList.add('sec-imgsize');
      drag.frame.style.setProperty('--sec-img', `${pct}%`);
    };
    const onUp = () => {
      if (!drag) return;
      const { i, pct, start, media } = drag;
      drag = null;
      media.classList.remove('mb-resizing-now');
      document.documentElement.classList.remove('mb-resizing');
      if (pct !== start) post({ type: 'mb-edit', i, path: ['style', 'imageSize'], value: pct, done: true });
    };
    const onEnter = () => (hover = true);
    const onLeave = () => (hover = false);
    const onClick = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };
    handle.addEventListener('pointerdown', onDown);
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
    handle.addEventListener('lostpointercapture', onUp);
    handle.addEventListener('pointerenter', onEnter);
    handle.addEventListener('pointerleave', onLeave);
    handle.addEventListener('click', onClick);
    raf = requestAnimationFrame(place);
    return () => {
      cancelAnimationFrame(raf);
      document.documentElement.classList.remove('mb-resizing');
      handle.remove();
      tag.remove();
    };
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
        <Note>This preview only works inside the page editor of the admin panel.</Note>
      </>
    );
  if (!draft)
    return (
      <>
        <PageSeo title="Preview" noindex />
        <LoadingBlock className="min-h-[60vh]" label="Loading your page…" />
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
