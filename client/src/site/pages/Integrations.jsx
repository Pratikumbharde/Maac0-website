import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useApi, useDebounced } from '@/lib/hooks';
import { qs } from '@/lib/api';
import { Button, EmptyState, ErrorState } from '@/components/ui';
import { useSite } from '../context';
import PageSeo from '../components/PageSeo';
import { CardGridSkeleton, PageHead, Pill } from '../components/common';
import { CtaBand, IntegrationCard } from '../sections/Sections';

const KINDS = { native: 'Native', partner: 'Partner', api: 'API-based', planned: 'Planned' };

export default function Integrations() {
  const { pageHeaders } = useSite();
  const head = pageHeaders.integrations;
  const [params, setParams] = useSearchParams();
  const f = { q: params.get('q') || '', category: params.get('category') || '', kind: params.get('kind') || '' };
  const [q, setQ] = useState(f.q);
  const dq = useDebounced(q, 300);
  const update = (patch) => {
    const n = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    setParams(n, { replace: true });
  };
  useEffect(() => {
    if (dq.trim() !== f.q) update({ q: dq.trim() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dq]);

  const { data, error, loading, reload } = useApi(`/public/integrations${qs(f)}`);
  const items = data?.items || [];
  const cats = (data?.categories || []).map((c) => (typeof c === 'string' ? c : c.name || c._id)).filter(Boolean);
  const active = f.q || f.category || f.kind;

  return (
    <div className="wrap">
      <PageSeo title={head.overline || head.title} description="Integrations supported by our products — native, partner and API-based connections." />
      <PageHead overline={head.overline} title={head.title}>
        {head.intro}
      </PageHead>

      <div role="search" className="card mb-6 grid gap-3 p-4 md:grid-cols-[2fr_1fr] md:items-end">
        <label className="label">
          <span>Search integrations</span>
          <input type="search" className="input rounded-full" placeholder="e.g. email, payments, accounting" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label className="label">
          <span>Category</span>
          <select className="input" value={f.category} onChange={(e) => update({ category: e.target.value })}>
            <option value="">All categories</option>
            {cats.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-2 md:col-span-2" role="group" aria-label="Integration type">
          <Pill active={!f.kind} onClick={() => update({ kind: '' })}>
            All types
          </Pill>
          {Object.entries(KINDS).map(([k, v]) => (
            <Pill key={k} active={f.kind === k} onClick={() => update({ kind: f.kind === k ? '' : k })}>
              {v}
            </Pill>
          ))}
          {active && (
            <Button variant="ghost" size="sm" onClick={() => { setQ(''); setParams(new URLSearchParams(), { replace: true }); }}>
              Clear
            </Button>
          )}
          <span className="ml-auto text-[13px] text-muted" aria-live="polite">
            {data ? `${items.length} integration${items.length === 1 ? '' : 's'}` : ''}
          </span>
        </div>
      </div>

      {error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <CardGridSkeleton count={8} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" />
      ) : !items.length ? (
        <EmptyState title={active ? 'No integrations match' : 'No integrations listed yet'}>
          {active ? 'Try a different search or filter.' : 'Only implemented or officially supported integrations are listed here.'}
        </EmptyState>
      ) : (
        <div className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-4 ${loading ? 'opacity-60' : ''}`}>
          {items.map((it) => (
            <IntegrationCard key={it.slug} it={it} />
          ))}
        </div>
      )}
      <CtaBand heading="Need a connection we don’t list?" body="Tell us what you use today and we’ll tell you what’s possible." primary={{ label: 'Ask about an integration', url: '/contact?type=general' }} />
    </div>
  );
}
