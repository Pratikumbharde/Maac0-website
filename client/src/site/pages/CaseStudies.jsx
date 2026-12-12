import { useApi } from '@/lib/hooks';
import { ButtonLink, EmptyState, ErrorState } from '@/components/ui';
import { CaseStudyCard } from '../components/cards';
import { CardGridSkeleton } from '../components/common';

/** Case study list module: verified, published customer stories. */
export default function CaseStudyList() {
  const { data, error, loading, reload } = useApi('/public/case-studies');
  const items = data?.items || [];
  return (
    <div className="pb-6">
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
