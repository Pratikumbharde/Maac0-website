import { ButtonLink } from '@/components/ui';
import PageSeo from '../components/PageSeo';

export default function NotFound() {
  return (
    <div className="wrap py-20">
      <PageSeo title="Page not found" noindex />
      <div className="card mx-auto flex max-w-xl flex-col items-center gap-3 p-10 text-center">
        <span className="overline">Error 404</span>
        <h1 className="text-[40px] font-[550] tracking-[-0.05em]">We couldn’t find that page.</h1>
        <p className="text-muted">The page may have moved, or the product may no longer be listed.</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2.5">
          <ButtonLink to="/">Go to homepage</ButtonLink>
          <ButtonLink to="/products" variant="secondary">
            Browse products
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
