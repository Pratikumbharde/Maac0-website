import { Link } from 'react-router';
import { useApi } from '@/lib/hooks';
import { EmptyState, ErrorState } from '@/components/ui';
import { useSite } from '../context';
import PageSeo from '../components/PageSeo';
import { Arrow, CardGridSkeleton, PageHead, Reveal } from '../components/common';
import { CtaBand } from '../sections/Sections';

export default function Solutions() {
  const { pageHeaders } = useSite();
  const head = pageHeaders.solutions;
  const { data, error, loading, reload } = useApi('/public/solutions');
  const items = data?.items || [];
  return (
    <div className="wrap">
      <PageSeo title={head.overline || head.title} description="Software solutions for the challenges of your industry." />
      <PageHead overline={head.overline} title={head.title}>
        {head.intro}
      </PageHead>
      {error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <CardGridSkeleton />
      ) : !items.length ? (
        <EmptyState title="Industry solutions are coming soon">In the meantime, browse the product directory.</EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((s, i) => (
            <Reveal key={s.slug} delay={Math.min(i, 6) * 0.04}>
              <Link to={`/solutions/${s.slug}`} className="card card-link flex h-full flex-col p-6">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-mint-soft text-[22px] text-on-mint" aria-hidden="true">
                  {s.icon || '◇'}
                </span>
                <h2 className="mb-1 mt-4 text-[22px] font-semibold tracking-[-0.02em]">{s.name}</h2>
                {s.summary && <p className="text-[14px] text-muted">{s.summary}</p>}
                <span className="mt-auto flex items-center gap-2 pt-5 text-[13px]">
                  {s.products?.length ? `${s.products.length} relevant product${s.products.length === 1 ? '' : 's'}` : 'Explore solution'}
                  <span className="ml-auto">
                    <Arrow />
                  </span>
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      )}
      <CtaBand heading="Don’t see your industry?" body="Tell us about your business and we’ll recommend the right combination of products." primary={{ label: 'Talk to us', url: '/contact?type=sales' }} />
    </div>
  );
}
