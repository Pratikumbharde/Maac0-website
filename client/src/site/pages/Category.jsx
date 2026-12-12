import { useParams } from 'react-router';
import { useApi } from '@/lib/hooks';
import { ButtonLink, EmptyState, ErrorState } from '@/components/ui';
import PageSeo, { breadcrumbLd } from '../components/PageSeo';
import ProductCard from '../components/ProductCard';
import { Breadcrumbs, CardGridSkeleton, PageHead } from '../components/common';
import { CtaBand } from '../sections/Sections';
import NotFound from './NotFound';

export default function Category() {
  const { slug } = useParams();
  const { data, error, loading, reload } = useApi(`/public/categories/${encodeURIComponent(slug)}`, { keepPrevious: false });
  if (error?.status === 404) return <NotFound />;
  const c = data?.category;
  const crumbs = [
    { label: 'Home', to: '/' },
    { label: 'Products', to: '/products' },
    { label: c?.name || '…', to: `/categories/${slug}` },
  ];
  return (
    <div className="wrap">
      {c && <PageSeo seo={c.seo} title={`${c.name} software`} description={c.description} jsonLd={breadcrumbLd(crumbs)} />}
      <Breadcrumbs items={crumbs} />
      {error && !data ? (
        <div className="py-10">
          <ErrorState error={error} onRetry={reload} />
        </div>
      ) : loading && !data ? (
        <div className="py-10">
          <CardGridSkeleton />
        </div>
      ) : (
        <>
          <PageHead overline={`${c.icon ? `${c.icon} ` : ''}Product category`} title={c.name} actions={<ButtonLink to={`/products?category=${c.slug}`} variant="secondary">Filter in directory</ButtonLink>}>
            {c.description}
          </PageHead>
          {data.products?.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.products.map((p) => (
                <ProductCard key={p.slug} product={p} />
              ))}
            </div>
          ) : (
            <EmptyState title="No published products in this category yet" action={<ButtonLink to="/products" size="sm">Browse all products</ButtonLink>} />
          )}
          <CtaBand heading={`Need help choosing a ${c.name.toLowerCase()} product?`} body="Talk to our team about your requirements." primary={{ label: 'Contact sales', url: '/contact?type=sales' }} secondary={{ label: 'Browse demos', url: '/demos' }} />
        </>
      )}
    </div>
  );
}
