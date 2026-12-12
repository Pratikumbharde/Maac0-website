import { useMemo, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Button, EmptyState, LoadingBlock, cx } from '@/components/ui';
import Seo from '@/components/Seo';
import { Modal, PageHeader, StatusBadge } from '../ui';
import { AdminError, Guard, useAuthAware } from '../guards';
import { useAuth, useConfirm, useToast } from '../providers';
import { slugify, timeAgo } from '../lib';
import { PAGE_TEMPLATES } from './templates';
import { StackThumb } from './thumbs';

export const PAGES_LIST = '/admin/pages?limit=500&sort=path';
const RESERVED = /^\/(admin|api|uploads|assets|images|__preview)(\/|$)/;

/** Pages in tree order: [{ page, depth }]. */
export function pageTree(pages = []) {
  const byPath = new Map(pages.map((p) => [p.path, p]));
  const kids = new Map();
  const roots = [];
  for (const p of pages) {
    if (p.path !== '/' && p.parent && byPath.has(p.parent)) {
      if (!kids.has(p.parent)) kids.set(p.parent, []);
      kids.get(p.parent).push(p);
    } else roots.push(p);
  }
  const sort = (a) => a.sort((x, y) => (x.path === '/' ? -1 : y.path === '/' ? 1 : x.path.localeCompare(y.path)));
  const out = [];
  const walk = (p, depth) => {
    out.push({ page: p, depth });
    sort(kids.get(p.path) || []).forEach((k) => walk(k, depth + 1));
  };
  sort(roots).forEach((p) => walk(p, 0));
  return out;
}

/** Validate a page address; returns an error message or ''. */
export function pathProblem(path, pages, selfId) {
  if (!path || path === '/') return 'Choose an address for the page.';
  if (!/^(\/[a-z0-9]+(?:-[a-z0-9]+)*)+$/.test(path)) return 'Use only small letters, numbers and dashes (-). No spaces.';
  if (RESERVED.test(path)) return 'This address is used by the admin itself. Please choose another.';
  if (path.length > 200) return 'The address is too long.';
  const clash = pages.find((p) => p.path === path && p._id !== selfId);
  if (clash) return `The address ${path} is already used by “${clash.title}”.`;
  return '';
}

export const joinPath = (parent, slug) => `${parent && parent !== '/' ? parent : ''}/${slug || ''}`;

export default function PagesAdmin() {
  return (
    <Guard perm="pages:read">
      <Routes>
        <Route index element={<PagesList />} />
        <Route path=":id" element={<EditRedirect />} />
      </Routes>
    </Guard>
  );
}

function EditRedirect() {
  const { id } = useParams();
  return <Navigate to={id === 'new' ? '/admin/pages?new=1' : `/admin/builder/Page/${id}`} replace />;
}

function PagesList() {
  const { can } = useAuth();
  const canWrite = can('pages:write');
  const toast = useToast();
  const confirm = useConfirm();
  const onAuthErr = useAuthAware();
  const navigate = useNavigate();
  const list = useApi(PAGES_LIST);
  const [q, setQ] = useState('');
  const [wizard, setWizard] = useState(() => new URLSearchParams(window.location.search).get('new') === '1');
  const [busy, setBusy] = useState(null);

  const pages = useMemo(() => list.data?.items || [], [list.data]);
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return pageTree(pages);
    return pages.filter((p) => `${p.title} ${p.path} ${p.navLabel || ''}`.toLowerCase().includes(needle)).map((page) => ({ page, depth: 0 }));
  }, [pages, q]);

  const duplicate = async (p) => {
    setBusy(p._id);
    try {
      const copy = await api.post(`/admin/builder/pages/${p._id}/duplicate`);
      toast.success(`Copy made at ${copy.path}. It is hidden (draft) until you make it live.`);
      list.reload();
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    } finally {
      setBusy(null);
    }
  };

  const remove = async (p) => {
    const ok = await confirm({ title: 'Delete this page?', message: `“${p.title}” (${p.path}) and everything on it will be deleted for good. You can’t undo this.`, confirmLabel: 'Delete page', danger: true });
    if (!ok) return;
    setBusy(p._id);
    try {
      await api.del(`/admin/pages/${p._id}`);
      toast.success('Page deleted');
      list.reload();
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Seo title="Pages" noindex />
      <PageHeader
        overline="Website"
        title="Pages"
        description="Every page of your website, listed by web address. Click Edit to change any page, including the home page, in the visual editor."
        actions={
          canWrite && (
            <Button onClick={() => setWizard(true)}>
              + Add a page
            </Button>
          )
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input className="input max-w-xs" type="search" placeholder="Search pages…" aria-label="Search pages" value={q} onChange={(e) => setQ(e.target.value)} />
        {list.data && <span className="text-xs text-muted">{pages.length} pages in total</span>}
      </div>
      {list.error ? (
        <AdminError error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <EmptyState title={q ? 'No pages match' : 'No pages yet'} action={canWrite && !q && <Button size="sm" onClick={() => setWizard(true)}>Add the first page</Button>}>
          {q ? 'Try different words.' : 'Add pages like About us, Careers or Privacy policy.'}
        </EmptyState>
      ) : (
        <div className={cx('card overflow-hidden p-0', list.loading && 'opacity-60')}>
          <ul role="list" aria-label="Pages by address" className="divide-y divide-line">
            {rows.map(({ page: p, depth }) => {
              const viewUrl = p.status === 'published' ? p.path : `${p.path}${p.path.includes('?') ? '&' : '?'}preview=1`;
              return (
                <li key={p._id} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-sage/40 sm:flex-nowrap">
                  <div className="flex min-w-0 flex-1 items-center gap-2" style={{ paddingLeft: depth * 22 }}>
                    {depth > 0 && (
                      <span aria-hidden="true" className="text-muted">
                        └
                      </span>
                    )}
                    <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-mint-soft text-on-mint">
                      {p.path === '/' ? '⌂' : p.system ? '▦' : '▢'}
                    </span>
                    <div className="min-w-0">
                      <Link to={`/admin/builder/Page/${p._id}`} className="block truncate font-medium hover:underline">
                        {p.title || 'Untitled'}
                      </Link>
                      <span className="block truncate text-xs text-muted">{p.path}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {p.system && <span className="rounded-full bg-[#dbe9f7] px-2.5 py-0.5 text-[11px] font-semibold text-[#1f3b57]" title="A standard page of the website. It can be edited but not deleted.">Built in</span>}
                    <StatusBadge status={p.status || 'draft'} label={p.status === 'published' ? 'Live on the website' : p.status === 'archived' ? 'Archived (hidden)' : 'Hidden (draft)'} />
                    {p.seo?.noindex && <span className="rounded-full bg-[#f3ecd6] px-2.5 py-0.5 text-[11px] font-semibold text-[#5a4716]">Hidden from Google</span>}
                    <span className="hidden text-xs text-muted md:inline">{timeAgo(p.updatedAt)}</span>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Link to={`/admin/builder/Page/${p._id}`} className="btn btn-secondary btn-sm" aria-label={`Edit ${p.title} in the visual editor`}>
                      {canWrite ? 'Edit' : 'Open'}
                    </Link>
                    <a href={viewUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm" aria-label={`See ${p.title} on the website`}>
                      {p.status === 'published' ? 'See it ↗' : 'Preview ↗'}
                    </a>
                    {canWrite && (
                      <button className="btn btn-ghost btn-sm" disabled={busy === p._id} onClick={() => duplicate(p)} aria-label={`Make a copy of ${p.title}`}>
                        Make a copy
                      </button>
                    )}
                    {canWrite && !p.system && (
                      <button className="btn btn-ghost btn-sm text-[#b42318]" disabled={busy === p._id} onClick={() => remove(p)} aria-label={`Delete ${p.title}`}>
                        Delete
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {wizard && (
        <NewPageWizard
          pages={pages}
          onClose={() => setWizard(false)}
          onCreated={(page) => {
            setWizard(false);
            navigate(`/admin/builder/Page/${page._id}`);
          }}
        />
      )}
    </>
  );
}

/* ---------- New page wizard ---------- */
function NewPageWizard({ pages, onClose, onCreated }) {
  const toast = useToast();
  const onAuthErr = useAuthAware();
  const [step, setStep] = useState(1);
  const [title, setTitle] = useState('');
  const [parent, setParent] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [template, setTemplate] = useState('standard');
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');

  const effSlug = slugTouched ? slug : slugify(title);
  const path = joinPath(parent, effSlug);
  const problem = pathProblem(path, pages);
  const parents = pageTree(pages).filter(({ page }) => page.path !== '/');

  const next = (e) => {
    e?.preventDefault();
    if (step === 1 && !title.trim()) return;
    if (step === 2 && problem) return;
    setStep((s) => Math.min(3, s + 1));
  };

  const create = async () => {
    setSaving(true);
    setServerError('');
    try {
      const tpl = PAGE_TEMPLATES.find((t) => t.key === template) || PAGE_TEMPLATES[0];
      const page = await api.post('/admin/builder/pages', { title: title.trim(), path, status: 'draft', sections: tpl.build(title.trim()) });
      toast.success('Page added. Visitors can’t see it until you make it live.');
      onCreated(page);
    } catch (e) {
      onAuthErr(e);
      setServerError(e.errors?.length ? e.errors.map((x) => x.message).join(' ') : e.message);
      if (e.status === 409) setStep(2);
    } finally {
      setSaving(false);
    }
  };

  const steps = ['Name', 'Web address', 'Starting layout'];
  return (
    <Modal
      title="Add a page"
      onClose={onClose}
      size="lg"
      footer={
        <>
          {step > 1 && (
            <Button variant="secondary" onClick={() => setStep((s) => s - 1)}>
              ← Back
            </Button>
          )}
          {step < 3 ? (
            <Button onClick={next} disabled={(step === 1 && !title.trim()) || (step === 2 && !!problem)}>
              Next →
            </Button>
          ) : (
            <Button onClick={create} loading={saving}>
              Add page
            </Button>
          )}
        </>
      }
    >
      <ol className="mb-5 flex flex-wrap gap-2 text-xs" aria-label="Steps">
        {steps.map((s, i) => (
          <li key={s} aria-current={step === i + 1 ? 'step' : undefined} className={cx('rounded-full px-3 py-1 font-semibold', step === i + 1 ? 'bg-[#202522] text-white dark:bg-lime dark:text-on-lime' : step > i + 1 ? 'bg-lime/40' : 'bg-sage text-muted')}>
            {i + 1}. {s}
          </li>
        ))}
      </ol>
      {serverError && (
        <p role="alert" className="mb-4 rounded-xl border border-[#f3c4bf] bg-[#fff4f2] p-3 text-sm text-[#7a1c12]">
          {serverError}
        </p>
      )}
      {step === 1 && (
        <form onSubmit={next} className="grid gap-2">
          <label className="label" htmlFor="np-title">
            <span>Page title</span>
          </label>
          <input id="np-title" className="input" value={title} maxLength={200} autoFocus placeholder="For example: About us" onChange={(e) => setTitle(e.target.value)} />
          <small className="text-xs text-muted">Shown in the browser tab and as the page heading. You can change it later.</small>
        </form>
      )}
      {step === 2 && (
        <form onSubmit={next} className="grid gap-4">
          <div className="grid gap-1.5">
            <label className="label" htmlFor="np-parent">
              <span>Put this page under</span>
            </label>
            <select id="np-parent" className="input" value={parent} onChange={(e) => setParent(e.target.value)}>
              <option value="">Nothing (a main page)</option>
              {parents.map(({ page, depth }) => (
                <option key={page._id} value={page.path}>
                  {'  '.repeat(depth)}
                  {page.title} ({page.path})
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <label className="label" htmlFor="np-slug">
              <span>Web address (last part)</span>
            </label>
            <div className="flex items-center gap-1">
              <span className="text-sm text-muted">{parent || ''}/</span>
              <input
                id="np-slug"
                className="input"
                value={effSlug}
                aria-invalid={problem ? true : undefined}
                aria-describedby="np-slug-help"
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-{2,}/g, '-'));
                }}
                autoFocus
              />
            </div>
            <p id="np-slug-help" className="text-sm">
              Visitors will find it at <code className="rounded bg-sage px-1.5 py-0.5">{path}</code>
            </p>
            {problem && (
              <small className="text-xs text-[#b42318]" role="alert">
                {problem}
              </small>
            )}
          </div>
        </form>
      )}
      {step === 3 && (
        <fieldset>
          <legend className="mb-3 text-sm text-muted">Pick a starting layout. Every section can be changed, moved or removed afterwards.</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Starting layout">
            {PAGE_TEMPLATES.map((t) => (
              <button
                key={t.key}
                type="button"
                role="radio"
                aria-checked={template === t.key}
                onClick={() => setTemplate(t.key)}
                className={cx('flex flex-col overflow-hidden rounded-2xl border bg-surface text-left transition', template === t.key ? 'border-lime-strong ring-2 ring-lime-strong' : 'border-line hover:border-lime-strong')}
              >
                <div className="grid h-40 place-items-center overflow-hidden border-b border-line bg-sage/50 p-2">
                  <StackThumb types={t.thumbs} className="h-full max-w-full" />
                </div>
                <span className="block px-3 pt-2 text-sm font-semibold">{t.label}</span>
                <span className="block px-3 pb-3 text-xs text-muted">{t.description}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </Modal>
  );
}
