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
      <Seo title="Users & roles" noindex />
      <PageHeader title="Users & roles" description="Admin accounts and role-based permissions. Permissions are enforced by the backend." />
      <Tabs
        tabs={[
          { key: 'users', label: 'Users' },
          { key: 'roles', label: 'Roles & permissions' },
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

  const roleList = listOf(roles.data);
  const roleName = (r) => (r && typeof r === 'object' ? r.name : roleList.find((x) => x._id === r)?.name) || '—';

  const remove = async (u) => {
    const ok = await confirm({ title: 'Delete user?', message: `${u.name} (${u.email}) will lose access immediately.`, confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    try {
      await api.del(`/admin/users/${u._id}`);
      toast.success('User deleted');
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
        <div className="mb-4 flex justify-end">
          <Button onClick={() => setEditing({})}>+ Invite user</Button>
        </div>
      )}
      {list.length === 0 ? (
        <EmptyState title="No users" />
      ) : (
        <TableCard>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Status</th>
              <th>Last sign-in</th>
              <th className="text-right">Actions</th>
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
                <td>{roleName(u.role)}</td>
                <td>
                  <StatusBadge status={u.active === false ? 'archived' : 'published'} label={u.active === false ? 'Disabled' : 'Active'} />
                </td>
                <td className="text-muted">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Never'}</td>
                <td className="text-right whitespace-nowrap">
                  {canWrite ? (
                    <>
                      <button className="btn btn-secondary btn-sm" onClick={() => setEditing(u)}>
                        Edit
                      </button>
                      {u._id !== me?._id && (
                        <button className="btn btn-ghost btn-sm text-[#b42318]" onClick={() => remove(u)}>
                          Delete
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
  const [form, setForm] = useState({ name: user.name || '', email: user.email || '', password: '', role: idOf(user.role) || roles.find((r) => r.key === 'content_manager')?._id || '', active: user.active !== false });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const fields = [
    { name: 'name', label: 'Full name', type: 'text', full: true },
    { name: 'email', label: 'Email', type: 'email', full: true },
    { name: 'password', label: isNew ? 'Initial password' : 'New password', type: 'password', full: true, hint: isNew ? 'At least 10 characters. Share it securely and ask the user to change it.' : 'Leave blank to keep the current password.' },
    { name: 'role', label: 'Role', type: 'select', options: roles.map((r) => ({ value: r._id, label: r.name })), empty: '— Select role —', full: true, disabled: isSelf, hint: isSelf ? 'You cannot change your own role.' : undefined },
    { name: 'active', label: 'Account active', type: 'toggle', hint: 'Disabled users cannot sign in.', disabled: isSelf },
  ];

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.name.trim()) errs.name = 'Required';
    if (!form.email.trim()) errs.email = 'Required';
    if (!form.role) errs.role = 'Select a role';
    if ((isNew || form.password) && form.password.length < 10) errs.password = 'At least 10 characters';
    if (Object.keys(errs).length) return setErrors(errs);
    setSaving(true);
    setErrors({});
    try {
      const payload = { name: form.name, email: form.email, role: form.role, active: form.active };
      if (form.password) payload.password = form.password;
      if (isNew) await api.post('/admin/users', payload);
      else await api.put(`/admin/users/${user._id}`, payload);
      toast.success(isNew ? 'User created' : 'User updated');
      onSaved();
    } catch (err) {
      onAuthErr(err);
      setErrors(Object.keys(err.fieldErrors || {}).length ? err.fieldErrors : { email: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={isNew ? 'Invite user' : `Edit ${user.name}`} onClose={onClose} size="sm">
      <form onSubmit={submit} className="grid gap-4" noValidate>
        <FormFields fields={fields} value={form} onChange={setForm} errors={errors} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {isNew ? 'Create user' : 'Save'}
          </Button>
        </div>
      </form>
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
    const ok = await confirm({ title: 'Delete role?', message: `Users must be moved off “${r.name}” before it can be deleted.`, confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    try {
      await api.del(`/admin/roles/${r._id}`);
      toast.success('Role deleted');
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
          <Button onClick={() => setEditing({ key: '', name: '', description: '', permissions: [] })}>+ New role</Button>
        </div>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {list.map((r) => (
          <li key={r._id} className="card flex flex-col gap-2 p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-semibold">{r.name}</h3>
                <code className="text-xs text-muted">{r.key}</code>
              </div>
              {r.system && <span className="rounded-full bg-sage px-2.5 py-0.5 text-[11px] font-semibold">System role</span>}
            </div>
            {r.description && <p className="text-sm text-muted">{r.description}</p>}
            <p className="text-xs">{r.permissions?.includes('*') ? 'Full access to everything' : `${r.permissions?.length || 0} permissions`}</p>
            {canWrite && (
              <div className="mt-auto flex gap-2 pt-2">
                <button className="btn btn-secondary btn-sm" onClick={() => setEditing(r)}>
                  {r.key === 'super_admin' ? 'View' : 'Edit permissions'}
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
  const locked = role.key === 'super_admin';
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
      toast.success('Role saved');
      onSaved();
    } catch (err) {
      onAuthErr(err);
      setErrors(Object.keys(err.fieldErrors || {}).length ? err.fieldErrors : { name: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={isNew ? 'New role' : `Role: ${role.name}`} onClose={onClose} size="lg">
      <form onSubmit={submit} className="grid gap-5">
        <FormFields
          fields={[
            { name: 'name', label: 'Role name', type: 'text', disabled: locked },
            { name: 'key', label: 'Key', type: 'text', hint: 'Lowercase letters, numbers and underscores.', disabled: locked || role.system },
            { name: 'description', label: 'Description', type: 'textarea', rows: 2, disabled: locked },
          ]}
          value={form}
          onChange={setForm}
          errors={errors}
        />
        {locked ? (
          <p className="rounded-xl bg-sage p-3 text-sm">The Super Admin role always has full access. Its permissions cannot be changed.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[420px] text-sm">
              <thead className="bg-sage/60 text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th className="px-3 py-2 text-left">Area</th>
                  {['read', 'write'].map((s) => (
                    <th key={s} className="px-3 py-2 text-center">
                      <span className="block">{s === 'read' ? 'View' : 'Edit'}</span>
                      <span className="flex justify-center gap-1 text-[10px] normal-case">
                        <button type="button" className="underline" onClick={() => setColumn(s, true)}>
                          all
                        </button>
                        /
                        <button type="button" className="underline" onClick={() => setColumn(s, false)}>
                          none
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
              Save role
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
