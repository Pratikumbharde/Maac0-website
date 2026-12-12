import { Link, useLocation, useSearchParams } from 'react-router';
import { useApi } from '@/lib/hooks';
import { ErrorState, Img, LoadingBlock, Skeleton } from '@/components/ui';
import { useSite } from '../context';
import PageSeo, { breadcrumbLd } from '../components/PageSeo';
import { faqLd } from '../components/Faq';
import { Arrow, Breadcrumbs, CardGridSkeleton, PageHead, Section, SectionHead } from '../components/common';
import SectionRenderer from '../sections/Sections';
import NotFound from './NotFound';

/** Every builder page (home, directories, custom pages) by its web address. */
export default function DynamicPage() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const preview = params.get('preview') === '1';
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    /* keep the raw path */
  }
  path = '/' + path.replace(/^\/+|\/+$/g, '');
  const { data, error, loading, reload } = useApi(`/public/page?path=${encodeURIComponent(path)}${preview ? '&preview=1' : ''}`, { keepPrevious: false });
  if (error?.status === 404) return <NotFound />;
  if (error && !data)
    return (
      <div className="wrap py-16">
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  if (loading || !data) return path === '/' ? <HomeSkeleton /> : <LoadingBlock className="min-h-[60vh]" />;
  return <PageView page={data.page} sections={data.sections} subpages={data.children} parent={data.parent} preview={preview} />;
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

/** All string values anywhere in an object (used to see whether a section already links to the sub-pages). */
function strings(o, out = []) {
  if (typeof o === 'string') out.push(o);
  else if (Array.isArray(o)) o.forEach((x) => strings(x, out));
  else if (o && typeof o === 'object') Object.values(o).forEach((x) => strings(x, out));
  return out;
}

/**
 * Page layout: SEO, breadcrumbs, a plain header when there is no hero, the sections, and an
 * "In this section" list of sub-pages when no section links to them. Also used by the editor preview.
 */
export function PageView({ page, sections = [], subpages = [], parent, preview }) {
  const { settings, siteName } = useSite();
  const isHome = page.path === '/';
  const enabled = sections.filter((s) => s && s.enabled !== false);
  const hasHero = enabled.some((s) => s.type === 'hero');
  // An image banner opening the page (e.g. the “Image-rich” template) is the page header: no second title above it.
  const bannerHead = !hasHero && enabled[0]?.type === 'banner' && !!enabled[0].data?.heading;
  const faqs = enabled.filter((s) => s.type === 'faq').flatMap((s) => s.data?.items || []);
  const label = page.navLabel || page.title;
  const crumbs = isHome
    ? []
    : [{ label: 'Home', to: '/' }, ...(parent ? [{ label: parent.navLabel || parent.title, to: parent.path }] : []), { label, to: page.path }];
  const showCrumbs = !isHome && (!page.system || !!parent);

  const linked = new Set(strings(enabled.map((s) => s.data)));
  const kids = (subpages || []).filter((c) => c?.path);
  const showKids = kids.length > 0 && !kids.some((c) => linked.has(c.path));

  const origin = window.location.origin;
  const jsonLd = isHome
    ? [
        {
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name: settings.companyName || siteName,
          url: origin,
          logo: origin + (settings.logo || '/logo.svg'),
          ...(settings.contact?.email && { email: settings.contact.email }),
          ...(settings.social?.length && { sameAs: settings.social.map((s) => s.url).filter((u) => /^https?:/.test(u)) }),
        },
        { '@context': 'https://schema.org', '@type': 'WebSite', name: siteName, url: origin },
        faqLd(faqs),
      ]
    : [breadcrumbLd(crumbs), faqLd(faqs)];

  return (
    <div className="wrap">
      <PageSeo
        seo={page.seo || {}}
        title={isHome ? settings.seo?.defaultTitle || settings.tagline : page.title}
        description={isHome ? settings.seo?.defaultDescription : page.summary}
        image={page.image}
        noindex={preview}
        jsonLd={jsonLd.filter(Boolean)}
      />
      {page.status && page.status !== 'published' && (
        <div role="status" className="mt-4 rounded-2xl border border-[#e7c96b] bg-[#fff6d6] px-4 py-3 text-[13px] text-[#5a4716]">
          <b>Preview — {page.status}.</b> This page is not publicly visible until it is published.
        </div>
      )}
      {showCrumbs && <Breadcrumbs items={crumbs} />}
      {!hasHero && !isHome && (bannerHead ? <h1 className="sr-only">{page.title}</h1> : <PageHead title={page.title}>{page.summary}</PageHead>)}
      <SectionRenderer sections={sections} />
      {showKids && (
        <Section>
          <SectionHead overline="In this section" title={`More in ${label}`} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {kids.map((c) => (
              <Link key={c.path} to={c.path} className="card card-link flex h-full flex-col overflow-hidden">
                {c.image && <Img src={c.image} alt="" className="aspect-[16/9] w-full border-b border-line object-cover" sizes="(max-width: 640px) 100vw, 33vw" />}
                <div className="flex flex-1 flex-col gap-1.5 p-6">
                  <h3 className="text-[19px] font-semibold">{c.navLabel || c.title}</h3>
                  {c.summary && <p className="line-clamp-3 text-[14px] text-muted">{c.summary}</p>}
                  <span className="mt-auto flex justify-end pt-3">
                    <Arrow />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
