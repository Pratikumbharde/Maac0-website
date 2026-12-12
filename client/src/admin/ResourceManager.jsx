import { useEffect, useMemo, useState } from 'react';
import { Link, Route, Routes, useNavigate, useParams } from 'react-router';
import { api, qs } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import { Button, EmptyState, Img, LoadingBlock, cx } from '@/components/ui';
import Seo from '@/components/Seo';
import { FormFields } from './fields';
import { PageHeader, Pagination, StatusBadge, TableCard, Tabs } from './ui';
import { AdminError, Guard, useAuthAware } from './guards';
import { useAuth, useConfirm, useOptions, useToast } from './providers';
import { idOf, idsOf, labelOf, stripMeta, timeAgo } from './lib';

/* ---------- helpers ---------- */
const allFields = (cfg) => (cfg.tabs ? cfg.tabs.flatMap((t) => t.fields || []) : cfg.fields || []);

/** Build a schema-safe payload from the form state using the config's field list. */
export function buildPayload(cfg, form) {
  const fields = allFields(cfg).filter((f) => f.name && f.type !== 'heading' && !f.readOnly);
  const out = {};
  for (const f of fields) {
    const top = f.name.split('.')[0];
    if (out[top] !== undefined) continue;
    let v = form[top];
    const def = fields.find((x) => x.name === top) || f;
    if (def.type === 'ref') v = idOf(v) || null;
    else if (def.type === 'refs') v = idsOf(v);
    else if (def.type === 'number') {
      if (v === '' || v == null || Number.isNaN(v)) continue;
    } else if (top === 'slug' && !v) continue;
    if (v === undefined) continue;
    out[top] = v;
  }
  return cfg.toPayload ? cfg.toPayload(out, form) : out;
}

/** Normalize a fetched document for editing (populated refs → ids). */
function toForm(cfg, doc) {
  const form = { ...doc };
  for (const f of allFields(cfg)) {
    if (!f.name || f.name.includes('.')) continue;
    if (f.type === 'ref') form[f.name] = idOf(doc[f.name]);
    if (f.type === 'refs') form[f.name] = idsOf(doc[f.name]);
  }
  return cfg.fromDoc ? cfg.fromDoc(form) : form;
}

/** The on-screen label of the field an error belongs to (never the internal field name). */
const fieldLabel = (cfg, path) => (path ? allFields(cfg).find((f) => f.name === path || f.name === path.split('.')[0])?.label : '') || '';

const titleOf = (cfg, item) => item?.[cfg.titleField || 'name'] || labelOf(item) || 'Untitled';

export function useUnsavedWarning(dirty) {
  useEffect(() => {
    if (!dirty) return;
    const h = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
}

/* ---------- Routing wrapper ---------- */
export default function ResourceManager({ config }) {
  return (
    <Guard perm={`${config.perm}:read`}>
      <Routes>
        <Route index element={<ResourceList cfg={config} />} />
        <Route path="new" element={<ResourceEditor cfg={config} />} />
        <Route path=":id" element={<ResourceEditor cfg={config} />} />
      </Routes>
    </Guard>
  );
}

/* ---------- Duplicate / delete ---------- */
function useRowActions(cfg, reload) {
  const toast = useToast();
  const confirm = useConfirm();
  const options = useOptions();
  const navigate = useNavigate();
  const onAuthErr = useAuthAware();

  const duplicate = async (item) => {
    try {
      let created;
      if (cfg.duplicate === 'server') created = await api.post(`${cfg.endpoint}/${item._id}/duplicate`);
      else {
        const full = await api.get(`${cfg.endpoint}/${item._id}`);
        const form = toForm(cfg, stripMeta(full));
        const tf = cfg.titleField || 'name';
        form[tf] = `${form[tf]} (copy)`;
        delete form.slug;
        if ('status' in form) form.status = 'draft';
        if ('approved' in form) form.approved = false;
        created = await api.post(cfg.endpoint, buildPayload(cfg, form));
      }
      toast.success('Copy made. It is hidden from the website until you make it live.');
      options.refresh();
      navigate(`/admin/${cfg.key}/${created._id}`);
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    }
  };

  const remove = async (item, after) => {
    const ok = await confirm({
      title: `Delete ${cfg.singular.toLowerCase()}?`,
      message: `“${titleOf(cfg, item)}” will be deleted for good. You can’t undo this.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.del(`${cfg.endpoint}/${item._id}`);
      toast.success(`${cfg.singular} deleted`);
      options.refresh();
      reload?.();
      after?.();
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    }
  };
  return { duplicate, remove };
}

/* ---------- List ---------- */
function ResourceList({ cfg }) {
  const { can } = useAuth();
  const canWrite = can(`${cfg.perm}:write`);
  const options = useOptions();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState(cfg.defaultSort || '');
  const [filters, setFilters] = useState({});
  const dq = useDebounced(q);
  const list = useApi(`${cfg.endpoint}${qs({ q: dq, page, limit: 20, sort, ...filters })}`);
  const { duplicate, remove } = useRowActions(cfg, list.reload);

  const setFilter = (k, v) => {
    setFilters((f) => ({ ...f, [k]: v }));
    setPage(1);
  };

  return (
    <>
      <Seo title={cfg.title} noindex />
      <PageHeader
        title={cfg.title}
        description={cfg.description}
        actions={
          canWrite && (
            <>
              {cfg.listActions?.({ reload: list.reload, canWrite })}
              <Link to="new" className="btn btn-primary">
                + Add {cfg.singular.toLowerCase()}
              </Link>
            </>
          )
        }
      />
      {cfg.help && <div className="mb-4 rounded-2xl border border-white bg-white/50 p-3 text-sm text-muted dark:border-line dark:bg-surface">{cfg.help}</div>}
      <div className="mb-4 flex flex-wrap gap-2">
        <input className="input max-w-xs" type="search" placeholder={`Search ${cfg.title.toLowerCase()}…`} aria-label={`Search ${cfg.title}`} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        {(cfg.filters || []).map((f) => {
          const opts = f.source ? (options.data?.[f.source] || []).map((o) => ({ value: o._id, label: labelOf(o) })) : f.options;
          return (
            <select key={f.name} className="input w-auto max-w-[220px]" aria-label={f.label} value={filters[f.name] || ''} onChange={(e) => setFilter(f.name, e.target.value)}>
              <option value="">{f.label}: show all</option>
              {opts.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          );
        })}
        {cfg.sortOptions && (
          <select className="input w-auto" aria-label="Order" value={sort} onChange={(e) => setSort(e.target.value)}>
            {cfg.sortOptions.map((o) => (
              <option key={o.value} value={o.value}>
                Order: {o.label}
              </option>
            ))}
          </select>
        )}
      </div>

      {list.error ? (
        <AdminError error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingBlock />
      ) : list.data.items.length === 0 ? (
        <EmptyState
          title={q || Object.values(filters).some(Boolean) ? 'Nothing matches your search' : `No ${cfg.title.toLowerCase()} yet`}
          action={
            canWrite &&
            !q && (
              <Link to="new" className="btn btn-primary btn-sm mt-2">
                Add the first one
              </Link>
            )
          }
        >
          {q || Object.values(filters).some(Boolean) ? 'Try different words, or choose “show all” in the drop-downs.' : cfg.emptyText}
        </EmptyState>
      ) : (
        <div className={cx(list.loading && 'opacity-60 transition-opacity')}>
          <TableCard>
            <thead>
              <tr>
                {cfg.columns.map((c) => (
                  <th key={c.key} scope="col">
                    {c.label}
                  </th>
                ))}
                <th scope="col" className="text-right">
                  Options
                </th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((item) => (
                <tr key={item._id} className="hover:bg-sage/40">
                  {cfg.columns.map((c, ci) => (
                    <td key={c.key} className={ci === 0 ? 'font-medium' : ''}>
                      {ci === 0 ? (
                        <Link to={item._id} className="hover:underline">
                          {c.render ? c.render(item, { options: options.data }) : item[c.key] || '—'}
                        </Link>
                      ) : c.render ? (
                        c.render(item, { options: options.data })
                      ) : (
                        item[c.key] ?? '—'
                      )}
                    </td>
                  ))}
                  <td className="text-right whitespace-nowrap">
                    <div className="flex justify-end gap-1">
                      {cfg.rowActions?.(item, { reload: list.reload, canWrite })}
                      <Link to={item._id} className="btn btn-secondary btn-sm">
                        {canWrite ? 'Edit' : 'View'}
                      </Link>
                      {canWrite && cfg.duplicate !== false && (
                        <button className="btn btn-ghost btn-sm" onClick={() => duplicate(item)}>
                          Make a copy
                        </button>
                      )}
                      {canWrite && (
                        <button className="btn btn-ghost btn-sm text-[#b42318]" onClick={() => remove(item)}>
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableCard>
          <Pagination page={list.data.page} pages={list.data.pages} total={list.data.total} onChange={setPage} />
        </div>
      )}
    </>
  );
}

/* ---------- Editor ---------- */
function ResourceEditor({ cfg }) {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const toast = useToast();
  const options = useOptions();
  const onAuthErr = useAuthAware();
  const { can } = useAuth();
  const canWrite = can(`${cfg.perm}:write`);
  const { remove } = useRowActions(cfg);

  const tabs = cfg.tabs || [{ key: 'details', label: 'Details', fields: cfg.fields }];
  const [tab, setTab] = useState(tabs[0].key);
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(null);
  const [loadErr, setLoadErr] = useState(null);
  const [errors, setErrors] = useState({});
  const [errorList, setErrorList] = useState([]);
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoadErr(null);
    if (isNew) {
      const init = typeof cfg.defaults === 'function' ? cfg.defaults() : { ...(cfg.defaults || {}) };
      setForm(init);
      setSaved(init);
      return;
    }
    setForm(null);
    api
      .get(`${cfg.endpoint}/${id}`)
      .then((doc) => {
        if (!alive) return;
        const f = toForm(cfg, doc);
        setForm(f);
        setSaved(f);
      })
      .catch((e) => alive && setLoadErr(e));
    return () => {
      alive = false;
    };
  }, [id, isNew, cfg, reloadKey]);

  const dirty = useMemo(() => form && saved && JSON.stringify(buildPayload(cfg, form)) !== JSON.stringify(buildPayload(cfg, saved)), [form, saved, cfg]);
  useUnsavedWarning(dirty);

  const save = async (override) => {
    const next = override ? { ...form, ...override } : form;
    setSaving(true);
    setErrors({});
    setErrorList([]);
    try {
      const payload = buildPayload(cfg, next);
      const doc = isNew ? await api.post(cfg.endpoint, payload) : await api.put(`${cfg.endpoint}/${id}`, payload);
      const f = toForm(cfg, doc);
      setForm(f);
      setSaved(f);
      options.refresh();
      toast.success(isNew ? `${cfg.singular} added` : 'Your changes are saved');
      if (isNew) navigate(`/admin/${cfg.key}/${doc._id}`, { replace: true });
    } catch (e) {
      onAuthErr(e);
      setErrors(e.fieldErrors || {});
      setErrorList(e.errors?.length ? e.errors : [{ path: '', message: e.message }]);
      toast.error(e.message || 'Your changes could not be saved. Please try again.');
      // jump to the first tab that contains an error
      const firstPath = e.errors?.[0]?.path?.split('.')[0];
      const t = firstPath && tabs.find((tb) => (tb.fields || []).some((f) => f.name?.split('.')[0] === firstPath));
      if (t) setTab(t.key);
    } finally {
      setSaving(false);
    }
  };

  const goBack = async () => {
    if (dirty && !window.confirm('You have changes that are not saved yet. Leave this page and lose them?')) return;
    navigate(`/admin/${cfg.key}`);
  };

  if (loadErr) return <AdminError error={loadErr} onRetry={() => setReloadKey((k) => k + 1)} />;
  if (!form) return <LoadingBlock />;

  const name = titleOf(cfg, saved);
  const hasStatus = allFields(cfg).some((f) => f.name === 'status');
  const publicPath = !isNew && cfg.publicPath?.(saved || form);
  const activeTab = tabs.find((t) => t.key === tab) || tabs[0];

  return (
    <>
      <Seo title={isNew ? `Add ${cfg.singular.toLowerCase()}` : name} noindex />
      <button type="button" onClick={goBack} className="mb-3 text-sm text-muted hover:text-ink">
        ← Back to all {cfg.title.toLowerCase()}
      </button>
      <PageHeader
        overline={cfg.singular}
        title={isNew ? `Add ${cfg.singular.toLowerCase()}` : name}
        description={
          !isNew && (
            <span className="flex flex-wrap items-center gap-2">
              {saved?.status && <StatusBadge status={saved.status} />}
              {saved?.updatedAt && <span className="text-xs">Last changed {timeAgo(saved.updatedAt)}</span>}
              {dirty && <span className="text-xs font-semibold text-[#b25e09]">● Changes not saved yet</span>}
            </span>
          )
        }
        actions={
          <>
            {cfg.headerActions?.({ item: saved, isNew, canWrite, dirty, reload: () => setReloadKey((k) => k + 1) })}
            {publicPath && (
              <a className="btn btn-secondary" href={publicPath} target="_blank" rel="noopener noreferrer">
                {saved?.status === 'published' ? 'See it on the website ↗' : 'Preview ↗'}
              </a>
            )}
            {canWrite && hasStatus && !isNew && saved?.status !== 'published' && (
              <Button variant="dark" loading={saving} onClick={() => save({ status: 'published' })}>
                Save and put live
              </Button>
            )}
            {canWrite && hasStatus && !isNew && saved?.status === 'published' && (
              <Button variant="secondary" loading={saving} onClick={() => save({ status: 'draft' })}>
                Hide from website
              </Button>
            )}
            {canWrite && (
              <Button loading={saving} onClick={() => save()} disabled={!dirty && !isNew}>
                {isNew ? `Add ${cfg.singular.toLowerCase()}` : 'Save changes'}
              </Button>
            )}
          </>
        }
      />
      {cfg.editorNotice?.({ item: saved, isNew })}
      {!canWrite && <p className="mb-4 rounded-xl bg-sage p-3 text-sm">You can look at {cfg.title.toLowerCase()} but not change them.</p>}
      {errorList.length > 0 && (
        <div role="alert" className="mb-4 rounded-2xl border border-[#f3c4bf] bg-[#fff4f2] p-4 text-sm text-[#7a1c12]">
          <strong>Please check these before saving:</strong>
          <ul className="mt-1 list-disc pl-5">
            {errorList.map((e, i) => (
              <li key={i}>
                {fieldLabel(cfg, e.path) && <b className="mr-1">{fieldLabel(cfg, e.path)}:</b>}
                {e.message}
              </li>
            ))}
          </ul>
        </div>
      )}
      {tabs.length > 1 && (
        <Tabs
          tabs={tabs.map((t) => ({ key: t.key, label: t.label, disabled: t.requiresSaved && isNew, disabledReason: 'Save first, then you can open this tab' }))}
          active={activeTab.key}
          onChange={setTab}
        />
      )}
      {activeTab.render ? (
        activeTab.render({ item: saved, form, setForm, id })
      ) : (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canWrite) save();
        }}
      >
        <div className="card p-5 sm:p-6">
          {activeTab.intro && <p className="mb-4 text-sm text-muted">{activeTab.intro}</p>}
          <FormFields fields={activeTab.fields} value={form} onChange={setForm} errors={errors} disabled={!canWrite} />
        </div>
        {canWrite && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            {!isNew ? (
              <button type="button" className="btn btn-ghost text-[#b42318]" onClick={() => remove(saved, () => navigate(`/admin/${cfg.key}`))}>
                Delete {cfg.singular.toLowerCase()}
              </button>
            ) : (
              <span />
            )}
            <Button type="submit" loading={saving} disabled={!dirty && !isNew}>
              {isNew ? `Add ${cfg.singular.toLowerCase()}` : 'Save changes'}
            </Button>
          </div>
        )}
      </form>
      )}
    </>
  );
}

/* ---------- Shared column renderers ---------- */
export const cols = {
  titleWithImage: (key = 'name', imgKey = 'logo') => ({
    key,
    label: 'Name',
    render: (it) => (
      <span className="flex items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-mint-soft text-on-mint">
          {it[imgKey] ? <Img src={it[imgKey]} alt="" className="h-full w-full object-contain" /> : (it[key] || '?')[0]}
        </span>
        <span className="min-w-0">
          <span className="block truncate">{it[key]}</span>
          {it.slug && <span className="block truncate text-xs font-normal text-muted">/{it.slug}</span>}
        </span>
      </span>
    ),
  }),
  title: (key = 'name', label = 'Name') => ({
    key,
    label,
    render: (it) => (
      <span>
        <span className="block">{it[key] || 'Untitled'}</span>
        {it.slug && <span className="block text-xs font-normal text-muted">/{it.slug}</span>}
      </span>
    ),
  }),
  status: { key: 'status', label: 'Status', render: (it) => <StatusBadge status={it.status} /> },
  updated: { key: 'updatedAt', label: 'Last changed', render: (it) => <span className="text-muted">{timeAgo(it.updatedAt)}</span> },
  ref: (key, label, source) => ({
    key,
    label,
    render: (it, { options }) => {
      const v = it[key];
      if (v && typeof v === 'object') return labelOf(v);
      const found = options?.[source]?.find((o) => o._id === v);
      return found ? labelOf(found) : <span className="text-muted">—</span>;
    },
  }),
  bool: (key, label, yes = 'Yes', no = '—') => ({ key, label, render: (it) => (it[key] ? <span className="font-semibold text-moss">{yes}</span> : <span className="text-muted">{no}</span>) }),
};
