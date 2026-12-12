import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Button, EmptyState, Img, LoadingBlock, cx } from '@/components/ui';
import Seo from '@/components/Seo';
import { PageHeader, StatusBadge, TableCard } from '../ui';
import { AdminError, Guard } from '../guards';
import { useAuth, useConfirm, useToast } from '../providers';
import { MATURITY_OPTIONS, getIn, timeAgo } from '../lib';
import { REVIEW_ROWS, UndoApprovalButton, badgeFor, reviewsChanged } from './shared';

/* ---------------- list: what is waiting ---------------- */
export function ReviewList() {
  const { data, error, reload } = useApi('/admin/reviews');
  return (
    <Guard perm="products:read">
      <Seo title="Waiting for review" noindex />
      <PageHeader
        title="Waiting for review"
        description="Product teams fill in a form about their product and send it here. Open one to compare it with the website, then approve it or ask for changes."
      />
      {error ? (
        <AdminError error={error} onRetry={reload} />
      ) : !data ? (
        <LoadingBlock />
      ) : !data.items.length ? (
        <EmptyState title="Nothing is waiting for review">When a product team sends their product details, they appear here and you get an email.</EmptyState>
      ) : (
        <TableCard>
          <thead>
            <tr>
              <th>Product</th>
              <th>Sent by</th>
              <th>Sent</th>
              <th className="text-right">Options</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((p) => (
              <tr key={p._id}>
                <td>
                  <span className="flex items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-sage">{p.logo ? <Img src={p.logo} alt="" className="h-full w-full object-contain" /> : p.name?.[0]}</span>
                    <span>
                      <span className="block font-medium">{p.name}</span>
                      <span className="block text-xs text-muted">{p.isUpdate ? 'Update to a product on the website' : 'New product details'}</span>
                      {p.changeNote && <span className="mt-0.5 block max-w-md truncate text-xs" title={p.changeNote}>“{p.changeNote}”</span>}
                    </span>
                  </span>
                </td>
                <td>
                  {p.by?.name || '—'}
                  {p.by?.email && <span className="block text-xs text-muted">{p.by.email}</span>}
                </td>
                <td className="text-muted">{timeAgo(p.submittedAt)}</td>
                <td className="text-right">
                  <Link to={`/admin/reviews/${p._id}`} className="btn btn-dark btn-sm">
                    Review
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </TableCard>
      )}
    </Guard>
  );
}

/* ---------------- one review: current vs submitted ---------------- */
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const isEmpty = (v) => v == null || v === '' || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((x) => isEmpty(x)));
const Empty = () => <span className="text-sm text-muted italic">Empty</span>;

function Value({ row, value }) {
  if (isEmpty(value)) return <Empty />;
  switch (row.kind) {
    case 'image':
      return (
        <a href={value} target="_blank" rel="noopener noreferrer" className="block w-fit">
          <Img src={value} alt="" className="h-28 w-44 rounded-lg border border-line bg-white object-contain" />
        </a>
      );
    case 'long':
      return <p className="max-h-60 overflow-y-auto text-sm whitespace-pre-line">{value}</p>;
    case 'stage':
      return <span className="text-sm">{MATURITY_OPTIONS.find((o) => o.value === value)?.label || value}</span>;
    case 'tags':
      return (
        <span className="flex flex-wrap gap-1">
          {value.map((t) => (
            <span key={t} className="rounded-full bg-sage px-2.5 py-0.5 text-xs font-medium">
              {t}
            </span>
          ))}
        </span>
      );
    case 'link':
      return (
        <span className="text-sm">
          <strong>{value.label || <em>No text</em>}</strong> → <span className="break-all text-muted">{value.url || 'no link'}</span>
        </span>
      );
    case 'problem':
      return (
        <span className="block text-sm">
          {value.heading && <strong className="block">{value.heading}</strong>}
          {value.problem && <span className="block whitespace-pre-line text-muted">{value.problem}</span>}
          {value.solution && <span className="mt-1 block whitespace-pre-line">{value.solution}</span>}
          {value.image && <Img src={value.image} alt="" className="mt-2 h-24 w-40 rounded-lg border border-line bg-white object-contain" />}
        </span>
      );
    case 'table': {
      const cols = value.columns || [];
      return (
        <div className="overflow-x-auto text-sm">
          {value.heading && <strong className="mb-1 block">{value.heading}</strong>}
          {value.intro && <span className="mb-1 block text-muted">{value.intro}</span>}
          <table className="w-full border-collapse text-left text-xs">
            {cols.length > 0 && (
              <thead>
                <tr>
                  {cols.map((c, i) => (
                    <th key={i} className="border-b border-line px-2 py-1 font-semibold">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {(value.rows || []).map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} className={cx('border-b border-line px-2 py-1', j === 0 && 'font-semibold')}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case 'video':
      return (
        <span className="block text-sm">
          <span className="block break-all">{value.url || <em>No link</em>}</span>
          {value.caption && <span className="block text-muted">{value.caption}</span>}
        </span>
      );
    case 'banner':
      return (
        <span className="block text-sm">
          <strong className="block">{value.heading}</strong>
          {value.body}
        </span>
      );
    case 'list': {
      const items = value.map(row.item);
      if (row.key === 'screenshots')
        return (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {items.map((x, i) => (
              <li key={i}>
                <Img src={x.image} alt="" className="aspect-[4/3] w-full rounded-lg border border-line bg-white object-cover" />
                <span className="mt-0.5 block truncate text-xs text-muted">{x.title || 'No caption'}</span>
              </li>
            ))}
          </ul>
        );
      const Tag = row.numbered ? 'ol' : 'ul';
      return (
        <Tag className={cx('grid gap-2 text-sm', row.numbered ? 'list-decimal pl-5' : '')}>
          {items.map((x, i) => (
            <li key={i} className={cx(x.thumb && 'flex gap-3')}>
              {x.thumb && <Img src={x.thumb} alt="" className="h-12 w-16 shrink-0 rounded-md border border-line bg-white object-contain" />}
              <span className="min-w-0">
                <strong className="block">{x.title}</strong>
                {x.text && <span className="block whitespace-pre-line text-muted">{x.text}</span>}
              </span>
            </li>
          ))}
        </Tag>
      );
    }
    default:
      return <span className="text-sm break-words">{String(value)}</span>;
  }
}

export function ReviewScreen() {
  const { id } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const { data, error, reload } = useApi(`/admin/reviews/${id}`);
  const [onlyChanges, setOnlyChanges] = useState(true);
  const [mode, setMode] = useState('live');
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const [busy, setBusy] = useState('');

  if (error) return <AdminError error={error} onRetry={reload} />;
  if (!data) return <LoadingBlock />;
  const { product, current, submitted, submission } = data;
  const waiting = submission.status === 'submitted' && submitted;
  const canDecide = can('products:write');
  const rows = REVIEW_ROWS.map((r) => ({ ...r, now: getIn(current, r.key), next: submitted ? getIn(submitted, r.key) : undefined }));
  const changed = rows.filter((r) => submitted && !same(r.now, r.next));
  const shown = onlyChanges ? changed : rows;
  const badge = badgeFor(submission);
  const update = !!submission.isUpdate;

  const approve = async () => {
    const ok = await confirm({
      title: mode === 'live' ? `Approve ${update ? 'the update ' : ''}and put the page changes live?` : `Approve ${update ? 'the update ' : ''}and check the page first?`,
      message:
        mode === 'live'
          ? `The product details and the page sections of ${product.name} change straight away. ${product.status === 'published' ? 'Visitors will see the changes now.' : 'The product stays hidden until you put it live.'} If something looks wrong afterwards, you can go back to the version before this approval.`
          : `The product details, price plans and customer quotes change straight away. The page sections wait in the page editor, where you can check them and press Publish.`,
      confirmLabel: 'Approve',
    });
    if (!ok) return;
    setBusy('approve');
    try {
      const res = await api.post(`/admin/reviews/${id}/approve`, { mode });
      reviewsChanged();
      toast.success(`${product.name} approved.${res.emailSent ? ' The product team has been emailed.' : ''}`);
      if (mode === 'draft') navigate(res.editUrl);
      else navigate('/admin/reviews');
    } catch (e) {
      toast.error(e);
      setBusy('');
    }
  };

  const askForChanges = async () => {
    if (!note.trim()) return setNoteError('Please write what needs to change, so the product team knows what to do.');
    setNoteError('');
    setBusy('changes');
    try {
      const res = await api.post(`/admin/reviews/${id}/request-changes`, { note });
      reviewsChanged();
      toast.success(`Your note was sent to the product team.${res.emailSent ? '' : ' (Email is not set up, so please also tell them yourself.)'}`);
      navigate('/admin/reviews');
    } catch (e) {
      toast.error(e);
      setBusy('');
    }
  };

  return (
    <Guard perm="products:read">
      <Seo title={`Review: ${product.name}`} noindex />
      <Link to="/admin/reviews" className="btn btn-ghost btn-sm mb-3">
        ← Waiting for review
      </Link>
      <PageHeader
        overline={update ? 'Review an update' : 'Review'}
        title={product.name}
        description={
          submission.by
            ? `Sent by ${submission.by.name} (${submission.by.email})${submission.submittedAt ? ` ${timeAgo(submission.submittedAt)}` : ''}. Left: what is on the website now. Right: what the product team sent.`
            : 'Left: what is on the website now. Right: what the product team sent.'
        }
        actions={
          <>
            <StatusBadge status={badge.status} label={badge.label} />
            <Link to={`/admin/products/${product._id}`} className="btn btn-secondary btn-sm">
              Open the product
            </Link>
          </>
        }
      />

      {submission.changeNote && (waiting || submission.status === 'changes_requested') && (
        <div className="mb-5 rounded-2xl border border-[#b9d3ee] bg-[#eef5fc] p-4 text-sm" role="note">
          <p className="font-semibold text-[#1f3b57]">What changed, in the product team’s words</p>
          <p className="mt-1 whitespace-pre-line">{submission.changeNote}</p>
        </div>
      )}
      {waiting && update && !submission.changeNote && (
        <p className="mb-4 text-sm text-muted">This is an update to a product that is already on the website. The product team did not add a note about what changed: the list below shows every difference.</p>
      )}

      {data.undo?.available && !waiting && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 text-sm">
          <p className="max-w-2xl">
            Not happy with what the last approval changed? You can put the product back as it was just before it was approved{data.undo.approvedAt ? ` (${timeAgo(data.undo.approvedAt)})` : ''}.
          </p>
          <UndoApprovalButton productId={product._id} productName={product.name} info={data.undo} onDone={reload} className="btn btn-secondary btn-sm" />
        </div>
      )}

      {!waiting && (
        <div className="mb-5 rounded-2xl border border-line bg-surface p-4 text-sm" role="status">
          {submission.status === 'approved'
            ? 'This was already approved. Nothing is waiting for review.'
            : submission.status === 'changes_requested'
              ? `You asked for changes: “${submission.note}”. The product team will send it again when they are done.`
              : 'Nothing is waiting for review for this product right now.'}
        </div>
      )}

      {submitted && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">
              <strong>{changed.length}</strong> {changed.length === 1 ? 'thing is' : 'things are'} different from the website.
            </p>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-[#78952a]" checked={onlyChanges} onChange={(e) => setOnlyChanges(e.target.checked)} />
              Only show what changed
            </label>
          </div>
          <div className="card overflow-hidden p-0">
            <div className="hidden grid-cols-[200px_1fr_1fr] gap-4 bg-sage/60 px-4 py-3 text-xs font-semibold tracking-wide text-muted uppercase md:grid">
              <span>What</span>
              <span>Now on the website</span>
              <span>Sent by the product team</span>
            </div>
            {shown.length === 0 && <p className="p-4 text-sm text-muted">Nothing is different from the website.</p>}
            {shown.map((r) => {
              const diff = !same(r.now, r.next);
              return (
                <div key={r.key} className={cx('grid gap-3 border-t border-line px-4 py-4 md:grid-cols-[200px_1fr_1fr] md:gap-4', !diff && 'opacity-70')}>
                  <div>
                    <span className="block text-[11px] tracking-wide text-muted uppercase">{r.section}</span>
                    <span className="text-sm font-semibold">{r.label}</span>
                    <span className={cx('mt-1 block w-fit rounded-full px-2 text-[11px] font-semibold', diff ? 'bg-[#dbe9f7] text-[#1f3b57]' : 'bg-sage')}>{diff ? 'Changed' : 'No change'}</span>
                  </div>
                  <div className="min-w-0">
                    <span className="mb-1 block text-[11px] text-muted md:hidden">Now on the website</span>
                    <Value row={r} value={r.now} />
                  </div>
                  <div className={cx('min-w-0 rounded-xl p-2', diff && 'bg-[#f3fae4] dark:bg-[#24331f]')}>
                    <span className="mb-1 block text-[11px] text-muted md:hidden">Sent by the product team</span>
                    <Value row={r} value={r.next} />
                    {diff && r.kind === 'list' && isEmpty(r.next) && <span className="mt-1 block text-xs text-muted">An empty list leaves this part of the page as it is.</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {waiting && canDecide && (
        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          <section className="card p-5" aria-labelledby="approve-h">
            <h2 id="approve-h" className="text-lg font-semibold">
              Approve
            </h2>
            <p className="mt-1 text-sm text-muted">
              The product details (name, descriptions, pictures, links and buttons), price plans and customer quotes are updated straight away. Every other part of the form fills in the matching section of the product page. Sections your team added by hand are kept, and so are the headings and looks you chose.
            </p>
            <fieldset className="mt-4 grid gap-2">
              <legend className="sr-only">How to update the page</legend>
              {[
                { v: 'live', t: 'Approve and put the page changes live', d: 'The page sections change now.' },
                { v: 'draft', t: 'Approve, I’ll check the page first', d: 'The page sections wait in the page editor (Edit page). Press Publish there when you are happy.' },
              ].map((o) => (
                <label key={o.v} className={cx('flex cursor-pointer gap-3 rounded-xl border p-3', mode === o.v ? 'border-lime-strong bg-lime/15' : 'border-line')}>
                  <input type="radio" name="mode" value={o.v} checked={mode === o.v} onChange={() => setMode(o.v)} className="mt-1 accent-[#78952a]" />
                  <span>
                    <span className="block text-sm font-semibold">{o.t}</span>
                    <span className="block text-xs text-muted">{o.d}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <p className="mt-3 rounded-xl bg-sage/70 p-3 text-xs">
              {product.status === 'published' ? 'This product is live on the website.' : 'This product is hidden (draft).'} Approving never changes that: it stays {product.status === 'published' ? 'live' : 'hidden'}.
              {data.hasPageDraft && ' Someone has unpublished changes in the page editor for this product: they get the same changes.'}
            </p>
            <Button className="mt-4" onClick={approve} loading={busy === 'approve'} disabled={!!busy}>
              {mode === 'live' ? 'Approve and put the page changes live' : 'Approve and open Edit page'}
            </Button>
          </section>
          <section className="card p-5" aria-labelledby="changes-h">
            <h2 id="changes-h" className="text-lg font-semibold">
              Ask for changes
            </h2>
            <p className="mt-1 text-sm text-muted">Nothing changes on the website. The product team sees your note on their form and gets an email.</p>
            <label className="label mt-4">
              <span>What should they change?</span>
              <textarea className="input min-h-[110px]" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} placeholder="For example: Please add two more screenshots and a shorter short description." />
            </label>
            {noteError && (
              <small className="text-xs text-[#b42318]" role="alert">
                {noteError}
              </small>
            )}
            <Button variant="secondary" className="mt-3" onClick={askForChanges} loading={busy === 'changes'} disabled={!!busy}>
              Send note to the product team
            </Button>
          </section>
        </div>
      )}
      {waiting && !canDecide && <p className="mt-5 text-sm text-muted">Only people who can change products can approve this or ask for changes.</p>}
    </Guard>
  );
}
