import { Link, useParams } from 'react-router';
import { useApi } from '@/lib/hooks';
import { formatDate, RESOURCE_TYPES } from '@/lib/format';
import { Badge, ButtonLink, ErrorState, Img, LoadingBlock } from '@/components/ui';
import { useSite } from '../context';
import PageSeo, { breadcrumbLd } from '../components/PageSeo';
import Markdown from '../components/Markdown';
import { ResourceCard } from '../components/cards';
import { Breadcrumbs, Section, SectionHead } from '../components/common';
import NotFound from './NotFound';

export default function ResourceDetail() {
  const { slug } = useParams();
  const { labels } = useSite();
  const { data, error, loading, reload } = useApi(`/public/resources/${encodeURIComponent(slug)}`, { keepPrevious: false });
  if (loading && !data) return <LoadingBlock className="min-h-[60vh]" />;
  if (error?.status === 404) return <NotFound />;
  if (error && !data)
    return (
      <div className="wrap py-16">
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  const { post: r, related = [] } = data;
  const crumbs = [
    { label: 'Home', to: '/' },
    { label: 'Resources', to: '/resources' },
    { label: r.title, to: `/resources/${r.slug}` },
  ];
  const articleLd = {
    '@context': 'https://schema.org',
    '@type': r.type === 'announcement' ? 'NewsArticle' : 'Article',
    headline: r.title,
    description: r.excerpt,
    datePublished: r.publishedAt,
    dateModified: r.updatedAt,
    ...(r.author && { author: { '@type': 'Person', name: r.author } }),
    ...(r.coverImage && { image: window.location.origin + r.coverImage }),
  };
  return (
    <div className="wrap">
      <PageSeo seo={r.seo} title={r.title} description={r.excerpt} image={r.coverImage} type="article" jsonLd={[articleLd, breadcrumbLd(crumbs)]} />
      <Breadcrumbs items={crumbs} />
      <article className="mx-auto max-w-3xl py-10">
        <Link to={`/resources?type=${r.type}`} className="overline hover:underline">
          {RESOURCE_TYPES[r.type] || r.type}
        </Link>
        <h1 className="my-3 text-[clamp(32px,4vw,52px)] font-[520] leading-[1.08] tracking-[-0.045em]">{r.title}</h1>
        <p className="text-[13px] text-muted">
          {[r.author, formatDate(r.publishedAt)].filter(Boolean).join(' · ')}
        </p>
        {r.excerpt && <p className="mt-4 text-[18px] text-muted">{r.excerpt}</p>}
        {r.coverImage && <Img src={r.coverImage} alt="" eager className="my-8 w-full rounded-3xl border border-white shadow-[var(--shadow-card)]" sizes="(max-width: 800px) 100vw, 768px" />}
        <Markdown text={r.body} className="mt-6 text-[16px]" />
        {r.externalUrl && (
          <div className="mt-6">
            <ButtonLink to={r.externalUrl}>{r.type === 'documentation' ? 'Open documentation ↗' : 'Read more ↗'}</ButtonLink>
          </div>
        )}
        {r.tags?.length > 0 && (
          <div className="mt-8 flex flex-wrap gap-1.5">
            {r.tags.map((t) => (
              <Badge key={t}>{t}</Badge>
            ))}
          </div>
        )}
        {r.products?.filter((p) => p?.slug).length > 0 && (
          <div className="mt-6 flex flex-wrap items-center gap-2 text-[13px]">
            <span className="text-muted">{labels.relatedProducts}:</span>
            {r.products.filter((p) => p?.slug).map((p) => (
              <ButtonLink key={p.slug} to={`/products/${p.slug}`} variant="secondary" size="sm">
                {p.name}
              </ButtonLink>
            ))}
          </div>
        )}
      </article>
      {related.length > 0 && (
        <Section>
          <SectionHead overline="Keep reading" title="Related resources" />
          <div className="grid gap-4 md:grid-cols-3">
            {related.slice(0, 3).map((x) => (
              <ResourceCard key={x.slug} post={x} />
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
