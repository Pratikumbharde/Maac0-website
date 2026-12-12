import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { api, qs } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Button, EmptyState, LoadingBlock, cx } from '@/components/ui';
import { FormFields } from './fields';
import { IconButton, Modal, Switch } from './ui';
import { AdminError, useAuthAware } from './guards';
import { useAuth, useConfirm, useToast } from './providers';
import { SECTION_TYPES, cleanData } from './sectionFields';
import { useUnsavedWarning } from './ResourceManager';

/**
 * Configurable section builder used by products, pages and solutions.
 * Props: ownerType ('Product' | 'Page' | 'Solution'), owner (id), previewUrl (optional)
 */
export default function SectionBuilder({ ownerType, owner, previewUrl }) {
  const { can } = useAuth();
  const canWrite = can('sections:write');
  const toast = useToast();
  const confirm = useConfirm();
  const onAuthErr = useAuthAware();
  const list = useApi(owner ? `/admin/sections${qs({ ownerType, owner })}` : null);
  const types = useApi('/admin/sections/types');
  const [sections, setSections] = useState([]);
  const [expanded, setExpanded] = useState({});
  const [dirtyIds, setDirtyIds] = useState({});
  const [adding, setAdding] = useState(false);
  const [dragId, setDragId] = useState(null);
  const [overId, setOverId] = useState(null);

  useEffect(() => {
    if (list.data) setSections(list.data.items || []);
  }, [list.data]);

  useUnsavedWarning(Object.values(dirtyIds).some(Boolean));

  const typeMeta = useMemo(() => {
    const server = Object.fromEntries((types.data?.types || []).map((t) => [t.type, t]));
    return Object.fromEntries(Object.entries(SECTION_TYPES).filter(([, v]) => !v.productOnly || ownerType === 'Product').map(([k, v]) => [k, { ...v, label: server[k]?.label || v.label, description: server[k]?.description || v.description }]));
  }, [types.data, ownerType]);

  const persistOrder = async (next, prev) => {
    setSections(next);
    try {
      await api.post('/admin/sections/reorder', { ids: next.map((s) => s._id) });
    } catch (e) {
      onAuthErr(e);
      setSections(prev);
      toast.error(e);
    }
  };

  const move = (idx, d) => {
    const next = [...sections];
    [next[idx], next[idx + d]] = [next[idx + d], next[idx]];
    persistOrder(next, sections);
  };

  const onDrop = (targetId) => {
    if (!dragId || dragId === targetId) return;
    const prev = sections;
    const next = [...sections];
    const from = next.findIndex((s) => s._id === dragId);
    const [item] = next.splice(from, 1);
    const to = next.findIndex((s) => s._id === targetId);
    next.splice(to, 0, item);
    setDragId(null);
    setOverId(null);
    persistOrder(next, prev);
  };

  const add = async (type) => {
    try {
      const meta = SECTION_TYPES[type];
      const created = await api.post('/admin/sections', {
        ownerType,
        owner,
        type,
        name: meta.label,
        enabled: true,
        order: sections.length,
        data: structuredClone(meta.defaults || {}),
      });
      setSections((s) => [...s, created]);
      setExpanded((x) => ({ ...x, [created._id]: true }));
      setAdding(false);
      toast.success(`${meta.label} section added`);
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    }
  };

  const update = (id, patch) => setSections((s) => s.map((x) => (x._id === id ? { ...x, ...patch } : x)));

  const toggle = async (sec) => {
    update(sec._id, { enabled: !sec.enabled });
    try {
      await api.put(`/admin/sections/${sec._id}`, { enabled: !sec.enabled });
      toast.success(sec.enabled ? 'Section hidden' : 'Section enabled');
    } catch (e) {
      onAuthErr(e);
      update(sec._id, { enabled: sec.enabled });
      toast.error(e);
    }
  };

  const duplicate = async (sec) => {
    try {
      const copy = await api.post(`/admin/sections/${sec._id}/duplicate`);
      const idx = sections.findIndex((s) => s._id === sec._id);
      const next = [...sections];
      next.splice(idx + 1, 0, copy);
      setSections(next);
      toast.success('Section duplicated');
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    }
  };

  const remove = async (sec) => {
    const ok = await confirm({ title: 'Delete section?', message: `“${sec.name || typeMeta[sec.type]?.label}” will be removed from this page.`, confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    try {
      await api.del(`/admin/sections/${sec._id}`);
      setSections((s) => s.filter((x) => x._id !== sec._id));
      setDirtyIds((d) => ({ ...d, [sec._id]: false }));
      toast.success('Section deleted');
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    }
  };

  if (!owner) return <EmptyState title="Save first">Save this item before adding sections.</EmptyState>;
  if (list.error) return <AdminError error={list.error} onRetry={list.reload} />;
  if (!list.data) return <LoadingBlock />;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">
          Sections render top to bottom on the public page. Drag cards (or use ↑ ↓) to reorder, toggle to hide a section without deleting it. Each section saves on its own.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link to={`/admin/builder/${ownerType}/${owner}`} className="btn btn-primary">
            Open visual editor
          </Link>
          {previewUrl && (
            <a href={previewUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
              Preview page ↗
            </a>
          )}
          {canWrite && (
            <Button onClick={() => setAdding(true)} variant="dark">
              + Add section
            </Button>
          )}
        </div>
      </div>

      {sections.length === 0 ? (
        <EmptyState title="No sections yet" action={canWrite && <Button size="sm" onClick={() => setAdding(true)}>Add the first section</Button>}>
          Build the page from reusable blocks: hero, features, screenshots, video, demo, FAQs and more.
        </EmptyState>
      ) : (
        <ol className="grid gap-3">
          {sections.map((sec, idx) => (
            <li
              key={sec._id}
              draggable={canWrite && !expanded[sec._id]}
              onDragStart={(e) => {
                setDragId(sec._id);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', sec._id);
              }}
              onDragEnd={() => {
                setDragId(null);
                setOverId(null);
              }}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                setOverId(sec._id);
              }}
              onDrop={(e) => {
                e.preventDefault();
                onDrop(sec._id);
              }}
              className={cx('card overflow-hidden p-0 transition-shadow', overId === sec._id && dragId !== sec._id && 'ring-2 ring-lime-strong', dragId === sec._id && 'opacity-50', !sec.enabled && 'opacity-70')}
            >
              <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:flex-nowrap">
                {canWrite && (
                  <span className="cursor-grab px-1 text-muted select-none" aria-hidden="true" title="Drag to reorder">
                    ⋮⋮
                  </span>
                )}
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-mint-soft text-on-mint" aria-hidden="true">
                  {typeMeta[sec.type]?.icon || '◇'}
                </span>
                <button type="button" className="min-w-0 flex-1 text-left" aria-expanded={!!expanded[sec._id]} onClick={() => setExpanded((x) => ({ ...x, [sec._id]: !x[sec._id] }))}>
                  <span className="block truncate font-semibold">
                    {idx + 1}. {sec.name || typeMeta[sec.type]?.label}
                    {dirtyIds[sec._id] && <span className="ml-2 text-xs font-semibold text-[#b25e09]">● unsaved</span>}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {typeMeta[sec.type]?.label || sec.type}
                    {sec.data?.heading ? ` · ${sec.data.heading}` : ''}
                    {!sec.enabled && ' · hidden'}
                  </span>
                </button>
                <div className="flex items-center gap-0.5">
                  <Switch checked={sec.enabled} onChange={() => toggle(sec)} label={sec.enabled ? "Visible" : "Hidden"} disabled={!canWrite} />
                  <IconButton label="Move up" disabled={!canWrite || idx === 0} onClick={() => move(idx, -1)}>↑</IconButton>
                  <IconButton label="Move down" disabled={!canWrite || idx === sections.length - 1} onClick={() => move(idx, 1)}>↓</IconButton>
                  {canWrite && (
                    <>
                      <IconButton label="Duplicate section" onClick={() => duplicate(sec)}>⧉</IconButton>
                      <IconButton label="Delete section" className="text-[#b42318]" onClick={() => remove(sec)}>🗑</IconButton>
                    </>
                  )}
                  <IconButton label={expanded[sec._id] ? 'Collapse' : 'Expand'} onClick={() => setExpanded((x) => ({ ...x, [sec._id]: !x[sec._id] }))}>
                    {expanded[sec._id] ? '▴' : '▾'}
                  </IconButton>
                </div>
              </div>
              {expanded[sec._id] && (
                <SectionEditor
                  section={sec}
                  meta={typeMeta[sec.type]}
                  canWrite={canWrite}
                  onDirty={(d) => setDirtyIds((x) => ({ ...x, [sec._id]: d }))}
                  onSaved={(doc) => update(sec._id, doc)}
                />
              )}
            </li>
          ))}
        </ol>
      )}

      {adding && (
        <Modal title="Add a section" onClose={() => setAdding(false)} size="lg">
          <ul className="grid gap-2 sm:grid-cols-2">
            {Object.entries(typeMeta).map(([type, m]) => (
              <li key={type}>
                <button type="button" onClick={() => add(type)} className="flex w-full items-start gap-3 rounded-2xl border border-line bg-surface p-3 text-left hover:border-lime-strong hover:bg-lime/10">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-mint-soft text-on-mint" aria-hidden="true">
                    {m.icon}
                  </span>
                  <span>
                    <span className="block font-semibold">{m.label}</span>
                    <span className="block text-xs text-muted">{m.description}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  );
}

function SectionEditor({ section, meta, canWrite, onDirty, onSaved }) {
  const toast = useToast();
  const onAuthErr = useAuthAware();
  const initial = useMemo(() => ({ name: section.name || '', data: section.data || {} }), [section.name, section.data]);
  const [form, setForm] = useState(initial);
  useEffect(() => setForm(initial), [initial]); // reset after a save returns the normalized document
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  useEffect(() => {
    onDirty(dirty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty]);

  const save = async () => {
    setSaving(true);
    setErrors({});
    try {
      const doc = await api.put(`/admin/sections/${section._id}`, { name: form.name, data: cleanData(form.data) });
      onSaved(doc);
      toast.success('Section saved');
    } catch (e) {
      onAuthErr(e);
      setErrors(e.fieldErrors || {});
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (!meta) return <p className="border-t border-line p-4 text-sm text-muted">Unknown section type “{section.type}”.</p>;
  return (
    <div className="border-t border-line bg-white/40 p-4 sm:p-5 dark:bg-transparent">
      {meta.note && <p className="mb-4 rounded-xl bg-sage p-3 text-sm">{meta.note}</p>}
      <div className="mb-4 max-w-md">
        <label className="label">
          <span>Internal name (shown in the builder only)</span>
          <input className="input" value={form.name} disabled={!canWrite} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </label>
      </div>
      <FormFields fields={meta.fields} value={form.data} onChange={(data) => setForm({ ...form, data })} errors={errors} prefix="data." disabled={!canWrite} />
      {Object.keys(errors).length > 0 && (
        <ul className="mt-3 list-disc pl-5 text-xs text-[#b42318]" role="alert">
          {Object.entries(errors).map(([k, m]) => (
            <li key={k}>
              {k}: {m}
            </li>
          ))}
        </ul>
      )}
      {canWrite && (
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" disabled={!dirty || saving} onClick={() => setForm(initial)}>
            Discard changes
          </Button>
          <Button loading={saving} disabled={!dirty} onClick={save}>
            Save section
          </Button>
        </div>
      )}
    </div>
  );
}
