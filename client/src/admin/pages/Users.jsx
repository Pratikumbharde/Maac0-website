import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Button, EmptyState, LoadingBlock, cx } from '@/components/ui';
import Seo from '@/components/Seo';
import { FormFields } from '../fields';
import { Modal, PageHeader, StatusBadge, TableCard, Tabs } from '../ui';
import { AdminError, Guard, useAuthAware } from '../guards';
import { useAuth, useConfirm, useOptions, useToast } from '../providers';
import { idOf, timeAgo } from '../lib';

const listOf = (d) => (Array.isArray(d) ? d : d?.items || []);

export default function UsersPage() {
  const [tab, setTab] = useState('users');
  return (
    <Guard perm="users:read">
      <Seo title="Team members" noindex />
      <PageHeader title="Team members" description="Who can sign in to this admin, and what each person is allowed to see and change." />
      <Tabs
        tabs={[
          { key: 'users', label: 'People' },
          { key: 'roles', label: 'Access levels' },
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === 'users' ? <UsersTab /> : <RolesTab />}
    </Guard>
  );
}

/* ---------------- Users ---------------- */
function UsersTab() {
  const { can, user: me } = useAuth();
  const canWrite = can('users:write');
  const toast = useToast();
  const confirm = useConfirm();
  const onAuthErr = useAuthAware();
  const options = useOptions();
  const users = useApi('/admin/users?limit=200');
  const roles = useApi('/admin/roles');
  const [editing, setEditing] = useState(null); // user object or {} for new
  const [inviting, setInviting] = useState(false);
  const [linkInfo, setLinkInfo] = useState(null); // { name, email, link, reason } when the invitation email could not be sent
  const [busyId, setBusyId] = useState('');

  const afterInvite = (res, verb) => {
    if (res.emailSent) toast.success(`${verb} to ${res.user.email}`);
    else setLinkInfo({ name: res.user.name, email: res.user.email, link: res.link, reason: res.reason });
  };
  const resend = async (u) => {
    setBusyId(u._id);
    try {
      afterInvite(await api.post(`/admin/users/${u._id}/resend-invite`), 'A new invitation was sent');
      users.reload();
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    } finally {
      setBusyId('');
    }
  };
  const cancelInvite = async (u) => {
    const ok = await confirm({ title: 'Cancel this invitation?', message: `The link sent to ${u.email} will stop working and ${u.name} is removed from the team list. You can invite them again later.`, confirmLabel: 'Cancel invitation', danger: true });
    if (!ok) return;
    try {
      await api.post(`/admin/users/${u._id}/cancel-invite`);
      toast.success('Invitation cancelled');
      users.reload();
      options.refresh();
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    }
  };

  const roleList = listOf(roles.data);
  const roleName = (r) => (r && typeof r === 'object' ? r.name : roleList.find((x) => x._id === r)?.name) || '—';

  const remove = async (u) => {
    const ok = await confirm({ title: 'Remove this team member?', message: `${u.name} (${u.email}) will not be able to sign in any more.`, confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    try {
      await api.del(`/admin/users/${u._id}`);
      toast.success('Team member removed');
      users.reload();
      options.refresh();
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    }
  };

  if (users.error) return <AdminError error={users.error} onRetry={users.reload} />;
  if (!users.data) return <LoadingBlock />;
  const list = listOf(users.data);

  return (
    <>
      {canWrite && (
        <div className="mb-4 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => setEditing({})} title="You choose their first password and give it to them yourself">
            Add with a password
          </Button>
          <Button onClick={() => setInviting(true)}>+ Invite someone</Button>
        </div>
      )}
      {list.length === 0 ? (
        <EmptyState title="No team members yet" />
      ) : (
        <TableCard>
          <thead>
            <tr>
              <th>Name</th>
              <th>Access level</th>
              <th>Can sign in?</th>
              <th>Last signed in</th>
              <th className="text-right">Options</th>
            </tr>
          </thead>
          <tbody>
            {list.map((u) => (
              <tr key={u._id}>
                <td>
                  <span className="font-medium">{u.name}</span>
                  {u._id === me?._id && <span className="ml-2 rounded-full bg-lime px-2 text-[10px] font-bold text-on-lime">YOU</span>}
                  <span className="block text-xs text-muted">{u.email}</span>
                </td>
                <td>
                  {roleName(u.role)}
                  {u.role?.key === 'product_owner' && <span className="block text-xs text-muted">{(u.products || []).map((p) => p?.name || 'Removed product').join(', ') || 'No product linked'}</span>}
                </td>
                <td>
                  {u.invitePending ? (
                    <StatusBadge status="pending" label="Invited" />
                  ) : (
                    <StatusBadge status={u.active === false ? 'archived' : 'published'} label={u.active === false ? 'Switched off' : 'Yes'} />
                  )}
                  {u.invitePending && u.invitedAt && <span className="mt-0.5 block text-xs text-muted">Invited {timeAgo(u.invitedAt)}, no password yet</span>}
                </td>
                <td className="text-muted">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Never'}</td>
                <td className="text-right whitespace-nowrap">
                  {canWrite ? (
                    <>
                      {u.invitePending && (
                        <>
                          <Button variant="dark" size="sm" loading={busyId === u._id} onClick={() => resend(u)}>
                            Send invite again
                          </Button>
                          <button className="btn btn-ghost btn-sm text-[#b42318]" onClick={() => cancelInvite(u)}>
                            Cancel invite
                          </button>
                        </>
                      )}
                      <button className="btn btn-secondary btn-sm" onClick={() => setEditing(u)}>
                        Edit
                      </button>
                      {u._id !== me?._id && !u.invitePending && (
                        <button className="btn btn-ghost btn-sm text-[#b42318]" onClick={() => remove(u)}>
                          Remove
                        </button>
                      )}
                    </>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </TableCard>
      )}
      {inviting && (
        <InviteForm
          roles={roleList}
          onClose={() => setInviting(false)}
          onSent={(res) => {
            setInviting(false);
            users.reload();
            options.refresh();
            afterInvite(res, 'Invitation sent');
          }}
        />
      )}
      {linkInfo && <InviteLink info={linkInfo} onClose={() => setLinkInfo(null)} />}
      {editing && (
        <UserForm
          user={editing}
          roles={roleList}
          isSelf={editing._id === me?._id}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            users.reload();
            options.refresh();
          }}
        />
      )}
    </>
  );
}

function UserForm({ user, roles, isSelf, onClose, onSaved }) {
  const toast = useToast();
  const onAuthErr = useAuthAware();
  const isNew = !user._id;
  const [form, setForm] = useState({ name: user.name || '', email: user.email || '', password: '', role: idOf(user.role) || roles.find((r) => r.key === 'content_manager')?._id || '', active: user.active !== false, products: (user.products || []).map(idOf) });
  const ownerRoleId = roles.find((r) => r.key === 'product_owner')?._id;
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const fields = [
    { name: 'name', label: 'Full name', type: 'text', full: true },
    { name: 'email', label: 'Email address', type: 'email', full: true, hint: 'They use this to sign in.' },
    { name: 'password', label: isNew ? 'First password' : 'New password', type: 'password', full: true, hint: isNew ? 'At least 10 characters. Give it to them in person or by phone, and ask them to change it after signing in.' : 'Leave empty to keep their current password.' },
    { name: 'role', label: 'Access level', type: 'select', options: roles.map((r) => ({ value: r._id, label: r.name })), empty: '— Choose an access level —', full: true, disabled: isSelf, hint: isSelf ? 'You can’t change your own access level.' : 'Decides what this person can see and change.' },
    PRODUCTS_FIELD(ownerRoleId),
    { name: 'active', label: 'Allowed to sign in', type: 'toggle', hint: user.invitePending ? 'This person has not accepted the invitation yet. They can sign in once they choose a password.' : 'Switch off to stop this person signing in, without deleting them.', disabled: isSelf || user.invitePending },
  ];

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.name.trim()) errs.name = 'Please enter a name';
    if (!form.email.trim()) errs.email = 'Please enter an email address';
    if (!form.role) errs.role = 'Please choose an access level';
    if ((isNew || form.password) && form.password.length < 10) errs.password = 'Use at least 10 characters';
    if (form.role === ownerRoleId && !form.products.length) errs.products = 'Please choose at least one product';
    if (Object.keys(errs).length) return setErrors(errs);
    setSaving(true);
    setErrors({});
    try {
      const payload = { name: form.name, email: form.email, role: form.role, active: form.active, ...(form.role === ownerRoleId && { products: form.products }) };
      if (form.password) payload.password = form.password;
      if (isNew) await api.post('/admin/users', payload);
      else await api.put(`/admin/users/${user._id}`, payload);
      toast.success(isNew ? 'Team member added' : 'Changes saved');
      onSaved();
    } catch (err) {
      onAuthErr(err);
      setErrors(Object.keys(err.fieldErrors || {}).length ? err.fieldErrors : { [/product/i.test(err.message) ? 'products' : 'email']: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={isNew ? 'Add a team member' : `Edit ${user.name}`} onClose={onClose} size="sm">
      <form onSubmit={submit} className="grid gap-4" noValidate>
        <FormFields fields={fields} value={form} onChange={setForm} errors={errors} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {isNew ? 'Add team member' : 'Save'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Product picker, shown only for the Product owner access level. */
const PRODUCTS_FIELD = (ownerRoleId) => ({
  name: 'products',
  label: 'Their product(s)',
  type: 'refs',
  source: 'products',
  itemName: 'product',
  showIf: (v) => !!ownerRoleId && v.role === ownerRoleId,
  hint: 'They will only see these products, in a simple form, and can send changes for review. Nothing goes on the website until someone approves it.',
});

const ROLE_HELP = {
  product_owner: 'Someone from a product team. They only see a simple form for their own product(s).',
};

function InviteForm({ roles, onClose, onSent }) {
  const onAuthErr = useAuthAware();
  const ownerRoleId = roles.find((r) => r.key === 'product_owner')?._id;
  const [form, setForm] = useState({ name: '', email: '', role: ownerRoleId || '', products: [] });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const role = roles.find((r) => r._id === form.role);
  const fields = [
    { name: 'name', label: 'Full name', type: 'text', full: true },
    { name: 'email', label: 'Email address', type: 'email', full: true, hint: 'We send the invitation here. They also use it to sign in.' },
    { name: 'role', label: 'Access level', type: 'select', options: roles.map((r) => ({ value: r._id, label: r.name })), empty: '— Choose an access level —', full: true, hint: ROLE_HELP[role?.key] || role?.description || 'Decides what this person can see and change.' },
    PRODUCTS_FIELD(ownerRoleId),
  ];
  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.name.trim()) errs.name = 'Please enter a name';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errs.email = 'Please enter a valid email address, like name@company.com';
    if (!form.role) errs.role = 'Please choose an access level';
    if (form.role === ownerRoleId && !form.products.length) errs.products = 'Please choose at least one product';
    if (Object.keys(errs).length) return setErrors(errs);
    setSaving(true);
    setErrors({});
    try {
      const res = await api.post('/admin/users/invite', { name: form.name, email: form.email, role: form.role, ...(form.role === ownerRoleId && { products: form.products }) });
      onSent(res);
    } catch (err) {
      onAuthErr(err);
      setErrors(Object.keys(err.fieldErrors || {}).length ? err.fieldErrors : { [/product/i.test(err.message) ? 'products' : 'email']: err.message });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal title="Invite someone" onClose={onClose} size="sm">
      <form onSubmit={submit} className="grid gap-4" noValidate>
        <p className="text-sm text-muted">We email them a link to choose their own password. The link works once, for 7 days.</p>
        <FormFields fields={fields} value={form} onChange={setForm} errors={errors} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Send invitation
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Shown when the invitation email could not be sent: the admin copies the link and sends it themselves. */
function InviteLink({ info, onClose }) {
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
          {info.reason === 'not_configured'
            ? 'This website is not set up to send emails yet, so no email was sent.'
            : 'We tried to send the email, but it did not work.'}{' '}
          {info.name} is on the team list as “Invited”. Copy the link below and send it to them yourself, for example by email or chat.
        </p>
        <label className="label">
          <span>Link for {info.email}</span>
          <textarea className="input font-mono text-xs" rows={3} readOnly value={info.link} onFocus={(e) => e.target.select()} />
          <small className="text-xs text-muted">It works once, for 7 days. Only send it to {info.email}: anyone with the link can choose the password.</small>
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

/* ---------------- Roles ---------------- */
function RolesTab() {
  const { can } = useAuth();
  const canWrite = can('users:write');
  const toast = useToast();
  const confirm = useConfirm();
  const onAuthErr = useAuthAware();
  const roles = useApi('/admin/roles');
  const perms = useApi('/admin/permissions');
  const [editing, setEditing] = useState(null);

  const remove = async (r) => {
    const ok = await confirm({ title: 'Delete this access level?', message: `First give everyone who has “${r.name}” a different access level. Then it can be deleted.`, confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    try {
      await api.del(`/admin/roles/${r._id}`);
      toast.success('Access level deleted');
      roles.reload();
    } catch (e) {
      onAuthErr(e);
      toast.error(e);
    }
  };

  if (roles.error) return <AdminError error={roles.error} onRetry={roles.reload} />;
  if (perms.error) return <AdminError error={perms.error} onRetry={perms.reload} />;
  if (!roles.data || !perms.data) return <LoadingBlock />;
  const list = listOf(roles.data);

  return (
    <>
      {canWrite && (
        <div className="mb-4 flex justify-end">
          <Button onClick={() => setEditing({ key: '', name: '', description: '', permissions: [] })}>+ Add an access level</Button>
        </div>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {list.map((r) => (
          <li key={r._id} className="card flex flex-col gap-2 p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-semibold">{r.name}</h3>
              </div>
              {r.system && <span className="rounded-full bg-sage px-2.5 py-0.5 text-[11px] font-semibold">Built in</span>}
            </div>
            {r.description && <p className="text-sm text-muted">{r.description}</p>}
            <p className="text-xs">{r.permissions?.includes('*') ? 'Full access to everything' : r.key === 'product_owner' ? 'Only their own product(s), in a simple form' : `Allowed ${r.permissions?.length || 0} things`}</p>
            {canWrite && (
              <div className="mt-auto flex gap-2 pt-2">
                <button className="btn btn-secondary btn-sm" onClick={() => setEditing(r)}>
                  {r.key === 'super_admin' || r.key === 'product_owner' ? 'View' : 'Change what it allows'}
                </button>
                {!r.system && (
                  <button className="btn btn-ghost btn-sm text-[#b42318]" onClick={() => remove(r)}>
                    Delete
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {editing && (
        <RoleForm
          role={editing}
          resources={perms.data.resources || {}}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            roles.reload();
          }}
        />
      )}
    </>
  );
}

function RoleForm({ role, resources, onClose, onSaved }) {
  const toast = useToast();
  const onAuthErr = useAuthAware();
  const isNew = !role._id;
  const locked = role.key === 'super_admin' || role.key === 'product_owner';
  const [form, setForm] = useState({ key: role.key || '', name: role.name || '', description: role.description || '', permissions: role.permissions || [] });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = new Set(form.permissions);
  const all = set.has('*');

  useEffect(() => {
    if (isNew && form.name && !role.key) setForm((f) => ({ ...f, key: f.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.name]);

  const togglePerm = (perm, on) => {
    const next = new Set(form.permissions);
    if (on) next.add(perm);
    else next.delete(perm);
    // write implies read
    if (on && perm.endsWith(':write')) next.add(perm.replace(':write', ':read'));
    if (!on && perm.endsWith(':read')) next.delete(perm.replace(':read', ':write'));
    setForm({ ...form, permissions: [...next] });
  };
  const setColumn = (suffix, on) => {
    const next = new Set(form.permissions);
    Object.keys(resources).forEach((r) => {
      if (on) {
        next.add(`${r}:${suffix}`);
        if (suffix === 'write') next.add(`${r}:read`);
      } else {
        next.delete(`${r}:${suffix}`);
        if (suffix === 'read') next.delete(`${r}:write`);
      }
    });
    setForm({ ...form, permissions: [...next] });
  };

  const submit = async (e) => {
    e.preventDefault();
    if (locked) return onClose();
    setSaving(true);
    setErrors({});
    try {
      const payload = { key: form.key, name: form.name, description: form.description, permissions: form.permissions };
      if (isNew) await api.post('/admin/roles', payload);
      else await api.put(`/admin/roles/${role._id}`, payload);
      toast.success('Access level saved');
      onSaved();
    } catch (err) {
      onAuthErr(err);
      setErrors(Object.keys(err.fieldErrors || {}).length ? err.fieldErrors : { name: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={isNew ? 'New access level' : `Access level: ${role.name}`} onClose={onClose} size="lg">
      <form onSubmit={submit} className="grid gap-5">
        <FormFields
          fields={[
            { name: 'name', label: 'Name', type: 'text', disabled: locked, placeholder: 'For example: Marketing team' },
            { name: 'key', label: 'Short code', type: 'text', hint: 'Filled in for you from the name. Small letters, numbers and _ only.', disabled: locked || role.system },
            { name: 'description', label: 'Description', type: 'textarea', rows: 2, disabled: locked },
          ]}
          value={form}
          onChange={setForm}
          errors={errors}
        />
        {locked ? (
          <p className="rounded-xl bg-sage p-3 text-sm">
            {role.key === 'product_owner'
              ? 'Product owners are people from a product team. After signing in they only see “My products”: one simple form for each product linked to them, which they send to your team for review. They can upload pictures for it, and nothing else. This can’t be changed.'
              : 'Super Admins can always see and change everything. This can’t be changed.'}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[420px] text-sm">
              <thead className="bg-sage/60 text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th className="px-3 py-2 text-left">Part of the admin</th>
                  {['read', 'write'].map((s) => (
                    <th key={s} className="px-3 py-2 text-center">
                      <span className="block">{s === 'read' ? 'Can see' : 'Can change'}</span>
                      <span className="flex justify-center gap-1 text-[10px] normal-case">
                        <button type="button" className="underline" onClick={() => setColumn(s, true)}>
                          tick all
                        </button>
                        /
                        <button type="button" className="underline" onClick={() => setColumn(s, false)}>
                          untick all
                        </button>
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(resources).map(([key, label]) => (
                  <tr key={key} className="border-t border-line">
                    <th scope="row" className="px-3 py-2 text-left font-medium">
                      {label}
                    </th>
                    {['read', 'write'].map((s) => {
                      const perm = `${key}:${s}`;
                      return (
                        <td key={s} className="px-3 py-2 text-center">
                          <input
                            type="checkbox"
                            className={cx('h-4 w-4 accent-[#78952a]')}
                            aria-label={`${label}: ${s === 'read' ? 'view' : 'edit'}`}
                            checked={all || set.has(perm)}
                            disabled={all}
                            onChange={(e) => togglePerm(perm, e.target.checked)}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {locked ? 'Close' : 'Cancel'}
          </Button>
          {!locked && (
            <Button type="submit" loading={saving}>
              Save access level
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
