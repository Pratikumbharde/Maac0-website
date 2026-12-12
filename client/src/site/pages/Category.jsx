import { useParams } from 'react-router';
import { useApi } from '@/lib/hooks';
import { ButtonLink, EmptyState, ErrorState, Img } from '@/components/ui';
import PageSeo, { breadcrumbLd } from '../components/PageSeo';
import ProductCard from '../components/ProductCard';
import { faqLd } from '../components/Faq';
import { Breadcrumbs, CardGridSkeleton, PageHead } from '../components/common';
import SectionRenderer, { CtaBand } from '../sections/Sections';
import { useEditor } from '../sections/shared';
import NotFound from './NotFound';

export default function Category() {
  const { slug } = useParams();
  const { data, error, loading, reload } = useApi(`/public/categories/${encodeURIComponent(slug)}`, { keepPrevious: false });
  if (error?.status === 404) return <NotFound />;
  if (error && !data)
    return (
      <div className="wrap py-10">
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  if (loading && !data)
    return (
      <div className="wrap py-10">
        <CardGridSkeleton />
      </div>
    );
  return <CategoryView data={data} />;
}

/**
 * Category page layout: header (with the category image when set), then the category's own sections, or —
 * when it has none — the default product grid. `data.sections` may be a builder draft (editor preview).
 */
export function CategoryView({ data, preview }) {
  const editor = useEditor();
  const { category: c, products = [], sections = [] } = data;
  const crumbs = [
    { label: 'Home', to: '/' },
    { label: 'Products', to: '/products' },
    { label: c.name, to: `/categories/${c.slug}` },
  ];
  const enabled = sections.filter((s) => s.enabled !== false);
  const custom = editor ? sections.length > 0 : enabled.length > 0;
  const faqs = enabled.filter((s) => s.type === 'faq').flatMap((s) => s.data?.items || []);
  const head = (
    <PageHead
      overline={`${c.icon ? `${c.icon} ` : ''}Product category`}
      title={c.name}
      actions={
        <ButtonLink to={`/products?category=${c.slug}`} variant="secondary">
          Filter in directory
        </ButtonLink>
      }
    >
      {c.description}
    </PageHead>
  );
  return (
    <div className="wrap">
      <PageSeo seo={c.seo} title={`${c.name} software`} description={c.description} image={c.image} noindex={preview} jsonLd={[breadcrumbLd(crumbs), faqLd(faqs)]} />
      <Breadcrumbs items={crumbs} />
      {c.image ? (
        <div className="grid items-center gap-8 lg:grid-cols-[1.2fr_1fr]">
          {head}
          <Img src={c.image} alt="" eager className="aspect-[16/10] w-full rounded-3xl border border-white object-cover shadow-[var(--shadow-float)] lg:mt-8" />
        </div>
      ) : (
        head
      )}
      {custom ? (
        <SectionRenderer sections={sections} />
      ) : (
        <>
          {products.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((p) => (
                <ProductCard key={p.slug} product={p} />
              ))}
            </div>
          ) : (
            <EmptyState title="No published products in this category yet" action={<ButtonLink to="/products" size="sm">Browse all products</ButtonLink>} />
          )}
          {editor && <SectionRenderer sections={sections} />}
          <CtaBand heading={`Need help choosing a ${c.name.toLowerCase()} product?`} body="Talk to our team about your requirements." primary={{ label: 'Contact sales', url: '/contact?type=sales' }} secondary={{ label: 'Browse demos', url: '/demos' }} />
        </>
      )}
    </div>
  );
}
