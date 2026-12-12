import { useSearchParams } from 'react-router';
import { useApi } from '@/lib/hooks';
import { qs } from '@/lib/api';
import { Button, EmptyState, ErrorState } from '@/components/ui';
import { useSite } from '../context';
import PageSeo from '../components/PageSeo';
import { DemoCard, DEMO_TYPE } from '../components/cards';
import { CardGridSkeleton, PageHead, Pill } from '../components/common';
import { CtaBand } from '../sections/Sections';

export default function Demos() {
  const { pageHeaders } = useSite();
  const head = pageHeaders.demos;
  const [params, setParams] = useSearchParams();
  const f = { product: params.get('product') || '', category: params.get('category') || '', type: params.get('type') || '' };
  const update = (patch) => {
    const n = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    setParams(n, { replace: true });
  };
  const { data, error, loading, reload } = useApi(`/public/demos${qs(f)}`);
  const items = data?.items || [];
  const active = f.product || f.category || f.type;

  // Group demos by product for browsing.
  const byProduct = [];
  for (const d of items) {
    const key = d.product?.slug || '_none';
    let g = byProduct.find((x) => x.key === key);
    if (!g) byProduct.push((g = { key, name: d.product?.name || 'Platform', items: [] }));
    g.items.push(d);
  }

  return (
    <div className="wrap">
      <PageSeo title={head.overline || head.title} description="Watch product videos, take guided walkthroughs and explore interactive demos with sample data." />
      <PageHead overline={head.overline} title={head.title}>
        {head.intro}
      </PageHead>

      <div className="card mb-6 flex flex-wrap items-end gap-3 p-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Demo type">
          <Pill active={!f.type} onClick={() => update({ type: '' })}>
            All types
          </Pill>
          {Object.entries(DEMO_TYPE).map(([k, v]) => (
            <Pill key={k} active={f.type === k} onClick={() => update({ type: f.type === k ? '' : k })}>
              {v}
            </Pill>
          ))}
        </div>
        <label className="label min-w-[180px] flex-1">
          <span>Product</span>
          <select className="input" value={f.product} onChange={(e) => update({ product: e.target.value })}>
            <option value="">All products</option>
            {(data?.products || []).map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="label min-w-[180px] flex-1">
          <span>Category</span>
          <select className="input" value={f.category} onChange={(e) => update({ category: e.target.value })}>
            <option value="">All categories</option>
            {(data?.categories || []).map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {active && (
          <Button variant="ghost" size="sm" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
            Clear filters
          </Button>
        )}
      </div>

      {error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <CardGridSkeleton />
      ) : !items.length ? (
        <EmptyState title="No demos match these filters">{active ? 'Try removing a filter.' : 'Demos will appear here once published.'}</EmptyState>
      ) : (
        <div className={loading ? 'opacity-60' : ''}>
          {byProduct.map((g) => (
            <section key={g.key} className="mb-10" aria-label={`${g.name} demos`}>
              <h2 className="mb-4 text-[24px] font-[550] tracking-[-0.03em]">{g.name}</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {g.items.map((d) => (
                  <DemoCard key={d.slug} demo={d} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      <CtaBand heading="Prefer a personal walkthrough?" body="Book a live demo tailored to your team and workflows." primary={{ label: 'Request a live demo', url: '/contact?type=demo' }} />
    </div>
  );
}
