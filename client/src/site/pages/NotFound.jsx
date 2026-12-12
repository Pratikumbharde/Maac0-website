import { ButtonLink } from '@/components/ui';
import { useSite } from '../context';
import PageSeo from '../components/PageSeo';

export default function NotFound() {
  const { pageHeaders } = useSite();
  const head = pageHeaders.notFound;
  return (
    <div className="wrap py-20">
      <PageSeo title={head.title} noindex />
      <div className="card mx-auto flex max-w-xl flex-col items-center gap-3 p-10 text-center">
        {head.overline && <span className="overline">{head.overline}</span>}
        <h1 className="text-[40px] font-[550] tracking-[-0.05em]">{head.title}</h1>
        {head.intro && <p className="text-muted">{head.intro}</p>}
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
