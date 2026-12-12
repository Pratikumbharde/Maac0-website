import { useState } from 'react';
import { qs } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { EmptyState, LoadingBlock } from '@/components/ui';
import Seo from '@/components/Seo';
import { formatDateTime } from '@/lib/format';
import { PageHeader, Pagination, TableCard } from '../ui';
import { AdminError, Guard } from '../guards';

const ACTIONS = ['create', 'update', 'delete', 'login', 'logout', 'login_failed', 'export', 'upload'];
const RESOURCES = ['auth', 'products', 'categories', 'sections', 'demos', 'media', 'solutions', 'integrations', 'pricing', 'testimonials', 'caseStudies', 'blog', 'pages', 'leads', 'navigation', 'settings', 'users', 'roles'];
const ACTION_LABELS = { create: 'Added', update: 'Changed', delete: 'Deleted', login: 'Signed in', logout: 'Signed out', login_failed: 'Failed sign-in', export: 'Downloaded', upload: 'Uploaded' };
const AREA_LABELS = {
  auth: 'Signing in',
  products: 'Products',
  categories: 'Categories',
  sections: 'Page sections',
  demos: 'Demos',
  media: 'Pictures & files',
  solutions: 'Solutions',
  integrations: 'Integrations',
  pricing: 'Pricing',
  testimonials: 'Testimonials',
  caseStudies: 'Case studies',
  blog: 'Resources & blog',
  pages: 'Pages',
  leads: 'Enquiries',
  navigation: 'Menus',
  settings: 'Settings',
  users: 'Team members',
  roles: 'Access levels',
};
const ACTION_STYLE = { create: 'bg-[#e5f4c0] text-[#263b20]', update: 'bg-[#dbe9f7] text-[#1f3b57]', delete: 'bg-[#f6dcd8] text-[#7a1c12]', login_failed: 'bg-[#f6dcd8] text-[#7a1c12]' };

export default function AuditPage() {
  return (
    <Guard perm="audit:read">
      <AuditLog />
    </Guard>
  );
}

function AuditLog() {
  const [action, setAction] = useState('');
  const [resource, setResource] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, reload, loading } = useApi(`/admin/audit${qs({ action, resource, page, limit: 50 })}`);

  return (
    <>
      <Seo title="Activity history" noindex />
      <PageHeader title="Activity history" description="Who signed in, and every change made in the admin, newest first." />
      <div className="mb-4 flex flex-wrap gap-2">
        <select className="input w-auto" aria-label="What happened" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>
          <option value="">Everything that happened</option>
          {ACTIONS.map((a) => (
            <option key={a} value={a}>
              {ACTION_LABELS[a] || a}
            </option>
          ))}
        </select>
        <select className="input w-auto" aria-label="Part of the admin" value={resource} onChange={(e) => { setResource(e.target.value); setPage(1); }}>
          <option value="">All parts of the admin</option>
          {RESOURCES.map((r) => (
            <option key={r} value={r}>
              {AREA_LABELS[r] || r}
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <AdminError error={error} onRetry={reload} />
      ) : !data ? (
        <LoadingBlock />
      ) : data.items.length === 0 ? (
        <EmptyState title="Nothing recorded yet">Try choosing “Everything that happened” and “All parts of the admin”.</EmptyState>
      ) : (
        <div className={loading ? 'opacity-60' : ''}>
          <TableCard>
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>What happened</th>
                <th>Where</th>
                <th>Details</th>
                <th>Computer address (IP)</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((a) => (
                <tr key={a._id}>
                  <td className="whitespace-nowrap text-muted">{formatDateTime(a.createdAt)}</td>
                  <td>{a.user?.name || a.userEmail || '—'}</td>
                  <td>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ACTION_STYLE[a.action] || 'bg-sage'}`}>{ACTION_LABELS[a.action] || a.action}</span>
                  </td>
                  <td>{AREA_LABELS[a.resource] || a.resource || '—'}</td>
                  <td className="max-w-md truncate" title={a.summary}>
                    {a.summary || '—'}
                  </td>
                  <td className="text-xs text-muted">{a.ip || '—'}</td>
                </tr>
              ))}
            </tbody>
          </TableCard>
          <Pagination page={data.page} pages={data.pages} total={data.total} onChange={setPage} />
        </div>
      )}
    </>
  );
}
