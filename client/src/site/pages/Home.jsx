import { Fragment, useState } from 'react';
import { Link } from 'react-router';
import { useApi } from '@/lib/hooks';
import { ButtonLink, ErrorState, Skeleton, cx } from '@/components/ui';
import { useSite } from '../context';
import PageSeo from '../components/PageSeo';
import ProductCard from '../components/ProductCard';
import { IpadFrame, Reveal, Section, SectionHead, LogoTile, Arrow, CardGridSkeleton, Maturity } from '../components/common';
import { CtaBand, IntegrationCard, TestimonialsGrid } from '../sections/Sections';
import { DemoCard, CaseStudyCard, ResourceCard } from '../components/cards';

function Hero({ home, showcase }) {
  const image = home.heroImage || showcase?.coverImage;
  return (
    <section className="grid items-center gap-10 py-12 md:py-20 lg:grid-cols-[1fr_1.05fr]">
      <Reveal>
        {home.heroEyebrow && <span className="overline">{home.heroEyebrow}</span>}
        <h1 className="my-5 max-w-[730px] text-[clamp(42px,4.8vw,72px)] font-[550] leading-[1.02] tracking-[-0.06em]">
          {home.heroTitle || 'Discover our software ecosystem.'}
          {home.heroHighlight && <em className="block not-italic text-moss">{home.heroHighlight}</em>}
        </h1>
        {home.heroSubtitle && <p className="mb-6 max-w-[520px] text-[18px] text-muted">{home.heroSubtitle}</p>}
        <div className="flex flex-wrap gap-2.5">
          <ButtonLink to={home.primaryCta?.url || '/products'}>{home.primaryCta?.label || 'Explore all products'} ↗</ButtonLink>
          <ButtonLink to={home.secondaryCta?.url || '/demos'} variant="secondary">
            {home.secondaryCta?.label || 'Watch demos'}
          </ButtonLink>
        </div>
      </Reveal>
      {image && (
        <Reveal delay={0.12} className="lg:-rotate-1 lg:transition-transform lg:hover:rotate-0">
          <IpadFrame src={image} alt={home.heroImageAlt || (showcase ? `${showcase.name} interface` : '')} caption={home.heroImageAlt ? undefined : showcase ? `${showcase.name} · product interface` : undefined} eager />
        </Reveal>
      )}
    </section>
  );
}

function Marquee({ products, cfg }) {
  const { fill } = useSite();
  const [paused, setPaused] = useState(false);
  if (products.length < 3) return null;
  const items = [...products, ...products];
  return (
    <div className="mb-6">
      <div className="mb-2 flex items-center justify-between gap-3">
        {cfg.overline ? <span className="overline">{fill(cfg.overline)}</span> : <span />}
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPaused((p) => !p)} aria-pressed={paused}>
          {paused ? 'Play motion' : 'Pause motion'}
        </button>
      </div>
      <div className={cx('marquee -mx-4 overflow-hidden border-y border-white/70 bg-white/30 py-4 md:-mx-7', paused && 'paused')}>
        <ul className="marquee-track flex w-max gap-4 px-4">
          {items.map((p, i) => (
            <li key={i} aria-hidden={i >= products.length ? 'true' : undefined}>
              <Link
                to={`/products/${p.slug}`}
                tabIndex={i >= products.length ? -1 : undefined}
                className="block whitespace-nowrap rounded-full border border-white bg-white/75 px-5 py-2 text-[13px] text-[#202522] hover:bg-white"
              >
                <b className="mr-2 text-[#416c54]" aria-hidden="true">
                  ◇
                </b>
                {p.name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Ecosystem({ home, categories, productCount, cfg }) {
  const { fill } = useSite();
  if (!categories.length) return null;
  return (
    <section className="deep-band -mx-4 my-10 px-4 py-16 md:-mx-7 md:rounded-[28px] md:px-12 md:py-20">
      <div className="grid items-center gap-10 lg:grid-cols-2">
        <div>
          {cfg.overline && <span className="overline">{fill(cfg.overline)}</span>}
          <h2 className="my-3 text-[clamp(34px,4.4vw,60px)] font-[600] leading-[1.04] tracking-[-0.045em] text-white">
            {home.ecosystemTitle || 'Connected products, one platform.'}
          </h2>
          {home.ecosystemBody && <p className="max-w-xl text-[16px]">{home.ecosystemBody}</p>}
          <div className="mt-6 flex flex-wrap gap-2.5">
            <ButtonLink to={cfg.ctaUrl || '/products'}>{cfg.ctaLabel || `Explore ${productCount ? `${productCount} products` : 'products'}`}</ButtonLink>
            <ButtonLink to="/integrations" variant="secondary" className="!border-[#ffffff30] !bg-transparent !text-white">
              How products connect
            </ButtonLink>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {categories.slice(0, 6).map((c, i) => (
            <Reveal key={c.slug} delay={i * 0.04}>
              <Link
                to={`/categories/${c.slug}`}
                className="flex h-full items-start gap-3 rounded-2xl border border-[#8ad58b45] p-5 transition-[transform,border-color] hover:-translate-y-0.5 hover:border-[#a7f15c]"
                style={{ background: 'linear-gradient(145deg,#154d30,#062e22 65%)' }}
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[20px] text-[#d2ff66]" style={{ background: 'linear-gradient(145deg,#438b2c,#103f27)' }} aria-hidden="true">
                  {c.icon || '◇'}
                </span>
                <span>
                  <b className="block text-[16px] text-[#f4fff6]">{c.name}</b>
                  <span className="text-[12px] text-[#d0e5d8]">
                    {c.productCount ?? 0} product{c.productCount === 1 ? '' : 's'}
                    {c.description ? ` · ${c.description}` : ''}
                  </span>
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function Showcase({ product, head, requestLabel }) {
  if (!product?.coverImage) return null;
  return (
    <Section>
      {head}
      <div className="grid items-center gap-10 lg:grid-cols-2">
        <Reveal>
          <IpadFrame src={product.coverImage} alt={`${product.name} interface`} />
        </Reveal>
        <Reveal delay={0.08}>
          <div className="flex items-center gap-3">
            <LogoTile src={product.logo} name={product.name} />
            <Maturity maturity={product.maturity} />
          </div>
          <span className="overline mt-4 block">{product.category?.name}</span>
          <h3 className="my-2 text-[clamp(28px,3vw,42px)] font-[500] leading-[1.1] tracking-[-0.04em]">{product.name}</h3>
          {product.tagline && <p className="text-[17px] text-muted">{product.tagline}</p>}
          <div className="mt-6 flex flex-wrap gap-2.5">
            <ButtonLink to={`/products/${product.slug}`}>Explore {product.name}</ButtonLink>
            <ButtonLink to={`/contact?type=demo&product=${product.slug}`} variant="secondary">
              {requestLabel}
            </ButtonLink>
          </div>
        </Reveal>
      </div>
    </Section>
  );
}

function HomeSkeleton() {
  return (
    <div className="wrap">
      <div className="grid gap-10 py-16 lg:grid-cols-2">
        <div className="space-y-4">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-3/4" />
          <Skeleton className="h-5 w-2/3" />
        </div>
        <Skeleton className="aspect-[4/3] w-full rounded-3xl" />
      </div>
      <CardGridSkeleton count={4} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" />
    </div>
  );
}

/** Section heading from the CMS section config (overline, title, subtitle, optional CTA). */
function Head({ cfg, variant = 'secondary' }) {
  const { fill } = useSite();
  if (!cfg.overline && !cfg.title && !cfg.subtitle) return null;
  const action = cfg.ctaLabel && cfg.ctaUrl ? <ButtonLink to={cfg.ctaUrl} variant={variant}>{fill(cfg.ctaLabel)}</ButtonLink> : null;
  return <SectionHead overline={fill(cfg.overline)} title={fill(cfg.title)} intro={fill(cfg.subtitle)} action={action} />;
}

export default function Home() {
  const { settings, siteName, homeSections, t } = useSite();
  const { data, error, loading, reload } = useApi('/public/home');
  const home = settings.home || {};

  const orgLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: settings.companyName || siteName,
    url: window.location.origin,
    logo: window.location.origin + (settings.logo || '/logo.svg'),
    ...(settings.contact?.email && { email: settings.contact.email }),
    ...(settings.social?.length && { sameAs: settings.social.map((s) => s.url).filter((u) => /^https?:/.test(u)) }),
  };
  const seo = <PageSeo title={settings.seo?.defaultTitle || settings.tagline} description={settings.seo?.defaultDescription} jsonLd={[orgLd, { '@context': 'https://schema.org', '@type': 'WebSite', name: siteName, url: window.location.origin }]} />;

  if (loading && !data) return (<>{seo}<HomeSkeleton /></>);
  if (error && !data)
    return (
      <div className="wrap py-16">
        {seo}
        <ErrorState error={error} onRetry={reload} />
      </div>
    );

  const featured = data.featuredProducts || [];
  const showcase = featured.find((p) => p.coverImage);
  const { categories = [], solutions = [], demos = [], integrations = [], testimonials = [], caseStudies = [], resources = [] } = data;
  const advantages = home.advantages || [];

  /** One renderer per section key; each returns null when it has nothing to show. */
  const renderers = {
    hero: () => <Hero home={home} showcase={showcase} />,
    marquee: (cfg) => <Marquee products={featured} cfg={cfg} />,
    featured: (cfg) =>
      featured.length > 0 && (
        <Section>
          <Head cfg={cfg} variant="dark" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featured.slice(0, 8).map((p) => (
              <ProductCard key={p.slug} product={p} showCover={false} />
            ))}
          </div>
        </Section>
      ),
    categories: (cfg) =>
      categories.length > 0 && (
        <Section>
          <Head cfg={cfg} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c, i) => (
              <Reveal key={c.slug} delay={Math.min(i, 6) * 0.04}>
                <Link to={`/categories/${c.slug}`} className="card card-link flex h-full flex-col p-6">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-mint-soft text-[20px] text-on-mint" aria-hidden="true">
                    {c.icon || '◇'}
                  </span>
                  <h3 className="mb-1 mt-4 text-[20px] font-semibold">{c.name}</h3>
                  {c.description && <p className="text-[14px] text-muted">{c.description}</p>}
                  <span className="mt-auto flex items-center gap-2 pt-4 text-[13px]">
                    {c.productCount ?? 0} product{c.productCount === 1 ? '' : 's'} <span className="ml-auto"><Arrow /></span>
                  </span>
                </Link>
              </Reveal>
            ))}
          </div>
        </Section>
      ),
    ecosystem: (cfg) => <Ecosystem home={home} categories={categories} productCount={data.productCount} cfg={cfg} />,
    showcase: (cfg) => <Showcase product={showcase} head={<Head cfg={cfg} />} requestLabel={t('requestDemo')} />,
    solutions: (cfg) =>
      solutions.length > 0 && (
        <Section>
          <Head cfg={cfg} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {solutions.slice(0, 6).map((s) => (
              <Link key={s.slug} to={`/solutions/${s.slug}`} className="card card-link flex h-full flex-col p-6">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-mint-soft text-[20px] text-on-mint" aria-hidden="true">
                  {s.icon || '◇'}
                </span>
                <h3 className="mb-1 mt-4 text-[20px] font-semibold">{s.name}</h3>
                {s.summary && <p className="text-[14px] text-muted">{s.summary}</p>}
                <span className="mt-auto flex justify-end pt-4">
                  <Arrow />
                </span>
              </Link>
            ))}
          </div>
        </Section>
      ),
    demos: (cfg) =>
      demos.length > 0 && (
        <Section>
          <Head cfg={cfg} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {demos.slice(0, 3).map((d) => (
              <DemoCard key={d.slug} demo={d} />
            ))}
          </div>
        </Section>
      ),
    integrations: (cfg) =>
      integrations.length > 0 && (
        <Section>
          <Head cfg={cfg} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {integrations.slice(0, 8).map((it) => (
              <IntegrationCard key={it.slug} it={it} />
            ))}
          </div>
        </Section>
      ),
    testimonials: (cfg) =>
      testimonials.length > 0 && (
        <Section>
          <Head cfg={cfg} />
          <TestimonialsGrid items={testimonials} />
        </Section>
      ),
    caseStudies: (cfg) =>
      caseStudies.length > 0 && (
        <Section>
          <Head cfg={cfg} />
          <div className="grid gap-4 md:grid-cols-3">
            {caseStudies.slice(0, 3).map((c) => (
              <CaseStudyCard key={c.slug} cs={c} />
            ))}
          </div>
        </Section>
      ),
    advantages: (cfg) =>
      advantages.length > 0 && (
        <Section>
          <Head cfg={cfg} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {advantages.map((a, i) => (
              <Reveal key={i} delay={i * 0.04} className="card p-6">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-lime text-on-lime" aria-hidden="true">
                  ✓
                </span>
                <h3 className="mb-1 mt-4 text-[18px] font-semibold">{a.title}</h3>
                {a.description && <p className="text-[14px] text-muted">{a.description}</p>}
              </Reveal>
            ))}
          </div>
        </Section>
      ),
    resources: (cfg) =>
      resources.length > 0 && (
        <Section>
          <Head cfg={cfg} />
          <div className="grid gap-4 md:grid-cols-3">
            {resources.slice(0, 3).map((r) => (
              <ResourceCard key={r.slug} post={r} />
            ))}
          </div>
        </Section>
      ),
    finalCta: (cfg) => (
      <CtaBand
        heading={home.finalCtaTitle || 'Find the right product for your business.'}
        body={home.finalCtaBody}
        primary={{ label: cfg.ctaLabel || 'Explore products', url: cfg.ctaUrl || '/products' }}
        secondary={{ label: t('talkToSales'), url: '/contact?type=sales' }}
      />
    ),
  };

  return (
    <div className="wrap">
      {seo}
      {homeSections
        .filter((s) => s.enabled !== false && renderers[s.key])
        .map((s) => (
          <Fragment key={s.key}>{renderers[s.key](s) || null}</Fragment>
        ))}
    </div>
  );
}
