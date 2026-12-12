import { Link } from 'react-router';
import { useApi } from '@/lib/hooks';
import { ButtonLink, ErrorState } from '@/components/ui';
import { useSite } from '../context';
import PageSeo from '../components/PageSeo';
import { CardGridSkeleton, LogoTile, PageHead, Section } from '../components/common';
import { CtaBand, PlanCard } from '../sections/Sections';

export default function Pricing() {
  const { pageHeaders, t } = useSite();
  const head = pageHeaders.pricing;
  const { data, error, loading, reload } = useApi('/public/pricing');
  const groups = (data?.groups || []).filter((g) => g.plans?.length);
  return (
    <div className="wrap">
      <PageSeo title={head.overline || head.title} description="Plans and pricing for each product." />
      <PageHead overline={head.overline} title={head.title}>
        {head.intro}
      </PageHead>
      {groups.length > 1 && (
        <nav aria-label="Jump to product" className="mb-4 flex flex-wrap gap-2">
          {groups.map((g) => (
            <a key={g.product.slug} href={`#pricing-${g.product.slug}`} className="btn btn-secondary btn-sm">
              {g.product.name}
            </a>
          ))}
        </nav>
      )}
      {error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <CardGridSkeleton count={3} />
      ) : !groups.length ? (
        <div className="card flex flex-col items-start gap-3 p-8">
          <h2 className="text-[24px] font-semibold">Pricing is shared on request</h2>
          <p className="max-w-2xl text-muted">Plans depend on the products you need, your team size and deployment requirements. Tell us a little about your needs and we’ll send you a tailored quote.</p>
          <ButtonLink to="/contact?type=sales">Contact sales</ButtonLink>
        </div>
      ) : (
        groups.map((g) => (
          <Section key={g.product.slug} id={`pricing-${g.product.slug}`} className="scroll-mt-24">
            <div className="mb-5 flex flex-wrap items-center gap-4">
              <LogoTile src={g.product.logo} name={g.product.name} size={48} />
              <div>
                <h2 className="text-[28px] font-[550] tracking-[-0.03em]">
                  <Link to={`/products/${g.product.slug}`} className="hover:underline">
                    {g.product.name}
                  </Link>
                </h2>
                {g.product.tagline && <p className="text-[14px] text-muted">{g.product.tagline}</p>}
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {g.plans.map((p) => (
                <PlanCard key={p._id || p.name} plan={p} />
              ))}
            </div>
          </Section>
        ))
      )}
      <CtaBand heading="Need a bundle or enterprise agreement?" body="Combine products and get one consolidated proposal." primary={{ label: t('talkToSales'), url: '/contact?type=sales' }} />
    </div>
  );
}
