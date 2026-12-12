import { useParams } from 'react-router';
import { useApi } from '@/lib/hooks';
import { ButtonLink, ErrorState, Img, LoadingBlock } from '@/components/ui';
import { useSite } from '../context';
import PageSeo, { breadcrumbLd } from '../components/PageSeo';
import Markdown from '../components/Markdown';
import { Breadcrumbs, PageHead } from '../components/common';
import { CtaBand } from '../sections/Sections';
import NotFound from './NotFound';

export default function CaseStudyDetail() {
  const { slug } = useParams();
  const { t } = useSite();
  const { data, error, loading, reload } = useApi(`/public/case-studies/${encodeURIComponent(slug)}`, { keepPrevious: false });
  if (loading && !data) return <LoadingBlock className="min-h-[60vh]" />;
  if (error?.status === 404) return <NotFound />;
  if (error && !data)
    return (
      <div className="wrap py-16">
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  const c = data.caseStudy;
  const crumbs = [
    { label: 'Home', to: '/' },
    { label: 'Case studies', to: '/case-studies' },
    { label: c.title, to: `/case-studies/${c.slug}` },
  ];
  const products = (c.products || []).filter((p) => p?.slug);
  return (
    <div className="wrap">
      <PageSeo seo={c.seo} title={c.title} description={c.summary} image={c.coverImage} type="article" jsonLd={breadcrumbLd(crumbs)} />
      <Breadcrumbs items={crumbs} />
      <PageHead overline={[c.customer, c.industry?.name].filter(Boolean).join(' · ') || 'Case study'} title={c.title}>
        {c.summary}
      </PageHead>
      {c.coverImage && <Img src={c.coverImage} alt="" eager className="mb-8 w-full rounded-3xl border border-white object-cover shadow-[var(--shadow-card)] md:max-h-[480px]" />}
      <div className="grid gap-8 lg:grid-cols-[1.7fr_1fr]">
        <article className="space-y-8">
          {[
            ['The challenge', c.challenge],
            ['The solution', c.solution],
            ['The results', c.results],
          ]
            .filter(([, v]) => v)
            .map(([h, v]) => (
              <section key={h}>
                <h2 className="mb-3 text-[26px] font-[550] tracking-[-0.03em]">{h}</h2>
                <Markdown text={v} className="text-[16px]" />
              </section>
            ))}
        </article>
        <aside className="card h-fit space-y-3 p-6">
          {c.customer && (
            <div>
              <h3 className="text-[12px] font-semibold text-muted">Customer</h3>
              <p>{c.customer}</p>
            </div>
          )}
          {c.industry?.slug && (
            <div>
              <h3 className="text-[12px] font-semibold text-muted">Industry</h3>
              <ButtonLink to={`/solutions/${c.industry.slug}`} variant="secondary" size="sm">
                {c.industry.name}
              </ButtonLink>
            </div>
          )}
          {products.length > 0 && (
            <div>
              <h3 className="mb-1 text-[12px] font-semibold text-muted">Products used</h3>
              <div className="flex flex-wrap gap-1.5">
                {products.map((p) => (
                  <ButtonLink key={p.slug} to={`/products/${p.slug}`} variant="secondary" size="sm">
                    {p.name}
                  </ButtonLink>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
      <CtaBand heading="Want results like these?" primary={{ label: t('requestDemo'), url: '/contact?type=demo' }} secondary={{ label: 'Explore products', url: '/products' }} />
    </div>
  );
}
