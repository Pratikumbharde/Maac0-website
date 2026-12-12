import { useApi } from '@/lib/hooks';
import { ButtonLink, EmptyState, ErrorState } from '@/components/ui';
import PageSeo from '../components/PageSeo';
import { CaseStudyCard } from '../components/cards';
import { CardGridSkeleton, PageHead } from '../components/common';

export default function CaseStudies() {
  const { data, error, loading, reload } = useApi('/public/case-studies');
  const items = data?.items || [];
  return (
    <div className="wrap">
      <PageSeo title="Case studies" description="Verified customer stories." />
      <PageHead overline="Case studies" title="Verified customer stories.">
        Every story here is published with the customer’s approval.
      </PageHead>
      {error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <CardGridSkeleton count={3} />
      ) : !items.length ? (
        <EmptyState title="Customer stories are on their way" action={<ButtonLink to="/demos" size="sm">Explore product demos</ButtonLink>}>
          We only publish stories that have been verified with our customers. Check back soon.
        </EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((c) => (
            <CaseStudyCard key={c.slug} cs={c} />
          ))}
        </div>
      )}
    </div>
  );
}
