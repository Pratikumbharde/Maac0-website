import { useParams, useSearchParams } from 'react-router';
import { useApi } from '@/lib/hooks';
import { ButtonLink, ErrorState, LoadingBlock } from '@/components/ui';
import PageSeo, { breadcrumbLd } from '../components/PageSeo';
import Markdown, { Paragraphs } from '../components/Markdown';
import ProductCard from '../components/ProductCard';
import Gallery from '../components/Gallery';
import LeadForm from '../components/LeadForm';
import { CaseStudyCard, DemoCard } from '../components/cards';
import { Breadcrumbs, PageHead, Reveal, Section, SectionHead } from '../components/common';
import SectionRenderer from '../sections/Sections';
import { faqLd } from '../components/Faq';
import NotFound from './NotFound';

function TitledGrid({ items, icon, cols = 'md:grid-cols-2 lg:grid-cols-3' }) {
  return (
    <div className={`grid gap-4 ${cols}`}>
      {items.map((it, i) => (
        <Reveal key={i} delay={Math.min(i, 6) * 0.04} className="card p-6">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-mint-soft text-on-mint" aria-hidden="true">
            {icon}
          </span>
          <h3 className="mb-1 mt-3 text-[18px] font-semibold">{it.title}</h3>
          <Paragraphs text={it.description} className="text-[14px] text-muted" />
        </Reveal>
      ))}
    </div>
  );
}

export default function SolutionDetail() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const preview = params.get('preview') === '1';
  const { data, error, loading, reload } = useApi(`/public/solutions/${encodeURIComponent(slug)}${preview ? '?preview=1' : ''}`, { keepPrevious: false });
  if (loading && !data) return <LoadingBlock className="min-h-[60vh]" label="Loading solution…" />;
  if (error?.status === 404) return <NotFound />;
  if (error && !data)
    return (
      <div className="wrap py-16">
        <ErrorState error={error} onRetry={reload} />
      </div>
    );

  return <SolutionView data={data} preview={preview} />;
}

/** Solution page layout; `data.sections` may be a builder draft (editor preview). */
export function SolutionView({ data, preview }) {
  const { solution: s, sections = [], caseStudies = [], demos = [] } = data;
  const crumbs = [
    { label: 'Home', to: '/' },
    { label: 'Solutions', to: '/solutions' },
    { label: s.name, to: `/solutions/${s.slug}` },
  ];
  const products = (s.products || []).filter((p) => p && p.slug);
  const faqs = sections.filter((x) => x.enabled !== false && x.type === 'faq').flatMap((x) => x.data?.items || []);

  return (
    <div className="wrap">
      <PageSeo seo={s.seo} title={`${s.name} solutions`} description={s.summary} image={s.screenshots?.[0]?.image} noindex={preview} jsonLd={[breadcrumbLd(crumbs), faqLd(faqs)]} />
      {s.status && s.status !== 'published' && (
        <div role="status" className="mt-4 rounded-2xl border border-[#e7c96b] bg-[#fff6d6] px-4 py-3 text-[13px] text-[#5a4716]">
          <b>Preview — {s.status}.</b> This page is not publicly visible until it is published.
        </div>
      )}
      <Breadcrumbs items={crumbs} />
      <PageHead
        overline={`${s.icon ? `${s.icon} ` : ''}Industry solution`}
        title={s.name}
        actions={
          <>
            <ButtonLink to="#enquire">Talk to an expert</ButtonLink>
            {products.length > 0 && (
              <ButtonLink to="#products" variant="secondary">
                See relevant products
              </ButtonLink>
            )}
          </>
        }
      >
        {s.summary}
      </PageHead>

      {s.intro && (
        <Section className="!pt-2">
          <Markdown text={s.intro} className="max-w-3xl text-[16px]" />
        </Section>
      )}

      {s.challenges?.length > 0 && (
        <Section>
          <SectionHead overline="Industry challenges" title={`What ${s.name.toLowerCase()} teams struggle with`} />
          <TitledGrid items={s.challenges} icon="!" />
        </Section>
      )}

      {products.length > 0 && (
        <Section id="products" className="scroll-mt-24">
          <SectionHead overline="Relevant software" title="Products that fit this industry" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </div>
        </Section>
      )}

      {s.features?.length > 0 && (
        <Section>
          <SectionHead overline="Capabilities" title="Features that matter here" />
          <TitledGrid items={s.features} icon="◇" />
        </Section>
      )}

      {s.useCases?.length > 0 && (
        <Section>
          <SectionHead overline="Use cases" title="How teams use it" />
          <TitledGrid items={s.useCases} icon="→" cols="md:grid-cols-2" />
        </Section>
      )}

      {s.screenshots?.length > 0 && (
        <Section>
          <SectionHead overline="Product screenshots" title="See it in context" />
          <Gallery items={s.screenshots} />
        </Section>
      )}

      <SectionRenderer sections={sections} ctx={{}} />

      {demos.length > 0 && (
        <Section>
          <SectionHead overline="Demos" title="Watch it work" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {demos.map((d) => (
              <DemoCard key={d.slug} demo={d} />
            ))}
          </div>
        </Section>
      )}

      {caseStudies.length > 0 && (
        <Section>
          <SectionHead overline="Case studies" title="Verified stories from this industry" />
          <div className="grid gap-4 md:grid-cols-3">
            {caseStudies.map((c) => (
              <CaseStudyCard key={c.slug} cs={c} />
            ))}
          </div>
        </Section>
      )}

      <Section id="enquire" className="scroll-mt-24">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <span className="overline">Next step</span>
            <h2 className="my-2 text-[clamp(28px,3.2vw,44px)] font-[500] leading-[1.1] tracking-[-0.045em]">Book a {s.name.toLowerCase()} demo</h2>
            <p className="text-muted">Share your goals and we’ll show you the products and workflows that match.</p>
          </div>
          <LeadForm defaultType="demo" compact />
        </div>
      </Section>
    </div>
  );
}
