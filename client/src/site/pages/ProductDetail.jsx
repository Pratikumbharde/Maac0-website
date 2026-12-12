import { useParams, useSearchParams } from 'react-router';
import { useApi } from '@/lib/hooks';
import { ButtonLink, ErrorState, LoadingBlock, Badge } from '@/components/ui';
import { usePageTheme, useSite } from '../context';
import PageSeo, { breadcrumbLd } from '../components/PageSeo';
import Markdown from '../components/Markdown';
import ProductCard, { demoLink } from '../components/ProductCard';
import LeadForm from '../components/LeadForm';
import { faqLd } from '../components/Faq';
import { DemoCard } from '../components/cards';
import { Breadcrumbs, Section, SectionHead } from '../components/common';
import SectionRenderer, { HeroSection } from '../sections/Sections';
import NotFound from './NotFound';

export default function ProductDetail() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const preview = params.get('preview') === '1';
  const { data, error, loading, reload } = useApi(`/public/products/${encodeURIComponent(slug)}${preview ? '?preview=1' : ''}`, { keepPrevious: false });

  if (loading && !data) return <LoadingBlock className="min-h-[60vh]" label="Loading product…" />;
  if (error?.status === 404) return <NotFound />;
  if (error && !data)
    return (
      <div className="wrap py-16">
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  return <ProductView data={data} preview={preview} />;
}

/**
 * Product page layout. `data` = the /public/products/:slug response; its `sections` may be a builder draft
 * (the editor preview passes the draft with hidden sections included).
 */
export function ProductView({ data, preview }) {
  const { t } = useSite();
  const { product: p, sections = [], plans = [], demos = [], testimonials = [], related = [] } = data;
  // The product's own look (Theme builder → "Theme for: this product"), on top of the website theme.
  usePageTheme(p.theme);
  const enabled = sections.filter((s) => s.enabled !== false);
  const hasHero = enabled.some((s) => s.type === 'hero');
  // A leading hero section renders above the overview; everything else follows it.
  const firstIdx = sections.findIndex((s) => s.enabled !== false);
  const split = firstIdx >= 0 && sections[firstIdx].type === 'hero' ? firstIdx + 1 : 0;
  const hasPricingSection = enabled.some((s) => s.type === 'pricing');
  const faqs = enabled.filter((s) => s.type === 'faq').flatMap((s) => s.data?.items || []);
  const crumbs = [
    { label: 'Home', to: '/' },
    { label: 'Products', to: '/products' },
    ...(p.category ? [{ label: p.category.name, to: `/categories/${p.category.slug}` }] : []),
    { label: p.name, to: `/products/${p.slug}` },
  ];
  const demo = demoLink({ ...p, demos });
  const ctx = { product: p, plans, testimonials, demos };

  const softwareLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: p.name,
    description: p.tagline || p.description,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: window.location.origin + `/products/${p.slug}`,
    ...(p.logo && { image: window.location.origin + p.logo }),
    ...(plans.length && /\d/.test(plans[0].price || '') && { offers: { '@type': 'Offer', price: (plans[0].price || '').replace(/[^\d.]/g, ''), description: plans[0].name } }),
  };

  return (
    <div className="wrap">
      <PageSeo seo={p.seo} title={p.name} description={p.tagline} image={p.coverImage || p.logo} type="product" noindex={preview} jsonLd={[softwareLd, breadcrumbLd(crumbs), faqLd(faqs)]} />
      {p.status && p.status !== 'published' && (
        <div role="status" className="mt-4 rounded-2xl border border-[#e7c96b] bg-[#fff6d6] px-4 py-3 text-[13px] text-[#5a4716]">
          <b>Preview — {p.status}.</b> This page is not publicly visible until it is published.
        </div>
      )}
      <Breadcrumbs items={crumbs} />
      {split > 0 && <SectionRenderer sections={sections} to={split} ctx={ctx} />}

      {!hasHero && (
        <HeroSection
          product={p}
          data={{
            eyebrow: p.category?.name,
            heading: p.name,
            subheading: p.tagline,
            image: p.coverImage,
            imageAlt: `${p.name} interface`,
            primaryCta: p.cta?.primary?.label ? p.cta.primary : { label: t('requestDemo'), url: '#request-demo' },
            secondaryCta: p.cta?.secondary?.label ? p.cta.secondary : demo ? { label: `▶ ${t('watchDemo')}`, url: demo } : p.websiteUrl ? { label: 'Visit product website ↗', url: p.websiteUrl } : null,
          }}
        />
      )}

      {(p.description || p.tags?.length || p.industries?.length) && !enabled.some((s) => s.type === 'richText') && (
        <Section>
          <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
            <div>
              <span className="overline">Overview</span>
              <h2 className="mb-4 mt-2 text-[clamp(26px,3vw,40px)] font-[500] tracking-[-0.04em]">What {p.name} does</h2>
              <Markdown text={p.description} className="text-[16px]" />
            </div>
            <aside className="card h-fit space-y-4 p-6" aria-label="Product details">
              {p.industries?.length > 0 && (
                <div>
                  <h3 className="mb-2 text-[13px] font-semibold">Industries</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {p.industries.map((s) => (
                      <ButtonLink key={s.slug} to={`/solutions/${s.slug}`} variant="secondary" size="sm">
                        {s.name}
                      </ButtonLink>
                    ))}
                  </div>
                </div>
              )}
              {p.tags?.length > 0 && (
                <div>
                  <h3 className="mb-2 text-[13px] font-semibold">Tags</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {p.tags.map((tag) => (
                      <Badge key={tag}>{tag}</Badge>
                    ))}
                  </div>
                </div>
              )}
              {p.websiteUrl && (
                <ButtonLink to={p.websiteUrl} variant="dark" size="sm">
                  Visit product website ↗
                </ButtonLink>
              )}
            </aside>
          </div>
        </Section>
      )}

      <SectionRenderer sections={sections} from={split} ctx={ctx} />

      {demos.length > 0 && !enabled.some((s) => s.type === 'interactiveDemo') && (
        <Section>
          <SectionHead overline="Demos" title={`See ${p.name} in action`} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {demos.map((d) => (
              <DemoCard key={d.slug} demo={{ ...d, product: d.product?.name ? d.product : { name: p.name, coverImage: p.coverImage } }} />
            ))}
          </div>
        </Section>
      )}

      {plans.length > 0 && !hasPricingSection && (
        <SectionRenderer sections={[{ _id: 'auto-pricing', type: 'pricing', data: {} }]} ctx={ctx} />
      )}

      {related.length > 0 && (
        <Section>
          <SectionHead overline={t('relatedProducts')} title="Explore more of the ecosystem" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {related.slice(0, 4).map((r) => (
              <ProductCard key={r.slug} product={r} showCover={false} />
            ))}
          </div>
        </Section>
      )}

      <Section id="request-demo" className="scroll-mt-24">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <span className="overline">Next step</span>
            <h2 className="my-2 text-[clamp(28px,3.2vw,44px)] font-[500] leading-[1.1] tracking-[-0.045em]">Request a {p.name} demo</h2>
            <p className="text-muted">Tell us about your team and what you want to achieve. A product specialist will walk you through the parts that matter to you.</p>
          </div>
          <LeadForm defaultType="demo" productId={p._id} compact />
        </div>
      </Section>
    </div>
  );
}
