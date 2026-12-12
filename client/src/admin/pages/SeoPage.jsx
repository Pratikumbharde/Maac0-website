import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useApi } from '@/lib/hooks';
import { EmptyState, LoadingBlock } from '@/components/ui';
import Seo from '@/components/Seo';
import { PageHeader, StatusBadge, TableCard } from '../ui';
import { AdminError, Guard } from '../guards';

/** Map an SEO overview item type to its admin editor route. */
const EDITORS = {
  product: 'products',
  category: 'categories',
  solution: 'solutions',
  integration: 'integrations',
  demo: 'demos',
  page: 'pages',
  blog: 'blog',
  blogpost: 'blog',
  resource: 'blog',
  casestudy: 'case-studies',
  'case-study': 'case-studies',
};
const editorFor = (type = '') => {
  const t = String(type).toLowerCase().replace(/s$/, '').replace(/_/g, '');
  return EDITORS[t] || EDITORS[String(type).toLowerCase()];
};

export default function SeoPage() {
  return (
    <Guard perm="seo:read">
      <SeoOverview />
    </Guard>
  );
}

function SeoOverview() {
  const { data, error, reload } = useApi('/admin/seo');
  const [type, setType] = useState('');
  const [onlyIssues, setOnlyIssues] = useState(true);
  const [q, setQ] = useState('');
  const items = data?.items || [];
  const types = useMemo(() => [...new Set(items.map((i) => i.type))], [items]);
  const shown = items.filter(
    (i) => (!type || i.type === type) && (!onlyIssues || i.issues?.length) && (!q || `${i.name} ${i.path}`.toLowerCase().includes(q.toLowerCase())),
  );
  const withIssues = items.filter((i) => i.issues?.length).length;

  return (
    <>
      <Seo title="Google & sharing" noindex />
      <PageHeader
        title="Google & sharing (SEO)"
        description="How each page of your website shows up in Google. To fix something, click “Fix this” and open the “Google & sharing” tab."
        actions={
          <>
            <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
              List of pages for Google ↗
            </a>
            <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
              Rules for search engines ↗
            </a>
            <Link to="/admin/settings?tab=seo" className="btn btn-dark">
              Standard Google settings
            </Link>
          </>
        }
      />
      {error ? (
        <AdminError error={error} onRetry={reload} />
      ) : !data ? (
        <LoadingBlock />
      ) : (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <div className="card p-4">
              <span className="text-xs text-muted">Pages Google can show</span>
              <p className="text-3xl font-medium tabular-nums">{items.length}</p>
            </div>
            <div className="card p-4">
              <span className="text-xs text-muted">Pages that need attention</span>
              <p className="text-3xl font-medium tabular-nums text-[#b25e09]">{withIssues}</p>
            </div>
            <div className="card p-4">
              <span className="text-xs text-muted">Pages that look good</span>
              <p className="text-3xl font-medium tabular-nums text-moss">{items.length - withIssues}</p>
            </div>
          </div>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <input className="input max-w-xs" type="search" placeholder="Search" aria-label="Search pages" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className="input w-auto" aria-label="Kind of page" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">All kinds of pages</option>
              {types.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} /> Only show pages that need attention
            </label>
          </div>
          {shown.length === 0 ? (
            <EmptyState title={onlyIssues ? 'Nothing needs attention' : 'Nothing to show'}>{onlyIssues ? 'Every page has a title and description for Google.' : ''}</EmptyState>
          ) : (
            <TableCard>
              <thead>
                <tr>
                  <th>Page</th>
                  <th>Kind</th>
                  <th>Title and description shown in Google</th>
                  <th>Needs attention</th>
                  <th className="text-right">Fix</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((i) => {
                  const editor = editorFor(i.type);
                  return (
                    <tr key={`${i.type}-${i._id}`}>
                      <td>
                        <span className="font-medium">{i.name}</span>
                        <span className="block text-xs text-muted">
                          {i.path ? (
                            <a href={i.path} target="_blank" rel="noopener noreferrer" className="hover:underline">
                              {i.path}
                            </a>
                          ) : (
                            `/${i.slug || ''}`
                          )}
                        </span>
                        {i.status && <StatusBadge status={i.status} />}
                      </td>
                      <td className="capitalize">{i.type}</td>
                      <td className="max-w-sm">
                        <span className="block truncate">{i.seo?.title || <em className="text-muted">Uses the name</em>}</span>
                        <span className="block truncate text-xs text-muted">{i.seo?.description || '—'}</span>
                      </td>
                      <td>
                        {i.issues?.length ? (
                          <ul className="grid gap-0.5 text-xs text-[#b25e09]">
                            {i.issues.map((x) => (
                              <li key={x}>⚠ {x}</li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-xs font-semibold text-moss">✓ Looks good</span>
                        )}
                      </td>
                      <td className="text-right">
                        {editor ? (
                          <Link to={`/admin/${editor}/${i._id}`} className="btn btn-secondary btn-sm">
                            Fix this
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </TableCard>
          )}
        </>
      )}
    </>
  );
}
