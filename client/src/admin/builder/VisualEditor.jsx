import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Button, LoadingBlock, cx } from '@/components/ui';
import Seo from '@/components/Seo';
import { FormFields } from '../fields';
import { MediaPicker } from '../MediaPicker';
import { IconButton, Modal, StatusBadge, Switch } from '../ui';
import { AdminError, Forbidden, useAuthAware } from '../guards';
import { useAuth, useConfirm, useToast } from '../providers';
import { SECTION_TYPES, cleanData, starterData } from '../sectionFields';
import { timeAgo } from '../lib';
import SectionGallery from './SectionGallery';
import { PAGES_LIST, joinPath, pageTree, pathProblem } from './PagesAdmin';
import { Thumb } from './thumbs';

/* ---------- constants & helpers ---------- */
const OWNER_META = {
  Page: { perm: 'pages', list: '/admin/pages', listLabel: 'Pages', url: (o) => o.path || '/' },
  Product: { perm: 'products', list: '/admin/products', listLabel: 'Products', url: (o) => `/products/${o.slug}` },
  Solution: { perm: 'solutions', list: '/admin/solutions', listLabel: 'Solutions', url: (o) => `/solutions/${o.slug}` },
  Category: { perm: 'categories', list: '/admin/categories', listLabel: 'Categories', url: (o) => `/categories/${o.slug}` },
};
const PAGE_FIELDS = ['title', 'path', 'navLabel', 'summary', 'image', 'seo'];
const DEVICES = [
  { key: 'desktop', label: 'Computer', width: null, icon: '🖥' },
  { key: 'tablet', label: 'Tablet', width: 820, icon: '▭' },
  { key: 'mobile', label: 'Phone', width: 390, icon: '▯' },
];
const SAVE_TEXT = {
  live: 'Published',
  pending: 'Unsaved changes…',
  saving: 'Saving…',
  draft: 'Saved as a draft — not live yet',
  error: 'Couldn’t save',
  readonly: 'View only — you can’t make changes',
};
/** Which sibling key holds the alt text for an image at a given place. */
const ALT_KEY = { image: 'alt', hero: 'imageAlt', textImage: 'imageAlt', banner: 'imageAlt', 'gallery.items': 'alt', 'logos.items': 'alt', 'cards.items': 'imageAlt' };

let keySeq = 0;
const newKey = () => `s${++keySeq}`;
const withKeys = (list = [], prev = []) => list.map((s, i) => ({ type: s.type, name: s.name || '', enabled: s.enabled !== false, data: s.data || {}, _k: prev[i]?._k || newKey() }));
const strip = (s) => ({ type: s.type, name: s.name || '', enabled: s.enabled !== false, data: cleanData(s.data || {}) || {} });
const pickFields = (o = {}) => Object.fromEntries(PAGE_FIELDS.map((k) => [k, o[k] ?? (k === 'seo' ? {} : '')]));
const payloadOf = (w, ownerType) => ({ sections: w.sections.map(strip), fields: ownerType === 'Page' ? w.fields : {} });
const ser = (w, ownerType) => JSON.stringify(payloadOf(w, ownerType));
const typeLabel = (t) => SECTION_TYPES[t]?.label || t;
const sectionTitle = (s) => s.name || typeLabel(s.type);

function getAt(obj, path) {
  return path.reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
function setAt(obj, path, value) {
  if (!path.length) return value;
  const [h, ...rest] = path;
  const base = Array.isArray(obj) ? [...obj] : obj == null && /^\d+$/.test(String(h)) ? [] : { ...(obj || {}) };
  base[h] = setAt(base[h], rest, value);
  return base;
}
/** Style options the preview may change directly (mb-edit with path ['style', key]) and their valid values. */
const STYLE_EDITABLE = { imageSize: (v) => Number.isInteger(v) && v >= 25 && v <= 100 };
/** Plain label for an error key from the server ("style.imageSize", "items.0.title") using the section's form fields. */
function fieldLabel(meta, key) {
  const fields = meta?.fields || [];
  const exact = fields.find((f) => f.name === key);
  if (exact?.label) return exact.label;
  const [head, idx, ...rest] = key.split('.');
  const list = fields.find((f) => f.name === head);
  if (list && /^\d+$/.test(idx || '')) {
    const sub = (list.itemFields || []).find((f) => f.name === rest.join('.'))?.label || rest.join(' ');
    return `${list.label || head}, item ${Number(idx) + 1}${sub ? ` – ${sub}` : ''}`;
  }
  return list?.label || key.replace(/^style\./, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\./g, ' › ').toLowerCase();
}
const isTyping = (el) => el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/* ================= Editor ================= */
export default function VisualEditor() {
  const { ownerType, id } = useParams();
  const meta = OWNER_META[ownerType];
  const { can } = useAuth();
  if (!meta) return <AdminError error={{ status: 404, message: 'Unknown content type' }} />;
  if (!can(`${meta.perm}:read`)) return <Forbidden perm={`${meta.perm}:read`} />;
  return <Editor key={`${ownerType}:${id}`} ownerType={ownerType} id={id} meta={meta} canWrite={can(`${meta.perm}:write`)} />;
}

function Editor({ ownerType, id, meta, canWrite }) {
  const toast = useToast();
  const confirm = useConfirm();
  const onAuthErr = useAuthAware();
  const navigate = useNavigate();

  const [loadErr, setLoadErr] = useState(null);
  const [owner, setOwner] = useState(null);
  const [work, setWorkState] = useState(null);
  const workRef = useRef(null);
  const setWork = (w) => {
    workRef.current = w;
    setWorkState(w);
  };
  const [hist, setHistState] = useState({ past: [], future: [] });
  const histRef = useRef(hist);
  const setHist = (h) => {
    histRef.current = h;
    setHistState(h);
  };
  const lastCommit = useRef({ key: null, t: 0 });
  const lastSaved = useRef('');
  const timer = useRef(null);
  const [saveState, setSaveState] = useState('live');
  const [hasDraft, setHasDraft] = useState(false);
  const [banner, setBanner] = useState(null);

  const [sel, setSel] = useState(null);
  const [drawer, setDrawer] = useState(false);
  const [outline, setOutline] = useState(() => typeof window === 'undefined' || window.innerWidth >= 1100);
  const [device, setDevice] = useState('desktop');
  const [gallery, setGallery] = useState(null);
  const [picking, setPicking] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [errors, setErrors] = useState({}); // { [sectionIndex]: { fieldPath: message } }
  const [fieldErrors, setFieldErrors] = useState({});
  const [publishing, setPublishing] = useState(false);

  /* ---------- load ---------- */
  const load = useCallback(async () => {
    setLoadErr(null);
    try {
      const d = await api.get(`/admin/builder/${ownerType}/${id}`);
      const liveFields = ownerType === 'Page' ? pickFields(d.owner) : {};
      const src = d.draft ? { sections: d.draft.sections || [], fields: { ...liveFields, ...(ownerType === 'Page' ? d.draft.fields || {} : {}) } } : { sections: d.sections, fields: liveFields };
      const w = { sections: withKeys(src.sections), fields: src.fields };
      setOwner(d.owner);
      setWork(w);
      setHist({ past: [], future: [] });
      lastSaved.current = ser(w, ownerType);
      setHasDraft(!!d.draft);
      setSaveState(canWrite ? (d.draft ? 'draft' : 'live') : 'readonly');
      setBanner(d.draft ? { by: d.draft.by, at: d.draft.updatedAt } : null);
      return d;
    } catch (e) {
      onAuthErr(e);
      setLoadErr(e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerType, id, canWrite]);
  useEffect(() => {
    load();
  }, [load]);

  /* ---------- history ---------- */
  const commit = (updater, { coalesce } = {}) => {
    if (!canWrite) return;
    const prev = workRef.current;
    if (!prev) return;
    const next = typeof updater === 'function' ? updater(prev) : updater;
    if (!next || next === prev) return;
    const now = Date.now();
    const merge = coalesce && lastCommit.current.key === coalesce && now - lastCommit.current.t < 1200;
    lastCommit.current = { key: coalesce || null, t: now };
    const h = histRef.current;
    setHist(merge ? { ...h, future: [] } : { past: [...h.past.slice(-80), prev], future: [] });
    setWork(next);
  };
  const undo = () => {
    const h = histRef.current;
    if (!h.past.length) return;
    setHist({ past: h.past.slice(0, -1), future: [workRef.current, ...h.future] });
    lastCommit.current = { key: null, t: 0 };
    setWork(h.past[h.past.length - 1]);
    setErrors({});
  };
  const redo = () => {
    const h = histRef.current;
    if (!h.future.length) return;
    setHist({ past: [...h.past, workRef.current], future: h.future.slice(1) });
    lastCommit.current = { key: null, t: 0 };
    setWork(h.future[0]);
    setErrors({});
  };

  const setSections = (fn, opts) => commit((w) => ({ ...w, sections: fn(w.sections) }), opts);
  const updateSection = (i, fn, opts) => setSections((list) => list.map((s, j) => (j === i ? fn(s) : s)), opts);

  /* ---------- preview bridge ---------- */
  const frame = useRef(null);
  const [ready, setReady] = useState(false);
  const [previewSlow, setPreviewSlow] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const skipEcho = useRef(false);
  const remountNext = useRef(null);
  const ownerRef = useRef(owner);
  ownerRef.current = owner;
  const readyRef = useRef(false);

  const post = useCallback((m) => {
    try {
      frame.current?.contentWindow?.postMessage(m, window.location.origin);
    } catch {
      /* frame not available */
    }
  }, []);
  const sendDraft = useCallback(
    (extra = {}) => {
      const w = workRef.current;
      if (!readyRef.current || !w) return;
      post({ type: 'mb-draft', ownerType, owner: ownerRef.current, sections: w.sections.map(strip), fields: ownerType === 'Page' ? w.fields : {}, readOnly: !canWrite, ...extra });
    },
    [post, ownerType, canWrite],
  );

  useEffect(() => {
    if (!work || !ready) return;
    if (skipEcho.current) {
      skipEcho.current = false;
      return;
    }
    const remount = remountNext.current;
    remountNext.current = null;
    sendDraft(remount != null ? { remount } : {});
  }, [work, ready, sendDraft]);

  useEffect(() => {
    setReady(false);
    readyRef.current = false;
    setPreviewSlow(false);
    const t = setTimeout(() => !readyRef.current && setPreviewSlow(true), 9000);
    return () => clearTimeout(t);
  }, [frameKey]);

  const selectSection = (i, open = true) => {
    setSel(i);
    if (open) setDrawer(true);
    post({ type: 'mb-select', i });
  };

  /* ---------- section actions ---------- */
  const addAt = (at, type) => {
    const s = { type, name: typeLabel(type), enabled: true, data: starterData(type), _k: newKey() };
    const pos = Math.max(0, Math.min(at ?? workRef.current.sections.length, workRef.current.sections.length));
    setSections((list) => [...list.slice(0, pos), s, ...list.slice(pos)]);
    setErrors({});
    setGallery(null);
    setSel(pos);
    setDrawer(true);
    setTimeout(() => post({ type: 'mb-select', i: pos }), 400);
  };
  const move = (i, d) => {
    const list = workRef.current.sections;
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    setSections((l) => {
      const n = [...l];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
    setErrors({});
    if (sel === i) setSel(j);
    else if (sel === j) setSel(i);
    setTimeout(() => post({ type: 'mb-select', i: j }), 300);
  };
  const reorder = (from, to) => {
    if (from === to || from == null || to == null) return;
    setSections((l) => {
      const n = [...l];
      const [m] = n.splice(from, 1);
      n.splice(to, 0, m);
      return n;
    });
    setErrors({});
    setSel(to);
  };
  const duplicate = (i) => {
    setSections((l) => [...l.slice(0, i + 1), { ...structuredClone(strip(l[i])), name: l[i].name ? `${l[i].name} (copy)` : '', _k: newKey() }, ...l.slice(i + 1)]);
    setErrors({});
    setSel(i + 1);
  };
  const remove = async (i) => {
    const s = workRef.current.sections[i];
    if (!s) return;
    const ok = await confirm({ title: 'Remove section?', message: `“${sectionTitle(s)}” will be removed. You can undo this (Ctrl+Z) or restore an earlier version.`, confirmLabel: 'Remove', danger: true });
    if (!ok) return;
    setSections((l) => l.filter((_, j) => j !== i));
    setErrors({});
    if (sel === i) {
      setSel(null);
      setDrawer(false);
    } else if (sel > i) setSel(sel - 1);
  };
  const toggle = (i) => updateSection(i, (s) => ({ ...s, enabled: !s.enabled }));

  /* ---------- messages from the preview ---------- */
  const handlers = useRef({});
  handlers.current = {
    'mb-ready': () => {
      readyRef.current = true;
      setReady(true);
      setPreviewSlow(false);
      sendDraft();
      if (sel != null) setTimeout(() => post({ type: 'mb-select', i: sel }), 200);
    },
    'mb-select': (d) => setSel(d.i),
    'mb-details': (d) => {
      setSel(d.i);
      setDrawer(true);
    },
    'mb-action': (d) => {
      if (!canWrite) return;
      if (d.action === 'up') move(d.i, -1);
      else if (d.action === 'down') move(d.i, 1);
      else if (d.action === 'dup') duplicate(d.i);
      else if (d.action === 'del') remove(d.i);
      else if (d.action === 'hide') toggle(d.i);
    },
    'mb-add': (d) => canWrite && setGallery({ at: d.at }),
    'mb-edit': (d) => {
      if (!canWrite || !Array.isArray(d.path) || !d.path.length) return;
      // Look options (e.g. the picture size handle) change data.style: numbers stay numbers, no re-render of the section needed.
      const isStyle = d.path[0] === 'style';
      if (isStyle && !(d.path.length === 2 && STYLE_EDITABLE[d.path[1]]?.(d.value))) return;
      if (!d.done) skipEcho.current = true;
      else if (!isStyle) remountNext.current = d.i;
      const value = isStyle ? d.value : String(d.value ?? '');
      updateSection(d.i, (s) => ({ ...s, data: setAt(s.data, d.path, value) }), { coalesce: `edit:${d.i}:${d.path.join('.')}` });
    },
    'mb-move': (d) => {
      const n = workRef.current?.sections.length || 0;
      const ok = (x) => Number.isInteger(x) && x >= 0 && x < n;
      if (!canWrite || !ok(d.from) || !ok(d.to) || d.from === d.to) return;
      reorder(d.from, d.to);
      setTimeout(() => post({ type: 'mb-select', i: d.to }), 300);
      toast.success(`Section moved to place ${d.to + 1}`);
    },
    'mb-image': (d) => canWrite && Array.isArray(d.path) && setPicking({ i: d.i, path: d.path }),
  };
  useEffect(() => {
    const on = (e) => {
      if (e.origin !== window.location.origin) return;
      if (frame.current && e.source !== frame.current.contentWindow) return;
      const d = e.data;
      if (!d || typeof d.type !== 'string' || !d.type.startsWith('mb-')) return;
      if ('i' in d && d.type !== 'mb-ready' && !(Number.isInteger(d.i) && d.i >= 0 && d.i < (workRef.current?.sections.length || 0))) return;
      handlers.current[d.type]?.(d);
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);

  const pickImage = (url, media) => {
    const { i, path } = picking;
    setPicking(null);
    remountNext.current = i;
    updateSection(i, (s) => {
      let data = setAt(s.data, path, url);
      const last = path[path.length - 1];
      const parentPath = path.slice(0, -1);
      const altKey = last === 'image' ? ALT_KEY[parentPath.length ? `${s.type}.${parentPath[0]}` : s.type] : null;
      if (altKey && media?.alt && !getAt(data, [...parentPath, altKey])) data = setAt(data, [...parentPath, altKey], media.alt);
      return { ...s, data };
    });
  };

  /* ---------- autosave ---------- */
  const saveDraft = useCallback(async () => {
    const snap = workRef.current;
    if (!snap || !canWrite) return;
    const cur = ser(snap, ownerType);
    if (cur === lastSaved.current) return;
    setSaveState('saving');
    try {
      await api.put(`/admin/builder/${ownerType}/${id}/draft`, payloadOf(snap, ownerType));
      lastSaved.current = cur;
      setHasDraft(true);
      setSaveState(ser(workRef.current, ownerType) === cur ? 'draft' : 'pending');
    } catch (e) {
      onAuthErr(e);
      setSaveState('error');
      if (e.status !== 401) toast.error(`Couldn’t save the draft: ${e.message}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerType, id, canWrite]);

  useEffect(() => {
    if (!work || !canWrite) return;
    if (ser(work, ownerType) === lastSaved.current) {
      // Back to the saved state (e.g. undo then redo before the autosave ran): nothing left to save.
      setSaveState((s) => (s === 'pending' ? (hasDraft ? 'draft' : 'live') : s));
      return;
    }
    setSaveState('pending');
    clearTimeout(timer.current);
    timer.current = setTimeout(saveDraft, 1200);
    return () => clearTimeout(timer.current);
  }, [work, canWrite, ownerType, saveDraft, hasDraft]);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    await saveDraft();
  }, [saveDraft]);

  const unsaved = saveState === 'pending' || saveState === 'saving' || saveState === 'error';
  useEffect(() => {
    if (!unsaved) return;
    const h = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [unsaved]);

  const leave = async (to) => {
    if (saveState === 'pending' || saveState === 'saving') await flush();
    if (saveState === 'error' && !window.confirm('Some changes could not be saved. Leave anyway?')) return;
    navigate(to);
  };

  /* ---------- keyboard ---------- */
  const keys = useRef({});
  keys.current = { undo, redo, flush };
  useEffect(() => {
    const on = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 's') {
        e.preventDefault();
        keys.current.flush();
        return;
      }
      if (document.querySelector('[role="dialog"]') || isTyping(e.target)) return;
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        keys.current.undo();
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault();
        keys.current.redo();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  /* ---------- publish / discard / restore ---------- */
  const publish = async (status) => {
    if (!canWrite) return;
    clearTimeout(timer.current);
    setPublishing(true);
    setErrors({});
    setFieldErrors({});
    try {
      const body = payloadOf(workRef.current, ownerType);
      if (ownerType === 'Page' && status) body.status = status;
      const res = await api.post(`/admin/builder/${ownerType}/${id}/publish`, body);
      const next = { sections: withKeys(res.sections, workRef.current.sections), fields: ownerType === 'Page' ? pickFields(res.owner) : {} };
      setOwner(res.owner);
      ownerRef.current = res.owner;
      lastSaved.current = ser(next, ownerType);
      setWork(next);
      setHasDraft(false);
      setBanner(null);
      setSaveState('live');
      toast.success(status === 'draft' ? 'Saved — the page is now hidden from visitors' : 'Published — your changes are live');
    } catch (e) {
      onAuthErr(e);
      if (e.status === 400 && e.errors?.length) {
        const bySection = {};
        const fe = {};
        for (const er of e.errors) {
          const parts = String(er.path || '').split('.');
          if (parts[0] === 'sections' && /^\d+$/.test(parts[1])) {
            const i = Number(parts[1]);
            const key = parts[2] === 'data' ? parts.slice(3).join('.') || '_' : '_';
            bySection[i] = { ...(bySection[i] || {}), [key]: er.message };
          } else if (parts[0] === 'fields') fe[parts.slice(1).join('.') || '_'] = er.message;
          else fe._ = er.message;
        }
        setErrors(bySection);
        setFieldErrors(fe);
        const first = Object.keys(bySection).map(Number).sort((a, b) => a - b)[0];
        if (first != null) {
          selectSection(first);
          toast.error(`Couldn’t publish: please fix section ${first + 1} (${sectionTitle(workRef.current.sections[first] || {})}).`);
        } else if (Object.keys(fe).length) {
          if (ownerType === 'Page') setSettingsOpen(true);
          toast.error(`Couldn’t publish: ${Object.values(fe)[0]}`);
        } else toast.error(e.message);
      } else if (e.status === 409) {
        if (ownerType === 'Page') {
          setFieldErrors({ path: e.message });
          setSettingsOpen(true);
        }
        toast.error(e.message);
      } else toast.error(e);
      // keep the work safe as a draft
      if (ser(workRef.current, ownerType) !== lastSaved.current) saveDraft();
    } finally {
      setPublishing(false);
    }
  };

  const discard = async () => {
    const ok = await confirm({ title: 'Discard draft?', message: 'All unpublished changes will be thrown away and the editor will show the live version.', confirmLabel: 'Discard changes', danger: true });
    if (!ok) return;
    clearTimeout(timer.current);
    try {
      await api.del(`/admin/builder/${ownerType}/${id}/draft`);
      const d = await api.get(`/admin/builder/${ownerType}/${id}`);
      const next = { sections: withKeys(d.sections), fields: ownerType === 'Page' ? pickFields(d.owner) : {} };
      setOwner(d.owner);
      lastSaved.current = ser(next, ownerType);
      commit(next);
      setHasDraft(false);
      setBanner(null);
      setSaveState('live');
      setErrors({});
      setSel(null);
      setDrawer(false);
      toast.success('Draft discarded');
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    }
  };

  const restore = async (v) => {
    const ok = await confirm({ title: 'Restore this version?', message: `The version from ${new Date(v.createdAt).toLocaleString()} will be loaded into the editor as a draft. Nothing goes live until you publish.`, confirmLabel: 'Restore' });
    if (!ok) return;
    clearTimeout(timer.current);
    try {
      const { draft } = await api.post(`/admin/builder/${ownerType}/${id}/restore/${v._id}`);
      const next = { sections: withKeys(draft.sections || []), fields: ownerType === 'Page' ? { ...pickFields(ownerRef.current), ...(draft.fields || {}) } : {} };
      lastSaved.current = ser(next, ownerType);
      commit(next);
      setHasDraft(true);
      setSaveState('draft');
      setErrors({});
      setSel(null);
      setDrawer(false);
      setHistoryOpen(false);
      toast.success('Version restored as a draft — publish to make it live');
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    }
  };

  /* ---------- render ---------- */
  if (loadErr) {
    return (
      <div className="p-6">
        <AdminError error={loadErr} onRetry={load} />
        <p className="mt-4 text-center">
          <Link to={meta.list} className="btn btn-secondary btn-sm">
            ← Back to {meta.listLabel.toLowerCase()}
          </Link>
        </p>
      </div>
    );
  }
  if (!work || !owner) return <LoadingBlock className="min-h-screen" label="Opening the visual editor…" />;

  const sections = work.sections;
  const isPage = ownerType === 'Page';
  const title = isPage ? work.fields.title || owner.title : owner.name || owner.title;
  const address = isPage ? work.fields.path || owner.path : meta.url(owner);
  const published = owner.status ? owner.status === 'published' : true;
  const liveUrl = meta.url(owner) + (published ? '' : '?preview=1');
  const dev = DEVICES.find((d) => d.key === device);
  const selSection = sel != null ? sections[sel] : null;
  const backTo = ownerType === 'Page' ? meta.list : `${meta.list}/${id}`;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#eef2ed] text-ink dark:bg-[#121b16]">
      <Seo title={`Edit · ${title}`} noindex />
      {/* ---------- top bar ---------- */}
      <header className="z-30 flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line bg-white/90 px-3 py-2 backdrop-blur dark:bg-[#1b2821]/95">
        <a
          href={backTo}
          className="btn btn-ghost btn-sm"
          onClick={(e) => {
            e.preventDefault();
            leave(backTo);
          }}
        >
          ← {ownerType === 'Page' ? 'Pages' : meta.listLabel}
        </a>
        <div className="min-w-0 max-w-[360px]">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm font-semibold" title={title}>
              {title}
            </h1>
            {owner.status && <StatusBadge status={owner.status} label={owner.status === 'published' ? 'Live' : 'Hidden'} />}
          </div>
          <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
            <span className="truncate" title={address}>
              {address}
            </span>
            <span aria-hidden="true">·</span>
            <span role="status" aria-live="polite" className={cx('shrink-0 font-medium', saveState === 'error' ? 'text-[#b42318]' : saveState === 'live' ? 'text-moss' : saveState === 'draft' ? 'text-[#8a6a12]' : '')}>
              {saveState === 'error' ? (
                <button type="button" className="underline" onClick={flush}>
                  {SAVE_TEXT.error} — retry
                </button>
              ) : saveState === 'live' && !published ? (
                'Saved, hidden from visitors'
              ) : (
                SAVE_TEXT[saveState]
              )}
            </span>
          </p>
        </div>

        <div className="mx-auto flex items-center gap-0.5 rounded-full border border-line bg-surface p-0.5" role="group" aria-label="Screen size">
          {DEVICES.map((d) => (
            <button
              key={d.key}
              type="button"
              aria-pressed={device === d.key}
              title={`See how the page looks on a ${d.label.toLowerCase()} screen`}
              onClick={() => setDevice(d.key)}
              className={cx('rounded-full px-2.5 py-1 text-xs font-medium', device === d.key ? 'bg-[#202522] text-white dark:bg-lime dark:text-on-lime' : 'hover:bg-sage')}
            >
              {d.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <IconButton label="Undo (Ctrl+Z)" disabled={!canWrite || !hist.past.length} onClick={undo}>
            ↶
          </IconButton>
          <IconButton label="Redo (Ctrl+Y)" disabled={!canWrite || !hist.future.length} onClick={redo}>
            ↷
          </IconButton>
          {canWrite && (
            <button type="button" className="btn btn-dark btn-sm" onClick={() => setGallery({ at: sel != null ? sel + 1 : sections.length })}>
              + Add section
            </button>
          )}
          {isPage && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSettingsOpen(true)}>
              Page settings
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setHistoryOpen(true)}>
            Version history
          </button>
          {canWrite && hasDraft && (
            <button type="button" className="btn btn-ghost btn-sm text-[#b42318]" onClick={discard}>
              Discard draft
            </button>
          )}
          <a href={liveUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
            View live ↗
          </a>
          {canWrite && isPage && (
            <Button variant="secondary" size="sm" disabled={publishing} onClick={() => publish(published ? 'draft' : 'published')}>
              {published ? 'Hide from visitors' : 'Show'}
            </Button>
          )}
          {canWrite && (
            <Button size="sm" loading={publishing} onClick={() => publish(isPage ? 'published' : undefined)}>
              Publish
            </Button>
          )}
        </div>
      </header>

      {banner && (
        <div className="flex flex-wrap items-center gap-3 border-b border-[#ecdcae] bg-[#fbf4dd] px-4 py-2 text-sm text-[#5a4716]" role="status">
          <span>
            You have unpublished changes from {new Date(banner.at).toLocaleString()}
            {banner.by ? ` by ${banner.by}` : ''}.
          </span>
          {canWrite && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={discard}>
              Discard
            </button>
          )}
          <button type="button" className="ml-auto text-lg leading-none" aria-label="Dismiss notice" onClick={() => setBanner(null)}>
            ×
          </button>
        </div>
      )}
      {fieldErrors._ && (
        <p role="alert" className="border-b border-[#f3c4bf] bg-[#fff4f2] px-4 py-2 text-sm text-[#7a1c12]">
          {fieldErrors._}
        </p>
      )}

      {/* ---------- body ---------- */}
      <div className="flex min-h-0 flex-1">
        <Outline
          open={outline}
          setOpen={setOutline}
          sections={sections}
          sel={sel}
          errors={errors}
          canWrite={canWrite}
          onSelect={(i) => selectSection(i)}
          onToggle={toggle}
          onMove={move}
          onReorder={reorder}
          onAdd={() => setGallery({ at: sections.length })}
        />

        <main className="relative min-w-0 flex-1 overflow-auto" aria-label="Preview">
          <div className="mx-auto h-full transition-[max-width] duration-300" style={{ maxWidth: dev.width ? dev.width : '100%', padding: dev.width ? '16px 0' : 0 }}>
            <div className={cx('relative h-full overflow-hidden bg-white', dev.width && 'rounded-xl border border-line shadow-xl')}>
              <iframe key={frameKey} ref={frame} src="/__preview" title="Page preview" className="h-full w-full border-0" />
              {!ready && (
                <div className="absolute inset-0 grid place-items-center bg-[#f7faf5]/95 p-6 text-center dark:bg-[#1e2a23]/95">
                  {previewSlow ? (
                    <div className="max-w-sm">
                      <p className="font-semibold">The live preview isn’t available right now.</p>
                      <p className="mt-1 text-sm text-muted">You can keep editing with the list of sections on the left — your changes are saved as you go.</p>
                      <div className="mt-3 flex justify-center gap-2">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFrameKey((k) => k + 1)}>
                          Reload preview
                        </button>
                        {!outline && (
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOutline(true)}>
                            Show section list
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <LoadingBlock label="Loading the page…" />
                  )}
                </div>
              )}
            </div>
          </div>
        </main>

        {drawer && selSection && (
          <SectionDrawer
            key={selSection._k}
            index={sel}
            section={selSection}
            total={sections.length}
            errors={errors[sel] || {}}
            canWrite={canWrite}
            onClose={() => setDrawer(false)}
            onChange={(fn, coalesce) => updateSection(sel, fn, { coalesce })}
            onMove={(d) => move(sel, d)}
            onDuplicate={() => duplicate(sel)}
            onRemove={() => remove(sel)}
            onToggle={() => toggle(sel)}
          />
        )}
      </div>

      {gallery && <SectionGallery ownerType={ownerType} onClose={() => setGallery(null)} onPick={(type) => addAt(gallery.at, type)} />}
      {picking && <MediaPicker onClose={() => setPicking(null)} onSelect={pickImage} />}
      {settingsOpen && isPage && (
        <PageSettings
          owner={owner}
          fields={work.fields}
          errors={fieldErrors}
          canWrite={canWrite}
          onClose={() => setSettingsOpen(false)}
          onApply={(f) => {
            commit((w) => ({ ...w, fields: f }));
            setFieldErrors({});
            setSettingsOpen(false);
          }}
        />
      )}
      {historyOpen && <VersionHistory url={`/admin/builder/${ownerType}/${id}/versions`} canWrite={canWrite} onRestore={restore} onClose={() => setHistoryOpen(false)} />}
    </div>
  );
}

/* ================= Outline ================= */
function Outline({ open, setOpen, sections, sel, errors, canWrite, onSelect, onToggle, onMove, onReorder, onAdd }) {
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  if (!open) {
    return (
      <div className="flex flex-col items-center border-r border-line bg-white/70 py-2 dark:bg-[#16231c]">
        <IconButton label="Show the list of sections" onClick={() => setOpen(true)}>
          ☰
        </IconButton>
      </div>
    );
  }
  return (
    <aside className="flex w-[260px] shrink-0 flex-col border-r border-line bg-white/80 dark:bg-[#16231c]" aria-label="Sections on this page">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <h2 className="text-sm font-semibold">Sections on this page</h2>
        <IconButton label="Hide the list of sections" onClick={() => setOpen(false)}>
          «
        </IconButton>
      </div>
      <ol className="min-h-0 flex-1 overflow-y-auto p-2">
        {sections.length === 0 && <li className="p-3 text-sm text-muted">No sections yet.</li>}
        {sections.map((s, i) => (
          <li
            key={s._k}
            draggable={canWrite}
            onDragStart={(e) => {
              setDrag(i);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', String(i));
            }}
            onDragEnd={() => {
              setDrag(null);
              setOver(null);
            }}
            onDragOver={(e) => {
              if (drag == null) return;
              e.preventDefault();
              setOver(i);
            }}
            onDrop={(e) => {
              e.preventDefault();
              onReorder(drag, i);
              setDrag(null);
              setOver(null);
            }}
            className={cx(
              'group mb-1 flex items-center gap-1 rounded-xl border px-1.5 py-1.5 text-sm',
              sel === i ? 'border-lime-strong bg-lime/20' : 'border-transparent hover:bg-sage',
              over === i && drag !== i && 'ring-2 ring-lime-strong',
              drag === i && 'opacity-50',
              !s.enabled && 'opacity-60',
            )}
          >
            {canWrite && (
              <span className="cursor-grab px-0.5 text-muted select-none" aria-hidden="true" title="Drag to move this section">
                ⋮⋮
              </span>
            )}
            <Thumb type={s.type} className="h-7 w-10 shrink-0 rounded border border-line" />
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onSelect(i)} aria-current={sel === i ? 'true' : undefined}>
              <span className="block truncate font-medium">
                {i + 1}. {sectionTitle(s)}
                {errors[i] && (
                  <span className="ml-1 text-[#b42318]" title="Needs fixing before you can publish">
                    ●
                  </span>
                )}
              </span>
              <span className="block truncate text-[11px] text-muted">{s.data?.heading || typeLabel(s.type)}</span>
            </button>
            {canWrite && (
              <span className="hidden flex-col group-focus-within:flex group-hover:flex">
                <button type="button" className="px-1 text-[10px] leading-3 disabled:opacity-30" aria-label={`Move section ${i + 1} up`} disabled={i === 0} onClick={() => onMove(i, -1)}>
                  ▲
                </button>
                <button type="button" className="px-1 text-[10px] leading-3 disabled:opacity-30" aria-label={`Move section ${i + 1} down`} disabled={i === sections.length - 1} onClick={() => onMove(i, 1)}>
                  ▼
                </button>
              </span>
            )}
            <IconButton label={s.enabled ? `Hide section ${i + 1}` : `Show section ${i + 1}`} aria-pressed={!s.enabled} disabled={!canWrite} onClick={() => onToggle(i)} className="h-7 w-7">
              {s.enabled ? '◉' : '○'}
            </IconButton>
          </li>
        ))}
      </ol>
      {canWrite && (
        <div className="border-t border-line p-2">
          <button type="button" className="btn btn-secondary btn-sm w-full" onClick={onAdd}>
            + Add section
          </button>
        </div>
      )}
    </aside>
  );
}

/* ================= Section drawer ================= */
function SectionDrawer({ index, section, total, errors, canWrite, onClose, onChange, onMove, onDuplicate, onRemove, onToggle }) {
  const meta = SECTION_TYPES[section.type];
  const ref = useRef(null);
  useEffect(() => {
    if (Object.keys(errors).length) (ref.current?.querySelector('[aria-invalid="true"]') || ref.current?.querySelector('[role="alert"]'))?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [errors]);
  const errList = Object.entries(errors);
  return (
    <aside ref={ref} className="flex w-[420px] max-w-[92vw] shrink-0 flex-col border-l border-line bg-[#f7faf5] shadow-xl dark:bg-[#1e2a23]" aria-label="Section details">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="overline">
            Section {index + 1} of {total} · {meta?.label || section.type}
          </p>
          <h2 className="truncate text-base font-semibold">{sectionTitle(section)}</h2>
        </div>
        <IconButton label="Move section up" disabled={!canWrite || index === 0} onClick={() => onMove(-1)}>
          ↑
        </IconButton>
        <IconButton label="Move section down" disabled={!canWrite || index === total - 1} onClick={() => onMove(1)}>
          ↓
        </IconButton>
        <IconButton label="Close section details" onClick={onClose}>
          ×
        </IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {errList.length > 0 && (
          <div role="alert" className="mb-4 rounded-xl border border-[#f3c4bf] bg-[#fff4f2] p-3 text-sm text-[#7a1c12]">
            <strong>Please fix before publishing:</strong>
            <ul className="mt-1 list-disc pl-5">
              {errList.map(([k, m]) => (
                <li key={k}>
                  {k !== '_' && <strong className="mr-1">{fieldLabel(meta, k)}:</strong>}
                  {m}
                </li>
              ))}
            </ul>
          </div>
        )}
        {meta?.note && <p className="mb-4 rounded-xl bg-sage p-3 text-sm">{meta.note}</p>}
        <div className="mb-4 grid gap-3">
          <label className="label">
            <span>Name for this section (only you see it)</span>
            <input className="input" value={section.name || ''} placeholder={meta?.label} disabled={!canWrite} onChange={(e) => onChange((s) => ({ ...s, name: e.target.value }), 'name')} />
          </label>
          <Switch checked={section.enabled} onChange={onToggle} disabled={!canWrite} label="Visible to visitors" description={section.enabled ? 'Shown on the page.' : 'Hidden — kept here so you can show it again.'} />
        </div>
        {meta ? (
          <div className="[&_.md\:grid-cols-2]:grid-cols-1 [&_.md\:col-span-2]:col-span-1">
            <FormFields fields={meta.fields} value={section.data || {}} onChange={(data) => onChange((s) => ({ ...s, data }), 'form')} errors={errors} disabled={!canWrite} />
          </div>
        ) : (
          <p className="text-sm text-muted">Unknown section type “{section.type}”.</p>
        )}
      </div>
      {canWrite && (
        <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-3">
          <button type="button" className="btn btn-ghost btn-sm text-[#b42318]" onClick={onRemove}>
            Remove section
          </button>
          <div className="flex gap-2">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onDuplicate}>
              Duplicate
            </button>
            <button type="button" className="btn btn-dark btn-sm" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}

/* ================= Page settings ================= */
function PageSettings({ owner, fields, errors, canWrite, onClose, onApply }) {
  const [form, setForm] = useState(() => structuredClone({ ...fields, seo: fields.seo || {} }));
  const pages = useApi(PAGES_LIST);
  const list = useMemo(() => pages.data?.items || [], [pages.data]);
  const isHome = owner.system === 'home' || owner.path === '/';
  const locked = !!owner.system;
  const segs = (form.path || '').split('/').filter(Boolean);
  const slug = segs[segs.length - 1] || '';
  const parent = segs.length > 1 ? `/${segs.slice(0, -1).join('/')}` : '';
  const problem = locked || !pages.data ? '' : pathProblem(form.path, list, owner._id);
  const parentOptions = pageTree(list).filter(({ page }) => page.path !== '/' && page._id !== owner._id && !page.path.startsWith(`${owner.path}/`));

  const FIELDS = [
    { name: 'title', label: 'Page title', type: 'text', max: 200, full: true },
    {
      name: 'path',
      label: 'Address',
      type: 'custom',
      full: true,
      render: ({ disabled }) =>
        locked ? (
          <p className="rounded-[10px] border border-line bg-sage/60 px-3 py-2 text-sm">
            <code>{owner.path}</code>
            <span className="ml-2 text-xs text-muted">{isHome ? 'The home page always lives at /.' : 'Built-in page — its address is fixed.'}</span>
          </p>
        ) : (
          <div className="grid gap-2">
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="label">
                <span>Under</span>
                <select className="input" value={parent} disabled={disabled} onChange={(e) => setForm((f) => ({ ...f, path: joinPath(e.target.value, slug) }))}>
                  <option value="">Top level</option>
                  {parentOptions.map(({ page, depth }) => (
                    <option key={page._id} value={page.path}>
                      {'  '.repeat(depth)}
                      {page.title} ({page.path})
                    </option>
                  ))}
                  {parent && !parentOptions.some(({ page }) => page.path === parent) && <option value={parent}>{parent}</option>}
                </select>
              </label>
              <label className="label">
                <span>Last part of the address</span>
                <input
                  className="input"
                  value={slug}
                  disabled={disabled}
                  onChange={(e) => setForm((f) => ({ ...f, path: joinPath(parent, e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-{2,}/g, '-')) }))}
                />
              </label>
            </div>
            <p className="text-sm">
              Will be at <code className="rounded bg-sage px-1.5 py-0.5">{form.path}</code>
              {form.path !== owner.path && <span className="ml-2 text-xs text-muted">(currently {owner.path}; sub-pages move with it)</span>}
            </p>
            {problem && (
              <small className="text-xs text-[#b42318]" role="alert">
                {problem}
              </small>
            )}
          </div>
        ),
    },
    { name: 'navLabel', label: 'Menu label', type: 'text', max: 80, hint: 'Shorter name used in menus and breadcrumbs. Optional.' },
    { name: 'summary', label: 'Short description', type: 'textarea', rows: 2, max: 1000, hint: 'Shown on cards that link to this page.' },
    { name: 'image', label: 'Picture', type: 'image', hint: 'Shown on cards that link to this page.' },
    { type: 'heading', label: 'Google and other search engines' },
    { name: 'seo.title', label: 'Title in search results', type: 'text', recommended: 60, max: 120, full: true, hint: 'Leave empty to use the page title.' },
    { name: 'seo.description', label: 'Description in search results', type: 'textarea', rows: 3, recommended: 160, max: 320, hint: 'One or two sentences about this page.' },
    { name: 'seo.noindex', label: 'Hide this page from search engines', type: 'toggle', full: true },
  ];

  return (
    <Modal
      title="Page settings"
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {canWrite && (
            <Button onClick={() => onApply(form)} disabled={!form.title?.trim() || !!problem}>
              Apply
            </Button>
          )}
        </>
      }
    >
      <p className="mb-4 text-sm text-muted">Changes are saved with the draft and go live when you publish.</p>
      <FormFields fields={FIELDS} value={form} onChange={setForm} errors={errors} disabled={!canWrite} />
    </Modal>
  );
}

/* ================= Version history ================= */
function VersionHistory({ url, canWrite, onRestore, onClose }) {
  const list = useApi(url);
  return (
    <Modal title="Version history" onClose={onClose} size="md">
      <p className="mb-4 text-sm text-muted">A snapshot is kept every time you publish (the last 30). Restoring loads a version into the editor as a draft — nothing goes live until you publish.</p>
      {list.error ? (
        <AdminError error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingBlock />
      ) : list.data.items.length === 0 ? (
        <p className="py-6 text-center text-muted">No published versions yet.</p>
      ) : (
        <ol className="grid gap-2">
          {list.data.items.map((v, i) => (
            <li key={v._id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  {new Date(v.createdAt).toLocaleString()}
                  {i === 0 && <span className="ml-2 rounded-full bg-[#e5f4c0] px-2 py-0.5 text-[11px] text-[#263b20]">Latest</span>}
                </p>
                <p className="text-xs text-muted">
                  {v.note || 'Published'} · {v.sections} section{v.sections === 1 ? '' : 's'}
                  {v.by ? ` · ${v.by}` : ''} · {timeAgo(v.createdAt)}
                </p>
              </div>
              {canWrite && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onRestore(v)}>
                  Restore
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}
