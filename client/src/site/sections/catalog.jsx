import { useState } from 'react';
import { Link } from 'react-router';
import { qs } from '@/lib/api';
import { ButtonLink, cx } from '@/components/ui';
import { useSite } from '../context';
import ProductCard from '../components/ProductCard';
import { DemoCard, CaseStudyCard, ResourceCard } from '../components/cards';
import { Arrow, CardGridSkeleton, IpadFrame, LogoTile, Maturity, Reveal, Section } from '../components/common';
import { IntegrationCard, TestimonialsGrid } from './blocks';
import { EmptyNote, H, useCached, usePreview } from './shared';

/*
 * Catalog sections: live lists from the public API. Each hides itself when it has nothing to show,
 * except in the editor preview where a dashed note explains why it is empty.
 */

const HOME = '/public/home';
const lim = (d, def) => Math.min(48, Math.max(1, Number(d.limit) || def));

/** Shared shell: heading + optional CTA, skeleton while loading, preview note when empty. */
function Grid({ d, loading, error, items, empty, className, ctaVariant = 'secondary', children, skeleton = 3 }) {
  const preview = usePreview();
  const { fill } = useSite();
  const action = d.cta?.label && d.cta?.url ? <ButtonLink to={d.cta.url} variant={ctaVariant}>{fill(d.cta.label)}</ButtonLink> : null;
  if (loading)
    return (
      <Section>
        <H d={d} action={action} />
        <CardGridSkeleton count={skeleton} className={className} />
      </Section>
    );
  if (!items?.length) {
    if (!preview) return null;
    return (
      <Section>
        <H d={d} action={action} />
        <EmptyNote>{error ? `Could not load this list (${error.message}).` : empty}</EmptyNote>
      </Section>
    );
  }
  return (
    <Section>
      <H d={d} action={action} />
      <div className={className}>{children}</div>
    </Section>
  );
}

/* ---------- products ---------- */

function productsPath(d) {
  const limit = lim(d, 8);
  const src = d.source || 'featured';
  if (src === 'manual') return d.products?.length ? `/public/products${qs({ ids: d.products.join(','), limit })}` : null;
  if (src === 'category') return d.category ? `/public/products${qs({ categoryId: d.category, limit })}` : null;
  if (src === 'all') return `/public/products${qs({ limit })}`;
  return `/public/products${qs({ featured: 'true', limit })}`;
}

export function ProductGridSection({ data: d }) {
  const path = productsPath(d);
  const { data, loading, error } = useCached(path);
  let items = data?.items || [];
  if (d.source === 'manual' && d.products?.length) {
    const order = new Map(d.products.map((id, i) => [String(id), i]));
    items = [...items].sort((a, b) => (order.get(String(a._id)) ?? 99) - (order.get(String(b._id)) ?? 99));
  }
  const empty = !path
    ? d.source === 'manual'
      ? 'No products picked yet — choose products in “Edit details”.'
      : 'No category chosen yet — pick one in “Edit details”.'
    : 'No published products match this selection yet.';
  return (
    <Grid d={d} loading={loading} error={error} items={items} empty={empty} ctaVariant="dark" skeleton={4} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((p) => (
        <ProductCard key={p.slug} product={p} showCover={false} />
      ))}
    </Grid>
  );
}

export function ProductMarqueeSection({ data: d }) {
  const { fill } = useSite();
  const preview = usePreview();
  const [paused, setPaused] = useState(false);
  const { data } = useCached(HOME);
  const products = data?.featuredProducts || [];
  if (products.length < 3) return preview && data ? <Section><EmptyNote>The product marquee appears once at least 3 products are marked as featured.</EmptyNote></Section> : null;
  const items = [...products, ...products];
  return (
    <div className="mb-6">
      <div className="mb-2 flex items-center justify-between gap-3">
        {d.eyebrow ? <span className="overline">{fill(d.eyebrow)}</span> : <span />}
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

/* ---------- categories / ecosystem ---------- */

export function CategoryGridSection({ data: d }) {
  const { data, loading, error } = useCached(HOME);
  const items = (data?.categories || []).slice(0, d.limit ? lim(d, 48) : 48);
  return (
    <Grid d={d} loading={loading} error={error} items={items} empty="No product categories with published products yet." className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((c, i) => (
        <Reveal key={c.slug} delay={Math.min(i, 6) * 0.04}>
          <Link to={`/categories/${c.slug}`} className="card card-link flex h-full flex-col p-6">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-mint-soft text-[20px] text-on-mint" aria-hidden="true">
              {c.icon || '◇'}
            </span>
            <h3 className="mb-1 mt-4 text-[20px] font-semibold">{c.name}</h3>
            {c.description && <p className="text-[14px] text-muted">{c.description}</p>}
            <span className="mt-auto flex items-center gap-2 pt-4 text-[13px]">
              {c.productCount ?? 0} product{c.productCount === 1 ? '' : 's'}{' '}
              <span className="ml-auto">
                <Arrow />
              </span>
            </span>
          </Link>
        </Reveal>
      ))}
    </Grid>
  );
}

export function EcosystemSection({ data: d }) {
  const { fill } = useSite();
  const preview = usePreview();
  const { data } = useCached(HOME);
  const categories = data?.categories || [];
  const productCount = data?.productCount;
  if (!data) return null;
  if (!categories.length) return preview ? <Section><EmptyNote>The ecosystem band appears once categories have published products.</EmptyNote></Section> : null;
  return (
    <section className="deep-band -mx-4 my-10 px-4 py-16 md:-mx-7 md:rounded-[28px] md:px-12 md:py-20">
      <div className="grid items-center gap-10 lg:grid-cols-2">
        <div>
          {d.eyebrow && <span className="overline">{fill(d.eyebrow)}</span>}
          <h2 className="my-3 text-[clamp(34px,4.4vw,60px)] font-[600] leading-[1.04] tracking-[-0.045em] text-white">{fill(d.heading || 'Connected products, one platform.')}</h2>
          {d.body && <p className="max-w-xl text-[16px]">{fill(d.body)}</p>}
          <div className="mt-6 flex flex-wrap gap-2.5">
            <ButtonLink to={d.cta?.url || '/products'}>{d.cta?.label ? fill(d.cta.label) : `Explore ${productCount ? `${productCount} products` : 'products'}`}</ButtonLink>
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

/** Flagship product with its screenshot: the chosen product, else the first featured product with a cover image. */
export function ShowcaseSection({ data: d }) {
  const { t } = useSite();
  const preview = usePreview();
  const picked = useCached(d.product ? `/public/products${qs({ ids: d.product, limit: 1 })}` : null);
  const home = useCached(d.product ? null : HOME);
  const product = d.product ? picked.data?.items?.[0] : (home.data?.featuredProducts || []).find((p) => p.coverImage);
  if (picked.loading || home.loading) return null;
  if (!product?.coverImage)
    return preview ? (
      <Section>
        <H d={d} />
        <EmptyNote>{d.product ? 'The chosen product has no cover image (or is not published).' : 'No featured product with a cover image yet.'}</EmptyNote>
      </Section>
    ) : null;
  return (
    <Section>
      <H d={d} />
      <div className="grid items-center gap-10 lg:grid-cols-2">
        <Reveal className="sec-media">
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
              {t('requestDemo')}
            </ButtonLink>
          </div>
        </Reveal>
      </div>
    </Section>
  );
}

/* ---------- other directories ---------- */

/** /public/home already carries short lists; use it when the limit fits, else the full directory endpoint. */
function useList(homeKey, homeCap, fullPath, fullKey, limit) {
  const useHome = limit <= homeCap;
  const home = useCached(useHome ? HOME : null);
  const full = useCached(useHome ? null : fullPath);
  const src = useHome ? home : full;
  const items = (useHome ? src.data?.[homeKey] : src.data?.[fullKey]) || [];
  return { loading: src.loading, error: src.error, items: items.slice(0, limit) };
}

export function SolutionGridSection({ data: d }) {
  const { loading, error, items } = useList('solutions', 8, '/public/solutions', 'items', lim(d, 6));
  return (
    <Grid d={d} loading={loading} error={error} items={items} empty="No published industry solutions yet." className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((s) => (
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
    </Grid>
  );
}

export function DemoGridSection({ data: d }) {
  const { loading, error, items } = useList('demos', 6, '/public/demos', 'items', lim(d, 3));
  return (
    <Grid d={d} loading={loading} error={error} items={items} empty="No published demos yet." className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((x) => (
        <DemoCard key={x.slug} demo={x} />
      ))}
    </Grid>
  );
}

export function IntegrationGridSection({ data: d }) {
  const { loading, error, items } = useList('integrations', 12, '/public/integrations', 'items', lim(d, 8));
  return (
    <Grid d={d} loading={loading} error={error} items={items} empty="No published integrations yet." skeleton={4} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((it) => (
        <IntegrationCard key={it.slug} it={it} />
      ))}
    </Grid>
  );
}

export function CaseStudyGridSection({ data: d }) {
  const { loading, error, items } = useList('caseStudies', 3, '/public/case-studies', 'items', lim(d, 3));
  return (
    <Grid d={d} loading={loading} error={error} items={items} empty="Only verified, published case studies are shown — there are none yet." className="grid gap-4 md:grid-cols-3">
      {items.map((c) => (
        <CaseStudyCard key={c.slug} cs={c} />
      ))}
    </Grid>
  );
}

export function ResourceGridSection({ data: d }) {
  const limit = lim(d, 3);
  const { loading, error, items } = useList('resources', 3, `/public/resources${qs({ limit })}`, 'items', limit);
  return (
    <Grid d={d} loading={loading} error={error} items={items} empty="No published resources yet." className="grid gap-4 md:grid-cols-3">
      {items.map((r) => (
        <ResourceCard key={r.slug} post={r} />
      ))}
    </Grid>
  );
}

export function TestimonialGridSection({ data: d }) {
  const { data, loading, error } = useCached(HOME);
  const items = (data?.testimonials || []).slice(0, lim(d, 3));
  return (
    <Grid d={d} loading={loading} error={error} items={items} empty="Only approved testimonials are shown — there are none yet, so this section is hidden on the live site.">
      <TestimonialsGrid items={items} />
    </Grid>
  );
}
