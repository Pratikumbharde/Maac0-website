import { Link } from 'react-router';
import { ButtonLink, Img } from '@/components/ui';
import { useSite } from '../context';
import { LogoTile, Maturity } from './common';

/** Demo destination: internal demo page if known, else external demo URL. */
export function demoLink(p) {
  if (p.demoSlug) return `/demo/${p.demoSlug}`;
  if (p.demos?.[0]?.slug) return `/demo/${p.demos[0].slug}`;
  if (p.demoUrl) return p.demoUrl;
  return null;
}

export default function ProductCard({ product: p, showCover = true }) {
  const { t } = useSite();
  const demo = demoLink(p);
  return (
    <article className="card card-link flex h-full flex-col overflow-hidden">
      {showCover && p.coverImage && (
        <Link to={`/products/${p.slug}`} tabIndex={-1} aria-hidden="true" className="block border-b border-line bg-sage">
          <Img src={p.coverImage} alt="" className="aspect-[16/9] w-full object-cover object-top" sizes="(max-width: 640px) 100vw, 33vw" />
        </Link>
      )}
      <div className="flex flex-1 flex-col gap-2 p-5">
        <div className="flex items-start justify-between gap-3">
          <LogoTile src={p.logo} name={p.name} />
          <Maturity maturity={p.maturity} />
        </div>
        {p.category?.name && (
          <Link to={`/categories/${p.category.slug}`} className="text-[12px] text-muted hover:text-ink hover:underline">
            {p.category.name}
          </Link>
        )}
        <h3 className="text-[20px] font-semibold tracking-[-0.02em]">
          <Link to={`/products/${p.slug}`} className="hover:underline">
            {p.name}
          </Link>
        </h3>
        {p.tagline && <p className="text-[14px] text-muted">{p.tagline}</p>}
        <div className="mt-auto flex flex-wrap gap-2 pt-3">
          <ButtonLink to={`/products/${p.slug}`} variant="primary" size="sm" aria-label={`Explore ${p.name}`}>
            {t('exploreProduct')} ↗
          </ButtonLink>
          {demo && (
            <ButtonLink to={demo} variant="secondary" size="sm" aria-label={`Watch ${p.name} demo`}>
              ▶ {t('watchDemo')}
            </ButtonLink>
          )}
        </div>
      </div>
    </article>
  );
}
