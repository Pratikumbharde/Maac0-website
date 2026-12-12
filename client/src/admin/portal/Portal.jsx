import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Button, EmptyState, Img, LoadingBlock, cx } from '@/components/ui';
import Seo from '@/components/Seo';
import { FormFields } from '../fields';
import { StatusBadge } from '../ui';
import { AdminError } from '../guards';
import { useAuth, useConfirm, useToast } from '../providers';
import { ChangePassword, Logo } from '../Layout';
import { timeAgo } from '../lib';
import { FORM_SECTIONS, PORTAL_HOME, badgeFor, emptyForm, isProductOwner } from './shared';
import ConnectClaude from './ConnectClaude';

/* ---------------- simple layout: logo, name, sign out. No big sidebar. ---------------- */
export function PortalLayout() {
  const { user, loading, logout } = useAuth();
  const location = useLocation();
  const [pwOpen, setPwOpen] = useState(false);
  if (loading) return <LoadingBlock className="min-h-screen" label="Checking that you are signed in…" />;
  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname + location.search }} />;
  if (!isProductOwner(user)) return <Navigate to="/admin" replace />;
  return (
    <div className="min-h-screen">
      <a href="#portal-main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-lime focus:px-4 focus:py-2">
        Skip to main content
      </a>
      <header className="sticky top-0 z-40 border-b border-white/70 bg-white/85 backdrop-blur dark:border-line dark:bg-[#1b2821]/90">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <Link to={PORTAL_HOME} className="flex items-center gap-3" aria-label="My products">
            <Logo className="w-[84px]" />
            <span className="hidden border-l border-line pl-3 text-sm font-semibold sm:inline">Product portal</span>
          </Link>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <span className="hidden text-muted md:inline">
              Signed in as <strong className="text-ink">{user.name}</strong>
            </span>
            <button className="btn btn-ghost btn-sm" onClick={() => setPwOpen(true)}>
              Change password
            </button>
            <button className="btn btn-secondary btn-sm" onClick={logout}>
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main id="portal-main" className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
        <Outlet />
      </main>
      {pwOpen && <ChangePassword onClose={() => setPwOpen(false)} />}
    </div>
  );
}

function SubmissionBadge({ submission }) {
  const b = badgeFor(submission);
  return <StatusBadge status={b.status} label={b.label} />;
}

/* ---------------- the products assigned to this person ---------------- */
export function MyProducts() {
  const { user } = useAuth();
  const { data, error, reload } = useApi('/admin/portal/products');
  if (error) return <AdminError error={error} onRetry={reload} />;
  if (!data) return <LoadingBlock />;
  const items = data.items || [];
  return (
    <>
      <Seo title="My products" noindex />
      <span className="overline">Product portal</span>
      <h1 className="mt-1 text-3xl font-medium tracking-tight sm:text-[40px]">Hello {user?.name?.split(' ')[0]}</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Here you tell us about your product. Open it, fill in the form and press <strong>Send for review</strong>. Our website team checks it and then puts it on the website. Nothing on the website changes until they approve it.
      </p>
      {items.length === 0 ? (
        <EmptyState className="mt-8" title="No products are linked to your account yet">
          Please ask the person who invited you to link your product.
        </EmptyState>
      ) : (
        <ul className="mt-8 grid gap-4">
          {items.map((p) => (
            <li key={p._id} className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
              <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-sage">
                {p.logo ? <Img src={p.logo} alt="" className="h-full w-full object-contain" /> : <span className="text-xl font-semibold">{p.name?.[0]}</span>}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-semibold">{p.name}</h2>
                  <SubmissionBadge submission={p.submission} />
                </div>
                {p.tagline && <p className="mt-0.5 text-sm text-muted">{p.tagline}</p>}
                {p.submission?.status === 'changes_requested' && p.submission.note && (
                  <p className="mt-2 rounded-xl border border-[#f3c4bf] bg-[#fff4f2] p-3 text-sm text-[#7a1c12]">
                    <strong>Changes requested:</strong> {p.submission.note}
                  </p>
                )}
                {p.submission?.updatedAt && <p className="mt-1 text-xs text-muted">Last saved {timeAgo(p.submission.updatedAt)}</p>}
              </div>
              <Link to={`${PORTAL_HOME}/${p._id}`} className="btn btn-dark shrink-0">
                {p.submission?.status === 'submitted' ? 'View what you sent' : p.submission?.status === 'not_started' ? 'Start the form' : p.submission?.status === 'approved' ? 'Update the page' : 'Open the form'}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ---------------- the ONE form ---------------- */
function StatusPanel({ submission, onWithdraw, busy }) {
  const s = submission?.status || 'not_started';
  const box = 'mb-6 rounded-2xl border p-4 text-sm sm:p-5';
  if (s === 'submitted')
    return (
      <div className={cx(box, 'border-[#b9d3ee] bg-[#eef5fc]')} role="status">
        <p className="text-base font-semibold text-[#1f3b57]">{submission.isUpdate ? 'Update waiting for review' : 'Waiting for review'}</p>
        <p className="mt-1">
          You sent this {submission.isUpdate ? 'update ' : ''}{timeAgo(submission.submittedAt)}. Our website team is checking it, so the form is locked: you can read it, but not change it. We will email you when it is approved or if something needs changing.
        </p>
        {submission.changeNote && (
          <p className="mt-2">
            <strong>Your note about what changed:</strong> {submission.changeNote}
          </p>
        )}
        <p className="mt-2">
          Need to change something? Use <strong>Take back to make changes</strong>. This takes it off the review list until you send it again.
        </p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={onWithdraw} loading={busy}>
          Take back to make changes
        </Button>
      </div>
    );
  if (s === 'changes_requested')
    return (
      <div className={cx(box, 'border-[#f3c4bf] bg-[#fff4f2] text-[#7a1c12]')} role="status">
        <p className="text-base font-semibold">Changes requested</p>
        <p className="mt-1 whitespace-pre-line text-ink">{submission.note}</p>
        <p className="mt-2 text-ink">Make the changes below, then press “Send for review” again.</p>
      </div>
    );
  if (s === 'approved')
    return (
      <div className={cx(box, 'border-[#cfe5a8] bg-[#f3fae4]')} role="status">
        <p className="text-base font-semibold text-[#263b20]">Approved {submission.reviewedAt ? timeAgo(submission.reviewedAt) : ''}</p>
        <p className="mt-1">Thank you! The form below shows your product as it is now. You can change it and send it for review again at any time.</p>
      </div>
    );
  return (
    <div className={cx(box, 'border-line bg-surface')}>
      {submission?.isUpdate && <p className="mb-1 text-base font-semibold">{s === 'draft' ? 'Update in progress' : 'Updating your product page'}</p>}
      <p>
        {submission?.isUpdate
          ? 'Your product is already on the website. The form shows it as it is now: change what is new, then press '
          : 'Fill in what you can. Press '}
        <strong>Save draft</strong> to keep your work and come back later. When you are happy, press <strong>Send for review</strong>.
        {s === 'draft' && submission.updatedAt && <span className="text-muted"> Draft saved {timeAgo(submission.updatedAt)}.</span>}
      </p>
      <p className="mt-1 text-muted">
        Parts marked “optional” make your page longer and more convincing. Fill in what is true today and leave the rest empty. Nothing on the website changes until our team approves it.
      </p>
    </div>
  );
}

export function ProductForm() {
  const { id } = useParams();
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const { data, error, reload, setData } = useApi(`/admin/portal/products/${id}`);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState('');
  const [dirty, setDirty] = useState(false);
  const [changeNote, setChangeNote] = useState('');
  const topRef = useRef(null);

  useEffect(() => {
    if (data?.form) {
      setForm({ ...emptyForm(), ...data.form });
      setDirty(false);
    }
  }, [data]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (error) return <AdminError error={error} onRetry={reload} />;
  if (!data || !form) return <LoadingBlock />;
  const locked = data.submission?.status === 'submitted';

  const change = (next) => {
    setForm(next);
    setDirty(true);
  };
  const showErrors = (err) => {
    const fe = err.fieldErrors || {};
    setErrors(fe);
    if (Object.keys(fe).length) {
      toast.error(`Please check the ${Object.keys(fe).length === 1 ? 'field' : `${Object.keys(fe).length} fields`} marked in red.`);
      setTimeout(() => document.querySelector('[role="alert"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
    } else toast.error(err);
  };

  const save = async () => {
    setBusy('save');
    try {
      const res = await api.put(`/admin/portal/products/${id}`, { data: form });
      setData((d) => ({ ...d, form: res.form, submission: res.submission }));
      setErrors({});
      toast.success('Draft saved. Nothing changes on the website yet.');
    } catch (e) {
      showErrors(e);
    } finally {
      setBusy('');
    }
  };

  const submit = async () => {
    const ok = await confirm({
      title: data.submission?.isUpdate ? 'Send this update for review?' : 'Send for review?',
      message: 'Our website team will check your changes. While they do, the form is locked. We will email you when it is approved, or if something needs changing.',
      confirmLabel: 'Send for review',
    });
    if (!ok) return;
    setBusy('submit');
    try {
      const res = await api.post(`/admin/portal/products/${id}/submit`, { data: form, changeNote });
      setData((d) => ({ ...d, form: res.form, submission: res.submission }));
      setErrors({});
      setChangeNote('');
      toast.success('Sent for review. Thank you!');
      topRef.current?.scrollIntoView({ behavior: 'smooth' });
    } catch (e) {
      showErrors(e);
    } finally {
      setBusy('');
    }
  };

  const withdraw = async () => {
    const ok = await confirm({ title: 'Take it back to make changes?', message: 'It will be taken off the review list. Send it for review again when you are done.', confirmLabel: 'Take it back' });
    if (!ok) return;
    setBusy('withdraw');
    try {
      const res = await api.post(`/admin/portal/products/${id}/withdraw`);
      setData((d) => ({ ...d, submission: res.submission }));
      toast.success('You can change the form again.');
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy('');
    }
  };

  // After Claude saved a draft (through /api/mcp), show it here.
  const loadSaved = async () => {
    if (dirty && !(await confirm({ title: 'Load what Claude saved?', message: 'Your changes on this page that are not saved yet will be replaced.', confirmLabel: 'Load it', danger: true }))) return;
    reload();
    toast.info('Loaded the latest saved version.');
  };

  const back = async () => {
    if (dirty && !(await confirm({ title: 'Leave without saving?', message: 'Your latest changes are not saved yet.', confirmLabel: 'Leave without saving', danger: true }))) return;
    navigate(PORTAL_HOME);
  };

  return (
    <>
      <Seo title={data.product.name} noindex />
      <div ref={topRef} className="mb-5 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-ghost btn-sm" onClick={back}>
          ← My products
        </button>
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-medium tracking-tight sm:text-[40px]">{data.product.name}</h1>
        <StatusBadge {...badgeFor(data.submission)} />
      </div>
      <StatusPanel submission={data.submission} onWithdraw={withdraw} busy={busy === 'withdraw'} />
      <ConnectClaude productId={id} productName={data.product.name} onReload={loadSaved} />

      <form onSubmit={(e) => e.preventDefault()} noValidate className="grid gap-5 pb-28">
        <fieldset disabled={locked} className="contents">
          {FORM_SECTIONS.map((s) => (
            <section key={s.key} className="card p-5 sm:p-7" aria-labelledby={`sec-${s.key}`}>
              <h2 id={`sec-${s.key}`} className="text-xl font-semibold">
                {s.title}
                {s.optional && <span className="ml-2 align-middle text-xs font-normal text-muted">(optional)</span>}
              </h2>
              <p className="mt-1 text-sm text-muted">{s.help}</p>
              <p className="mt-2 mb-5 rounded-xl bg-sage/70 px-3 py-2 text-xs">
                <strong>Example:</strong> {s.example}
              </p>
              <FormFields fields={s.fields} value={form} onChange={change} errors={errors} disabled={locked} />
            </section>
          ))}
        </fieldset>
      </form>

      {!locked && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur dark:bg-[#1b2821]/95">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 py-3 sm:px-6">
            <p className="mr-auto text-xs text-muted">{dirty ? 'You have changes that are not saved yet.' : 'All changes saved.'}</p>
            <label className="flex w-full items-center gap-2 text-xs sm:w-auto">
              <span className="shrink-0 font-semibold">What changed? (optional)</span>
              <input
                className="input h-9 min-w-0 flex-1 py-1 text-sm sm:w-72"
                value={changeNote}
                maxLength={1000}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder={data.submission?.isUpdate ? 'For example: Added the new Reports feature' : 'A short note for our team'}
                aria-describedby="change-note-hint"
              />
              <span id="change-note-hint" className="sr-only">
                A short note for the website team about what you changed. It is shown at the top of their review.
              </span>
            </label>
            {errors.changeNote && (
              <small className="w-full text-xs text-[#b42318]" role="alert">
                {errors.changeNote}
              </small>
            )}
            <Button variant="secondary" onClick={save} loading={busy === 'save'} disabled={!!busy}>
              Save draft
            </Button>
            <Button onClick={submit} loading={busy === 'submit'} disabled={!!busy}>
              Send for review
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
