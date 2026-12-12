import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useApi, useDebounced } from '@/lib/hooks';
import { qs } from '@/lib/api';
import { MATURITY } from '@/lib/format';
import { EmptyState, ErrorState, Button } from '@/components/ui';
import { useSite } from '../context';
import PageSeo from '../components/PageSeo';
import ProductCard from '../components/ProductCard';
import { PageHead, Pagination, CardGridSkeleton, Pill, SectionHead } from '../components/common';

const PUBLIC_MATURITY = ['live', 'beta', 'coming_soon'];
const LIMIT = 12;

export default function Products() {
  const { categories: bootCats, solutions: bootSols, pageHeaders, t } = useSite();
  const head = pageHeaders.products;
  const [params, setParams] = useSearchParams();
  const get = (k) => params.get(k) || '';
  const [q, setQ] = useState(get('q'));
  const dq = useDebounced(q, 300);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  // Debounced search → URL
  useEffect(() => {
    if (dq !== get('q')) update({ q: dq.trim() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dq]);

  const filters = {
    q: get('q'),
    category: get('category'),
    industry: get('industry'),
    maturity: get('maturity'),
    featured: get('featured'),
    sort: get('sort') || 'featured',
    page: get('page') || 1,
  };
  const active = !!(filters.q || filters.category || filters.industry || filters.maturity || filters.featured);
  const { data, error, loading, reload } = useApi(`/public/products${qs({ ...filters, limit: active ? LIMIT : 100 })}`);

  const facetCats = data?.facets?.categories?.length ? data.facets.categories : bootCats;
  const facetInds = data?.facets?.industries?.length ? data.facets.industries : bootSols;
  const items = data?.items || [];

  // Grouped-by-category view when browsing without filters.
  const groups = !active
    ? facetCats
        .map((c) => ({ ...c, products: items.filter((p) => p.category?.slug === c.slug) }))
        .filter((g) => g.products.length)
        .concat(
          items.some((p) => !p.category?.slug) ? [{ slug: '_other', name: 'Other products', products: items.filter((p) => !p.category?.slug) }] : [],
        )
    : null;

  return (
    <div className="wrap">
      <PageSeo title={head.overline || head.title} description="Browse every product in the ecosystem by category, industry and availability." />
      <PageHead overline={head.overline} title={head.title}>
        {head.intro}
        {data && (
          <span className="mt-1 block text-[15px]">
            {`${data.total} product${data.total === 1 ? '' : 's'} across ${facetCats.length} categor${facetCats.length === 1 ? 'y' : 'ies'}.`}
          </span>
        )}
      </PageHead>

      <div role="search" className="card mb-6 grid gap-3 p-4 md:grid-cols-[1.5fr_1fr_1fr_1fr_1fr] md:items-end">
        <label className="label">
          <span>Search</span>
          <input type="search" className="input rounded-full" placeholder="Search products…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label className="label">
          <span>Category</span>
          <select className="input" value={filters.category} onChange={(e) => update({ category: e.target.value })}>
            <option value="">All categories</option>
            {facetCats.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
                {c.count != null ? ` (${c.count})` : c.productCount != null ? ` (${c.productCount})` : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="label">
          <span>Industry</span>
          <select className="input" value={filters.industry} onChange={(e) => update({ industry: e.target.value })}>
            <option value="">All industries</option>
            {facetInds.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="label">
          <span>Availability</span>
          <select className="input" value={filters.maturity} onChange={(e) => update({ maturity: e.target.value })}>
            <option value="">Any status</option>
            {PUBLIC_MATURITY.map((m) => (
              <option key={m} value={m}>
                {MATURITY[m].label}
              </option>
            ))}
          </select>
        </label>
        <label className="label">
          <span>Sort by</span>
          <select className="input" value={filters.sort} onChange={(e) => update({ sort: e.target.value === 'featured' ? '' : e.target.value })}>
            <option value="featured">Featured first</option>
            <option value="name">Name A–Z</option>
            <option value="newest">Newest</option>
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-2 md:col-span-5">
          <Pill active={!!filters.featured} onClick={() => update({ featured: filters.featured ? '' : 'true' })}>
            ★ Featured only
          </Pill>
          {active && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setQ('');
                setParams(new URLSearchParams(), { replace: true });
              }}
            >
              Clear all filters
            </Button>
          )}
          <span className="ml-auto text-[13px] text-muted" aria-live="polite">
            {loading ? t('loading') : data ? `${data.total} result${data.total === 1 ? '' : 's'}` : ''}
          </span>
        </div>
      </div>

      {error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <CardGridSkeleton count={6} />
      ) : !items.length ? (
        <EmptyState
          title="No products match these filters"
          action={
            active && (
              <Button variant="secondary" size="sm" onClick={() => { setQ(''); setParams(new URLSearchParams(), { replace: true }); }}>
                Clear filters
              </Button>
            )
          }
        >
          Try a different search term or remove a filter.
        </EmptyState>
      ) : groups ? (
        <div className={loading ? 'opacity-60 transition-opacity' : ''}>
          {groups.map((g) => (
            <section key={g.slug} className="mb-10" aria-labelledby={`grp-${g.slug}`}>
              <SectionHead
                overline={g.icon ? `${g.icon} Category` : 'Category'}
                title={<span id={`grp-${g.slug}`}>{g.name}</span>}
                intro={g.description}
              />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {g.products.map((p) => (
                  <ProductCard key={p.slug} product={p} />
                ))}
              </div>
            </section>
          ))}
          <Pagination page={data.page} pages={data.pages} onPage={(p) => update({ page: String(p) })} />
        </div>
      ) : (
        <div className={loading ? 'opacity-60 transition-opacity' : ''}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </div>
          <Pagination page={data.page} pages={data.pages} onPage={(p) => update({ page: String(p) })} />
        </div>
      )}
    </div>
  );
}
