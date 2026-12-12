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
      <Seo title="Audit log" noindex />
      <PageHeader title="Audit log" description="A record of sign-ins and every change made in the admin panel." />
      <div className="mb-4 flex flex-wrap gap-2">
        <select className="input w-auto" aria-label="Action" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>
          <option value="">Action: all</option>
          {ACTIONS.map((a) => (
            <option key={a} value={a}>
              {a.replace('_', ' ')}
            </option>
          ))}
        </select>
        <select className="input w-auto" aria-label="Area" value={resource} onChange={(e) => { setResource(e.target.value); setPage(1); }}>
          <option value="">Area: all</option>
          {RESOURCES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <AdminError error={error} onRetry={reload} />
      ) : !data ? (
        <LoadingBlock />
      ) : data.items.length === 0 ? (
        <EmptyState title="No audit entries" />
      ) : (
        <div className={loading ? 'opacity-60' : ''}>
          <TableCard>
            <thead>
              <tr>
                <th>When</th>
                <th>User</th>
                <th>Action</th>
                <th>Area</th>
                <th>Details</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((a) => (
                <tr key={a._id}>
                  <td className="whitespace-nowrap text-muted">{formatDateTime(a.createdAt)}</td>
                  <td>{a.user?.name || a.userEmail || '—'}</td>
                  <td>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ACTION_STYLE[a.action] || 'bg-sage'}`}>{a.action}</span>
                  </td>
                  <td>{a.resource || '—'}</td>
                  <td className="max-w-md truncate" title={a.summary}>
                    {a.summary || a.resourceId || '—'}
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
