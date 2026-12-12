import { useParams } from 'react-router';
import { useApi } from '@/lib/hooks';
import { ButtonLink, ErrorState, LoadingBlock } from '@/components/ui';
import PageSeo, { breadcrumbLd } from '../components/PageSeo';
import Markdown from '../components/Markdown';
import ProductCard from '../components/ProductCard';
import { Breadcrumbs, LogoTile, PageHead, Section, SectionHead } from '../components/common';
import NotFound from './NotFound';

const KIND = { native: 'Native integration', partner: 'Partner integration', api: 'API-based connection', planned: 'Planned integration' };
const AVAIL = { available: 'Available', beta: 'Beta', planned: 'Planned — not yet available' };

export default function IntegrationDetail() {
  const { slug } = useParams();
  const { data, error, loading, reload } = useApi(`/public/integrations/${encodeURIComponent(slug)}`, { keepPrevious: false });
  if (loading && !data) return <LoadingBlock className="min-h-[60vh]" />;
  if (error?.status === 404) return <NotFound />;
  if (error && !data)
    return (
      <div className="wrap py-16">
        <ErrorState error={error} onRetry={reload} />
      </div>
    );

  const it = data.integration;
  const products = (it.products || []).filter((p) => p?.slug);
  const crumbs = [
    { label: 'Home', to: '/' },
    { label: 'Integrations', to: '/integrations' },
    { label: it.name, to: `/integrations/${it.slug}` },
  ];

  return (
    <div className="wrap">
      <PageSeo seo={it.seo} title={`${it.name} integration`} description={it.summary} image={it.logo} jsonLd={breadcrumbLd(crumbs)} />
      <Breadcrumbs items={crumbs} />
      <div className="flex items-center gap-4 pt-10">
        <LogoTile src={it.logo} name={it.name} size={64} />
      </div>
      <PageHead
        className="!pt-4"
        overline={KIND[it.kind] || 'Integration'}
        title={it.name}
        actions={
          <>
            {it.docsUrl && <ButtonLink to={it.docsUrl}>Setup documentation ↗</ButtonLink>}
            <ButtonLink to="/contact?type=general" variant="secondary">
              Ask about this integration
            </ButtonLink>
          </>
        }
      >
        {it.summary}
      </PageHead>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div>{it.description ? <Markdown text={it.description} className="text-[16px]" /> : <p className="text-muted">Detailed documentation for this integration will be published soon.</p>}</div>
        <dl className="card h-fit divide-y divide-line">
          {[
            ['Type', KIND[it.kind]],
            ['Availability', AVAIL[it.availability]],
            ['Category', it.category],
            ['Data exchange', it.dataFlow],
          ]
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="px-5 py-3.5">
                <dt className="text-[12px] font-semibold text-muted">{k}</dt>
                <dd className="m-0 mt-0.5">{v}</dd>
              </div>
            ))}
        </dl>
      </div>

      {products.length > 0 && (
        <Section>
          <SectionHead overline="Supported products" title={`Products that work with ${it.name}`} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => (
              <ProductCard key={p.slug} product={p} showCover={false} />
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
