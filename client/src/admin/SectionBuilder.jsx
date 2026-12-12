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
      toast.success(sec.enabled ? 'Section hidden from visitors' : 'Section shown to visitors');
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
    const ok = await confirm({ title: 'Delete section?', message: `“${sec.name || typeMeta[sec.type]?.label}” will be removed from this page. This cannot be undone.`, confirmLabel: 'Delete', danger: true });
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

  if (!owner) return <EmptyState title="Save first">Save this first. Then you can add sections to its page.</EmptyState>;
  if (list.error) return <AdminError error={list.error} onRetry={list.reload} />;
  if (!list.data) return <LoadingBlock />;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">
          Sections appear on the page in this order, from top to bottom. Drag ⠿ (or use ↑ ↓) to move a section. Switch a section off to hide it without deleting it. Each section has its own Save button.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link to={`/admin/builder/${ownerType}/${owner}`} className="btn btn-primary">
            Open page editor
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
          Build the page from ready-made sections: top banner, feature cards, pictures, video, questions & answers and more.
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
                  <span className="cursor-grab px-1 text-base text-muted select-none" aria-hidden="true" title="Drag to move (or use the arrow buttons)">
                    ⠿
                  </span>
                )}
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-mint-soft text-on-mint" aria-hidden="true">
                  {typeMeta[sec.type]?.icon || '◇'}
                </span>
                <button type="button" className="min-w-0 flex-1 text-left" aria-expanded={!!expanded[sec._id]} onClick={() => setExpanded((x) => ({ ...x, [sec._id]: !x[sec._id] }))}>
                  <span className="block truncate font-semibold">
                    {idx + 1}. {sec.name || typeMeta[sec.type]?.label}
                    {dirtyIds[sec._id] && <span className="ml-2 text-xs font-semibold text-[#b25e09]">● not saved yet</span>}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {typeMeta[sec.type]?.label || sec.type}
                    {sec.data?.heading ? ` · ${sec.data.heading}` : ''}
                    {!sec.enabled && ' · hidden from visitors'}
                  </span>
                </button>
                <div className="flex items-center gap-0.5">
                  <Switch checked={sec.enabled} onChange={() => toggle(sec)} label={sec.enabled ? 'Shown' : 'Hidden'} disabled={!canWrite} />
                  <IconButton label="Move up" disabled={!canWrite || idx === 0} onClick={() => move(idx, -1)}>↑</IconButton>
                  <IconButton label="Move down" disabled={!canWrite || idx === sections.length - 1} onClick={() => move(idx, 1)}>↓</IconButton>
                  {canWrite && (
                    <>
                      <IconButton label="Duplicate section" onClick={() => duplicate(sec)}>⧉</IconButton>
                      <IconButton label="Delete section" className="text-[#b42318]" onClick={() => remove(sec)}>🗑</IconButton>
                    </>
                  )}
                  <IconButton label={expanded[sec._id] ? 'Close settings' : 'Edit this section'} onClick={() => setExpanded((x) => ({ ...x, [sec._id]: !x[sec._id] }))}>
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

/** Turn an error key such as "data.items.0.title" into "Questions › 1 › Title" using the form labels. */
function friendlyPath(fields, key) {
  if (key === 'name') return 'Section name';
  const parts = key.replace(/^data\./, '').split('.');
  const out = [];
  let list = fields;
  for (let i = 0; i < parts.length; i++) {
    if (/^\d+$/.test(parts[i])) {
      out.push(String(Number(parts[i]) + 1));
      continue;
    }
    let found = null;
    // Field names can contain dots (e.g. style.tone), so try the longest match first.
    for (let j = parts.length; j > i && !found; j--) {
      const f = (list || []).find((x) => x.name === parts.slice(i, j).join('.'));
      if (f) {
        found = f;
        i = j - 1;
      }
    }
    if (!found) {
      out.push(parts.slice(i).join(' '));
      break;
    }
    if (found.label) out.push(found.label);
    list = found.itemFields;
  }
  return out.join(' › ') || 'Section';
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

  if (!meta) return <p className="border-t border-line p-4 text-sm text-muted">This kind of section (“{section.type}”) is no longer available. You can delete it.</p>;
  return (
    <div className="border-t border-line bg-white/40 p-4 sm:p-5 dark:bg-transparent">
      {meta.note && <p className="mb-4 rounded-xl bg-sage p-3 text-sm">{meta.note}</p>}
      <div className="mb-4 max-w-md">
        <label className="label">
          <span>Section name (only your team sees this)</span>
          <input className="input" value={form.name} disabled={!canWrite} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </label>
      </div>
      <FormFields fields={meta.fields} value={form.data} onChange={(data) => setForm({ ...form, data })} errors={errors} prefix="data." disabled={!canWrite} />
      {Object.keys(errors).length > 0 && (
        <div className="mt-3 text-xs text-[#b42318]" role="alert">
          <p className="font-semibold">Please check these fields:</p>
          <ul className="list-disc pl-5">
            {Object.entries(errors).map(([k, m]) => (
              <li key={k}>
                {friendlyPath(meta.fields, k)}: {m}
              </li>
            ))}
          </ul>
        </div>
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
