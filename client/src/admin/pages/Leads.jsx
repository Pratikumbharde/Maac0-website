import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api, qs } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import { Button, EmptyState, LoadingBlock } from '@/components/ui';
import Seo from '@/components/Seo';
import { ENQUIRY_TYPES, formatDateTime } from '@/lib/format';
import { Modal, PageHeader, Pagination, StatusBadge, TableCard } from '../ui';
import { AdminError, Guard, useAuthAware } from '../guards';
import { useAuth, useConfirm, useOptions, useToast } from '../providers';
import { LEAD_STATUS_OPTIONS, idOf, labelOf, timeAgo } from '../lib';

export default function LeadsPage() {
  return (
    <Guard perm="leads:read">
      <Leads />
    </Guard>
  );
}

function Leads() {
  const { can } = useAuth();
  const canWrite = can('leads:write');
  const toast = useToast();
  const onAuthErr = useAuthAware();
  const options = useOptions();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ status: '', enquiryType: '', product: '', from: '', to: '' });
  const dq = useDebounced(q);
  const query = { q: dq, ...filters };
  const list = useApi(`/admin/leads${qs({ ...query, page, limit: 25 })}`);
  const openId = params.get('open');

  const setFilter = (k, v) => {
    setFilters((f) => ({ ...f, [k]: v }));
    setPage(1);
  };

  const quickStatus = async (lead, status) => {
    list.setData((d) => ({ ...d, items: d.items.map((l) => (l._id === lead._id ? { ...l, status } : l)) }));
    try {
      await api.put(`/admin/leads/${lead._id}`, { status });
      toast.success(`Enquiry marked as “${LEAD_STATUS_OPTIONS.find((o) => o.value === status)?.label || status}”`);
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
      list.reload();
    }
  };

  const exportHref = `/api/admin/leads/export.csv${qs(query)}`;
  const filtered = q || Object.values(filters).some(Boolean);

  return (
    <>
      <Seo title="Enquiries" noindex />
      <PageHeader
        title="Enquiries"
        description="Messages people sent through the forms on your website: sales questions, demo requests, support and more."
        actions={
          <a className="btn btn-secondary" href={exportHref} download>
            ⇩ Download as a spreadsheet
          </a>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <input className="input max-w-xs" type="search" placeholder="Search name, email, company…" aria-label="Search enquiries" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select className="input w-auto" aria-label="Progress" value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
          <option value="">Any progress</option>
          {LEAD_STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select className="input w-auto" aria-label="Type of enquiry" value={filters.enquiryType} onChange={(e) => setFilter('enquiryType', e.target.value)}>
          <option value="">Any type</option>
          {Object.entries(ENQUIRY_TYPES).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select className="input w-auto max-w-[220px]" aria-label="Product" value={filters.product} onChange={(e) => setFilter('product', e.target.value)}>
          <option value="">Any product</option>
          {(options.data?.products || []).map((p) => (
            <option key={p._id} value={p._id}>
              {p.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-xs text-muted">
          From
          <input type="date" className="input w-auto" value={filters.from} onChange={(e) => setFilter('from', e.target.value)} />
        </label>
        <label className="flex items-center gap-1 text-xs text-muted">
          To
          <input type="date" className="input w-auto" value={filters.to} onChange={(e) => setFilter('to', e.target.value)} />
        </label>
        {filtered && (
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setQ('');
              setFilters({ status: '', enquiryType: '', product: '', from: '', to: '' });
            }}
          >
            Show everything again
          </button>
        )}
      </div>

      {list.error ? (
        <AdminError error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingBlock />
      ) : list.data.items.length === 0 ? (
        <EmptyState title={filtered ? 'No enquiries match' : 'No enquiries yet'}>
          {filtered ? 'Try other words or choices above.' : 'When someone sends the contact or demo form, it shows up here.'}
        </EmptyState>
      ) : (
        <>
          <TableCard>
            <thead>
              <tr>
                <th>Person</th>
                <th>Company</th>
                <th>Type</th>
                <th>Product</th>
                <th>Progress</th>
                <th>Sent</th>
                <th className="text-right">Options</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((l) => (
                <tr key={l._id} className="hover:bg-sage/40">
                  <td>
                    <button className="text-left font-medium hover:underline" onClick={() => setParams({ open: l._id })}>
                      {l.name}
                    </button>
                    <span className="block text-xs text-muted">{l.email}</span>
                  </td>
                  <td>
                    {l.company || '—'}
                    {l.designation && <span className="block text-xs text-muted">{l.designation}</span>}
                  </td>
                  <td>{ENQUIRY_TYPES[l.enquiryType] || l.enquiryType}</td>
                  <td>{labelOf(l.product) || options.data?.products?.find((p) => p._id === l.product)?.name || '—'}</td>
                  <td>
                    {canWrite ? (
                      <select className="input w-auto py-1 text-xs" aria-label={`Progress for ${l.name}`} value={l.status} onChange={(e) => quickStatus(l, e.target.value)}>
                        {LEAD_STATUS_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <StatusBadge status={l.status} />
                    )}
                  </td>
                  <td className="whitespace-nowrap text-muted" title={formatDateTime(l.createdAt)}>
                    {timeAgo(l.createdAt)}
                  </td>
                  <td className="text-right">
                    <button className="btn btn-secondary btn-sm" onClick={() => setParams({ open: l._id })}>
                      Open
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableCard>
          <Pagination page={list.data.page} pages={list.data.pages} total={list.data.total} onChange={setPage} />
        </>
      )}
      {openId && (
        <LeadDrawer
          id={openId}
          canWrite={canWrite}
          onClose={() => setParams({})}
          onChanged={list.reload}
        />
      )}
    </>
  );
}

function LeadDrawer({ id, canWrite, onClose, onChanged }) {
  const toast = useToast();
  const confirm = useConfirm();
  const onAuthErr = useAuthAware();
  const options = useOptions();
  const { data: lead, error, reload, setData } = useApi(`/admin/leads/${id}`, { keepPrevious: false });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => setNote(''), [id]);

  const update = async (patch) => {
    setBusy(true);
    try {
      const doc = await api.put(`/admin/leads/${id}`, patch);
      setData((l) => ({ ...l, ...doc, notes: doc.notes || l.notes }));
      toast.success('Enquiry updated');
      onChanged();
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  const addNote = async (e) => {
    e.preventDefault();
    if (!note.trim()) return;
    setBusy(true);
    try {
      await api.post(`/admin/leads/${id}/notes`, { body: note.trim() });
      setNote('');
      reload();
      toast.success('Note added');
    } catch (err) {
      onAuthErr(err);
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({ title: 'Delete this enquiry?', message: 'The enquiry and its notes will be deleted for good. You can’t undo this.', confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    try {
      await api.del(`/admin/leads/${id}`);
      toast.success('Enquiry deleted');
      onChanged();
      onClose();
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    }
  };

  const rows = lead
    ? [
        ['Email', lead.email && <a className="text-moss underline" href={`mailto:${lead.email}`}>{lead.email}</a>],
        ['Phone', lead.phone && <a className="text-moss underline" href={`tel:${lead.phone}`}>{lead.phone}</a>],
        ['Company', lead.company],
        ['Job title', lead.designation],
        ['Type of enquiry', ENQUIRY_TYPES[lead.enquiryType] || lead.enquiryType],
        ['Product', labelOf(lead.product) || options.data?.products?.find((p) => p._id === lead.product)?.name],
        ['Sent on', formatDateTime(lead.createdAt)],
        ['Sent from page', lead.sourcePage],
        ['Agreed to be contacted', lead.consent ? 'Yes, accepted the privacy note' : 'Not recorded'],
        ['Came from (ad or campaign)', lead.utm && Object.values(lead.utm).some(Boolean) ? Object.entries(lead.utm).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(' · ') : null],
      ].filter(([, v]) => v)
    : [];

  return (
    <Modal title={lead ? lead.name : 'Enquiry'} onClose={onClose} side="right">
      {error ? (
        <AdminError error={error} onRetry={reload} />
      ) : !lead ? (
        <LoadingBlock />
      ) : (
        <div className="grid gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={lead.status} />
            <span className="text-xs text-muted">Sent {timeAgo(lead.createdAt)}</span>
          </div>
          {canWrite && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="label">
                <span>Progress</span>
                <select className="input" value={lead.status} disabled={busy} onChange={(e) => update({ status: e.target.value })}>
                  {LEAD_STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="label">
                <span>Who is handling it</span>
                <select className="input" value={idOf(lead.assignedTo)} disabled={busy} onChange={(e) => update({ assignedTo: e.target.value || null })}>
                  <option value="">Nobody yet</option>
                  {(options.data?.users || []).map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name || u.email}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <dl className="grid grid-cols-[150px_1fr] gap-x-3 gap-y-2 text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted">{k}</dt>
                <dd className="min-w-0 break-words">{v}</dd>
              </div>
            ))}
          </dl>
          {lead.message && (
            <div>
              <h3 className="mb-1 text-sm font-semibold">Message</h3>
              <p className="rounded-xl bg-surface p-3 text-sm whitespace-pre-wrap">{lead.message}</p>
            </div>
          )}
          <div>
            <h3 className="mb-2 text-sm font-semibold">Team notes</h3>
            {lead.notes?.length ? (
              <ol className="grid gap-2">
                {[...lead.notes].reverse().map((n, i) => (
                  <li key={n._id || i} className="rounded-xl border border-line bg-surface p-3 text-sm">
                    <p className="whitespace-pre-wrap">{n.body}</p>
                    <p className="mt-1 text-xs text-muted">
                      {n.authorName || labelOf(n.author) || 'Team member'} · {formatDateTime(n.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted">No notes yet.</p>
            )}
            {canWrite && (
              <form onSubmit={addNote} className="mt-3 grid gap-2">
                <label className="sr-only" htmlFor="lead-note">
                  Add a note
                </label>
                <textarea id="lead-note" className="input" rows={3} placeholder="Write a note for your team. The customer never sees it." value={note} onChange={(e) => setNote(e.target.value)} />
                <div className="flex justify-between">
                  <button type="button" className="btn btn-ghost btn-sm text-[#b42318]" onClick={remove}>
                    Delete enquiry
                  </button>
                  <Button type="submit" size="sm" loading={busy} disabled={!note.trim()}>
                    Add note
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
