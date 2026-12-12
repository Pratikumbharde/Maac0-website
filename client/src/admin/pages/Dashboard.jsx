import { Link } from 'react-router';
import { useApi } from '@/lib/hooks';
import { LoadingBlock, Skeleton } from '@/components/ui';
import Seo from '@/components/Seo';
import { ENQUIRY_TYPES } from '@/lib/format';
import { Card, PageHeader, StatusBadge, TableCard } from '../ui';
import { AdminError } from '../guards';
import { useAuth } from '../providers';
import { timeAgo } from '../lib';
import { useReviewCount } from '../portal/shared';

const KPIS = [
  { key: 'products', label: 'All products', icon: '▦', to: '/admin/products' },
  { key: 'published', label: 'Products live on the website', icon: '✓', to: '/admin/products' },
  { key: 'drafts', label: 'Hidden products (drafts)', icon: '✎', to: '/admin/products' },
  { key: 'categories', label: 'Categories', icon: '◇', to: '/admin/categories' },
  { key: 'demoRequests', label: 'Demo requests', icon: '▶', to: '/admin/leads' },
  { key: 'enquiries', label: 'All enquiries', icon: '✉', to: '/admin/leads' },
  { key: 'newLeads', label: 'New enquiries', icon: '♙', to: '/admin/leads' },
];

export default function Dashboard() {
  const { user, can } = useAuth();
  const { data, error, reload } = useApi('/admin/dashboard');
  const reviews = useReviewCount();

  return (
    <>
      <Seo title="Dashboard" noindex />
      <PageHeader
        overline="Admin"
        title="Dashboard"
        description={`Welcome back${user?.name ? `, ${user.name.split(' ')[0]}` : ''}. Here is how your products, enquiries and website are doing.`}
        actions={
          <>
            {can('products:write') && (
              <Link to="/admin/products/new" className="btn btn-dark">
                + Add product
              </Link>
            )}
            {can('leads:read') && (
              <Link to="/admin/leads" className="btn btn-secondary">
                See enquiries
              </Link>
            )}
          </>
        }
      />
      {reviews > 0 && (
        <Link to="/admin/reviews" className="card card-link mb-4 flex flex-wrap items-center gap-3 border-[#b9d3ee] bg-[#eef5fc] p-4 text-[#1f3b57]">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[#dbe9f7] font-bold" aria-hidden="true">
            {reviews}
          </span>
          <span className="flex-1 text-sm">
            <strong>{reviews === 1 ? '1 product is' : `${reviews} products are`} waiting for review.</strong> A product team sent new details. Open to compare and approve.
          </span>
          <span className="btn btn-dark btn-sm">Review →</span>
        </Link>
      )}
      {error ? (
        <AdminError error={error} onRetry={reload} />
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7">
            {KPIS.map((k) => (
              <li key={k.key}>
                <Link to={k.to} className="card card-link flex h-full flex-col gap-2 p-4">
                  <span className="flex items-center justify-between">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-mint-soft text-on-mint" aria-hidden="true">
                      {k.icon}
                    </span>
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-lime text-xs text-on-lime" aria-hidden="true">
                      ↗
                    </span>
                  </span>
                  <span className="text-[13px] font-semibold">{k.label}</span>
                  {data ? <span className="text-3xl font-medium tracking-tight tabular-nums">{data.counts?.[k.key] ?? 0}</span> : <Skeleton className="h-9 w-16" />}
                </Link>
              </li>
            ))}
          </ul>

          <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
            <Card title="Website activity" description="How many times pages were opened in the last 14 days. Visitors are not tracked one by one.">
              {data ? <ActivityChart data={data.activity || []} /> : <LoadingBlock />}
            </Card>
            <Card title="Most visited pages" description="The pages opened most in the last 14 days.">
              {!data ? (
                <LoadingBlock />
              ) : !data.topPages?.length ? (
                <p className="text-sm text-muted">No visits counted yet.</p>
              ) : (
                <ol className="grid gap-1">
                  {data.topPages.map((p) => (
                    <li key={p.path} className="flex items-center justify-between gap-3 border-b border-line py-2 text-sm last:border-0">
                      <a href={p.path} target="_blank" rel="noopener noreferrer" className="truncate hover:underline">
                        {p.path}
                      </a>
                      <span className="tabular-nums text-muted">{p.count}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-semibold">Latest enquiries</h2>
                {can('leads:read') && (
                  <Link to="/admin/leads" className="btn btn-dark btn-sm">
                    View all →
                  </Link>
                )}
              </div>
              {!data ? (
                <LoadingBlock />
              ) : !data.recentLeads?.length ? (
                <div className="card p-6 text-sm text-muted">No enquiries yet. When someone sends a form on your website, it shows up here.</div>
              ) : (
                <TableCard>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Company</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th>Sent</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentLeads.map((l) => (
                      <tr key={l._id}>
                        <td className="font-medium">
                          <Link to={`/admin/leads?open=${l._id}`} className="hover:underline">
                            {l.name}
                          </Link>
                          <span className="block text-xs font-normal text-muted">{l.email}</span>
                        </td>
                        <td>{l.company || '—'}</td>
                        <td>{ENQUIRY_TYPES[l.enquiryType] || l.enquiryType}</td>
                        <td>
                          <StatusBadge status={l.status} />
                        </td>
                        <td className="text-muted">{timeAgo(l.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </TableCard>
              )}
            </section>
            <Card title="Products changed recently">
              {!data ? (
                <LoadingBlock />
              ) : !data.recentProducts?.length ? (
                <p className="text-sm text-muted">No products yet.</p>
              ) : (
                <ul className="grid gap-1">
                  {data.recentProducts.map((p) => (
                    <li key={p._id} className="flex items-center justify-between gap-3 border-b border-line py-2 last:border-0">
                      <Link to={`/admin/products/${p._id}`} className="min-w-0 hover:underline">
                        <span className="block truncate text-sm font-medium">{p.name}</span>
                        <span className="block text-xs text-muted">Changed {timeAgo(p.updatedAt)}</span>
                      </Link>
                      <StatusBadge status={p.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </>
  );
}

function ActivityChart({ data }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((s, d) => s + d.count, 0);
  if (!data.length) return <p className="text-sm text-muted">No visits counted yet.</p>;
  return (
    <figure>
      <p className="mb-3 text-sm">
        <span className="text-3xl font-medium tabular-nums">{total}</span> <span className="text-muted">page visits</span>
      </p>
      <div className="flex h-44 items-end gap-1.5 border-b border-line" role="img" aria-label={`Page visits per day: ${data.map((d) => `${d.date} ${d.count}`).join(', ')}`}>
        {data.map((d, i) => (
          <div key={d.date} className="group relative flex h-full flex-1 flex-col justify-end">
            <span className="pointer-events-none absolute -top-1 left-1/2 hidden -translate-x-1/2 -translate-y-full rounded-md bg-[#202522] px-2 py-1 text-[11px] whitespace-nowrap text-white group-hover:block">
              {d.date}: {d.count}
            </span>
            <div
              className={`w-full origin-bottom rounded-t-md ${i === data.length - 1 ? 'bg-lime' : 'bg-mint'}`}
              style={{ height: `${Math.max(2, (d.count / max) * 100)}%`, animation: 'grow .6s both', animationDelay: `${i * 25}ms` }}
            />
          </div>
        ))}
      </div>
      <figcaption className="mt-2 flex justify-between text-[11px] text-muted">
        <span>{data[0]?.date}</span>
        <span>{data[data.length - 1]?.date}</span>
      </figcaption>
    </figure>
  );
}
