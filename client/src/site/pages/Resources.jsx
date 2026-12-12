import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useApi, useDebounced } from '@/lib/hooks';
import { qs } from '@/lib/api';
import { RESOURCE_TYPES } from '@/lib/format';
import { ButtonLink, EmptyState, ErrorState } from '@/components/ui';
import { useSite } from '../context';
import PageSeo from '../components/PageSeo';
import { ResourceCard } from '../components/cards';
import { CardGridSkeleton, PageHead, Pagination, Pill } from '../components/common';

export default function Resources() {
  const { pageHeaders } = useSite();
  const head = pageHeaders.resources;
  const [params, setParams] = useSearchParams();
  const f = { type: params.get('type') || '', q: params.get('q') || '', page: params.get('page') || '' };
  const [q, setQ] = useState(f.q);
  const dq = useDebounced(q, 300);
  const update = (patch) => {
    const n = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    if (!('page' in patch)) n.delete('page');
    setParams(n, { replace: true });
  };
  useEffect(() => {
    if (dq.trim() !== f.q) update({ q: dq.trim() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dq]);

  const { data, error, loading, reload } = useApi(`/public/resources${qs({ ...f, limit: 12 })}`);
  const items = data?.items || [];

  return (
    <div className="wrap">
      <PageSeo title={head.overline || head.title} description="Guides, tutorials, product announcements, documentation and articles." />
      <PageHead overline={head.overline} title={head.title} actions={<ButtonLink to="/case-studies" variant="secondary">Case studies →</ButtonLink>}>
        {head.intro}
      </PageHead>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Resource type" className="flex flex-wrap gap-2">
          <Pill role="tab" aria-selected={!f.type} active={!f.type} onClick={() => update({ type: '' })}>
            All
          </Pill>
          {Object.entries(RESOURCE_TYPES).map(([k, v]) => (
            <Pill key={k} role="tab" aria-selected={f.type === k} active={f.type === k} onClick={() => update({ type: k })}>
              {v}
            </Pill>
          ))}
        </div>
        <input type="search" className="input ml-auto max-w-xs rounded-full" placeholder="Search resources" aria-label="Search resources" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <CardGridSkeleton />
      ) : !items.length ? (
        <EmptyState title="No resources found">{f.q || f.type ? 'Try another type or search term.' : 'Articles and guides will appear here once published.'}</EmptyState>
      ) : (
        <div className={loading ? 'opacity-60' : ''}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((r) => (
              <ResourceCard key={r.slug} post={r} />
            ))}
          </div>
          <Pagination page={data.page} pages={data.pages} onPage={(p) => update({ page: String(p) })} />
        </div>
      )}
    </div>
  );
}
