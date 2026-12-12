import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Button, EmptyState, Img, LoadingBlock, cx } from '@/components/ui';
import Seo from '@/components/Seo';
import { FormFields } from '../fields';
import { Modal, PageHeader, StatusBadge, TableCard } from '../ui';
import { AdminError, Guard, useAuthAware } from '../guards';
import { useAuth, useConfirm, useOptions, useToast } from '../providers';
import { timeAgo } from '../lib';

/** Project status → badge colours (StatusBadge keys). The words come from the server. */
const STATUS_COLOR = {
  no_developer: 'closed',
  invited: 'archived',
  signed_in: 'pending',
  connected: 'qualified',
  draft: 'draft',
  submitted: 'contacted',
  changes_requested: 'lost',
  approved: 'published',
};

export default function ProjectsPage() {
  const { can } = useAuth();
  const canWrite = can('users:write') && can('products:write');
  const toast = useToast();
  const confirm = useConfirm();
  const onAuthErr = useAuthAware();
  const { data, error, reload } = useApi('/admin/projects');
  const [creating, setCreating] = useState(false);
  const [linkInfo, setLinkInfo] = useState(null);
  const [busy, setBusy] = useState('');

  const afterEmail = (res, who, done) => {
    if (res.emailSent) toast.success(done);
    else if (res.link) setLinkInfo({ ...who, link: res.link, reason: res.reason, invite: /set-password/.test(res.link) });
  };

  const act = async (p, action, { ask, done }) => {
    if (ask && !(await confirm(ask))) return;
    setBusy(`${p._id}:${action}`);
    try {
      const res = await api.post(`/admin/projects/${p._id}/${action}`);
      if (action === 'resend-invite') afterEmail(res, p.developer, `A new invitation was sent to ${p.developer.email}`);
      else toast.success(done);
      reload();
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    } finally {
      setBusy('');
    }
  };

  return (
    <Guard perm="users:read">
      <Seo title="Projects" noindex />
      <PageHeader
        title="Projects"
        description="Invite the developer of a product. They connect their own Claude to MAAC0, and Claude reads their project and fills in the product form for them. You review it before anything goes on the website."
        actions={canWrite && <Button onClick={() => setCreating(true)}>+ New project</Button>}
      />
      <ol className="mb-6 grid gap-3 text-sm sm:grid-cols-3">
        {[
          ['1. You invite', 'Create a project and add the developer’s name and email. They get an email to choose a password.'],
          ['2. Their Claude fills it in', 'They open the product, press “Connect with Claude” and paste one command. Claude reads their code and fills in the form.'],
          ['3. You approve', 'When they send it for review, it appears under “Waiting for review”. Nothing changes on the website before you approve it.'],
        ].map(([t, d]) => (
          <li key={t} className="card p-4">
            <p className="font-semibold">{t}</p>
            <p className="mt-1 text-muted">{d}</p>
          </li>
        ))}
      </ol>

      {error ? (
        <AdminError error={error} onRetry={reload} />
      ) : !data ? (
        <LoadingBlock />
      ) : !data.items.length ? (
        <EmptyState title="No projects yet" action={canWrite && <Button onClick={() => setCreating(true)}>+ New project</Button>}>
          Create a project to invite the developer of a product.
        </EmptyState>
      ) : (
        <TableCard>
          <thead>
            <tr>
              <th>Project</th>
              <th>Developer</th>
              <th>Progress</th>
              <th>Claude</th>
              <th>Last used</th>
              <th className="text-right">Options</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((p) => (
              <tr key={p._id} data-project={p.product.name}>
                <td>
                  <span className="flex items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-sage">{p.product.logo ? <Img src={p.product.logo} alt="" className="h-full w-full object-contain" /> : p.product.name?.[0]}</span>
                    <span>
                      <span className="block font-medium">{p.product.name}</span>
                      <span className="block text-xs text-muted">
                        {p.product.category ? `${p.product.category} · ` : ''}
                        {p.product.status === 'published' ? 'Live on the website' : 'Hidden'}
                      </span>
                    </span>
                  </span>
                </td>
                <td>
                  {p.developer ? (
                    <>
                      {p.developer.name}
                      <span className="block text-xs text-muted">{p.developer.email}</span>
                    </>
                  ) : (
                    <span className="text-muted">No developer</span>
                  )}
                </td>
                <td>
                  <StatusBadge status={STATUS_COLOR[p.status] || 'closed'} label={p.statusLabel} />
                  <Steps project={p} />
                </td>
                <td>
                  {p.claude.on ? (
                    <>
                      <span className="font-medium text-[#204d3b]">On</span>
                      <span className="block text-xs text-muted">{p.claude.lastUsedAt ? `Used ${timeAgo(p.claude.lastUsedAt)}` : 'Key made, not used yet'}</span>
                    </>
                  ) : (
                    <span className="text-muted">Off</span>
                  )}
                </td>
                <td className="text-muted">{p.lastUsedAt ? timeAgo(p.lastUsedAt) : 'Not yet'}</td>
                <td className="text-right">
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <Link to={`/admin/reviews/${p.product._id}`} className={cx('btn btn-sm', p.status === 'submitted' ? 'btn-dark' : 'btn-secondary')}>
                      Open review
                    </Link>
                    {canWrite && p.developer?.invitePending && (
                      <Button size="sm" variant="secondary" loading={busy === `${p._id}:resend-invite`} onClick={() => act(p, 'resend-invite', {})}>
                        Resend invitation
                      </Button>
                    )}
                    {canWrite && p.claude.on && (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busy === `${p._id}:turn-off-claude`}
                        onClick={() =>
                          act(p, 'turn-off-claude', {
                            done: 'The Claude connection is turned off',
                            ask: { title: 'Turn off the Claude connection?', message: `${p.developer?.name || 'The developer'}’s Claude can no longer change ${p.product.name}. They can make a new key on their product page if they need it again.`, confirmLabel: 'Turn off', danger: true },
                          })
                        }
                      >
                        Turn off Claude
                      </Button>
                    )}
                    {canWrite && p.developer && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-[#b42318]"
                        loading={busy === `${p._id}:remove-developer`}
                        onClick={() =>
                          act(p, 'remove-developer', {
                            done: 'The developer was removed from this project',
                            ask: {
                              title: `Remove ${p.developer.name}?`,
                              message: `${p.developer.name} can no longer see or change ${p.product.name}, and their Claude connection stops working.${p.developer.invitePending ? ' Their invitation is cancelled if this was their only product.' : ''} The product and its form stay as they are.`,
                              confirmLabel: 'Remove developer',
                              danger: true,
                            },
                          })
                        }
                      >
                        Remove developer
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </TableCard>
      )}
      {creating && (
        <NewProject
          onClose={() => setCreating(false)}
          onCreated={(res, form) => {
            setCreating(false);
            reload();
            afterEmail(res, { name: form.developerName, email: form.developerEmail }, `Project created. We emailed ${form.developerEmail}.`);
            if (!res.emailSent && !res.link) toast.success('Project created');
          }}
        />
      )}
      {linkInfo && <LinkModal info={linkInfo} onClose={() => setLinkInfo(null)} />}
    </Guard>
  );
}

/** Small progress dots: Invited → … → Approved. */
function Steps({ project: p }) {
  if (p.step < 0) return null;
  return (
    <span className="mt-1.5 flex gap-1" aria-hidden="true" title={p.steps.join(' → ')}>
      {p.steps.map((s, i) => (
        <span key={s} className={cx('h-1.5 w-4 rounded-full', i <= p.step ? 'bg-[#4f7a28]' : 'bg-line')} />
      ))}
    </span>
  );
}

const MODE_OPTIONS = [
  { value: 'new', label: 'A new product (hidden until you make it live)' },
  { value: 'existing', label: 'A product already on MAAC0' },
];

function NewProject({ onClose, onCreated }) {
  const onAuthErr = useAuthAware();
  const options = useOptions();
  const [form, setForm] = useState({ mode: 'new', name: '', category: '', product: '', developerName: '', developerEmail: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const fields = [
    { name: 'mode', label: 'Which product is it for?', type: 'select', options: MODE_OPTIONS, full: true },
    { name: 'name', label: 'Product name', type: 'text', max: 120, full: true, placeholder: 'For example: Nexora', showIf: (v) => v.mode === 'new' },
    { name: 'category', label: 'Category (optional)', type: 'ref', source: 'categories', empty: '— No category yet —', full: true, showIf: (v) => v.mode === 'new' },
    { name: 'product', label: 'Product', type: 'ref', source: 'products', empty: '— Choose a product —', full: true, showIf: (v) => v.mode === 'existing' },
    { name: 'developerName', label: 'Developer’s name', type: 'text', max: 120, full: true },
    { name: 'developerEmail', label: 'Developer’s email', type: 'email', full: true, hint: 'We email them a link to choose a password. Use their own email address.' },
  ];
  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (form.mode === 'new' && !form.name.trim()) errs.name = 'Please write the name of the product';
    if (form.mode === 'existing' && !form.product) errs.product = 'Please choose a product';
    if (!form.developerName.trim()) errs.developerName = 'Please write the developer’s name';
    if (!/^\S+@\S+\.\S+$/.test(form.developerEmail.trim())) errs.developerEmail = 'Please enter a valid email address, like name@company.com';
    if (Object.keys(errs).length) return setErrors(errs);
    setSaving(true);
    setErrors({});
    const body = { developerName: form.developerName, developerEmail: form.developerEmail, ...(form.mode === 'new' ? { name: form.name, category: form.category } : { product: form.product }) };
    try {
      const res = await api.post('/admin/projects', body);
      if (form.mode === 'new') options.refresh?.();
      onCreated(res, form);
    } catch (err) {
      onAuthErr(err);
      setErrors(Object.keys(err.fieldErrors || {}).length ? err.fieldErrors : { developerEmail: err.message });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal title="New project" onClose={onClose} size="sm">
      <form onSubmit={submit} className="grid gap-4" noValidate>
        <p className="text-sm text-muted">The developer is invited as a “Product owner”: they only see this product’s form. In the email we tell them to use “Connect with Claude” after choosing a password. We never send keys by email.</p>
        <FormFields fields={fields} value={form} onChange={setForm} errors={errors} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Create and invite
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Shown when the email could not be sent: the admin copies the link and sends it themselves. */
function LinkModal({ info, onClose }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(info.link);
      toast.success('Link copied');
    } catch {
      toast.info('Select the link and copy it with Ctrl+C (or ⌘+C on a Mac).');
    }
  };
  return (
    <Modal title="Send this link yourself" onClose={onClose} size="sm">
      <div className="grid gap-4">
        <p className="rounded-xl border border-[#f1d9a6] bg-[#fdf6e7] p-3 text-sm">
          {info.reason === 'not_configured' ? 'This website is not set up to send emails yet, so no email was sent.' : 'We tried to send the email, but it did not work.'} Copy the link below and send it to {info.name} yourself, for example by email or chat.
        </p>
        <label className="label">
          <span>Link for {info.email}</span>
          <textarea className="input font-mono text-xs" rows={3} readOnly value={info.link} onFocus={(e) => e.target.select()} data-invite-link />
          <small className="text-xs text-muted">
            {info.invite ? `It works once, for 7 days. Only send it to ${info.email}: anyone with the link can choose the password.` : 'It opens their product after they sign in.'} Then they use “Connect with Claude” on the product page.
          </small>
        </label>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button onClick={copy}>Copy link</Button>
        </div>
      </div>
    </Modal>
  );
}
