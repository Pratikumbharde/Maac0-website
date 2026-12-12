import { useParams, useSearchParams } from 'react-router';
import { useApi } from '@/lib/hooks';
import { ErrorState, LoadingBlock } from '@/components/ui';
import PageSeo, { breadcrumbLd } from '../components/PageSeo';
import Markdown from '../components/Markdown';
import { Breadcrumbs, PageHead } from '../components/common';
import SectionRenderer from '../sections/Sections';
import { faqLd } from '../components/Faq';
import NotFound from './NotFound';

export default function CmsPage() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const preview = params.get('preview') === '1';
  const { data, error, loading, reload } = useApi(`/public/pages/${encodeURIComponent(slug)}${preview ? '?preview=1' : ''}`, { keepPrevious: false });
  if (loading && !data) return <LoadingBlock className="min-h-[60vh]" />;
  if (error?.status === 404) return <NotFound />;
  if (error && !data)
    return (
      <div className="wrap py-16">
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  const { page, sections = [] } = data;
  const crumbs = [
    { label: 'Home', to: '/' },
    { label: page.title, to: `/${page.slug}` },
  ];
  const enabled = sections.filter((s) => s.enabled !== false);
  const hasHero = enabled.some((s) => s.type === 'hero');
  const faqs = enabled.filter((s) => s.type === 'faq').flatMap((s) => s.data?.items || []);
  return (
    <div className="wrap">
      <PageSeo seo={page.seo} title={page.title} description={page.summary} noindex={preview} jsonLd={[breadcrumbLd(crumbs), faqLd(faqs)]} />
      {page.status && page.status !== 'published' && (
        <div role="status" className="mt-4 rounded-2xl border border-[#e7c96b] bg-[#fff6d6] px-4 py-3 text-[13px] text-[#5a4716]">
          <b>Preview — {page.status}.</b> This page is not publicly visible until it is published.
        </div>
      )}
      <Breadcrumbs items={crumbs} />
      {!hasHero && <PageHead title={page.title}>{page.summary}</PageHead>}
      {page.body && (
        <article className="max-w-3xl pb-8">
          <Markdown text={page.body} className="text-[16px]" />
        </article>
      )}
      <SectionRenderer sections={enabled} ctx={{}} />
    </div>
  );
}
